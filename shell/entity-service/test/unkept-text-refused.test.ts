import { afterEach, describe, expect, it } from "bun:test";
import { createClient } from "@libsql/client";
import { createMockLogger, createSilentLogger } from "@brains/test-utils";
import type { Logger } from "@brains/utils/logger";
import type { BodyShape } from "@brains/utils/unkept-text";
import { z } from "@brains/utils/zod";
import { BaseEntityAdapter } from "../src/adapters/base-entity-adapter";
import { EntityValidationError } from "../src/errors";
import {
  generateMarkdownWithFrontmatter,
  parseMarkdownWithFrontmatter,
} from "../src/frontmatter";
import {
  baseEntitySchema,
  type EntityJobOptions,
  type EntityTypeConfig,
} from "../src/types";
import {
  setupEntityService,
  type EntityServiceTestContext,
} from "./helpers/setup-entity-service";

/**
 * A write never answers as done while its document loses words: a type that
 * reads past a text, whatever its adapter does with it, has the write
 * refused. This type's body is one line, and it reads past every other.
 */

const fields = z.object({
  title: z.string(),
  line: z.string().optional(),
});
const lineSchema = baseEntitySchema.extend({ metadata: fields });
type Line = z.infer<typeof lineSchema>;

class LineAdapter extends BaseEntityAdapter<Line, Line["metadata"]> {
  public readonly metadataFromFrontmatter = true;
  public readonly bodyShape: BodyShape = {
    accepts: () => "It takes one line.",
  };
  constructor() {
    super({
      entityType: "line",
      purpose: "A type of one line",
      schema: lineSchema,
      frontmatterSchema: fields,
    });
  }
  public override toMarkdown(entity: Line): string {
    const { content } = parseMarkdownWithFrontmatter(
      entity.content,
      z.record(z.string(), z.unknown()),
    );
    const [line = ""] = content.trim().split("\n");
    return generateMarkdownWithFrontmatter(
      entity.metadata.line ?? line,
      entity.metadata,
    );
  }
  fromMarkdown(markdown: string): Partial<Line> {
    const { content, metadata } = parseMarkdownWithFrontmatter(
      markdown,
      fields,
    );
    return { content, metadata };
  }
  public override extractMetadata(entity: Line): Line["metadata"] {
    return entity.metadata;
  }
}

let context: EntityServiceTestContext | undefined;
afterEach(async () => {
  await context?.cleanup();
  context = undefined;
});

async function opened(
  config: EntityTypeConfig = {},
  logger: Logger = createSilentLogger(),
): Promise<EntityServiceTestContext> {
  context = await setupEntityService(
    [{ name: "line", schema: lineSchema, adapter: new LineAdapter(), config }],
    { logger },
  );
  return context;
}

const document = (body: string): string => `---\ntitle: One\n---\n${body}`;

function create(
  { entityService }: EntityServiceTestContext,
  content: string,
  options: Pick<EntityJobOptions, "bodyWrittenBy"> = {},
): Promise<unknown> {
  return entityService.createEntity({
    entity: {
      id: "one",
      entityType: "line",
      content,
      metadata: { title: "One" },
      visibility: "public",
    },
    options: { contentForm: "document", ...options },
  });
}

/** The stored row, found as its type's own kind. */
async function stored({
  entityService,
}: EntityServiceTestContext): Promise<Line | undefined> {
  const found = await entityService.getEntity({
    entityType: "line",
    id: "one",
  });
  return found ? lineSchema.parse(found) : undefined;
}

describe("a write whose text its type has no place for", () => {
  it("is refused on create, with the text and what the type takes", async () => {
    const brain = await opened();
    const refused = await create(
      brain,
      document("The first line.\n\nLoose words.\n"),
    ).catch((error: unknown) => error);

    expect(refused).toBeInstanceOf(EntityValidationError);
    expect(String(refused)).toContain(
      "“Loose words.” has no place above the first heading. It takes one line.",
    );
    expect(await stored(brain)).toBeUndefined();
  });

  it("is refused on update, and leaves the entity as it was", async () => {
    const brain = await opened();
    await create(brain, document("The first line.\n"));
    const before = await stored(brain);
    if (!before) throw new Error("Nothing was stored");

    await expect(
      brain.entityService.updateEntity({
        entity: {
          ...before,
          content: document("The first line.\n\nLoose words.\n"),
        },
        options: { contentForm: "document" },
      }),
    ).rejects.toThrow("“Loose words.” has no place");
    expect((await stored(brain))?.content).toBe(before.content);
  });

  // The body then states the old value of the field, which is replaced.
  it("is no refusal for a field changed under the text as it is stored", async () => {
    const brain = await opened();
    await create(brain, document("The first line.\n"));
    const before = await stored(brain);
    if (!before) throw new Error("Nothing was stored");

    await brain.entityService.updateEntity({
      entity: {
        ...before,
        metadata: { ...before.metadata, line: "Another line." },
      },
      options: { contentForm: "document" },
    });
    expect((await stored(brain))?.content).toContain("Another line.");
  });

  it("names the first few passages, and counts the rest", async () => {
    const brain = await opened();
    const loose = ["ash", "birch", "cedar", "elm", "fir", "hazel", "larch"];
    await expect(
      create(brain, document(["The first line.", ...loose].join("\n\n"))),
    ).rejects.toThrow("2 more passages have no place.");
  });
});

/** A model's answer: what was asked for, and what it adds of its own. */
const STRAY =
  "# A title of its own\n\nThe first line.\n\nA closing remark.\n\n<!-- made by a model -->\n";

describe("a body the brain wrote itself", () => {
  const written = { bodyWrittenBy: "brain" } as const;

  it("is fitted to its type on create, and what is left out is logged", async () => {
    const logger = createMockLogger();
    const brain = await opened({}, logger);
    await create(brain, document(`The first line.\n\n${STRAY}`), written);

    expect((await stored(brain))?.content.trim()).toBe("The first line.");
    expect(logger.debug).toHaveBeenCalledWith(
      expect.stringContaining("Left out text"),
      {
        entityType: "line",
        id: "one",
        leftOut: expect.arrayContaining([
          expect.stringContaining(
            "“A closing remark.” has no place under “A title of its own”",
          ),
        ]),
      },
    );
  });

  it("is fitted to its type on update", async () => {
    const brain = await opened();
    await create(brain, document("The first line.\n"));
    const before = await stored(brain);
    if (!before) throw new Error("Nothing was stored");

    await brain.entityService.updateEntity({
      entity: { ...before, content: document(`Another line.\n\n${STRAY}`) },
      options: { contentForm: "document", ...written },
    });
    expect((await stored(brain))?.content.trim()).toBe("Another line.");
  });

  it("is a person's, and refused, unless its writer says so", async () => {
    const brain = await opened();
    await expect(create(brain, document(STRAY))).rejects.toThrow(
      "has no place",
    );
  });
});

describe("a stored row with text its form has no place for", () => {
  const older = document("The first line.\n\nLoose words.\n");

  /** A brain with a row as an earlier release stored it. */
  async function withOlderRow(): Promise<{
    brain: EntityServiceTestContext;
    row(): Promise<string>;
  }> {
    const brain = await opened();
    await create(brain, document("The first line.\n"));
    const db = createClient({ url: brain.dbConfig.url });
    await db.execute({
      sql: "UPDATE entities SET content = ? WHERE id = 'one'",
      args: [older],
    });
    db.close();
    return {
      brain,
      row: async (): Promise<string> => {
        const reading = createClient({ url: brain.dbConfig.url });
        const { rows } = await reading.execute("SELECT content FROM entities");
        reading.close();
        return String(rows[0]?.["content"]);
      },
    };
  }

  it("is left as it is when rows are brought to their form", async () => {
    const { brain, row } = await withOlderRow();

    expect(await brain.entityService.rewriteStoredForms()).toMatchObject({
      rewritten: 0,
    });
    expect(await row()).toBe(older);
  });

  it.each([
    ["as it is stored", true],
    ["as an ordinary read hands it back", false],
  ])("keeps its text when a field is changed over it %s", async (_, source) => {
    const { brain, row } = await withOlderRow();
    const read = await brain.entityService.getEntity(
      { entityType: "line", id: "one", source },
      lineSchema,
    );
    if (!read) throw new Error("Nothing was stored");

    await brain.entityService.updateEntity({
      entity: { ...read, metadata: { title: "Two" } },
      ...(source && { options: { contentForm: "document" } }),
    });

    expect(await row()).toBe(older.replace("One", "Two"));
    expect((await stored(brain))?.metadata.title).toBe("Two");
  });
});

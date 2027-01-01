import { afterEach, describe, expect, it } from "bun:test";
import { createClient } from "@libsql/client";
import type { BodyShape } from "@brains/utils/unkept-text";
import { z } from "@brains/utils/zod";
import { BaseEntityAdapter } from "../src/adapters/base-entity-adapter";
import { EntityValidationError } from "../src/errors";
import {
  generateMarkdownWithFrontmatter,
  parseMarkdownWithFrontmatter,
} from "../src/frontmatter";
import { baseEntitySchema, type EntityTypeConfig } from "../src/types";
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
): Promise<EntityServiceTestContext> {
  context = await setupEntityService([
    { name: "line", schema: lineSchema, adapter: new LineAdapter(), config },
  ]);
  return context;
}

const document = (body: string): string => `---\ntitle: One\n---\n${body}`;

function create(
  { entityService }: EntityServiceTestContext,
  content: string,
): Promise<unknown> {
  return entityService.createEntity({
    entity: {
      id: "one",
      entityType: "line",
      content,
      metadata: { title: "One" },
      visibility: "public",
    },
    options: { contentForm: "document" },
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

describe("a stored row with text its form has no place for", () => {
  it("is left as it is when rows are brought to their form", async () => {
    const brain = await opened();
    await create(brain, document("The first line.\n"));
    const older = document("The first line.\n\nLoose words.\n");
    const db = createClient({ url: brain.dbConfig.url });
    await db.execute({
      sql: "UPDATE entities SET content = ? WHERE id = 'one'",
      args: [older],
    });

    expect(await brain.entityService.rewriteStoredForms()).toMatchObject({
      rewritten: 0,
    });
    const rows = await db.execute("SELECT content FROM entities");
    db.close();
    expect(rows.rows[0]?.["content"]).toBe(older);
  });
});

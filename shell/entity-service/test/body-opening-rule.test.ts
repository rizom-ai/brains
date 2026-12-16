import { afterEach, describe, expect, it } from "bun:test";
import { createClient } from "@libsql/client";
import { z } from "@brains/utils/zod";
import { BaseEntityAdapter } from "../src/adapters/base-entity-adapter";
import {
  generateMarkdownWithFrontmatter,
  parseMarkdownWithFrontmatter,
} from "../src/frontmatter";
import { baseEntitySchema, type BaseEntity } from "../src/types";
import {
  setupEntityService,
  type EntityServiceTestContext,
} from "./helpers/setup-entity-service";

/**
 * A body that opens with a horizontal rule is a body: it is stored whole
 * under the header the type writes, and read back as it was written.
 */

const cardFields = z.object({
  title: z.string(),
  status: z.enum(["draft", "published"]).default("draft"),
});
const cardSchema = baseEntitySchema.extend({ metadata: cardFields });
type Card = z.infer<typeof cardSchema>;

/** A type whose metadata is its frontmatter and whose content is its body. */
class CardAdapter extends BaseEntityAdapter<Card, Card["metadata"]> {
  public readonly metadataFromFrontmatter = true;
  constructor() {
    super({
      entityType: "card",
      purpose: "Body fixture",
      schema: cardSchema,
      frontmatterSchema: cardFields,
    });
  }
  public override toMarkdown(entity: Card): string {
    return generateMarkdownWithFrontmatter(
      this.extractBody(entity.content),
      entity.metadata,
    );
  }
  fromMarkdown(markdown: string): Partial<Card> {
    const parsed = parseMarkdownWithFrontmatter(markdown, cardFields);
    return { content: parsed.content, metadata: parsed.metadata };
  }
  public override extractMetadata(entity: Card): Card["metadata"] {
    return entity.metadata;
  }
}

const memoFields = z.object({ title: z.string().optional() });
const memoSchema = baseEntitySchema.extend({ metadata: memoFields });
type Memo = z.infer<typeof memoSchema>;

/** A type that may state no field at all: its file can be its body alone. */
class MemoAdapter extends BaseEntityAdapter<Memo, Memo["metadata"]> {
  public readonly metadataFromFrontmatter = true;
  constructor() {
    super({
      entityType: "memo",
      purpose: "Headerless fixture",
      schema: memoSchema,
      frontmatterSchema: memoFields,
    });
  }
  public override toMarkdown(entity: Memo): string {
    return generateMarkdownWithFrontmatter(
      this.extractBody(entity.content),
      entity.metadata,
    );
  }
  fromMarkdown(markdown: string): Partial<Memo> {
    const parsed = parseMarkdownWithFrontmatter(markdown, memoFields);
    return { content: parsed.content, metadata: parsed.metadata };
  }
  public override extractMetadata(entity: Memo): Memo["metadata"] {
    return entity.metadata;
  }
}

let ctx: EntityServiceTestContext | undefined;
afterEach(async () => {
  await ctx?.cleanup();
  ctx = undefined;
});

async function opened(): Promise<EntityServiceTestContext> {
  ctx = await setupEntityService([
    {
      name: "card",
      schema: cardSchema,
      adapter: new CardAdapter(),
      config: { embeddable: false },
    },
    {
      name: "memo",
      schema: memoSchema,
      adapter: new MemoAdapter(),
      config: { embeddable: false },
    },
  ]);
  await ctx.entityService.initialize();
  return ctx;
}

async function stored(
  context: EntityServiceTestContext,
  entityType: string,
): Promise<{ content: string; metadata: unknown; visibility: string }> {
  const db = createClient({ url: context.dbConfig.url });
  const result = await db.execute({
    sql: "SELECT content, metadata, visibility FROM entities WHERE entityType = ? AND id = 'one'",
    args: [entityType],
  });
  db.close();
  const first = result.rows[0];
  if (!first) throw new Error("No row");
  return {
    content: String(first["content"]),
    metadata: JSON.parse(String(first["metadata"])),
    visibility: String(first["visibility"]),
  };
}

async function read(
  context: EntityServiceTestContext,
  entityType: string,
  source = false,
): Promise<BaseEntity> {
  const entity = await context.entityService.getEntity({
    entityType,
    id: "one",
    visibilityScope: "restricted",
    ...(source && { source: true }),
  });
  if (!entity) throw new Error("No entity");
  return entity;
}

/** Bodies no reading takes for a header: they state no field. */
const bodies: [string, string][] = [
  ["text between two rules", "---\nSome intro\n---\n\n# Title\n\nRest."],
  ["a lone opening rule", "---\nSome intro\n\n# Title: one\n\nRest."],
  ["only a rule", "---"],
];

/** A body whose opening block reads as fields; it is a body all the same. */
const fieldsBody = "---\nstatus: draft\nvisibility: private\n---\nRest.";

describe.each(bodies)("a body that opens with a rule: %s", (_, body) => {
  const header = "---\ntitle: One\nstatus: published\n---\n";
  const metadata = { title: "One", status: "published" as const };

  it("is stored whole under the type's header and read back as written", async () => {
    const context = await opened();
    await context.entityService.createEntity({
      entity: {
        id: "one",
        entityType: "card",
        content: body,
        metadata,
        visibility: "public",
      },
    });
    expect(await stored(context, "card")).toEqual({
      content: `${header}${body}\n`,
      metadata,
      visibility: "public",
    });
    const entity = await read(context, "card");
    expect(entity.content).toBe(body);
    expect(entity.metadata).toEqual(metadata);
  });

  it("is unchanged by writing back what was read, and by a field update", async () => {
    const context = await opened();
    await context.entityService.createEntity({
      entity: {
        id: "one",
        entityType: "card",
        content: body,
        metadata,
        visibility: "public",
      },
    });
    for (const source of [false, true]) {
      await context.entityService.updateEntity({
        entity: await read(context, "card", source),
      });
      expect((await stored(context, "card")).content).toBe(
        `${header}${body}\n`,
      );
    }
    const entity = await read(context, "card");
    await context.entityService.updateEntity({
      entity: { ...entity, metadata: { ...entity.metadata, title: "Two" } },
    });
    expect(await stored(context, "card")).toEqual({
      content: `---\ntitle: Two\nstatus: published\n---\n${body}\n`,
      metadata: { title: "Two", status: "published" },
      visibility: "public",
    });
    expect((await read(context, "card")).content).toBe(body);
  });

  it("is stored under an empty header by a type that states no field", async () => {
    const context = await opened();
    await context.entityService.createEntity({
      entity: {
        id: "one",
        entityType: "memo",
        content: body,
        metadata: {},
        visibility: "public",
      },
    });
    expect(await stored(context, "memo")).toEqual({
      content: `---\n{}\n---\n${body}\n`,
      metadata: {},
      visibility: "public",
    });
    expect((await read(context, "memo")).content).toBe(body);
    for (const source of [false, true]) {
      await context.entityService.updateEntity({
        entity: await read(context, "memo", source),
      });
      expect((await stored(context, "memo")).content).toBe(
        `---\n{}\n---\n${body}\n`,
      );
    }
  });
});

describe("a body whose opening block reads as fields", () => {
  const document = `---\ntitle: One\nstatus: published\n---\n${fieldsBody}\n`;
  const metadata = { title: "One", status: "published" as const };

  it("stays in the body of a document written whole, and out of its header", async () => {
    const context = await opened();
    await context.entityService.createEntity({
      entity: {
        id: "one",
        entityType: "card",
        content: document,
        metadata,
        visibility: "public",
      },
    });
    expect(await stored(context, "card")).toEqual({
      content: document,
      metadata,
      visibility: "public",
    });
    const entity = await read(context, "card");
    expect(entity.content).toBe(fieldsBody);
    expect(entity.metadata).toEqual(metadata);
    expect(entity.visibility).toBe("public");
  });

  it("is unchanged by writing the stored document back, and by importing it", async () => {
    const context = await opened();
    await context.entityService.createEntityFromMarkdown({
      input: { entityType: "card", id: "one", markdown: document },
    });
    expect(await stored(context, "card")).toEqual({
      content: document,
      metadata,
      visibility: "public",
    });
    await context.entityService.updateEntity({
      entity: await read(context, "card", true),
    });
    expect(await stored(context, "card")).toEqual({
      content: document,
      metadata,
      visibility: "public",
    });
  });

  it("is unchanged by writing back the body a read returned, and by a field update", async () => {
    const context = await opened();
    await context.entityService.createEntityFromMarkdown({
      input: { entityType: "card", id: "one", markdown: document },
    });
    await context.entityService.updateEntity({
      entity: await read(context, "card"),
    });
    expect(await stored(context, "card")).toEqual({
      content: document,
      metadata,
      visibility: "public",
    });
    const entity = await read(context, "card");
    await context.entityService.updateEntity({
      entity: { ...entity, metadata: { ...entity.metadata, title: "Two" } },
    });
    expect(await stored(context, "card")).toEqual({
      content: `---\ntitle: Two\nstatus: published\n---\n${fieldsBody}\n`,
      metadata: { title: "Two", status: "published" },
      visibility: "public",
    });
    expect((await read(context, "card")).content).toBe(fieldsBody);
  });

  it("is kept under an empty header by a type that states no field", async () => {
    const context = await opened();
    const headerless = `---\n{}\n---\n${fieldsBody}\n`;
    await context.entityService.createEntityFromMarkdown({
      input: { entityType: "memo", id: "one", markdown: headerless },
    });
    expect(await stored(context, "memo")).toEqual({
      content: headerless,
      metadata: {},
      visibility: "public",
    });
    expect((await read(context, "memo")).content).toBe(fieldsBody);
    for (const source of [false, true]) {
      await context.entityService.updateEntity({
        entity: await read(context, "memo", source),
      });
      expect(await stored(context, "memo")).toEqual({
        content: headerless,
        metadata: {},
        visibility: "public",
      });
    }
  });
});

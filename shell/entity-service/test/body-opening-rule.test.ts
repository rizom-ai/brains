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

/** Bodies that open with a rule and state no field. */
const bodies: [string, string][] = [
  ["text between two rules", "---\nSome intro\n---\n\n# Title\n\nRest."],
  ["a lone opening rule", "---\nSome intro\n\n# Title: one\n\nRest."],
  ["only a rule", "---"],
  // A block a reading of a whole document would take for its header.
  ["a closed block of fields", "---\nstatus: draft\ntitle: Other\n---\nRest."],
  ["an empty pair of rules", "---\n---\nRest."],
];

const header = "---\ntitle: One\nstatus: published\n---\n";
const metadata = { title: "One", status: "published" as const };

function card(content: string): BaseEntity {
  return {
    id: "one",
    entityType: "card",
    content,
    metadata,
    visibility: "public",
    created: "2026-01-01T00:00:00.000Z",
    updated: "2026-01-01T00:00:00.000Z",
    contentHash: "",
  };
}

describe.each(bodies)("a body that opens with a rule: %s", (_, body) => {
  it("is stored whole under the type's header by a create, and read back as written", async () => {
    const context = await opened();
    await context.entityService.createEntity({ entity: card(body) });
    expect(await stored(context, "card")).toEqual({
      content: `${header}${body}\n`,
      metadata,
      visibility: "public",
    });
    const entity = await read(context, "card");
    expect(entity.content).toBe(body);
    expect(entity.metadata).toEqual(metadata);
    expect(entity.visibility).toBe("public");
  });

  it("replaces another body whole, and leaves the fields as they were", async () => {
    const context = await opened();
    await context.entityService.createEntity({ entity: card("Before.") });
    await context.entityService.updateEntity({
      entity: { ...(await read(context, "card")), content: body },
    });
    expect(await stored(context, "card")).toEqual({
      content: `${header}${body}\n`,
      metadata,
      visibility: "public",
    });
    expect((await read(context, "card")).content).toBe(body);
  });

  it("is unchanged by writing back what was read, and by a field update", async () => {
    const context = await opened();
    await context.entityService.createEntity({ entity: card(body) });
    await context.entityService.updateEntity({
      entity: await read(context, "card"),
    });
    expect((await stored(context, "card")).content).toBe(`${header}${body}\n`);
    await context.entityService.updateEntity({
      entity: await read(context, "card", true),
      options: { contentForm: "document" },
    });
    expect((await stored(context, "card")).content).toBe(`${header}${body}\n`);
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
      entity: { ...card(body), entityType: "memo", metadata: {} },
    });
    expect(await stored(context, "memo")).toEqual({
      content: `---\n{}\n---\n${body}\n`,
      metadata: {},
      visibility: "public",
    });
    expect((await read(context, "memo")).content).toBe(body);
    await context.entityService.updateEntity({
      entity: await read(context, "memo"),
    });
    expect((await stored(context, "memo")).content).toBe(
      `---\n{}\n---\n${body}\n`,
    );
    await context.entityService.updateEntity({
      entity: await read(context, "memo", true),
      options: { contentForm: "document" },
    });
    expect((await stored(context, "memo")).content).toBe(
      `---\n{}\n---\n${body}\n`,
    );
  });
});

describe("a body that opens with ordinary text", () => {
  it("is stored bare, with no header, by a type that states no field", async () => {
    const context = await opened();
    await context.entityService.createEntity({
      entity: { ...card("Just text."), entityType: "memo", metadata: {} },
    });
    expect((await stored(context, "memo")).content).toBe("Just text.\n");
    await context.entityService.updateEntity({
      entity: { ...(await read(context, "memo")), content: "Other text." },
    });
    expect((await stored(context, "memo")).content).toBe("Other text.\n");
  });
});

describe("a whole document, when the writer says it is one", () => {
  const document = "---\ntitle: Whole\nstatus: draft\n---\nIts body.\n";

  it("is stored as that document, its header the entity's fields", async () => {
    const context = await opened();
    await context.entityService.createEntity({
      entity: {
        ...card(document),
        metadata: { title: "Whole", status: "draft" },
      },
      options: { contentForm: "document" },
    });
    expect((await stored(context, "card")).content).toBe(document);
    const entity = await read(context, "card");
    expect(entity.content).toBe("Its body.");
    expect(entity.metadata).toEqual({ title: "Whole", status: "draft" });
  });

  it("sets them as createEntityFromMarkdown imports one", async () => {
    const context = await opened();
    await context.entityService.createEntityFromMarkdown({
      input: { entityType: "card", id: "one", markdown: document },
    });
    expect(await stored(context, "card")).toEqual({
      content: document,
      metadata: { title: "Whole", status: "draft" },
      visibility: "public",
    });
  });

  it("replaces the fields and the body of a stored entity", async () => {
    const context = await opened();
    await context.entityService.createEntity({ entity: card("Before.") });
    await context.entityService.updateEntity({
      entity: { ...(await read(context, "card")), content: document },
      options: { contentForm: "document" },
    });
    expect(await stored(context, "card")).toEqual({
      content: document,
      metadata: { title: "Whole", status: "draft" },
      visibility: "public",
    });
  });

  it("keeps the stored memberships and extension fields when it states no header", async () => {
    const context = await opened();
    context.entityRegistry.registerGrouping({
      key: "clients",
      label: "Clients",
      field: "clients",
      types: ["card"],
    });
    // A file saved with a membership and a field the type does not name.
    const kept =
      "---\ntitle: One\nstatus: published\nclients:\n  - Acme\nreviewer: Ada\n---\n";
    await context.entityService.createEntity({
      entity: card(`${kept}Before.\n`),
      options: { contentForm: "document" },
    });
    expect((await stored(context, "card")).content).toBe(`${kept}Before.\n`);
    // The same file saved again without its header, as an editor may.
    await context.entityService.updateEntity({
      entity: { ...(await read(context, "card")), content: "After.\n" },
      options: { contentForm: "document" },
    });
    expect(await stored(context, "card")).toEqual({
      content: `${kept}After.\n`,
      metadata: { ...metadata, clients: ["Acme"] },
      visibility: "public",
    });
  });

  it("is a body when the writer does not say so: its header stays text", async () => {
    const context = await opened();
    await context.entityService.createEntity({ entity: card("Before.") });
    await context.entityService.updateEntity({
      entity: { ...(await read(context, "card")), content: document },
    });
    expect(await stored(context, "card")).toEqual({
      content: `${header}${document}`,
      metadata,
      visibility: "public",
    });
  });

  it("keeps a body that opens with a block of fields under its header", async () => {
    const context = await opened();
    const nested = `${header}---\nstatus: draft\n---\nRest.\n`;
    await context.entityService.upsertEntity({
      entity: card(nested),
      options: { contentForm: "document" },
    });
    expect(await stored(context, "card")).toEqual({
      content: nested,
      metadata,
      visibility: "public",
    });
    expect((await read(context, "card")).content).toBe(
      "---\nstatus: draft\n---\nRest.",
    );
    await context.entityService.upsertEntity({
      entity: card(nested.replace("Rest.", "More.")),
      options: { contentForm: "document" },
    });
    expect((await stored(context, "card")).content).toBe(
      nested.replace("Rest.", "More."),
    );
  });
});

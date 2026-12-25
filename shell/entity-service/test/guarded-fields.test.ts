import { afterEach, beforeEach, describe, expect, it } from "bun:test";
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
 * A field a type guards changes only through a write that names it: any other
 * write leaves it as stored, whichever writer it came from.
 */

const fields = z.object({
  title: z.string(),
  owner: z.string().optional(),
  asked: z.string().optional(),
});
const schema = baseEntitySchema.extend({ metadata: fields });
type Brief = z.infer<typeof schema>;

/** A type whose metadata is its frontmatter and whose content is its body. */
class BriefAdapter extends BaseEntityAdapter<Brief, Brief["metadata"]> {
  public readonly metadataFromFrontmatter = true;
  constructor() {
    super({
      entityType: "brief",
      purpose: "Guarded-field fixture",
      schema,
      frontmatterSchema: fields,
    });
  }
  public override toMarkdown(entity: Brief): string {
    return generateMarkdownWithFrontmatter(
      this.extractBody(entity.content),
      entity.metadata,
    );
  }
  fromMarkdown(markdown: string): Partial<Brief> {
    const parsed = parseMarkdownWithFrontmatter(markdown, fields);
    return { content: parsed.content, metadata: parsed.metadata };
  }
  public override extractMetadata(entity: Brief): Brief["metadata"] {
    return entity.metadata;
  }
}

const ALL = ["owner", "asked"];

describe("fields a type guards", () => {
  let ctx: EntityServiceTestContext;

  beforeEach(async () => {
    ctx = await setupEntityService(
      [
        {
          name: "brief",
          schema,
          adapter: new BriefAdapter(),
          config: { guardedFields: ALL },
        },
      ],
      { embeddingsEnabled: false },
    );
    await ctx.entityService.initialize();
  });
  afterEach(async () => {
    ctx.entityService.close();
    await ctx.cleanup();
  });

  const document = (header: string, body = "Body"): string =>
    `---\n${header}\n---\n${body}\n`;
  const entity = (content: string, metadata: Brief["metadata"]): Brief => ({
    id: "plan",
    entityType: "brief",
    visibility: "public",
    content,
    metadata,
    contentHash: "",
    created: "2026-12-01T00:00:00.000Z",
    updated: "2026-12-01T00:00:00.000Z",
  });
  async function stored(): Promise<BaseEntity> {
    const found = await ctx.entityService.getEntity({
      entityType: "brief",
      id: "plan",
      visibilityScope: "public",
      source: true,
    });
    if (!found) throw new Error("No brief");
    return found;
  }
  async function owned(): Promise<void> {
    await ctx.entityService.createEntity({
      entity: entity(document("title: Plan\nowner: ann"), {
        title: "Plan",
        owner: "ann",
      }),
      options: { contentForm: "document", guardedFields: ["owner"] },
    });
  }

  it("are left out of a create that does not name them", async () => {
    await ctx.entityService.createEntity({
      entity: entity(document("title: Plan\nowner: eve\nasked: eve"), {
        title: "Plan",
        owner: "eve",
        asked: "eve",
      }),
      options: { contentForm: "document" },
    });
    expect((await stored()).content).toBe(document("title: Plan"));
    expect((await stored()).metadata).toEqual({ title: "Plan" });
  });

  it("are written by a create that names them, and only those", async () => {
    await ctx.entityService.createEntity({
      entity: entity(document("title: Plan\nowner: ann\nasked: eve"), {
        title: "Plan",
        owner: "ann",
        asked: "eve",
      }),
      options: { contentForm: "document", guardedFields: ["owner"] },
    });
    expect((await stored()).metadata).toEqual({ title: "Plan", owner: "ann" });
  });

  it("stay as stored when a whole document changes, adds or leaves them out", async () => {
    await owned();
    for (const [header, metadata] of [
      ["title: A\nowner: eve", { title: "A", owner: "eve" }],
      ["title: B\nasked: eve", { title: "B", asked: "eve" }],
      ["title: C", { title: "C" }],
    ] satisfies [string, Brief["metadata"]][]) {
      await ctx.entityService.updateEntity({
        entity: entity(document(header, "New body"), metadata),
        options: { contentForm: "document" },
      });
      const saved = await stored();
      expect(saved.metadata).toEqual({ title: metadata.title, owner: "ann" });
      expect(saved.content).toBe(
        document(`title: ${metadata.title}\nowner: ann`, "New body"),
      );
    }
  });

  it("stay as stored when a write changes the record's own fields", async () => {
    await owned();
    await ctx.entityService.updateEntity({
      entity: entity("Body", { title: "Later", owner: "eve", asked: "eve" }),
    });
    expect((await stored()).metadata).toEqual({ title: "Later", owner: "ann" });
    await ctx.entityService.upsertEntity({
      entity: entity("Body", { title: "Last" }),
    });
    expect((await stored()).content).toBe(document("title: Last\nowner: ann"));
  });

  it("skip a write that would change nothing else", async () => {
    await owned();
    const before = await stored();
    expect(
      await ctx.entityService.updateEntity({
        entity: entity(document("title: Plan\nowner: eve"), {
          title: "Plan",
          owner: "eve",
        }),
        options: { contentForm: "document" },
      }),
    ).toMatchObject({ skipped: true });
    expect((await stored()).contentHash).toBe(before.contentHash);
  });

  it("change, and go, through an update that names them", async () => {
    await owned();
    const write = (
      header: string,
      metadata: Brief["metadata"],
      guardedFields: string[] | "all",
    ): Promise<unknown> =>
      ctx.entityService.updateEntity({
        entity: entity(document(header), metadata),
        options: { contentForm: "document", guardedFields },
      });
    await write(
      "title: Plan\nowner: bob\nasked: eve",
      { title: "Plan", owner: "bob", asked: "eve" },
      ["owner"],
    );
    expect((await stored()).metadata).toEqual({ title: "Plan", owner: "bob" });
    await write(
      "title: Plan\nasked: eve",
      { title: "Plan", asked: "eve" },
      ALL,
    );
    expect((await stored()).content).toBe(document("title: Plan\nasked: eve"));
    await write("title: Plan", { title: "Plan" }, "all");
    expect((await stored()).content).toBe(document("title: Plan"));
  });
});

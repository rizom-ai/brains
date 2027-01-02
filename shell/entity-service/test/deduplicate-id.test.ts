import { describe, expect, test, beforeEach, afterEach } from "bun:test";
import { z } from "@brains/utils/zod";
import { baseEntitySchema } from "../src/types";
import { BaseEntityAdapter } from "../src/adapters/base-entity-adapter";
import {
  noteSchema,
  noteAdapter,
  createNoteInput,
} from "./helpers/test-schemas";
import {
  setupEntityService,
  type EntityServiceTestContext,
} from "./helpers/setup-entity-service";

describe("deduplicateId option", () => {
  let ctx: EntityServiceTestContext;

  beforeEach(async () => {
    ctx = await setupEntityService([
      { name: "note", schema: noteSchema, adapter: noteAdapter },
    ]);
  });

  afterEach(async () => {
    await ctx.cleanup();
  });

  test("without deduplicateId, duplicate ID should throw", async () => {
    const noteData = createNoteInput(
      { title: "My Note", content: "Content", tags: [] },
      "my-note",
    );

    await ctx.entityService.createEntity({ entity: noteData });

    let threw = false;
    try {
      await ctx.entityService.createEntity({ entity: noteData });
    } catch {
      threw = true;
    }
    expect(threw).toBe(true);
  });

  test("gives creates of one title at the same moment an id each", async () => {
    const entity = createNoteInput(
      { title: "My Note", content: "Content", tags: [] },
      "my-note",
    );

    const created = await Promise.all(
      [1, 2, 3, 4, 5].map(() =>
        ctx.entityService.createEntity({
          entity,
          options: { deduplicateId: true },
        }),
      ),
    );

    expect(created.map(({ entityId }) => entityId).sort()).toEqual([
      "my-note",
      "my-note-2",
      "my-note-3",
      "my-note-4",
      "my-note-5",
    ]);
  });

  test("with deduplicateId, duplicate ID should get -2 suffix", async () => {
    const noteData = createNoteInput(
      { title: "My Note", content: "Content", tags: [] },
      "my-note",
    );

    const first = await ctx.entityService.createEntity({ entity: noteData });
    expect(first.entityId).toBe("my-note");

    const second = await ctx.entityService.createEntity({
      entity: noteData,
      options: {
        deduplicateId: true,
      },
    });
    expect(second.entityId).toBe("my-note-2");

    const entity1 = await ctx.entityService.getEntity(
      {
        entityType: "note",
        id: "my-note",
      },
      noteSchema,
    );
    const entity2 = await ctx.entityService.getEntity(
      {
        entityType: "note",
        id: "my-note-2",
      },
      noteSchema,
    );
    expect(entity1).not.toBeNull();
    expect(entity2).not.toBeNull();
  });

  test("with deduplicateId, triple collision should get -3 suffix", async () => {
    const noteData = createNoteInput(
      { title: "My Note", content: "Content", tags: [] },
      "my-note",
    );

    await ctx.entityService.createEntity({ entity: noteData });
    await ctx.entityService.createEntity({
      entity: noteData,
      options: {
        deduplicateId: true,
      },
    });

    const third = await ctx.entityService.createEntity({
      entity: noteData,
      options: {
        deduplicateId: true,
      },
    });
    expect(third.entityId).toBe("my-note-3");

    const entities = await ctx.entityService.listEntities(
      {
        entityType: "note",
      },
      noteSchema,
    );
    expect(entities).toHaveLength(3);
  });

  test("deduplicateId with no collision should use original ID", async () => {
    const noteData = createNoteInput(
      { title: "Unique Note", content: "Content", tags: [] },
      "unique-note",
    );

    const result = await ctx.entityService.createEntity({
      entity: noteData,
      options: {
        deduplicateId: true,
      },
    });
    expect(result.entityId).toBe("unique-note");
  });

  test("deduplicateId respects composite key (id + entityType)", async () => {
    const articleSchema = baseEntitySchema.extend({
      entityType: z.literal("article"),
      title: z.string(),
    });

    type Article = z.infer<typeof articleSchema>;

    class ArticleTestAdapter extends BaseEntityAdapter<Article> {
      constructor() {
        super({
          entityType: "article",
          purpose: "Test article entity for unit tests.",
          schema: articleSchema,
          frontmatterSchema: z.object({ title: z.string() }),
        });
      }

      public override toMarkdown(entity: Article): string {
        return `---\ntitle: ${entity.title}\n---\n\n${entity.content}`;
      }

      public fromMarkdown(markdown: string): Partial<Article> {
        const titleMatch = markdown.match(/title:\s*(.+)/);
        const title = titleMatch?.[1] ?? "Untitled";
        return { title, content: markdown };
      }
    }

    const articleAdapter = new ArticleTestAdapter();

    ctx.entityRegistry.registerEntityType(
      "article",
      articleSchema,
      articleAdapter,
    );

    const noteData = createNoteInput(
      { title: "Note", content: "Note content", tags: [] },
      "shared-id",
    );
    await ctx.entityService.createEntity({ entity: noteData });

    const articleData: Omit<
      Article,
      "id" | "created" | "updated" | "contentHash"
    > & {
      id?: string;
    } = {
      id: "shared-id",
      entityType: "article" as const,
      title: "Article",
      content: "Article content",
      visibility: "public",
      metadata: {},
    };

    const result = await ctx.entityService.createEntity({
      entity: articleData,
    });
    expect(result.entityId).toBe("shared-id");
  });
});

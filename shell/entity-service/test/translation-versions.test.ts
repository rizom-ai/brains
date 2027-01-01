import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { z } from "@brains/utils/zod";
import { caughtError } from "@brains/test-utils";
import { createClient } from "@libsql/client";
import { MOCK_DIMENSIONS } from "./helpers/mock-services";
import { postAdapter, postSchema } from "./helpers/test-schemas";
import { BaseEntityAdapter } from "../src/adapters/base-entity-adapter";
import { EntityWriteConflictError } from "../src/entity-write-contracts";
import { withKeptHereConsent } from "../src/kept-here-consent";
import { baseEntitySchema, type BaseEntity } from "../src/types";
import {
  setupEntityService,
  type EntityServiceTestContext,
} from "./helpers/setup-entity-service";

/** A type whose title is translated: its entries have language versions. */
class PageAdapter extends BaseEntityAdapter<BaseEntity> {
  constructor() {
    super({
      entityType: "page",
      purpose: "A translatable page for unit tests.",
      schema: baseEntitySchema,
      frontmatterSchema: z.object({
        title: z.string().meta({ translatable: true }).optional(),
      }),
    });
  }
  public override toMarkdown(entity: BaseEntity): string {
    return entity.content;
  }
  public fromMarkdown(): Partial<BaseEntity> {
    return {};
  }
}

/** The language versions, as the platform stores them. */
class TranslationAdapter extends BaseEntityAdapter<BaseEntity> {
  constructor() {
    super({
      entityType: "translation",
      purpose: "Language versions for unit tests.",
      schema: baseEntitySchema,
      frontmatterSchema: z.looseObject({}),
    });
  }
  public override toMarkdown(entity: BaseEntity): string {
    return entity.content;
  }
  public fromMarkdown(): Partial<BaseEntity> {
    return {};
  }
}

describe("an entry's language versions", () => {
  let ctx: EntityServiceTestContext;
  let onDelete: (() => Promise<void>) | undefined;
  let renamed: unknown[];

  beforeEach(async () => {
    onDelete = undefined;
    renamed = [];
    ctx = await setupEntityService(
      [
        { name: "page", schema: baseEntitySchema, adapter: new PageAdapter() },
        {
          name: "translation",
          schema: baseEntitySchema,
          adapter: new TranslationAdapter(),
        },
      ],
      {
        messageBus: {
          send: async ({ type, payload }) => {
            if (type === "entity:renamed") renamed.push(payload);
          },
        },
        mutationAdmission: {
          async assertMutationAdmission({
            operation,
            entityType,
          }): Promise<void> {
            // The page's hash was checked and its contents were enumerated.
            if (operation === "delete" && entityType === "post")
              await onDelete?.();
          },
        },
      },
    );
  });

  afterEach(async () => {
    await ctx.cleanup();
  });

  const create = (
    entityType: string,
    id: string,
    visibility: "public" | "restricted" = "public",
  ): Promise<unknown> =>
    ctx.entityService.createEntity({
      entity: {
        id,
        entityType,
        content: `---\ntitle: ${id}\n---\n`,
        metadata: {},
        visibility,
      },
    });
  const read = (entityType: string, id: string): Promise<BaseEntity | null> =>
    ctx.entityService.getEntity({
      entityType,
      id,
      visibilityScope: "restricted",
    });

  test("follow a change in the brains their entry was written from", async () => {
    await create("page", "home");
    await create("translation", "page:home:zh-TW");
    await ctx.entityService.createEntity({
      entity: {
        id: "page:home:nl",
        entityType: "translation",
        content: "---\ntitle: Thuis\n---\n",
        metadata: {},
        visibility: "public",
        fromBrains: ["own.example"],
      },
    });
    const write = async (fromBrains: string[]): Promise<void> => {
      const page = await read("page", "home");
      if (!page) throw new Error("Missing page");
      await ctx.entityService.updateEntity({
        entity: { ...page, fromBrains },
        options: withKeptHereConsent(page, fromBrains, {
          statesFromBrains: true,
        }),
      });
    };
    const versions = (): Promise<Array<string[] | undefined>> =>
      Promise.all(
        ["page:home:zh-TW", "page:home:nl"].map(
          async (id) => (await read("translation", id))?.fromBrains,
        ),
      );

    await write(["third.example"]);
    expect(await versions()).toEqual([
      ["third.example"],
      ["own.example", "third.example"],
    ]);
    await write([]);
    expect(await versions()).toEqual([undefined, ["own.example"]]);
  });

  test.each(["home", "🎉 home"])(
    "are deleted with their entry, and only its own: %s",
    async (id) => {
      await create("page", id);
      await create("page", `${id}:cover`);
      await create("translation", `page:${id}:zh-TW`);
      await create("translation", `page:${id}:cover:zh-TW`);
      expect(
        await ctx.entityService.deleteEntity({ entityType: "page", id }),
      ).toBe(true);
      expect(await read("translation", `page:${id}:zh-TW`)).toBeNull();
      expect(
        await read("translation", `page:${id}:cover:zh-TW`),
      ).not.toBeNull();
    },
  );

  const rename = (id: string, newId: string): Promise<unknown> =>
    ctx.entityService.renameEntity({ entityType: "page", id, newId });

  test("move with their entry to its new name, and only its own", async () => {
    await create("page", "home");
    await create("translation", "page:home:zh-TW");
    await create("translation", "page:home:cover:zh-TW");
    const version = await read("translation", "page:home:zh-TW");
    await ctx.entityService.acknowledgeEntityExports({
      intents: await ctx.entityService.listPendingEntityExports(),
    });

    await rename("home", "start");

    expect(await read("translation", "page:home:zh-TW")).toBeNull();
    expect(await read("translation", "page:start:zh-TW")).toMatchObject({
      content: version?.content,
      contentHash: version?.contentHash,
      created: version?.created,
    });
    expect(await read("translation", "page:home:cover:zh-TW")).not.toBeNull();
    // Their files move too, and what is kept by their id hears of it.
    expect(
      (await ctx.entityService.listPendingEntityExports())
        .map(({ entityId, operation }) => `${operation} ${entityId}`)
        .sort(),
    ).toEqual([
      "delete home",
      "delete page:home:zh-TW",
      "upsert page:start:zh-TW",
      "upsert start",
    ]);
    expect(renamed).toMatchObject([
      { entityType: "page", previousId: "home", entityId: "start" },
      {
        entityType: "translation",
        previousId: "page:home:zh-TW",
        entityId: "page:start:zh-TW",
      },
    ]);
  });

  test("stay with their entry when one is already under the new name", async () => {
    await create("page", "home");
    await create("translation", "page:home:fr");
    await create("translation", "page:start:fr");

    expect(await rename("home", "start").catch(caughtError)).toBeInstanceOf(
      EntityWriteConflictError,
    );

    expect(await read("page", "home")).not.toBeNull();
    expect(await read("page", "start")).toBeNull();
    expect((await read("translation", "page:home:fr"))?.content).toContain(
      "page:home:fr",
    );
    expect((await read("translation", "page:start:fr"))?.content).toContain(
      "page:start:fr",
    );
    expect(renamed).toEqual([]);
  });

  test("left under a new name are held to the entry that takes it", async () => {
    await create("page", "home", "restricted");
    await create("translation", "page:start:de");

    await rename("home", "start");

    expect((await read("translation", "page:start:de"))?.visibility).toBe(
      "restricted",
    );
  });

  async function pageWithDependents(): Promise<BaseEntity> {
    ctx.entityRegistry.registerEntityType("post", postSchema, postAdapter, {
      containedIn: "page",
    });
    await create("page", "home");
    await create("post", "home:post");
    await create("translation", "page:home:fr");
    const page = await read("page", "home");
    if (!page) throw new Error("No page");
    await ctx.entityService.storeEmbedding({
      entityId: page.id,
      entityType: page.entityType,
      contentHash: page.contentHash,
      embedding: new Float32Array(MOCK_DIMENSIONS).fill(0.1),
    });
    return page;
  }

  async function embeddingCount(): Promise<number> {
    const index = createClient({ url: ctx.embeddingDbConfig.url });
    try {
      const result = await index.execute(
        "SELECT count(*) AS n FROM embeddings",
      );
      return Number(result.rows[0]?.["n"]);
    } finally {
      index.close();
    }
  }

  test("a concurrent edit after admission keeps the entry, its contents, translations and embedding", async () => {
    const page = await pageWithDependents();
    onDelete = async (): Promise<void> => {
      await ctx.entityService.updateEntity({
        entity: { ...page, content: "Edited during deletion" },
      });
    };
    const deleted = await ctx.entityService.deleteEntity({
      entityType: "page",
      id: page.id,
      options: { expectedContentHash: page.contentHash },
    });
    expect(deleted).toBe(false);
    expect((await read("page", "home"))?.content).toContain(
      "Edited during deletion",
    );
    expect(await read("post", "home:post")).not.toBeNull();
    expect(await read("translation", "page:home:fr")).not.toBeNull();
    expect(await embeddingCount()).toBe(1);
  });

  test("a post added after planning cannot be left without its page", async () => {
    const page = await pageWithDependents();
    onDelete = async (): Promise<void> => {
      await create("post", "home:late");
    };
    const deleted = await ctx.entityService.deleteEntity({
      entityType: "page",
      id: page.id,
      options: { expectedContentHash: page.contentHash },
    });
    expect(deleted).toBe(false);
    expect(await read("page", "home")).not.toBeNull();
    expect(await read("post", "home:post")).not.toBeNull();
    expect(await read("post", "home:late")).not.toBeNull();
  });

  test("a failed journal write rolls back the entire deletion, including the separate embedding index", async () => {
    const page = await pageWithDependents();
    const db = createClient({ url: ctx.dbConfig.url });
    const remove = (): Promise<boolean> =>
      ctx.entityService.deleteEntity({
        entityType: "page",
        id: page.id,
        options: { expectedContentHash: page.contentHash },
      });
    try {
      await db.execute(`CREATE TRIGGER refuse_delete BEFORE INSERT ON projection_dirty_inputs
        WHEN NEW.operation = 'delete' AND NEW.source_type = 'page'
        BEGIN SELECT RAISE(ABORT, 'journal refused'); END`);
      expect(await remove().catch(caughtError)).toBeInstanceOf(Error);
      expect(await read("page", "home")).not.toBeNull();
      expect(await read("post", "home:post")).not.toBeNull();
      expect(await read("translation", "page:home:fr")).not.toBeNull();
      expect(await embeddingCount()).toBe(1);
      await db.execute("DROP TRIGGER refuse_delete");
      expect(await remove()).toBe(true);
      expect(await read("page", "home")).toBeNull();
      expect(await read("post", "home:post")).toBeNull();
      expect(await read("translation", "page:home:fr")).toBeNull();
      expect(await embeddingCount()).toBe(0);
    } finally {
      db.close();
    }
  });

  test("follow their entry's visibility when it changes", async () => {
    await create("page", "about");
    await create("translation", "page:about:fr");
    const page = await read("page", "about");
    if (!page) throw new Error("No page");
    await ctx.entityService.updateEntity({
      entity: { ...page, visibility: "restricted" },
    });
    expect((await read("translation", "page:about:fr"))?.visibility).toBe(
      "restricted",
    );
  });
});

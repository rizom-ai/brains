import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { z } from "@brains/utils/zod";
import { BaseEntityAdapter } from "../src/adapters/base-entity-adapter";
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

  beforeEach(async () => {
    ctx = await setupEntityService([
      { name: "page", schema: baseEntitySchema, adapter: new PageAdapter() },
      {
        name: "translation",
        schema: baseEntitySchema,
        adapter: new TranslationAdapter(),
      },
    ]);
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

  test("are deleted with their entry, and only its own", async () => {
    await create("page", "home");
    await create("page", "home:cover");
    await create("translation", "page:home:zh-TW");
    await create("translation", "page:home:cover:zh-TW");
    expect(
      await ctx.entityService.deleteEntity({ entityType: "page", id: "home" }),
    ).toBe(true);
    expect(await read("translation", "page:home:zh-TW")).toBeNull();
    expect(await read("translation", "page:home:cover:zh-TW")).not.toBeNull();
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

import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { createClient } from "@libsql/client";
import { z } from "@brains/utils/zod";
import { MOCK_DIMENSIONS } from "./helpers/mock-services";
import { storeCurrentEmbedding } from "./helpers/store-current-embedding";
import { BaseEntityAdapter } from "../src/adapters/base-entity-adapter";
import { withKeptHereConsent } from "../src/kept-here-consent";
import { readAsPeerBrain } from "../src/reader-conditions";
import {
  baseEntitySchema,
  type BaseEntity,
  type ContentVisibility,
  type EntityTypeConfig,
} from "../src/types";
import {
  setupEntityService,
  type EntityServiceTestContext,
} from "./helpers/setup-entity-service";

class TestAdapter extends BaseEntityAdapter<BaseEntity> {
  constructor(entityType: string) {
    super({
      entityType,
      purpose: `A ${entityType} for unit tests.`,
      schema: baseEntitySchema,
      frontmatterSchema:
        entityType === "page"
          ? z.looseObject({
              title: z.string().meta({ translatable: true }).optional(),
            })
          : z.looseObject({}),
    });
  }
  public override toMarkdown(entity: BaseEntity): string {
    return entity.content;
  }
  public fromMarkdown(): Partial<BaseEntity> {
    return {};
  }
}

const registration = (
  name: string,
  config?: EntityTypeConfig,
): Parameters<typeof setupEntityService>[0][number] => ({
  name,
  schema: baseEntitySchema,
  adapter: new TestAdapter(name),
  ...(config && { config }),
});

const MADE_FROM_HOME = { sourceEntityType: "page", sourceEntityId: "home" };

describe("a file made from or attached to an entry", () => {
  let ctx: EntityServiceTestContext;

  beforeEach(async () => {
    ctx = await setupEntityService([
      registration("page"),
      registration("translation"),
      registration("image", { binaryStorage: "asset" }),
      registration("document", { binaryStorage: "asset" }),
    ]);
  });

  afterEach(async () => {
    await ctx.cleanup();
  });

  const create = async (
    entityType: string,
    id: string,
    fields: Partial<BaseEntity> = {},
  ): Promise<void> => {
    await ctx.entityService.createEntity({
      entity: {
        id,
        entityType,
        content: `---\ntitle: ${id}\n---\nAbout tea`,
        metadata: {},
        visibility: "public",
        ...fields,
      },
    });
  };

  /** An entry with this header and text, as a file or an editor brings it. */
  const page = (
    id: string,
    visibility: ContentVisibility,
    { header = "", body = "About tea" } = {},
  ): Promise<void> =>
    create("page", id, {
      visibility,
      content: `---\ntitle: ${id}\n${header}---\n${body}`,
    });

  const file = async (
    entityType: "image" | "document",
    id: string,
    metadata: Record<string, unknown> = {},
    visibility: ContentVisibility = "public",
  ): Promise<void> => {
    const stagedAsset = await ctx.entityService.stageAsset(Buffer.from(id));
    await ctx.entityService.createEntity({
      entity: {
        id,
        entityType,
        content: stagedAsset.ref,
        metadata: { title: id, ...metadata },
        visibility,
      },
      stagedAsset,
    });
  };

  const stored = async (
    entityType: string,
    id: string,
  ): Promise<BaseEntity> => {
    const entity = await ctx.entityService.getEntityRaw({
      entityType,
      id,
      visibilityScope: "restricted",
    });
    if (!entity) throw new Error(`No ${entityType} ${id}`);
    return entity;
  };

  const move = async (
    visibility: ContentVisibility,
    id = "home",
  ): Promise<void> => {
    await ctx.entityService.updateEntity({
      entity: { ...(await stored("page", id)), visibility },
    });
  };

  const write = async (id: string, content: string): Promise<void> => {
    await ctx.entityService.updateEntity({
      entity: { ...(await stored("page", id)), content },
      options: { contentForm: "document" },
    });
  };

  const readable = async (
    entityType: string,
    id: string,
    visibilityScope: ContentVisibility = "public",
  ): Promise<boolean> =>
    (await ctx.entityService.getEntity({
      entityType,
      id,
      visibilityScope,
    })) !== null;

  /** Each read of the service that gives an image at this scope. */
  const readsGiving = async (
    visibilityScope: ContentVisibility,
  ): Promise<string[]> => {
    const service = ctx.entityService;
    const address = { entityType: "image", id: "scan" };
    const filter = { visibilityScope };
    const gives: Record<string, boolean> = {
      get: (await service.getEntity({ ...address, visibilityScope })) !== null,
      getRaw:
        (await service.getEntityRaw({ ...address, visibilityScope })) !== null,
      list:
        (
          await service.listEntities({
            entityType: "image",
            options: { filter },
          })
        ).length > 0,
      count:
        (await service.countEntities({
          entityType: "image",
          options: { filter },
        })) > 0,
      counts: (await service.getEntityCounts(visibilityScope)).some(
        ({ entityType }) => entityType === "image",
      ),
      hierarchy:
        (
          await service.queryEntityHierarchy({
            entityType: "image",
            visibilityScope,
          })
        ).totalEntities > 0,
      readableEntries:
        (await service.readableEntries({ entries: [address], visibilityScope }))
          .length > 0,
      search: (
        await service.search({
          query: "scan",
          options: { visibilityScope, types: ["image"] },
        })
      ).some(({ entity }) => entity.entityType === "image"),
      nearest: (
        await service.nearestToEntity({
          origin: { entityType: "page", entityId: "open" },
          types: ["image"],
          visibilityScope,
        })
      ).some(({ entityType }) => entityType === "image"),
    };
    return Object.entries(gives).flatMap(([read, given]) =>
      given ? [read] : [],
    );
  };

  it("is given by no read to who may not read the entry", async () => {
    await page("open", "public");
    await file("image", "scan");
    await page("home", "public", { header: "coverImageId: scan\n" });
    const index = async (entityType: string, entityId: string): Promise<void> =>
      storeCurrentEmbedding(ctx.entityService, {
        entityType,
        entityId,
        embedding: new Float32Array(MOCK_DIMENSIONS).fill(0.1),
      });
    await index("page", "open");
    await index("image", "scan");

    const every = await readsGiving("public");
    expect(every).toEqual([
      "get",
      "getRaw",
      "list",
      "count",
      "counts",
      "hierarchy",
      "readableEntries",
      "search",
      "nearest",
    ]);

    await move("restricted");
    expect(await readsGiving("public")).toEqual([]);
    expect(await readsGiving("shared")).toEqual([]);
    expect(await readsGiving("restricted")).toEqual(every);

    await move("shared");
    expect(await readsGiving("public")).toEqual([]);
    expect(await readsGiving("shared")).toEqual(every);

    await move("public");
    expect(await readsGiving("public")).toEqual(every);
  });

  it.each(["image", "document"] as const)(
    "follows the entry a %s says it was made from, named by it or not",
    async (entityType) => {
      await page("home", "public");
      await file(entityType, "made", MADE_FROM_HOME);
      expect(await readable(entityType, "made")).toBe(true);

      await move("restricted");
      expect(await readable(entityType, "made", "shared")).toBe(false);

      await move("public");
      expect(await readable(entityType, "made")).toBe(true);
    },
  );

  it("is no more public than the entry when it is made", async () => {
    await page("home", "restricted");
    await file("document", "made", MADE_FROM_HOME);
    expect(await readable("document", "made", "shared")).toBe(false);
    expect(await readable("document", "made", "restricted")).toBe(true);
  });

  it.each([
    ["in its text", { body: "![A scan](entity://image/scan)" }],
    [
      "in its text, with a title",
      { body: '![A scan](entity://image/scan "Signed")' },
    ],
    ["as a link", { body: "[The scan](entity://image/scan)" }],
    ["as its cover", { header: "coverImageId: scan\n" }],
    ["as its social image", { header: "ogImageId: scan\n" }],
    ["in a section", { header: "sections:\n  - hero:\n      imageId: scan\n" }],
  ])("is hidden by a private entry that names it %s", async (_how, text) => {
    await file("image", "scan");
    expect(await readable("image", "scan", "shared")).toBe(true);
    await page("home", "restricted", text);
    expect(await readable("image", "scan", "shared")).toBe(false);
    await move("public");
    expect(await readable("image", "scan")).toBe(true);
  });

  it.each([
    ["documents", "documents:\n  - id: offer\n"],
    ["documentIds", "documentIds:\n  - offer\n"],
  ])(
    "is hidden by a private entry that lists it in %s",
    async (_as, header) => {
      await file("document", "offer");
      await page("home", "restricted", { header });
      expect(await readable("document", "offer", "shared")).toBe(false);
    },
  );

  it("is found by an id written as an address", async () => {
    await file("image", "a scan");
    await page("home", "restricted", {
      body: "![A scan](entity://image/a%20scan)",
    });
    expect(await readable("image", "a scan", "shared")).toBe(false);
  });

  it("follows the widest audience among the entries it serves", async () => {
    await file("image", "scan", MADE_FROM_HOME);
    await page("home", "public", { header: "coverImageId: scan\n" });
    await page("other", "public", { body: "![A scan](entity://image/scan)" });

    await move("restricted");
    expect(await readable("image", "scan")).toBe(true);

    await move("shared", "other");
    expect(await readable("image", "scan")).toBe(false);
    expect(await readable("image", "scan", "shared")).toBe(true);

    await move("restricted", "other");
    expect(await readable("image", "scan", "shared")).toBe(false);
  });

  it("is as readable as it is stored once no entry names it", async () => {
    await file("image", "scan");
    await page("home", "restricted", { header: "coverImageId: scan\n" });
    expect(await readable("image", "scan")).toBe(false);
    await write("home", "---\ntitle: home\n---\nAbout tea");
    expect(await readable("image", "scan")).toBe(true);
  });

  it("does not hide an entry a private one links to", async () => {
    await page("open", "public");
    await page("home", "restricted", { body: "[Open](entity://page/open)" });
    expect(await readable("page", "open")).toBe(true);
  });

  it("stays out of reach when the entry it was made from is deleted", async () => {
    await page("home", "restricted");
    await file("document", "made", MADE_FROM_HOME);
    await ctx.entityService.deleteEntity({ entityType: "page", id: "home" });
    expect(await readable("document", "made", "shared")).toBe(false);
  });

  it("keeps following an entry that gets another id", async () => {
    await page("home", "public");
    await file("document", "made", MADE_FROM_HOME);
    await ctx.entityService.renameEntity({
      entityType: "page",
      id: "home",
      newId: "house",
    });
    expect((await stored("document", "made")).metadata).toMatchObject({
      sourceEntityId: "house",
    });
    expect(await readable("document", "made")).toBe(true);
    await move("restricted", "house");
    expect(await readable("document", "made", "shared")).toBe(false);
  });

  it("is not for the public when its entry names another brain", async () => {
    await page("home", "public", { header: "coverImageId: scan\n" });
    await file("image", "scan");
    const home = await stored("page", "home");
    await ctx.entityService.updateEntity({
      entity: { ...home, fromBrains: ["third.example"] },
      options: withKeptHereConsent(home, ["third.example"], {
        statesFromBrains: true,
      }),
    });
    expect(await readable("image", "scan")).toBe(false);
    expect(await readable("image", "scan", "shared")).toBe(true);
    expect(
      await readAsPeerBrain(() => readable("image", "scan", "shared")),
    ).toBe(false);
  });

  it("is read by a group through the note that is kept for it", async () => {
    await file("image", "scan");
    await page("home", "restricted", { header: "coverImageId: scan\n" });
    const note = await stored("page", "home");
    const target = await ctx.entityService.sharingTarget(note, true);
    if (!target) throw new Error("The note cannot be shared");
    const read = (keptTargets: (typeof target)[]): Promise<BaseEntity | null> =>
      ctx.entityService.getEntity({
        entityType: "image",
        id: "scan",
        visibilityScope: "shared",
        keptTargets,
      });
    expect(await read([])).toBeNull();
    expect(await read([target])).toMatchObject({ id: "scan" });
  });

  describe("stored no wider than the entry it was put into", () => {
    it.each([
      ["restricted", "shared"],
      ["restricted", "public"],
      ["shared", "public"],
    ] as const)("opens with it, from %s to %s", async (from, to) => {
      await file("image", "scan", {}, from);
      await page("home", from, { header: "coverImageId: scan\n" });
      await move(to);
      expect((await stored("image", "scan")).visibility).toBe(to);
      expect(await readable("image", "scan", to)).toBe(true);
    });

    it("is not opened by an entry whose own readers could not read it", async () => {
      await file("image", "scan", {}, "restricted");
      await page("home", "shared", { header: "coverImageId: scan\n" });
      await move("public");
      expect((await stored("image", "scan")).visibility).toBe("restricted");
    });

    it("gets the groups its entry is given", async () => {
      await file("image", "scan", {}, "restricted");
      await page("home", "restricted", { header: "coverImageId: scan\n" });
      await ctx.entityService.updateEntity({
        entity: { ...(await stored("page", "home")), groups: ["Board"] },
      });
      expect((await stored("image", "scan")).groups).toEqual(["Board"]);
    });
  });

  it("follows an entry that a projection rule writes and removes", async () => {
    await file("image", "scan");
    const store = ctx.entityService.getProjectionStore();
    const byRule = async (
      waveId: string,
      intent: Parameters<
        typeof store.applyRuleResult
      >[0]["writeIntents"][number],
    ): Promise<void> => {
      await store.markDirty({
        sourceType: "document",
        sourceId: waveId,
        revision: waveId,
        operation: "upsert",
        markedAt: 1,
      });
      await store.claimPendingWave({
        waveId,
        graphFingerprint: "graph",
        startedAt: 1,
      });
      await store.putWaveRules(waveId, [
        { ruleId: "pages", targetType: "page", level: 0 },
      ]);
      await store.queueWaveRule(waveId, "pages", "job");
      await store.applyRuleResult({
        waveId,
        ruleId: "pages",
        ruleVersion: "1",
        inputFingerprint: waveId,
        writeIntents: [intent],
        completedAt: 2,
      });
      await store.completeWave(waveId, 2);
    };
    await byRule("written", {
      operation: "upsert",
      entity: {
        id: "home",
        entityType: "page",
        content: "![A scan](entity://image/scan)",
        metadata: {},
        visibility: "restricted",
      },
    });
    expect(await readable("image", "scan")).toBe(false);
    await byRule("removed", {
      operation: "delete",
      entityType: "page",
      id: "home",
    });
    expect(await readable("page", "home", "restricted")).toBe(false);
    expect(await readable("image", "scan")).toBe(true);
  });

  it("is found in a brain that stored both before this was kept", async () => {
    await file("image", "scan");
    await file("document", "made", MADE_FROM_HOME);
    await page("home", "restricted", { header: "coverImageId: scan\n" });
    const client = createClient({ url: ctx.dbConfig.url });
    await client.execute("DELETE FROM entity_attachments");
    client.close();
    expect(await readable("image", "scan")).toBe(true);

    await ctx.entityService.indexAttachments();
    expect(await readable("image", "scan")).toBe(false);
    expect(await readable("document", "made")).toBe(false);
  });

  it("as a language version, is not opened by a write that missed its entry", async () => {
    await page("home", "restricted");
    await create("translation", "page:home:fr");
    const client = createClient({ url: ctx.dbConfig.url });
    await client.execute(
      "UPDATE entities SET visibility = 'public' WHERE entityType = 'translation'",
    );
    client.close();
    expect(await readable("translation", "page:home:fr")).toBe(false);
    // A version of what the code holds, and no entry does, is as it is stored.
    await create("translation", "page:built-in:fr");
    expect(await readable("translation", "page:built-in:fr")).toBe(true);
  });
});

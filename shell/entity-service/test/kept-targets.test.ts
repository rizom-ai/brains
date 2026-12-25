import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { randomUUID } from "node:crypto";
import type { EntitySharingTarget } from "@brains/contracts";
import { createSilentLogger } from "@brains/test-utils";
import { eq } from "drizzle-orm";
import { admitKept } from "../src/kept-targets";
import { entities } from "../src/schema/entities";
import { createTestEntity } from "../src/test/index";
import type { ContentVisibility } from "../src/types";
import { MOCK_DIMENSIONS, mockEmbeddingService } from "./helpers/mock-services";
import {
  setupEntityService,
  type EntityServiceTestContext,
} from "./helpers/setup-entity-service";
import {
  imageAdapter,
  imageSchema,
  minimalTestAdapter,
  minimalTestSchema,
  postAdapter,
  postSchema,
} from "./helpers/test-schemas";

type SeededType = "test" | "post";
const TYPES: SeededType[] = ["test", "post"];
const LEVELS = ["public", "shared"] as const;
/** What each role scope reads with no targets, per type. */
const BY_ROLE = { public: ["public"], shared: ["public", "shared"] };
const KEPT = "room:kept";

/**
 * A read may also admit restricted records kept for its reader's groups. Each
 * type holds the same ids: one record at each wider level, and four
 * restricted ones. Only the one whose target names its current key is
 * admitted.
 */
describe("reads that admit kept records", () => {
  let ctx: EntityServiceTestContext;
  /** Per type: kept, stale, never kept and since-widened. */
  let targets: EntitySharingTarget[];

  const vectorAlong = (axis: number): number[] =>
    Array.from({ length: MOCK_DIMENSIONS }, (_, index) =>
      index === axis ? 1 : 0.01,
    );

  async function add(
    entityType: SeededType | "image",
    id: string,
    visibility: ContentVisibility,
    content = `---\nclients: ["${id}"]\n---\n\nMinutes of ${id}`,
    metadata: Record<string, unknown> = {},
  ): Promise<void> {
    await ctx.entityService.createEntity({
      entity: createTestEntity(entityType, {
        id,
        visibility,
        content,
        metadata,
      }),
    });
  }

  async function setVisibility(
    entityType: string,
    id: string,
    visibility: ContentVisibility,
  ): Promise<void> {
    const entity = await ctx.entityService.getEntityRaw({
      entityType,
      id,
      visibilityScope: "restricted",
    });
    if (!entity) throw new Error(`Missing ${id}`);
    await ctx.entityService.updateEntity({ entity: { ...entity, visibility } });
  }

  async function keep(
    entityType: string,
    id: string,
  ): Promise<EntitySharingTarget> {
    const record = await ctx.entityService.getEntityRaw({
      entityType,
      id,
      visibilityScope: "restricted",
    });
    const target =
      record && (await ctx.entityService.sharingTarget(record, true));
    if (!target) throw new Error(`No target for ${id}`);
    return target;
  }

  async function seed(embeddingsEnabled: boolean): Promise<void> {
    ctx = await setupEntityService(
      [
        {
          name: "test",
          schema: minimalTestSchema,
          adapter: minimalTestAdapter,
        },
        { name: "post", schema: postSchema, adapter: postAdapter },
        { name: "image", schema: imageSchema, adapter: imageAdapter },
      ],
      { embeddingsEnabled },
    );
    ctx.entityRegistry.registerGrouping({
      key: "clients",
      label: "Clients",
      field: "clients",
      types: TYPES,
    });
    await ctx.entityService.initialize();
    targets = [];
    for (const entityType of TYPES) {
      await add(entityType, "public", "public");
      await add(entityType, "shared", "shared");
      await add(entityType, KEPT, "restricted");
      await add(entityType, "room:unkept", "restricted");
      await add(entityType, "room:stale", "restricted");
      targets.push(await keep(entityType, KEPT));
      targets.push(await keep(entityType, "room:stale"));
      // Narrowing a record resets its key, so the target above names no one.
      await setVisibility(entityType, "room:stale", "shared");
      await setVisibility(entityType, "room:stale", "restricted");
      // Nobody prepared a key here: the row's is NULL.
      targets.push({
        entityType,
        entityId: "room:unkept",
        sharingKey: randomUUID(),
      });
    }
  }

  async function storeEmbeddings(): Promise<void> {
    for (const entityType of TYPES)
      for (const entity of await ctx.entityService.listEntities({
        entityType,
        options: { filter: { visibilityScope: "restricted" } },
      }))
        await ctx.entityService.storeEmbedding({
          entityId: entity.id,
          entityType,
          embedding: Float32Array.from(vectorAlong(0)),
          contentHash: entity.contentHash,
        });
  }

  const target = (
    entityType: string,
    entityId: string,
  ): EntitySharingTarget => {
    const found = targets.find(
      (one) => one.entityType === entityType && one.entityId === entityId,
    );
    if (!found) throw new Error("Missing target");
    return found;
  };

  /** The ids of a type's rows a list and a count both admit. */
  async function listed(
    entityType: string,
    visibilityScope: ContentVisibility | undefined,
    keptTargets?: readonly EntitySharingTarget[],
    extra: { contentContains?: string; publishedOnly?: boolean } = {},
  ): Promise<string[]> {
    const { publishedOnly, ...filter } = extra;
    const options = {
      ...(publishedOnly && { publishedOnly }),
      filter: {
        ...filter,
        visibilityScope,
        ...(keptTargets && { keptTargets }),
      },
    };
    const rows = await ctx.entityService.listEntities({ entityType, options });
    expect(await ctx.entityService.countEntities({ entityType, options })).toBe(
      rows.length,
    );
    return rows.map(({ id }) => id).sort();
  }

  const names = (
    rows: readonly { entityType: string; id: string }[],
  ): string[] => rows.map((row) => `${row.entityType}/${row.id}`).sort();
  /** Every type's rows a scope admits, with or without its kept record. */
  const admitted = (scope: (typeof LEVELS)[number], kept: boolean): string[] =>
    TYPES.flatMap((type) =>
      [...BY_ROLE[scope], ...(kept ? [KEPT] : [])].map((id) => `${type}/${id}`),
    ).sort();

  afterEach(async () => {
    ctx.entityService.close();
    await ctx.cleanup();
  });

  describe("without embeddings", () => {
    beforeEach(() => seed(false));

    test.each([...LEVELS])("get at %s", async (visibilityScope) => {
      const read = async (
        id: string,
        keptTargets?: EntitySharingTarget[],
      ): Promise<string | undefined> => {
        const request = {
          entityType: "test",
          id,
          visibilityScope,
          ...(keptTargets && { keptTargets }),
        };
        const raw = await ctx.entityService.getEntityRaw(request);
        const resolved = await ctx.entityService.getEntity(request);
        expect(resolved?.id).toBe(raw?.id);
        return raw?.id;
      };
      expect(await read(KEPT, targets)).toBe(KEPT);
      expect(await read("room:unkept", targets)).toBeUndefined();
      expect(await read("room:stale", targets)).toBeUndefined();
      expect(await read("public", targets)).toBe("public");
      expect(await read(KEPT)).toBeUndefined();
      expect(await read(KEPT, [])).toBeUndefined();
      // The other type's record at the same id is another record.
      expect(await read(KEPT, [target("post", KEPT)])).toBeUndefined();
    });

    test("a write snapshot ignores the allowance", async () => {
      const request = {
        entityType: "test",
        id: KEPT,
        visibilityScope: "shared" as const,
        keptTargets: targets,
      };
      expect(await ctx.entityService.getEntityRaw(request)).not.toBeNull();
      expect(
        await ctx.entityService.getEntityWriteSnapshot(request),
      ).toBeNull();
    });

    test.each([...LEVELS])("list and count at %s", async (scope) => {
      for (const type of TYPES) {
        expect(await listed(type, scope, targets)).toEqual(
          [...BY_ROLE[scope], KEPT].sort(),
        );
        expect(await listed(type, scope)).toEqual(BY_ROLE[scope]);
        expect(await listed(type, scope, [])).toEqual(BY_ROLE[scope]);
      }
    });

    test("an omitted scope stays public, and restricted reads all as before", async () => {
      expect(await listed("test", undefined, targets)).toEqual([
        "public",
        KEPT,
      ]);
      expect(await listed("test", "restricted", targets)).toEqual(
        await listed("test", "restricted"),
      );
    });

    test("matches a target's id and key together, never one from each of two", async () => {
      const second = "room:second";
      await add("test", second, "restricted");
      const one = target("test", KEPT);
      const two = await keep("test", second);
      expect(await listed("test", "public", [one, two])).toEqual([
        "public",
        KEPT,
        second,
      ]);
      expect(
        await listed("test", "public", [
          { ...one, sharingKey: two.sharingKey },
          { ...two, sharingKey: one.sharingKey },
        ]),
      ).toEqual(["public"]);
    });

    test("a target for a record since widened adds nothing", async () => {
      await setVisibility("test", KEPT, "shared");
      // Widening kept the key: only the record's level refuses the target.
      expect(await keep("test", KEPT)).toEqual(target("test", KEPT));
      expect(await listed("test", "public", targets)).toEqual(["public"]);
      expect(await listed("test", "shared", targets)).toEqual([
        "public",
        KEPT,
        "shared",
      ]);
    });

    // Whether a draft is published is about who reads it by role. A group
    // works on its drafts, whatever level its members have.
    test("a kept draft is admitted where only published records are, and no other draft", async () => {
      const draft = { status: "draft" };
      await add("post", "room:draft", "restricted", "Draft minutes", draft);
      await add("post", "public-draft", "public", "Draft minutes", draft);
      await add("post", "room:other", "restricted", "Draft minutes", draft);
      const kept = [...targets, await keep("post", "room:draft")];
      const published = { publishedOnly: true };
      expect(await listed("post", "public", kept, published)).toEqual([
        "public",
        "room:draft",
        KEPT,
      ]);
      for (const none of [undefined, []])
        expect(await listed("post", "public", none, published)).toEqual([
          "public",
        ]);
      const found = async (
        keptTargets?: EntitySharingTarget[],
      ): Promise<string[]> =>
        names(
          (
            await ctx.entityService.search({
              query: "Draft",
              options: {
                visibilityScope: "public",
                publishedOnly: true,
                ...(keptTargets && { keptTargets }),
              },
            })
          ).map(({ entity }) => entity),
        );
      expect(await found(kept)).toEqual(["post/room:draft"]);
      expect(await found()).toEqual([]);
      const read = async (
        id: string,
        keptTargets?: EntitySharingTarget[],
      ): Promise<string | undefined> =>
        (
          await ctx.entityService.getEntityRaw({
            entityType: "post",
            id,
            visibilityScope: "public",
            publishedOnly: true,
            ...(keptTargets && { keptTargets }),
          })
        )?.id;
      expect(await read("room:draft", kept)).toBe("room:draft");
      expect(await read("room:draft")).toBeUndefined();
      expect(await read("public-draft", kept)).toBeUndefined();
      expect(await read("room:other", kept)).toBeUndefined();
    });

    test("every other filter still applies to a kept record", async () => {
      await add("post", "room:draft", "restricted", "Draft minutes");
      const kept = [...targets, await keep("post", "room:draft")];
      expect(await listed("post", "public", kept)).toContain("room:draft");
      expect(
        await listed("post", "public", kept, { contentContains: "draft min" }),
      ).toEqual(["room:draft"]);
    });

    test("matches an id holding a NUL whole", async () => {
      const id = "room:nul\0suffix";
      await add("test", id, "restricted", "Minutes");
      const kept = await keep("test", id);
      const count = (one: EntitySharingTarget): Promise<number> =>
        ctx.entityService.countEntities({
          entityType: "test",
          options: { filter: { keptTargets: [one] } },
        });
      expect(await count(kept)).toBe(2);
      expect(await count({ ...kept, entityId: "room:nul" })).toBe(1);
    });

    test.each([...LEVELS])("hierarchy at %s", async (visibilityScope) => {
      const page = async (
        prefix: [string] | null,
        keptTargets?: EntitySharingTarget[],
      ): Promise<unknown> => {
        const result = await ctx.entityService.queryEntityHierarchy({
          entityType: "test",
          prefix,
          visibilityScope,
          ...(keptTargets && { keptTargets }),
        });
        return {
          folders: result.folders.map(({ name, descendantCount }) => [
            name,
            descendantCount,
          ]),
          ids: result.entities.map(({ entity }) => entity.id),
          total: result.totalEntities,
        };
      };
      const direct = {
        ids: BY_ROLE[visibilityScope],
        total: BY_ROLE[visibilityScope].length,
      };
      const nothing = { folders: [], ids: [], total: 0 };
      expect(await page(null, targets)).toEqual({
        ...direct,
        folders: [["room", 1]],
      });
      expect(await page(["room"], targets)).toEqual({
        folders: [],
        ids: [KEPT],
        total: 1,
      });
      for (const none of [undefined, []]) {
        expect(await page(null, none)).toEqual({ ...direct, folders: [] });
        expect(await page(["room"], none)).toEqual(nothing);
      }
    });

    test.each([...LEVELS])("counts by type at %s", async (scope) => {
      const counts = async (
        keptTargets?: EntitySharingTarget[],
      ): Promise<Record<string, number>> =>
        Object.fromEntries(
          (await ctx.entityService.getEntityCounts(scope, keptTargets)).map(
            ({ entityType, count }) => [entityType, count],
          ),
        );
      const role = BY_ROLE[scope].length;
      expect(await counts(targets)).toEqual({ test: role + 1, post: role + 1 });
      expect(await counts([target("post", KEPT)])).toEqual({
        test: role,
        post: role + 1,
      });
      expect(await counts()).toEqual({ test: role, post: role });
      expect(await counts([])).toEqual({ test: role, post: role });
    });

    test.each([...LEVELS])("groupings at %s", async (visibilityScope) => {
      // Each record's only value is its own id, so the catalog names the rows.
      const read = async (
        entityTypes: string[],
        keptTargets?: EntitySharingTarget[],
      ): Promise<unknown> => {
        const query = {
          grouping: "clients",
          entityTypes,
          visibilityScope,
          ...(keptTargets && { keptTargets }),
        };
        const catalog = await ctx.entityService.queryGroupingCatalog(query);
        const members = await Promise.all(
          [KEPT, "room:unkept", "room:stale"].map((value) =>
            ctx.entityService.queryGroupingMembers({ ...query, value }),
          ),
        );
        const usage = await ctx.entityService.queryGroupingUsage({
          ...query,
          values: [KEPT, "room:unkept", "room:stale"],
        });
        return {
          catalog: catalog.values.map(({ value, count }) => [value, count]),
          members: names(members.flatMap((page) => page.entities)),
          totals: members.map((page) => page.total),
          entries: usage.entries,
          usage: usage.values.map(({ count }) => count),
        };
      };
      const role = BY_ROLE[visibilityScope];
      expect(await read(TYPES, targets)).toEqual({
        catalog: [...role, KEPT].sort().map((value) => [value, 2]),
        members: [`post/${KEPT}`, `test/${KEPT}`],
        totals: [2, 0, 0],
        entries: 2 * role.length + 2,
        usage: [2, 0, 0],
      });
      expect(await read(["test"], targets)).toMatchObject({
        members: [`test/${KEPT}`],
        entries: role.length + 1,
      });
      for (const none of [undefined, []])
        expect(await read(TYPES, none)).toEqual({
          catalog: role.map((value) => [value, 2]),
          members: [],
          totals: [0, 0, 0],
          entries: 2 * role.length,
          usage: [0, 0, 0],
        });
    });

    test.each([...LEVELS])("lexical search at %s", async (visibilityScope) => {
      const search = async (options: {
        keptTargets?: EntitySharingTarget[];
        types?: string[];
        excludeTypes?: string[];
      }): Promise<string[]> =>
        names(
          (
            await ctx.entityService.search({
              query: "Minutes",
              options: { visibilityScope, ...options },
            })
          ).map(({ entity }) => entity),
        );
      expect(await search({ keptTargets: targets })).toEqual(
        admitted(visibilityScope, true),
      );
      expect(await search({})).toEqual(admitted(visibilityScope, false));
      expect(await search({ keptTargets: [] })).toEqual(
        admitted(visibilityScope, false),
      );
      const posts = admitted(visibilityScope, true).filter((name) =>
        name.startsWith("post/"),
      );
      expect(await search({ keptTargets: targets, types: ["post"] })).toEqual(
        posts,
      );
      expect(
        await search({ keptTargets: targets, excludeTypes: ["test"] }),
      ).toEqual(posts);
    });

    test("does not follow a kept record's references with the allowance", async () => {
      const picture = "data:image/png;base64,iVBORw0KGgo=";
      await add("image", "sketch", "restricted", picture);
      await add(
        "test",
        "room:illustrated",
        "restricted",
        "![Sketch](entity://image/sketch)",
      );
      const keptTargets = [
        await keep("test", "room:illustrated"),
        await keep("image", "sketch"),
      ];
      const read = async (
        visibilityScope: ContentVisibility,
      ): Promise<string | undefined> =>
        (
          await ctx.entityService.getEntity({
            entityType: "test",
            id: "room:illustrated",
            visibilityScope,
            keptTargets,
          })
        )?.content;
      // The picture itself is admitted when it is what was asked for.
      expect(
        await ctx.entityService.getEntityRaw({
          entityType: "image",
          id: "sketch",
          visibilityScope: "shared",
          keptTargets,
        }),
      ).not.toBeNull();
      expect(await read("shared")).toContain(
        "![Sketch](entity://image/sketch)",
      );
      // By role the reference does resolve, so the line above can fail.
      expect(await read("restricted")).toContain(picture);
    });

    test("takes 3,000 targets on every path", async () => {
      const many = [
        ...Array.from({ length: 2_998 }, (_, index) => ({
          entityType: TYPES[index % 2] ?? "test",
          entityId: `absent-${index}`,
          sharingKey: randomUUID(),
        })),
        target("test", KEPT),
        target("post", KEPT),
      ];
      expect(many).toHaveLength(3_000);
      const service = ctx.entityService;
      expect(await listed("test", "public", many)).toEqual(["public", KEPT]);
      expect(
        await service.getEntityRaw({
          entityType: "test",
          id: KEPT,
          keptTargets: many,
        }),
      ).not.toBeNull();
      const page = await service.queryEntityHierarchy({
        entityType: "test",
        includeDescendants: true,
        keptTargets: many,
      });
      expect(page.totalEntities).toBe(2);
      expect(
        (await service.getEntityCounts("public", many)).map(
          ({ count }) => count,
        ),
      ).toEqual([2, 2]);
      const grouping = await service.queryGroupingUsage({
        grouping: "clients",
        entityTypes: TYPES,
        keptTargets: many,
      });
      expect(grouping.entries).toBe(4);
      const found = await service.search({
        query: "Minutes",
        options: { keptTargets: many },
      });
      expect(names(found.map(({ entity }) => entity))).toEqual(
        admitted("public", true),
      );
    });

    test("refuses a malformed target where the request is parsed", async () => {
      const keptTargets = [
        { entityType: "test", entityId: KEPT, sharingKey: "not-a-key" },
      ];
      const service = ctx.entityService;
      const attempts = [
        (): Promise<unknown> =>
          service.listEntities({
            entityType: "test",
            options: { filter: { keptTargets } },
          }),
        (): Promise<unknown> =>
          service.countEntities({
            entityType: "test",
            options: { filter: { keptTargets } },
          }),
        (): Promise<unknown> =>
          service.queryEntityHierarchy({ entityType: "test", keptTargets }),
        (): Promise<unknown> =>
          service.queryGroupingCatalog({
            grouping: "clients",
            entityTypes: TYPES,
            keptTargets,
          }),
        (): Promise<unknown> =>
          service.search({ query: "Minutes", options: { keptTargets } }),
      ];
      for (const attempt of attempts)
        expect(await attempt().catch((error: unknown) => error)).toBeInstanceOf(
          Error,
        );
    });
  });

  describe("with embeddings", () => {
    beforeEach(async () => {
      await seed(true);
      await storeEmbeddings();
    });

    test.each([...LEVELS])("vector search at %s", async (visibilityScope) => {
      const search = async (
        keptTargets?: EntitySharingTarget[],
      ): Promise<string[]> =>
        names(
          (
            await ctx.entityService.search({
              query: "anything",
              options: {
                visibilityScope,
                vector: {
                  ...mockEmbeddingService.identity,
                  values: vectorAlong(0),
                },
                ...(keptTargets && { keptTargets }),
              },
            })
          ).map(({ entity }) => entity),
        );
      expect(await search(targets)).toEqual(admitted(visibilityScope, true));
      expect(await search()).toEqual(admitted(visibilityScope, false));
      expect(await search([])).toEqual(admitted(visibilityScope, false));
    });

    test.each([...LEVELS])("nearest at %s", async (visibilityScope) => {
      const nearest = async (
        entityId: string,
        keptTargets?: EntitySharingTarget[],
      ): Promise<string[]> =>
        names(
          (
            await ctx.entityService.nearestToEntity({
              origin: { entityType: "test", entityId },
              types: ["post"],
              visibilityScope,
              ...(keptTargets && { keptTargets }),
            })
          ).map((row) => ({ entityType: row.entityType, id: row.entityId })),
        );
      const role = BY_ROLE[visibilityScope].map((id) => `post/${id}`);
      const withKept = [...role, `post/${KEPT}`].sort();
      expect(await nearest("public", targets)).toEqual(withKept);
      expect(await nearest("public")).toEqual(role);
      expect(await nearest("public", [])).toEqual(role);
      // The origin is admitted like any other row.
      expect(await nearest(KEPT, targets)).toEqual(withKept);
      expect(await nearest(KEPT)).toEqual([]);
      expect(await nearest("room:unkept", targets)).toEqual([]);
      expect(await nearest("room:stale", targets)).toEqual([]);
    });

    test("a kept draft is found where only published records are", async () => {
      const draft = { status: "draft" };
      await add("post", "room:draft", "restricted", "Draft", draft);
      await add("post", "public-draft", "public", "Draft", draft);
      await storeEmbeddings();
      const read = { publishedOnly: true, visibilityScope: "public" } as const;
      const found = async (
        keptTargets: EntitySharingTarget[],
      ): Promise<string[][]> => [
        names(
          (
            await ctx.entityService.search({
              query: "anything",
              options: { ...read, keptTargets, types: ["post"] },
            })
          ).map(({ entity }) => entity),
        ),
        names(
          (
            await ctx.entityService.nearestToEntity({
              origin: { entityType: "test", entityId: "public" },
              types: ["post"],
              ...read,
              keptTargets,
            })
          ).map((row) => ({ entityType: row.entityType, id: row.entityId })),
        ),
      ];
      const kept = ["post/public", "post/room:draft"];
      expect(await found([await keep("post", "room:draft")])).toEqual([
        kept,
        kept,
      ]);
      expect(await found([])).toEqual([["post/public"], ["post/public"]]);
    });

    test.each([...LEVELS])("semantic space at %s", async (visibilityScope) => {
      const points = async (
        keptTargets?: EntitySharingTarget[],
      ): Promise<string[]> =>
        names(
          (
            await ctx.entityService.projectSemanticSpace({
              visibilityScope,
              ...(keptTargets && { keptTargets }),
            })
          ).points.map((row) => ({
            entityType: row.entityType,
            id: row.entityId,
          })),
        );
      expect(await points(targets)).toEqual(admitted(visibilityScope, true));
      expect(await points()).toEqual(admitted(visibilityScope, false));
      expect(await points([])).toEqual(admitted(visibilityScope, false));
    });
  });
});

describe("the kept-record condition", () => {
  const visible = eq(entities.visibility, "public");
  const other = {
    entityType: "note",
    entityId: "minutes",
    sharingKey: randomUUID(),
  };

  test("is the role condition itself when no target concerns the query", () => {
    expect(admitKept(visible, undefined)).toBe(visible);
    expect(admitKept(visible, [])).toBe(visible);
    expect(admitKept(visible, [other], ["post"])).toBe(visible);
    expect(admitKept(visible, [other], ["note"])).not.toBe(visible);
    expect(admitKept(visible, [other])).not.toBe(visible);
  });
});

test("a list never logs the keys it was given", async () => {
  const logger = createSilentLogger();
  spyOn(logger, "child").mockReturnValue(logger);
  const debug = spyOn(logger, "debug");
  const ctx = await setupEntityService(
    [{ name: "test", schema: minimalTestSchema, adapter: minimalTestAdapter }],
    { embeddingsEnabled: false, logger },
  );
  try {
    const sharingKey = randomUUID();
    await ctx.entityService.listEntities({
      entityType: "test",
      options: {
        filter: {
          keptTargets: [{ entityType: "test", entityId: "x", sharingKey }],
        },
      },
    });
    const logged = JSON.stringify(debug.mock.calls);
    expect(logged).toContain("Listing entities of type test");
    expect(logged).not.toContain(sharingKey);
  } finally {
    ctx.entityService.close();
    await ctx.cleanup();
  }
});

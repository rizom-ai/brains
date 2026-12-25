import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { SHARED_COPY_ENTITY_TYPE } from "@brains/contracts";
import { readAsPeerBrain } from "../src/reader-conditions";
import {
  hasReadSharedCopy,
  trackSharedCopyReads,
} from "../src/shared-copy-reads";
import { createTestEntity, createTestEntityAdapter } from "../src/test/index";
import { baseEntitySchema, type EntityService } from "../src/types";
import { MOCK_DIMENSIONS } from "./helpers/mock-services";
import {
  setupEntityService,
  type EntityServiceTestContext,
} from "./helpers/setup-entity-service";

const TYPES = ["note", SHARED_COPY_ENTITY_TYPE];

/** The types each read of the service gives something of, at one scope. */
async function typesRead(
  service: EntityService,
  visibilityScope: "shared" | "restricted",
): Promise<Record<string, string[]>> {
  const filter = { visibilityScope };
  const per = async (
    read: (entityType: string) => Promise<boolean>,
  ): Promise<string[]> => {
    const read_ = await Promise.all(TYPES.map(read));
    return TYPES.filter((_, index) => read_[index]);
  };
  const of = (rows: { entityType: string }[]): string[] =>
    [...new Set(rows.map(({ entityType }) => entityType))].sort();
  return {
    get: await per(
      async (entityType) =>
        (await service.getEntity({
          entityType,
          id: "tea",
          visibilityScope,
        })) !== null,
    ),
    getRaw: await per(
      async (entityType) =>
        (await service.getEntityRaw({
          entityType,
          id: "tea",
          visibilityScope,
        })) !== null,
    ),
    list: await per(
      async (entityType) =>
        (await service.listEntities({ entityType, options: { filter } }))
          .length > 0,
    ),
    count: await per(
      async (entityType) =>
        (await service.countEntities({ entityType, options: { filter } })) > 0,
    ),
    hierarchy: await per(
      async (entityType) =>
        (await service.queryEntityHierarchy({ entityType, visibilityScope }))
          .totalEntities > 0,
    ),
    counts: of(await service.getEntityCounts(visibilityScope)),
    search: of(
      (
        await service.search({ query: "tea", options: { visibilityScope } })
      ).map(({ entity }) => entity),
    ),
    typedSearch: of(
      (
        await service.search({
          query: "tea",
          options: { visibilityScope, types: [SHARED_COPY_ENTITY_TYPE] },
        })
      ).map(({ entity }) => entity),
    ),
    distances: of(await service.searchWithDistances({ query: "tea" })),
    nearest: of(
      await service.nearestToEntity({
        origin: { entityType: "note", entityId: "tea" },
        types: TYPES,
        visibilityScope,
      }),
    ),
  };
}

describe("a read made for another brain", () => {
  let ctx: EntityServiceTestContext;

  beforeEach(async () => {
    ctx = await setupEntityService(
      TYPES.map((name) => ({
        name,
        schema: baseEntitySchema,
        adapter: createTestEntityAdapter(name),
      })),
    );
    for (const entityType of TYPES)
      for (const id of ["tea", "more-tea"]) {
        const entity = createTestEntity(entityType, {
          id,
          content: "About tea",
          visibility: "shared",
        });
        await ctx.entityService.createEntity({ entity });
        await ctx.entityService.storeEmbedding({
          entityId: id,
          entityType,
          embedding: new Float32Array(MOCK_DIMENSIONS).fill(0.1),
          contentHash: entity.contentHash,
        });
      }
  });

  afterEach(async () => {
    await ctx.cleanup();
  });

  it.each(["shared", "restricted"] as const)(
    "gives no copy of a third brain's entity, by any read at %s scope",
    async (scope) => {
      const own = await typesRead(ctx.entityService, scope);
      const peer = await readAsPeerBrain(() =>
        typesRead(ctx.entityService, scope),
      );

      const both = [...TYPES].sort();
      const { typedSearch: ownTyped, ...ownReads } = own;
      const { typedSearch: peerTyped, ...peerReads } = peer;
      expect(ownTyped).toEqual([SHARED_COPY_ENTITY_TYPE]);
      expect(peerTyped).toEqual([]);
      for (const [read, types] of Object.entries(ownReads))
        expect([...types].sort(), read).toEqual(both);
      for (const [read, types] of Object.entries(peerReads))
        expect(types, read).toEqual(["note"]);
    },
  );

  it("ends with what ran for the peer", async () => {
    await readAsPeerBrain(async () => undefined);

    expect(
      await ctx.entityService.countEntities({
        entityType: SHARED_COPY_ENTITY_TYPE,
        options: { filter: { visibilityScope: "shared" } },
      }),
    ).toBe(2);
  });

  it("is told apart from a read of this brain's own, whatever read it was", async () => {
    const service = ctx.entityService;
    const visibilityScope = "shared" as const;
    const readsCopy = (read: () => Promise<unknown>): Promise<boolean> =>
      trackSharedCopyReads(async () => {
        await read();
        return hasReadSharedCopy();
      });
    const reads = (entityType: string): (() => Promise<unknown>)[] => [
      (): Promise<unknown> =>
        service.getEntity({ entityType, id: "tea", visibilityScope }),
      (): Promise<unknown> =>
        service.getEntityRaw({ entityType, id: "tea", visibilityScope }),
      (): Promise<unknown> =>
        service.listEntities({
          entityType,
          options: { filter: { visibilityScope } },
        }),
      (): Promise<unknown> =>
        service.queryEntityHierarchy({ entityType, visibilityScope }),
      (): Promise<unknown> =>
        service.search({
          query: "tea",
          options: { visibilityScope, types: [entityType] },
        }),
    ];

    expect(
      await Promise.all(reads(SHARED_COPY_ENTITY_TYPE).map(readsCopy)),
    ).toEqual([true, true, true, true, true]);
    expect(await Promise.all(reads("note").map(readsCopy))).toEqual([
      false,
      false,
      false,
      false,
      false,
    ]);
    expect(hasReadSharedCopy()).toBe(false);
  });
});

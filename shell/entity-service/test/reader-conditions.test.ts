import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { SHARED_COPY_ENTITY_TYPE } from "@brains/contracts";
import { withKeptHereConsent } from "../src/kept-here-consent";
import { readAsPeerBrain } from "../src/reader-conditions";
import {
  notePeerContent,
  outsidePeerContent,
  peerContentRead,
  trackPeerContent,
} from "@brains/operation-context";
import { createTestEntity, createTestEntityAdapter } from "../src/test/index";
import {
  baseEntitySchema,
  type BaseEntity,
  type EntityService,
  type EntityWriteSnapshot,
} from "../src/types";
import { MOCK_DIMENSIONS } from "./helpers/mock-services";
import {
  setupEntityService,
  type EntityServiceTestContext,
} from "./helpers/setup-entity-service";

const TYPES = ["note", SHARED_COPY_ENTITY_TYPE];
const COPIED_FROM = "third.example";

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
      [...TYPES, "remark"].map((name) => ({
        name,
        schema: baseEntitySchema,
        adapter: createTestEntityAdapter(name),
        ...(name === "remark" && {
          config: { quotesEntry: { typeField: "onType", idField: "onId" } },
        }),
      })),
    );
    for (const entityType of TYPES)
      for (const id of ["tea", "more-tea"]) {
        const entity = createTestEntity(entityType, {
          id,
          content: "About tea",
          visibility: "shared",
          metadata: { address: `@${COPIED_FROM}/note/${id}` },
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
    const brainsRead = (read: () => Promise<unknown>): Promise<string[]> =>
      trackPeerContent(async () => {
        await read();
        return peerContentRead();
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
      await Promise.all(reads(SHARED_COPY_ENTITY_TYPE).map(brainsRead)),
    ).toEqual(Array(5).fill([COPIED_FROM]));
    expect(await Promise.all(reads("note").map(brainsRead))).toEqual(
      Array(5).fill([]),
    );
    expect(peerContentRead()).toEqual([]);
  });

  describe("an entry written from what another brain shared", () => {
    const note = (id: string): ReturnType<EntityService["getEntity"]> =>
      ctx.entityService.getEntity({
        entityType: "note",
        id,
        visibilityScope: "restricted",
      });
    const write = (id: string, content = "Written"): Promise<unknown> =>
      ctx.entityService.createEntity({
        entity: createTestEntity("note", { id, content, visibility: "public" }),
      });

    it("names its brains, whatever writes it, and says so in its document", async () => {
      await trackPeerContent(async () => {
        notePeerContent(["b.example", "a.example"]);
        await write("made");
        const existing = await note("tea");
        if (existing)
          await ctx.entityService.updateEntity({
            entity: { ...existing, content: "Changed" },
          });
        await outsidePeerContent(() => write("beside"));
      });

      expect((await note("made"))?.fromBrains).toEqual([
        "a.example",
        "b.example",
      ]);
      expect((await note("made"))?.content).toContain("fromBrains:");
      expect((await note("tea"))?.fromBrains).toEqual([
        "a.example",
        "b.example",
      ]);
      expect((await note("beside"))?.fromBrains).toBeUndefined();
    });

    it("keeps them through any write but one that states them", async () => {
      await trackPeerContent(() => write("made"), [COPIED_FROM]);
      const made = await note("made");
      if (!made) throw new Error("Nothing written");
      const { fromBrains: _dropped, ...without } = made;

      await ctx.entityService.updateEntity({
        entity: { ...without, content: "Rewritten" },
      });
      await ctx.entityService.updateEntity({
        entity: { ...made, content: "Rewritten again", fromBrains: [] },
      });
      expect((await note("made"))?.fromBrains).toEqual([COPIED_FROM]);

      await ctx.entityService.updateEntity({
        entity: { ...made, content: "Its owner's", fromBrains: [] },
        options: { statesFromBrains: true },
      });
      expect((await note("made"))?.fromBrains).toBeUndefined();
      expect((await note("made"))?.content).not.toContain("fromBrains");
    });

    it("leaves out a write that says it carries nothing that was read", async () => {
      const before = await note("tea");
      if (!before) throw new Error("Missing note");
      await trackPeerContent(
        () =>
          ctx.entityService.updateEntity({
            entity: {
              ...before,
              metadata: { ...before.metadata, status: "done" },
            },
            options: { carriesNoReadContent: true },
          }),
        [COPIED_FROM],
      );
      const flagged = await note("tea");
      if (!flagged) throw new Error("Missing note");
      expect(flagged.metadata).toMatchObject({ status: "done" });
      expect(flagged.fromBrains).toBeUndefined();

      // Saying so clears no brain an entry names already.
      await trackPeerContent(() => write("made"), [COPIED_FROM]);
      const made = await note("made");
      if (!made) throw new Error("Nothing written");
      const { fromBrains: _dropped, ...without } = made;
      await ctx.entityService.updateEntity({
        entity: without,
        options: { carriesNoReadContent: true },
      });
      expect((await note("made"))?.fromBrains).toEqual([COPIED_FROM]);
    });

    it("gives its brains to what quotes it, and takes back only its own", async () => {
      const remark = async (
        id: string,
        onId: string,
        fromBrains?: string[],
      ): Promise<void> => {
        await ctx.entityService.createEntity({
          entity: createTestEntity("remark", {
            id,
            visibility: "shared",
            metadata: { onType: "note", onId },
            ...(fromBrains && { fromBrains }),
          }),
        });
      };
      const brainsOf = async (id: string): Promise<string[]> => {
        const found = await ctx.entityService.getEntity({
          entityType: "remark",
          id,
          visibilityScope: "restricted",
        });
        if (!found) throw new Error(`No remark ${id}`);
        return found.fromBrains ?? [];
      };
      const state = async (fromBrains: string[]): Promise<void> => {
        const tea = await note("tea");
        if (!tea) throw new Error("Missing note");
        await ctx.entityService.updateEntity({
          entity: { ...tea, fromBrains },
          options: { statesFromBrains: true },
        });
      };

      await remark("before", "tea", ["own.example"]);
      await remark("elsewhere", "more-tea");
      await state([COPIED_FROM]);
      await remark("after", "tea");
      expect(await brainsOf("before")).toEqual(["own.example", COPIED_FROM]);
      expect(await brainsOf("after")).toEqual([COPIED_FROM]);
      expect(await brainsOf("elsewhere")).toEqual([]);

      await state([]);
      expect(await brainsOf("before")).toEqual(["own.example"]);
      expect(await brainsOf("after")).toEqual([]);
    });

    it("leaves what quotes it the brains its own text came from", async () => {
      const state = async (fromBrains: string[]): Promise<void> => {
        const tea = await note("tea");
        if (!tea) throw new Error("Missing note");
        await ctx.entityService.updateEntity({
          entity: { ...tea, fromBrains },
          options: { statesFromBrains: true },
        });
      };
      const remark = async (): Promise<BaseEntity> => {
        const found = await ctx.entityService.getEntity({
          entityType: "remark",
          id: "remark",
          visibilityScope: "restricted",
        });
        if (!found) throw new Error("No remark");
        return found;
      };
      await state([COPIED_FROM]);
      // Its own text is that brain's too, not the entry's alone.
      await ctx.entityService.createEntity({
        entity: createTestEntity("remark", {
          id: "remark",
          visibility: "shared",
          metadata: { onType: "note", onId: "tea" },
          fromBrains: [COPIED_FROM],
        }),
      });
      await state([]);
      expect((await remark()).fromBrains).toEqual([COPIED_FROM]);

      // Nor does an entry's brain become its own by being handed back.
      await state(["fourth.example"]);
      await ctx.entityService.updateEntity({
        entity: { ...(await remark()), content: "Changed" },
      });
      expect((await remark()).fromBrains).toEqual([
        "fourth.example",
        COPIED_FROM,
      ]);
      // One answered from that brain's words is.
      await trackPeerContent(
        async () =>
          ctx.entityService.updateEntity({
            entity: { ...(await remark()), content: "Changed" },
          }),
        ["fourth.example"],
      );
      await state([]);
      expect((await remark()).fromBrains).toEqual([
        "fourth.example",
        COPIED_FROM,
      ]);
    });

    it("never marks a copy, which is that brain's own entry", async () => {
      await trackPeerContent(
        () =>
          ctx.entityService.createEntity({
            entity: createTestEntity(SHARED_COPY_ENTITY_TYPE, {
              id: "taken",
              visibility: "shared",
            }),
          }),
        [COPIED_FROM],
      );
      const taken = await ctx.entityService.getEntity({
        entityType: SHARED_COPY_ENTITY_TYPE,
        id: "taken",
        visibilityScope: "restricted",
      });
      if (!taken) throw new Error("No copy kept");
      expect(taken.fromBrains).toBeUndefined();
    });

    it("is given to its own people, and to no peer and no public read", async () => {
      await trackPeerContent(() => write("made", "Harborside"), [COPIED_FROM]);
      const made = await note("made");
      await ctx.entityService.storeEmbedding({
        entityId: "made",
        entityType: "note",
        embedding: new Float32Array(MOCK_DIMENSIONS).fill(0.1),
        contentHash: made?.contentHash ?? "",
      });
      const reads = async (
        visibilityScope: "public" | "shared" | "restricted",
      ): Promise<boolean[]> => {
        const filter = { visibilityScope };
        const service = ctx.entityService;
        const listed = await service.listEntities({
          entityType: "note",
          options: { filter },
        });
        const found = await service.search({
          query: "Harborside",
          options: { visibilityScope },
        });
        return [
          (await service.getEntity({
            entityType: "note",
            id: "made",
            visibilityScope,
          })) !== null,
          listed.some(({ id }) => id === "made"),
          found.some(({ entity }) => entity.id === "made"),
        ];
      };

      expect(await reads("shared")).toEqual([true, true, true]);
      expect(await reads("restricted")).toEqual([true, true, true]);
      expect(await reads("public")).toEqual([false, false, false]);
      expect(await readAsPeerBrain(() => reads("shared"))).toEqual([
        false,
        false,
        false,
      ]);
    });

    it("is found by a write that replaces it, at its own visibility", async () => {
      await trackPeerContent(() => write("made"), [COPIED_FROM]);
      const found = await ctx.entityService.getEntityWriteSnapshot({
        entityType: "note",
        id: "made",
        visibilityScope: "public",
      });
      expect(found?.entity.fromBrains).toEqual([COPIED_FROM]);
    });

    it("passes them on to the entry it is folded into", async () => {
      await trackPeerContent(() => write("made"), [COPIED_FROM]);
      await write("own");
      const snapshot = async (id: string): Promise<EntityWriteSnapshot> => {
        const found = await ctx.entityService.getEntityWriteSnapshot({
          entityType: "note",
          id,
        });
        if (!found) throw new Error(`No ${id}`);
        return found;
      };
      const [made, own] = [await snapshot("made"), await snapshot("own")];

      await ctx.entityService.foldEntity({
        source: {
          entityType: "note",
          id: "made",
          expectedRevision: made.revision,
        },
        targetRevision: own.revision,
        entity: { ...own.entity, content: "Both" },
        options: withKeptHereConsent(
          { entityType: "note", id: "own" },
          [COPIED_FROM],
          {},
        ),
      });
      expect((await note("own"))?.fromBrains).toEqual([COPIED_FROM]);
    });

    it("passes them on to what is written from it", async () => {
      await trackPeerContent(() => write("made"), [COPIED_FROM]);
      await trackPeerContent(async () => {
        await note("made");
        await write("second");
      });
      expect((await note("second"))?.fromBrains).toEqual([COPIED_FROM]);
    });
  });
});

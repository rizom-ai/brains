import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { createClient, type Client } from "@libsql/client";
import { createSilentLogger } from "@brains/test-utils";
import { EntityService } from "../src/entityService";
import { EntityWriteConflictError } from "../src/entity-write-contracts";
import type { EntityWriteSnapshot } from "../src/types";
import { minimalTestAdapter, minimalTestSchema } from "./helpers/test-schemas";
import {
  setupEntityService,
  type EntityServiceTestContext,
} from "./helpers/setup-entity-service";
import { mockEmbeddingService } from "./helpers/mock-services";

const input = {
  id: "chapter",
  entityType: "test",
  content: "Original",
  metadata: { clientId: "a" },
};
const createCondition = { expectedRevision: null };

describe("atomic conditional entity writes (real SQLite)", () => {
  let ctx: EntityServiceTestContext;
  let client: Client;
  beforeEach(async () => {
    ctx = await setupEntityService([
      { name: "test", schema: minimalTestSchema, adapter: minimalTestAdapter },
    ]);
    await ctx.entityService.initialize();
    client = createClient({ url: ctx.dbConfig.url });
  });
  afterEach(async () => {
    client.close();
    ctx.entityService.close();
    await ctx.cleanup();
  });

  async function snapshot(): Promise<EntityWriteSnapshot> {
    const result = await ctx.entityService.getEntityWriteSnapshot({
      entityType: "test",
      id: "chapter",
      visibilityScope: "restricted",
    });
    if (!result) throw new Error("Missing test entity");
    return result;
  }

  test("creates once and rejects any later create-if-absent", async () => {
    await ctx.entityService.createEntity({
      entity: input,
      options: { conditionalWrite: createCondition },
    });
    const first = await snapshot();
    await expect(
      ctx.entityService.createEntity({
        entity: input,
        options: { conditionalWrite: createCondition },
      }),
    ).rejects.toBeInstanceOf(EntityWriteConflictError);
    expect((await snapshot()).revision).toBe(first.revision);
  });

  test("a review can pin the destination even across an identical recreate", async () => {
    const service = ctx.entityService;
    await service.createEntity({
      entity: { ...input, created: "2026-01-01T00:00:00Z" },
    });
    const target = await snapshot();
    await service.deleteEntity({ entityType: input.entityType, id: input.id });
    await service.createEntity({
      entity: { ...input, created: "2026-01-02T00:00:00Z" },
    });
    const recreated = await snapshot();
    expect(recreated.revision).toBe(target.revision);
    await expect(
      service.updateEntity({
        entity: { ...target.entity, content: "Changed attachment" },
        options: {
          conditionalWrite: {
            expectedRevision: target.revision,
            expectedCreated: Date.parse(target.entity.created),
          },
        },
      }),
    ).rejects.toBeInstanceOf(EntityWriteConflictError);
    expect(await snapshot()).toEqual(recreated);
  });

  test.each(["edit", "delete", "recreate"] as const)(
    "rejects the update if a reviewed reference changes (%s)",
    async (change) => {
      const service = ctx.entityService;
      await service.createEntity({ entity: input });
      const target = await snapshot();
      const file = {
        ...input,
        id: "attachment",
        created: "2026-01-01T00:00:00Z",
      };
      await service.createEntity({ entity: file });
      const reference = await service.getEntityWriteSnapshot({
        entityType: file.entityType,
        id: file.id,
      });
      if (!reference) throw new Error("Missing attachment");
      if (change === "edit") {
        await service.updateEntity({
          entity: { ...reference.entity, metadata: { clientId: "updated" } },
        });
      } else {
        await service.deleteEntity({
          entityType: file.entityType,
          id: file.id,
        });
        if (change === "recreate")
          await service.createEntity({
            entity: { ...file, created: "2026-01-02T00:00:00Z" },
          });
      }
      await expect(
        service.updateEntity({
          entity: { ...target.entity, content: "Changed attachment" },
          options: {
            conditionalWrite: {
              expectedRevision: target.revision,
              references: [
                {
                  entityType: file.entityType,
                  id: file.id,
                  revision: reference.revision,
                  created: Date.parse(reference.entity.created),
                },
              ],
            },
          },
        }),
      ).rejects.toBeInstanceOf(EntityWriteConflictError);
      expect(await snapshot()).toEqual(target);
    },
  );

  test("conditional upsert never turns a raced create into an update", async () => {
    await ctx.entityService.createEntity({ entity: input });
    const observed = await snapshot();
    await expect(
      ctx.entityService.upsertEntity({
        entity: { ...observed.entity, content: "Must not overwrite" },
        options: { conditionalWrite: createCondition },
      }),
    ).rejects.toBeInstanceOf(EntityWriteConflictError);
    expect(await snapshot()).toEqual(observed);
  });

  test.each(["edit", "metadata", "delete"] as const)(
    "conditional upsert preserves an intervening %s rather than refreshing its precondition",
    async (change) => {
      await ctx.entityService.createEntity({ entity: input });
      const observed = await snapshot();
      if (change === "delete") {
        await ctx.entityService.deleteEntity({
          entityType: "test",
          id: "chapter",
        });
      } else {
        await ctx.entityService.updateEntity({
          entity: {
            ...observed.entity,
            ...(change === "edit"
              ? { content: "Newer edit" }
              : { metadata: { clientId: "newer" } }),
          },
        });
      }
      const latest = await ctx.entityService.getEntityWriteSnapshot({
        entityType: "test",
        id: "chapter",
        visibilityScope: "restricted",
      });
      await expect(
        ctx.entityService.upsertEntity({
          entity: { ...observed.entity, content: "Stale file" },
          options: {
            persistenceOrigin: "directory-sync",
            conditionalWrite: { expectedRevision: observed.revision },
          },
        }),
      ).rejects.toBeInstanceOf(EntityWriteConflictError);
      expect(
        await ctx.entityService.getEntityWriteSnapshot({
          entityType: "test",
          id: "chapter",
          visibilityScope: "restricted",
        }),
      ).toEqual(latest);
    },
  );

  test.each(["create", "replace"] as const)(
    "cancellation during %s validation leaves the entity unchanged",
    async (mode) => {
      if (mode === "replace")
        await ctx.entityService.createEntity({ entity: input });
      const before = mode === "replace" ? await snapshot() : null;
      const controller = new AbortController();
      const reason = new Error("cancelled validation");
      ctx.entityRegistry.registerPersistValidator("test", async () => {
        controller.abort(reason);
      });
      const options = {
        signal: controller.signal,
        conditionalWrite: { expectedRevision: before?.revision ?? null },
      };
      const mutation = before
        ? ctx.entityService.updateEntity({
            entity: { ...before.entity, content: "Must not write" },
            options,
          })
        : ctx.entityService.createEntity({ entity: input, options });
      await expect(mutation).rejects.toBe(reason);
      expect(
        await ctx.entityService.getEntityWriteSnapshot({
          entityType: "test",
          id: "chapter",
        }),
      ).toEqual(before);
    },
  );

  test("replaces exactly the observed revision and changes the token", async () => {
    await ctx.entityService.createEntity({ entity: input });
    const observed = await snapshot();
    await ctx.entityService.updateEntity({
      entity: { ...observed.entity, content: "Generated" },
      options: { conditionalWrite: { expectedRevision: observed.revision } },
    });
    const after = await snapshot();
    expect(after.entity.content).toBe("Generated\n");
    expect(after.revision).not.toBe(observed.revision);
  });

  test.each(["body", "metadata", "visibility", "delete"] as const)(
    "rejects intervening %s changes",
    async (change) => {
      await ctx.entityService.createEntity({ entity: input });
      const observed = await snapshot();
      if (change === "body") {
        await ctx.entityService.updateEntity({
          entity: { ...observed.entity, content: "Editor" },
        });
      } else if (change === "metadata") {
        await ctx.entityService.updateEntity({
          entity: { ...observed.entity, metadata: { clientId: "b" } },
        });
        expect((await snapshot()).entity.contentHash).toBe(
          observed.entity.contentHash,
        );
      } else if (change === "visibility") {
        await ctx.entityService.updateEntity({
          entity: { ...observed.entity, visibility: "restricted" },
        });
      } else {
        await ctx.entityService.deleteEntity({
          entityType: "test",
          id: "chapter",
        });
      }
      const before = await ctx.entityService.getEntityWriteSnapshot({
        entityType: "test",
        id: "chapter",
        visibilityScope: "restricted",
      });
      await expect(
        ctx.entityService.updateEntity({
          entity: { ...observed.entity, content: "Stale generation" },
          options: {
            conditionalWrite: { expectedRevision: observed.revision },
          },
        }),
      ).rejects.toBeInstanceOf(EntityWriteConflictError);
      expect(
        await ctx.entityService.getEntityWriteSnapshot({
          entityType: "test",
          id: "chapter",
          visibilityScope: "restricted",
        }),
      ).toEqual(before);
    },
  );

  test.each(["revert", "recreate"] as const)(
    "a %s to the observed state keeps its revision and admits the replacement",
    async (change) => {
      await ctx.entityService.createEntity({ entity: input });
      const observed = await snapshot();
      if (change === "revert") {
        await ctx.entityService.updateEntity({
          entity: { ...observed.entity, content: "Editor" },
        });
        await ctx.entityService.updateEntity({ entity: observed.entity });
      } else {
        await ctx.entityService.deleteEntity({
          entityType: "test",
          id: "chapter",
        });
        await ctx.entityService.createEntity({ entity: observed.entity });
      }
      // The revision is derived from content, metadata, and visibility, so an
      // identical state is the state that was authorized for replacement.
      expect((await snapshot()).revision).toBe(observed.revision);
      await ctx.entityService.updateEntity({
        entity: { ...observed.entity, content: "Generated" },
        options: {
          conditionalWrite: { expectedRevision: observed.revision },
        },
      });
      expect((await snapshot()).entity.content).toBe("Generated\n");
    },
  );

  test("identical conditional writes are idempotent: both commit and the revision stays", async () => {
    await ctx.entityService.createEntity({ entity: input });
    const observed = await snapshot();
    const results = await Promise.allSettled(
      [1, 2].map(() =>
        ctx.entityService.updateEntity({
          entity: observed.entity,
          options: {
            conditionalWrite: { expectedRevision: observed.revision },
          },
        }),
      ),
    );
    // Writing the observed state back leaves the derived revision unchanged,
    // so a second identical writer still matches its precondition. Distinct
    // content is the case that must lose; see the independent-connections test.
    expect(results.every((result) => result.status === "fulfilled")).toBe(true);
    expect((await snapshot()).revision).toBe(observed.revision);
  });

  test("independent connections cannot replace the same observed revision", async () => {
    await ctx.entityService.createEntity({ entity: input });
    const observed = await snapshot();
    const other = EntityService.createFresh({
      dbConfig: ctx.dbConfig,
      embeddingDbConfig: ctx.embeddingDbConfig,
      entityRegistry: ctx.entityRegistry,
      embeddingService: mockEmbeddingService,
      jobQueueService: ctx.jobQueueService,
      logger: createSilentLogger(),
    });
    try {
      await other.initialize();
      const results = await Promise.allSettled(
        [ctx.entityService, other].map((service, index) =>
          service.updateEntity({
            entity: { ...observed.entity, content: `writer-${index}` },
            options: {
              conditionalWrite: { expectedRevision: observed.revision },
            },
          }),
        ),
      );
      const winner = results.findIndex(
        (result) => result.status === "fulfilled",
      );
      const loser = results.findIndex((result) => result.status === "rejected");
      expect(winner).not.toBe(-1);
      expect(loser).not.toBe(-1);
      expect((await snapshot()).entity.content).toBe(`writer-${winner}\n`);
      // A connection may first lose with SQLITE_BUSY; retrying must conflict,
      // not adopt the winner's revision and overwrite it.
      await expect(
        ctx.entityService.updateEntity({
          entity: { ...observed.entity, content: "Retry must not overwrite" },
          options: {
            conditionalWrite: { expectedRevision: observed.revision },
          },
        }),
      ).rejects.toBeInstanceOf(EntityWriteConflictError);
    } finally {
      other.close();
    }
    // Two local libsql connections can wait out SQLite's 5s busy timeout.
  }, 15_000);

  test("concurrent create-if-absent attempts commit exactly one write", async () => {
    const results = await Promise.allSettled(
      [1, 2].map(() =>
        ctx.entityService.createEntity({
          entity: input,
          options: { conditionalWrite: createCondition },
        }),
      ),
    );
    expect(
      results.filter((result) => result.status === "fulfilled"),
    ).toHaveLength(1);
    const rejected = results.find((result) => result.status === "rejected");
    expect(rejected?.reason).toBeInstanceOf(EntityWriteConflictError);
    expect(
      await ctx.entityService.getProjectionStore().listPendingInputs(),
    ).toHaveLength(1);
    expect(ctx.jobQueueService.enqueue).toHaveBeenCalledTimes(1);
  });

  test.each(["create", "replace"] as const)(
    "rolls back %s, its revision, FTS and export on a late failure",
    async (mode) => {
      if (mode === "replace")
        await ctx.entityService.createEntity({ entity: input });
      const before = mode === "replace" ? await snapshot() : null;
      const exportsBefore = await ctx.entityService.listPendingEntityExports();
      const dirtyBefore = await ctx.entityService
        .getProjectionStore()
        .listPendingInputs();
      await client.execute(
        `CREATE TRIGGER reject_export_test BEFORE INSERT ON entity_export_intents BEGIN SELECT RAISE(ABORT, 'injected failure'); END`,
      );
      const conditionalWrite = { expectedRevision: before?.revision ?? null };
      const mutation = before
        ? ctx.entityService.updateEntity({
            entity: { ...before.entity, content: "Rollback" },
            options: { conditionalWrite },
          })
        : ctx.entityService.createEntity({
            entity: input,
            options: { conditionalWrite },
          });
      await mutation.then(
        () => {
          throw new Error("Expected injected transaction failure");
        },
        (error: unknown) => {
          expect(error).not.toBeInstanceOf(EntityWriteConflictError);
          expect(error).toMatchObject({
            cause: { message: expect.stringContaining("injected failure") },
          });
        },
      );
      expect(
        await ctx.entityService.getEntityWriteSnapshot({
          entityType: "test",
          id: "chapter",
        }),
      ).toEqual(before);
      expect(await ctx.entityService.listPendingEntityExports()).toEqual(
        exportsBefore,
      );
      expect(
        await ctx.entityService.getProjectionStore().listPendingInputs(),
      ).toEqual(dirtyBefore);
      const fts = await client.execute(
        "SELECT content FROM entity_fts WHERE entity_id = 'chapter'",
      );
      expect(fts.rows.map((row) => row["content"])).toEqual(
        before ? ["Original\n"] : [],
      );
    },
  );

  test("a retry after acknowledgement loss and restart conflicts instead of undoing a later edit", async () => {
    const enqueue = spyOn(ctx.jobQueueService, "enqueue");
    // The write commits but its acknowledgement never reaches the caller. (A
    // refused embedding enqueue no longer stands in for that loss: it is
    // retried in the background and the write resolves.)
    await ctx.entityService.createEntity({
      entity: input,
      options: { conditionalWrite: createCondition },
    });
    const saved = await snapshot();
    await ctx.entityService.updateEntity({
      entity: { ...saved.entity, content: "Editor wins" },
    });
    ctx.entityService.close();
    ctx.entityService = EntityService.createFresh({
      dbConfig: ctx.dbConfig,
      embeddingDbConfig: ctx.embeddingDbConfig,
      entityRegistry: ctx.entityRegistry,
      embeddingService: mockEmbeddingService,
      jobQueueService: ctx.jobQueueService,
      logger: createSilentLogger(),
    });
    enqueue.mockClear();
    await expect(
      ctx.entityService.createEntity({
        entity: input,
        options: { conditionalWrite: createCondition },
      }),
    ).rejects.toBeInstanceOf(EntityWriteConflictError);
    expect(enqueue).not.toHaveBeenCalled();
    expect(
      (
        await ctx.entityService.getEntityRaw({
          entityType: "test",
          id: "chapter",
        })
      )?.content,
    ).toBe("Editor wins\n");
  });

  test("revisions derive from the stored row, so direct SQL writers are detected and snapshots stay visibility scoped", async () => {
    await ctx.entityService.createEntity({ entity: input });
    const before = await snapshot();
    await client.execute(
      "UPDATE entities SET metadata = '{\"clientId\":\"sql\"}' WHERE id = 'chapter'",
    );
    expect((await snapshot()).revision).not.toBe(before.revision);
    await client.execute(
      "UPDATE entities SET visibility = 'restricted' WHERE id = 'chapter'",
    );
    expect(
      await ctx.entityService.getEntityWriteSnapshot({
        entityType: "test",
        id: "chapter",
      }),
    ).toBeNull();
    expect(
      await ctx.entityService.getEntityWriteSnapshot({
        entityType: "test",
        id: "chapter",
        visibilityScope: "shared",
      }),
    ).toBeNull();
    await expect(
      ctx.entityService.updateEntity({
        entity: { ...before.entity, content: "Stale generation" },
        options: { conditionalWrite: { expectedRevision: before.revision } },
      }),
    ).rejects.toBeInstanceOf(EntityWriteConflictError);
  });

  test("the entities table carries no revision triggers or side tables", async () => {
    const triggers = await client.execute(
      "SELECT name FROM sqlite_master WHERE type = 'trigger' AND tbl_name = 'entities'",
    );
    expect(triggers.rows).toEqual([]);
    const tables = await client.execute(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'entity_write_%'",
    );
    expect(tables.rows).toEqual([]);
  });

  test("rejects conditional deduplication", async () => {
    await expect(
      ctx.entityService.createEntity({
        entity: input,
        options: { conditionalWrite: createCondition, deduplicateId: true },
      }),
    ).rejects.toThrow("no deduplication");
  });

  test("rejects conditional replacement without a revision or with a content hash", async () => {
    await ctx.entityService.createEntity({ entity: input });
    const observed = await snapshot();
    const refusals = await Promise.all(
      [
        { conditionalWrite: createCondition },
        {
          conditionalWrite: { expectedRevision: observed.revision },
          expectedContentHash: observed.entity.contentHash,
        },
      ].map((options) =>
        ctx.entityService
          .updateEntity({
            entity: { ...observed.entity, content: "Refused" },
            options,
          })
          .then(
            () => undefined,
            (error: unknown) => String(error),
          ),
      ),
    );
    for (const refusal of refusals)
      expect(refusal).toContain("Conditional replacement requires a revision");
    expect(await snapshot()).toEqual(observed);
  });
});

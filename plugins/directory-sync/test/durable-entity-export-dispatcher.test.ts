import { createTestEntity } from "@brains/entity-service/test";
import type { BaseEntity } from "@brains/plugins";
import { describe, expect, it, mock, spyOn } from "bun:test";
import {
  createMockServicePluginContext,
  createMockShell,
} from "@brains/plugins/test";
import { createSilentLogger } from "@brains/test-utils";
import { Effect } from "@brains/utils/effect";
import { TestClock } from "@brains/utils/effect/test";
import {
  DurableEntityExportDispatcher,
  type DurableEntityExportDirectory,
  type DurableEntityExportEntityService,
} from "../src/lib/durable-entity-export-dispatcher";
import type { DurableEntityExportIntent } from "../src/lib/durable-entity-export";
import { DirectorySyncRuntime } from "../src/lib/directory-sync-runtime";
import { DirectorySyncOperationStatusService } from "../src/lib/directory-sync-operation-status";

function yieldToFibers(): Effect.Effect<void> {
  return Effect.yieldNow.pipe(Effect.andThen(Effect.yieldNow));
}

describe("DurableEntityExportDispatcher", () => {
  it.each(["note", "grouping-definitions"])(
    "discovers %s without a local wakeup and exports raw source",
    async (entityType) => {
      await Effect.runPromise(
        Effect.gen(function* () {
          const clock = yield* TestClock.testClockWith(Effect.succeed);
          const runtime = new DirectorySyncRuntime({ clock });
          const entity = createTestEntity(entityType, {
            id: entityType === "note" ? "worker-created-note" : entityType,
            content:
              entityType === "note"
                ? '---\nclients: ["![Literal](entity://image/reference)"]\n---\n\n![Body](entity://image/reference)'
                : '---\ngroupings:\n  clients:\n    label: Clients\n    types: [note]\n    multiple: false\n    values: ["![Literal](entity://image/reference)"]\n---\n',
          });
          const reads = {
            getEntity: mock(async () => ({
              ...entity,
              content: entity.content.replaceAll(
                "entity://image/reference",
                "data:image/png;base64,rendered-preview",
              ),
            })),
            getEntityRaw: mock(async () => entity),
          };
          let pending: DurableEntityExportIntent[] = [];
          const writeEntity = mock(async () => {});
          const entityService: DurableEntityExportEntityService = {
            ...reads,
            listPendingEntityExports: async () => [...pending],
            hasPendingEntityExports: async () => pending.length > 0,
            acknowledgeEntityExports: async ({ intents }) => {
              const revisions = new Set(
                intents.map((intent) => intent.revision),
              );
              const before = pending.length;
              pending = pending.filter(
                (intent) => !revisions.has(intent.revision),
              );
              return before - pending.length;
            },
          };
          const directorySync: DurableEntityExportDirectory = {
            pendingDelete: async (): Promise<undefined> => undefined,
            completePendingDelete: async (): Promise<void> => {},
            writeEntityFile: writeEntity,
            removeEntityFiles: async () => {},
          };
          const dispatcher = new DurableEntityExportDispatcher({
            runtime,
            directorySync,
            entityService,
            logger: createSilentLogger("entity-export-dispatcher-test"),
            debounceMs: 100,
            reconciliationIntervalMs: 100,
          });
          yield* Effect.promise(() => dispatcher.start());

          pending = [
            {
              entityType: entity.entityType,
              entityId: entity.id,
              operation: "upsert",
              revision: "worker-revision",
              markedAt: 1,
            },
          ];

          yield* TestClock.adjust(99);
          yield* yieldToFibers();
          expect(writeEntity).not.toHaveBeenCalled();

          yield* TestClock.adjust(1);
          yield* yieldToFibers();
          expect(writeEntity).toHaveBeenCalledWith(entity);
          expect(reads.getEntity).not.toHaveBeenCalled();
          // As stored: the file is the stored document.
          expect(reads.getEntityRaw).toHaveBeenCalledWith({
            entityType,
            id: entity.id,
            visibilityScope: "restricted",
            source: true,
          });
          expect(pending).toEqual([]);

          yield* Effect.promise(() => runtime.close());
        }).pipe(Effect.provide(TestClock.layer())),
      );
    },
  );

  it("keeps draining sustained writes without reporting an export failure", async () => {
    await Effect.runPromise(
      Effect.gen(function* () {
        const clock = yield* TestClock.testClockWith(Effect.succeed);
        const runtime = new DirectorySyncRuntime({ clock });
        // Each acknowledgement admits a newer write, as under steady use:
        // more passes than one drain takes before it yields.
        const writes = Array.from({ length: 150 }, (_, index) => ({
          entityType: "note",
          entityId: `note-${index}`,
          operation: "upsert" as const,
          revision: `revision-${index}`,
          markedAt: index,
        }));
        let pending: DurableEntityExportIntent[] = writes.slice(0, 1);
        const entityService: DurableEntityExportEntityService = {
          getEntityRaw: async ({ id }): Promise<BaseEntity> =>
            createTestEntity("note", { id }),
          listPendingEntityExports: async (): Promise<
            DurableEntityExportIntent[]
          > => [...pending],
          hasPendingEntityExports: async (): Promise<boolean> =>
            pending.length > 0,
          acknowledgeEntityExports: async ({ intents }): Promise<number> => {
            const acknowledged = new Set(intents.map((i) => i.revision));
            const next = writes[Number(pending[0]?.markedAt ?? 0) + 1];
            pending = [
              ...pending.filter((i) => !acknowledged.has(i.revision)),
              ...(next ? [next] : []),
            ];
            return intents.length;
          },
        };
        const context = createMockServicePluginContext();
        const operationStatus = new DirectorySyncOperationStatusService(
          createMockShell().getRuntimeState(),
          context.jobs,
          context.logger,
          "/unused",
        );
        const recordIssue = spyOn(operationStatus, "recordIssue");
        const dispatcher = new DurableEntityExportDispatcher({
          runtime,
          directorySync: {
            pendingDelete: async (): Promise<undefined> => undefined,
            completePendingDelete: async (): Promise<void> => {},
            writeEntityFile: async (): Promise<void> => {},
            removeEntityFiles: async (): Promise<void> => {},
          },
          entityService,
          operationStatus,
          logger: createSilentLogger("entity-export-dispatcher-test"),
          debounceMs: 100,
          reconciliationIntervalMs: 10_000,
        });

        yield* Effect.promise(() => dispatcher.start());
        expect(pending).not.toEqual([]);

        yield* TestClock.adjust(100);
        yield* yieldToFibers();
        yield* Effect.promise(() => runtime.close());

        expect(pending).toEqual([]);
        expect(recordIssue).not.toHaveBeenCalled();
      }).pipe(Effect.provide(TestClock.layer())),
    );
  });
});

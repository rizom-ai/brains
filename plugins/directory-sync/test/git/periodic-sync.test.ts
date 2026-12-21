import { createMockServicePluginContext } from "@brains/plugins/test";
import { describe, expect, it, mock } from "bun:test";
import { Effect } from "@brains/utils/effect";
import { TestClock } from "@brains/utils/effect/test";
import { createSilentLogger } from "@brains/test-utils";
import {
  setupPeriodicGitSync,
  type PeriodicGitSyncOptions,
} from "../../src/lib/git-periodic-sync";
import { DirectorySyncRuntime } from "../../src/lib/directory-sync-runtime";
import type { GitReconciliationResult } from "../../src/lib/git-reconciliation";
import type { PullResult } from "../../src/types";
import type { BatchResult } from "../../src/lib/batch-operations";
import { createMockDirectorySync, createMockGitSync } from "../fixtures";
import type { MatchesHead } from "../../src/lib/file-watcher";
import { deferred } from "@brains/utils/deferred";

const emptyBatchResult: BatchResult = {
  batchId: "batch-1",
  operationCount: 1,
  exportOperationsCount: 0,
  importOperationsCount: 1,
  totalFiles: 3,
};

function yieldToFibers(): Effect.Effect<void> {
  return Effect.yieldNow.pipe(Effect.andThen(Effect.yieldNow));
}

function createReconciliation(): PeriodicGitSyncOptions["reconciliation"] {
  return {
    pullAndQueue: async (options): Promise<GitReconciliationResult> => {
      const pull = await options.gitSync.pull(options.signal);
      options.signal?.throwIfAborted();
      await options.directorySync.recordPendingPullDeletes(
        pull.deletedFiles ?? [],
        "pull-batch",
      );
      if (pull.files.length === 0) {
        return {
          mode: "incremental",
          files: [],
          deletedFiles: [],
          batch: null,
          checkpointAdvanced: true,
        };
      }
      const batch = await options.directorySync.queueSyncBatch(
        options.context,
        options.source,
        options.metadata,
        pull.files,
        pull.deletedFiles,
      );
      if (batch) {
        options.directorySync.ignorePulledWatchPaths(
          pull.files,
          async (paths) => paths,
        );
      }
      return {
        mode: "incremental",
        files: pull.files,
        deletedFiles: pull.deletedFiles ?? [],
        batch,
        checkpointAdvanced: batch !== null,
      };
    },
  };
}

describe("setupPeriodicGitSync", () => {
  it("waits one complete interval and runs at fixed cadence", async () => {
    await Effect.runPromise(
      Effect.gen(function* () {
        const clock = yield* TestClock.testClockWith(Effect.succeed);
        const runtime = new DirectorySyncRuntime({ clock });
        const pullMock = mock(async (): Promise<PullResult> => ({ files: [] }));

        setupPeriodicGitSync({
          gitSync: createMockGitSync({ pull: pullMock }),
          directorySync: createMockDirectorySync(),
          context: createMockServicePluginContext(),
          intervalMinutes: 0.001,
          logger: createSilentLogger(),
          runtime,
          reconciliation: createReconciliation(),
        });

        yield* TestClock.adjust(59);
        yield* yieldToFibers();
        expect(pullMock).not.toHaveBeenCalled();

        yield* TestClock.adjust(1);
        yield* yieldToFibers();
        expect(pullMock).toHaveBeenCalledTimes(1);

        yield* TestClock.adjust(60);
        yield* yieldToFibers();
        expect(pullMock).toHaveBeenCalledTimes(2);
        yield* Effect.promise(() => runtime.close());
      }).pipe(Effect.provide(TestClock.layer())),
    );
  });

  it("queues imports only when pull returns changed files", async () => {
    await Effect.runPromise(
      Effect.gen(function* () {
        const clock = yield* TestClock.testClockWith(Effect.succeed);
        const runtime = new DirectorySyncRuntime({ clock });
        const queueSyncBatchMock = mock(
          async (): Promise<BatchResult | null> => emptyBatchResult,
        );
        const ignorePulledWatchPathsMock = mock(
          (_paths: string[], _matchesHead: MatchesHead) => {},
        );
        const recordPendingPullDeletesMock = mock(async () => {});
        const pullMock = mock(async (): Promise<PullResult> => ({
          files: ["a.md", "deleted.md"],
          deletedFiles: ["deleted.md"],
        }));

        const context = createMockServicePluginContext();
        setupPeriodicGitSync({
          gitSync: createMockGitSync({ pull: pullMock }),
          directorySync: createMockDirectorySync({
            queueSyncBatch: queueSyncBatchMock,
            ignorePulledWatchPaths: ignorePulledWatchPathsMock,
            recordPendingPullDeletes: recordPendingPullDeletesMock,
          }),
          context,
          intervalMinutes: 0.001,
          logger: createSilentLogger(),
          runtime,
          reconciliation: createReconciliation(),
        });
        yield* TestClock.adjust(60);
        yield* yieldToFibers();
        expect(queueSyncBatchMock).toHaveBeenCalledTimes(1);
        expect(recordPendingPullDeletesMock).toHaveBeenCalledWith(
          ["deleted.md"],
          "pull-batch",
        );
        expect(ignorePulledWatchPathsMock.mock.calls[0]?.[0]).toEqual([
          "a.md",
          "deleted.md",
        ]);
        expect(queueSyncBatchMock).toHaveBeenCalledWith(
          context,
          "periodic-sync",
          undefined,
          ["a.md", "deleted.md"],
          ["deleted.md"],
        );

        pullMock.mockImplementation(async () => ({ files: [] }));
        yield* TestClock.adjust(60);
        yield* yieldToFibers();
        expect(queueSyncBatchMock).toHaveBeenCalledTimes(1);
        yield* Effect.promise(() => runtime.close());
      }).pipe(Effect.provide(TestClock.layer())),
    );
  });

  it("keeps watcher fallback active when the sync queue is busy", async () => {
    await Effect.runPromise(
      Effect.gen(function* () {
        const clock = yield* TestClock.testClockWith(Effect.succeed);
        const runtime = new DirectorySyncRuntime({ clock });
        const ignorePulledWatchPathsMock = mock(() => {});

        setupPeriodicGitSync({
          gitSync: createMockGitSync({
            pull: mock(async (): Promise<PullResult> => ({ files: ["a.md"] })),
          }),
          directorySync: createMockDirectorySync({
            queueSyncBatch: mock(async () => null),
            ignorePulledWatchPaths: ignorePulledWatchPathsMock,
          }),
          context: createMockServicePluginContext(),
          intervalMinutes: 0.001,
          logger: createSilentLogger(),
          runtime,
          reconciliation: createReconciliation(),
        });
        yield* TestClock.adjust(60);
        yield* yieldToFibers();

        expect(ignorePulledWatchPathsMock).not.toHaveBeenCalled();
        yield* Effect.promise(() => runtime.close());
      }).pipe(Effect.provide(TestClock.layer())),
    );
  });

  it("uses queueSyncBatch instead of blocking sync", async () => {
    await Effect.runPromise(
      Effect.gen(function* () {
        const clock = yield* TestClock.testClockWith(Effect.succeed);
        const runtime = new DirectorySyncRuntime({ clock });
        const syncMock = mock(async () => {
          throw new Error("sync() should not be called");
        });
        const queueSyncBatchMock = mock(
          async (): Promise<BatchResult | null> => emptyBatchResult,
        );

        setupPeriodicGitSync({
          gitSync: createMockGitSync({
            pull: mock(async (): Promise<PullResult> => ({ files: ["a.md"] })),
          }),
          directorySync: createMockDirectorySync({
            sync: syncMock,
            queueSyncBatch: queueSyncBatchMock,
          }),
          context: createMockServicePluginContext(),
          intervalMinutes: 0.001,
          logger: createSilentLogger(),
          runtime,
          reconciliation: createReconciliation(),
        });
        yield* TestClock.adjust(60);
        yield* yieldToFibers();

        expect(syncMock).not.toHaveBeenCalled();
        expect(queueSyncBatchMock).toHaveBeenCalledTimes(1);
        yield* Effect.promise(() => runtime.close());
      }).pipe(Effect.provide(TestClock.layer())),
    );
  });

  it("does not schedule a disabled interval", async () => {
    await Effect.runPromise(
      Effect.gen(function* () {
        const clock = yield* TestClock.testClockWith(Effect.succeed);
        const runtime = new DirectorySyncRuntime({ clock });
        const pullMock = mock(async (): Promise<PullResult> => ({ files: [] }));

        setupPeriodicGitSync({
          gitSync: createMockGitSync({ pull: pullMock }),
          directorySync: createMockDirectorySync(),
          context: createMockServicePluginContext(),
          intervalMinutes: 0,
          logger: createSilentLogger(),
          runtime,
          reconciliation: createReconciliation(),
        });
        yield* TestClock.adjust(1_000);
        yield* yieldToFibers();

        expect(pullMock).not.toHaveBeenCalled();
        yield* Effect.promise(() => runtime.close());
      }).pipe(Effect.provide(TestClock.layer())),
    );
  });

  it("stops future cycles and aborts an active pull on close", async () => {
    await Effect.runPromise(
      Effect.gen(function* () {
        const clock = yield* TestClock.testClockWith(Effect.succeed);
        const runtime = new DirectorySyncRuntime({ clock });
        const pullStarted = deferred();
        const pullAborted = deferred();
        const queueSyncBatchMock = mock(
          async (): Promise<BatchResult | null> => emptyBatchResult,
        );
        let abortReason: unknown;
        const pullMock = mock(
          async (signal?: AbortSignal): Promise<PullResult> => {
            if (!signal) throw new Error("Expected periodic pull signal");
            pullStarted.resolve();
            return new Promise<PullResult>((_resolve, reject) => {
              const onAbort = (): void => {
                abortReason = signal.reason;
                pullAborted.resolve();
                reject(signal.reason);
              };
              signal.addEventListener("abort", onAbort, { once: true });
              if (signal.aborted) onAbort();
            });
          },
        );

        setupPeriodicGitSync({
          gitSync: createMockGitSync({ pull: pullMock }),
          directorySync: createMockDirectorySync({
            queueSyncBatch: queueSyncBatchMock,
          }),
          context: createMockServicePluginContext(),
          intervalMinutes: 0.001,
          logger: createSilentLogger(),
          runtime,
          reconciliation: createReconciliation(),
        });
        yield* TestClock.adjust(60);
        yield* Effect.promise(() => pullStarted.promise);

        yield* Effect.promise(() => runtime.close());
        yield* Effect.promise(() => pullAborted.promise);
        expect(abortReason).toBeDefined();
        expect(queueSyncBatchMock).not.toHaveBeenCalled();

        yield* TestClock.adjust(600);
        yield* yieldToFibers();
        expect(pullMock).toHaveBeenCalledTimes(1);
      }).pipe(Effect.provide(TestClock.layer())),
    );
  });

  it("does not overlap cycles", async () => {
    await Effect.runPromise(
      Effect.gen(function* () {
        const clock = yield* TestClock.testClockWith(Effect.succeed);
        const runtime = new DirectorySyncRuntime({ clock });
        const releaseFirst = deferred();
        const firstFinished = deferred();
        let calls = 0;
        const pullMock = mock(async (): Promise<PullResult> => {
          calls++;
          if (calls === 1) await releaseFirst.promise;
          return { files: ["a.md"] };
        });
        const queueSyncBatchMock = mock(
          async (): Promise<BatchResult | null> => {
            firstFinished.resolve();
            return emptyBatchResult;
          },
        );

        setupPeriodicGitSync({
          gitSync: createMockGitSync({ pull: pullMock }),
          directorySync: createMockDirectorySync({
            queueSyncBatch: queueSyncBatchMock,
          }),
          context: createMockServicePluginContext(),
          intervalMinutes: 0.001,
          logger: createSilentLogger(),
          runtime,
          reconciliation: createReconciliation(),
        });
        yield* TestClock.adjust(60);
        yield* yieldToFibers();
        expect(pullMock).toHaveBeenCalledTimes(1);

        yield* TestClock.adjust(60);
        yield* yieldToFibers();
        expect(pullMock).toHaveBeenCalledTimes(1);

        releaseFirst.resolve();
        yield* Effect.promise(() => firstFinished.promise);
        yield* TestClock.adjust(60);
        yield* yieldToFibers();
        expect(pullMock).toHaveBeenCalledTimes(2);
        yield* Effect.promise(() => runtime.close());
      }).pipe(Effect.provide(TestClock.layer())),
    );
  });
});

describe("setupPeriodicGitSync history purge", () => {
  it("purges what was deleted a full delay ago, after each pull", async () => {
    await Effect.runPromise(
      Effect.gen(function* () {
        const clock = yield* TestClock.testClockWith(Effect.succeed);
        const runtime = new DirectorySyncRuntime({ clock });
        const order: string[] = [];
        const pullMock = mock(async (): Promise<PullResult> => {
          order.push("pull");
          return { files: [] };
        });
        const purgeDeletedHistory = mock(
          async (options: { deletedBefore: number }): Promise<string[]> => {
            order.push(`purge:${options.deletedBefore}`);
            return [];
          },
        );

        setupPeriodicGitSync({
          gitSync: createMockGitSync({ pull: pullMock }),
          directorySync: createMockDirectorySync(),
          context: createMockServicePluginContext(),
          intervalMinutes: 0.001,
          logger: createSilentLogger(),
          runtime,
          reconciliation: {
            ...createReconciliation(),
            purgeDeletedHistory,
          },
          historyPurgeDelayHours: 24,
          now: () => 100 * 3_600_000,
        });

        yield* TestClock.adjust(60);
        yield* yieldToFibers();
        yield* yieldToFibers();
        expect(order).toEqual(["pull", `purge:${76 * 3_600_000}`]);
        yield* Effect.promise(() => runtime.close());
      }).pipe(Effect.provide(TestClock.layer())),
    );
  });

  it("keeps syncing when a purge fails", async () => {
    await Effect.runPromise(
      Effect.gen(function* () {
        const clock = yield* TestClock.testClockWith(Effect.succeed);
        const runtime = new DirectorySyncRuntime({ clock });
        const pullMock = mock(async (): Promise<PullResult> => ({ files: [] }));

        setupPeriodicGitSync({
          gitSync: createMockGitSync({ pull: pullMock }),
          directorySync: createMockDirectorySync(),
          context: createMockServicePluginContext(),
          intervalMinutes: 0.001,
          logger: createSilentLogger(),
          runtime,
          reconciliation: {
            ...createReconciliation(),
            purgeDeletedHistory: async (): Promise<string[]> => {
              throw new Error("remote refused");
            },
          },
          historyPurgeDelayHours: 24,
        });

        yield* TestClock.adjust(60);
        yield* yieldToFibers();
        yield* TestClock.adjust(60);
        yield* yieldToFibers();
        expect(pullMock).toHaveBeenCalledTimes(2);
        yield* Effect.promise(() => runtime.close());
      }).pipe(Effect.provide(TestClock.layer())),
    );
  });
});

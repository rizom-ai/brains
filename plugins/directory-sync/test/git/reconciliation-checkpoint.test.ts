import {
  createMockServicePluginContext,
  createMockShell,
} from "@brains/plugins/test";
import { describe, expect, it, mock } from "bun:test";
import { runGit } from "./real-git";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ServicePluginContext } from "@brains/plugins";
import { GitReconciliationService } from "../../src/lib/git-reconciliation";
import { createBrokerGitSync } from "./broker-git-sync";
import type {
  GitReconciliationCheckpoint,
  GitReconciliationDelta,
} from "../../src/types";
import {
  checkpointOf,
  createMockDirectorySync,
  createMockGitSync,
} from "../fixtures";
import { createMockEntityService } from "@brains/entity-service/test";
import type { MatchesHead } from "../../src/lib/file-watcher";

const BASELINE: GitReconciliationCheckpoint = {
  remoteFingerprint: "a".repeat(64),
  branch: "main",
  lastReconciledGitHead: "1".repeat(40),
  lastObservedRemoteHead: "2".repeat(40),
};

const TARGET: GitReconciliationCheckpoint = {
  ...BASELINE,
  lastReconciledGitHead: "3".repeat(40),
  lastObservedRemoteHead: "4".repeat(40),
};

function createContext(): ServicePluginContext {
  return {
    ...createMockServicePluginContext(),
    runtimeState: createMockShell().getRuntimeState(),
  };
}

function incremental(
  overrides: Partial<
    Extract<GitReconciliationDelta, { mode: "incremental" }>
  > = {},
): GitReconciliationDelta {
  return {
    mode: "incremental",
    checkpoint: TARGET,
    files: ["note/changed.md", "note/deleted.md"],
    deletedFiles: ["note/deleted.md"],
    ...overrides,
  };
}

function createTypedContext(entityTypes: string[]): {
  context: ServicePluginContext;
  setEntityTypes: (types: string[]) => void;
} {
  let current = entityTypes;
  const entityService = createMockEntityService({ entityTypes });
  entityService.getEntityTypes = mock(() => current);
  entityService.hasEntityType = mock((type: string) => current.includes(type));
  return {
    context: {
      ...createMockServicePluginContext({ entityService }),
      runtimeState: createMockShell().getRuntimeState(),
    },
    setEntityTypes: (types): void => {
      current = types;
    },
  };
}

function fullOrIncremental(): ReturnType<
  typeof mock<
    (
      checkpoint?: GitReconciliationCheckpoint,
    ) => Promise<GitReconciliationDelta>
  >
> {
  return mock(
    async (
      checkpoint?: GitReconciliationCheckpoint,
    ): Promise<GitReconciliationDelta> =>
      checkpoint
        ? incremental()
        : { mode: "full", checkpoint: TARGET, reason: "missing-checkpoint" },
  );
}

const QUEUED = {
  batchId: "batch-1",
  operationCount: 2,
  exportOperationsCount: 0,
  importOperationsCount: 1,
  totalFiles: 2,
};

describe("GitReconciliationService entity-type coverage", () => {
  it("rescans every file once the registered entity types changed", async () => {
    // A brain that gains a type (guides) has files of that type that every
    // earlier sync skipped while the checkpoint moved past them. The delta
    // since the checkpoint never lists them again, so only a full scan can.
    const { context, setEntityTypes } = createTypedContext(["doc"]);
    const service = new GitReconciliationService(context.runtimeState);
    await service.saveCheckpoint(BASELINE, ["doc"]);
    setEntityTypes(["doc", "guide"]);
    const getReconciliationDelta = fullOrIncremental();
    const queueSyncBatch = mock(async () => QUEUED);
    const options = {
      gitSync: createMockGitSync({ getReconciliationDelta }),
      directorySync: createMockDirectorySync({ queueSyncBatch }),
      context,
      source: "periodic-sync",
    };

    const first = await service.pullAndQueue(options);
    const second = await service.pullAndQueue(options);

    expect(getReconciliationDelta.mock.calls).toEqual([[undefined], [TARGET]]);
    expect(first.mode).toBe("full");
    expect(queueSyncBatch).toHaveBeenNthCalledWith(
      1,
      context,
      "periodic-sync",
      undefined,
    );
    expect(second.mode).toBe("incremental");
  });

  it("rescans every file once when the checkpoint never recorded its entity types", async () => {
    const { context } = createTypedContext(["doc", "guide"]);
    const service = new GitReconciliationService(context.runtimeState);
    await service.saveCheckpoint(BASELINE);
    const getReconciliationDelta = fullOrIncremental();

    await service.pullAndQueue({
      gitSync: createMockGitSync({ getReconciliationDelta }),
      directorySync: createMockDirectorySync({
        queueSyncBatch: mock(async () => QUEUED),
      }),
      context,
      source: "periodic-sync",
    });

    expect(getReconciliationDelta).toHaveBeenCalledWith(undefined);
  });

  it("keeps the recorded entity types when an export advances the checkpoint", async () => {
    // Auto-commit saves the checkpoint of the brain's own pushes. That says
    // nothing about which types the last scan covered.
    const { context, setEntityTypes } = createTypedContext(["doc"]);
    const service = new GitReconciliationService(context.runtimeState);
    await service.saveCheckpoint(BASELINE, ["doc"]);
    setEntityTypes(["doc", "guide"]);
    await service.saveCheckpoint(TARGET);
    const getReconciliationDelta = fullOrIncremental();

    await service.pullAndQueue({
      gitSync: createMockGitSync({ getReconciliationDelta }),
      directorySync: createMockDirectorySync({
        queueSyncBatch: mock(async () => QUEUED),
      }),
      context,
      source: "periodic-sync",
    });

    expect(getReconciliationDelta).toHaveBeenCalledWith(undefined);
  });

  it("rescans every file after a full scan was required, then resumes the delta", async () => {
    const { context } = createTypedContext(["doc"]);
    const service = new GitReconciliationService(context.runtimeState);
    await service.saveCheckpoint(BASELINE, ["doc"]);
    await service.requireFullScan();
    const getReconciliationDelta = fullOrIncremental();
    const options = {
      gitSync: createMockGitSync({ getReconciliationDelta }),
      directorySync: createMockDirectorySync({
        queueSyncBatch: mock(async () => QUEUED),
      }),
      context,
      source: "periodic-sync",
    };

    await service.pullAndQueue(options);
    await service.pullAndQueue(options);

    expect(getReconciliationDelta.mock.calls).toEqual([[undefined], [TARGET]]);
  });

  it("keeps a full-scan request that arrives while a scan is being queued", async () => {
    const { context } = createTypedContext(["doc"]);
    const service = new GitReconciliationService(context.runtimeState);
    await service.saveCheckpoint(BASELINE, ["doc"]);
    await service.requireFullScan();
    const getReconciliationDelta = fullOrIncremental();
    const queueSyncBatch = mock(async () => {
      if (queueSyncBatch.mock.calls.length === 1) {
        await service.requireFullScan();
      }
      return QUEUED;
    });
    const options = {
      gitSync: createMockGitSync({ getReconciliationDelta }),
      directorySync: createMockDirectorySync({ queueSyncBatch }),
      context,
      source: "periodic-sync",
    };

    await service.pullAndQueue(options);
    await service.pullAndQueue(options);
    await service.pullAndQueue(options);

    expect(getReconciliationDelta.mock.calls).toEqual([
      [undefined],
      [undefined],
      [TARGET],
    ]);
  });

  it("does not rescan while entity types are still registering, and rescans once they are", async () => {
    // Replays during plugin registration see only the types registered so
    // far. A full scan then would skip the rest and consume a pending
    // request; the types it did cover make the next complete sync rescan.
    const { context, setEntityTypes } = createTypedContext(["doc"]);
    const service = new GitReconciliationService(context.runtimeState);
    await service.saveCheckpoint(BASELINE, ["doc", "guide"]);
    await service.requireFullScan();
    const getReconciliationDelta = fullOrIncremental();
    const options = {
      gitSync: createMockGitSync({ getReconciliationDelta }),
      directorySync: createMockDirectorySync({
        queueSyncBatch: mock(async () => QUEUED),
      }),
      context,
      source: "startup-replay",
    };

    await service.replayAndQueue({ ...options, entityTypesIncomplete: true });
    setEntityTypes(["doc", "guide"]);
    await service.replayAndQueue(options);

    expect(getReconciliationDelta.mock.calls).toEqual([
      [BASELINE],
      [undefined],
    ]);
  });
});

describe("GitReconciliationService", () => {
  it("queues nothing once its caller has aborted", async () => {
    // The lease used to carry the abort: `withLock(fn, signal)` refused a
    // cancelled turn. With sequencing inside operations, the check has to be
    // stated here, or a shutdown mid-replay still enqueues a batch.
    const context = createContext();
    const service = new GitReconciliationService(context.runtimeState);
    await service.saveCheckpoint(BASELINE, []);
    const queueSyncBatch = mock(async () => null);
    const getReconciliationDelta = mock(async () => incremental());

    const outcome = await service
      .replayAndQueue({
        gitSync: createMockGitSync({ getReconciliationDelta }),
        directorySync: createMockDirectorySync({ queueSyncBatch }),
        context,
        source: "startup-replay",
        signal: AbortSignal.abort(new Error("shutting down")),
      })
      .then(
        () => undefined,
        (error: unknown) => error,
      );

    expect(outcome).toBeInstanceOf(Error);
    expect(getReconciliationDelta).not.toHaveBeenCalled();
    expect(queueSyncBatch).not.toHaveBeenCalled();
    expect(await service.getCheckpoint()).toEqual(BASELINE);
  });

  it("pulls, durably queues the checkpoint delta, then advances the checkpoint", async () => {
    const context = createContext();
    const service = new GitReconciliationService(context.runtimeState);
    await service.saveCheckpoint(BASELINE, []);
    const calls: string[] = [];
    const pull = mock(async () => {
      calls.push("pull");
      return { files: ["ignored-pull-result.md"] };
    });
    const getReconciliationDelta = mock(async (checkpoint) => {
      calls.push("derive");
      expect(checkpoint).toEqual(BASELINE);
      return incremental();
    });
    const recordPendingPullDeletes = mock(
      async (_paths: string[], _batchId: string) => {
        calls.push("pending-deletes");
      },
    );
    const queueSyncBatch = mock(async () => {
      calls.push("queue");
      return {
        batchId: "batch-1",
        operationCount: 2,
        exportOperationsCount: 0,
        importOperationsCount: 1,
        totalFiles: 2,
      };
    });
    const ignorePulledWatchPaths = mock(
      (_paths: string[], _matchesHead: MatchesHead) => {
        calls.push("ignore-pulled");
      },
    );
    // The working tree after the pull, with one pulled file edited since.
    const getStatus = mock(async () => ({
      isRepo: true,
      connected: true,
      hasChanges: true,
      ahead: 0,
      behind: 0,
      branch: "main",
      files: [{ path: "note/changed.md", status: " M" }],
    }));

    const result = await service.pullAndQueue({
      gitSync: createMockGitSync({ pull, getReconciliationDelta, getStatus }),
      directorySync: createMockDirectorySync({
        recordPendingPullDeletes,
        queueSyncBatch,
        ignorePulledWatchPaths,
      }),
      context,
      source: "periodic-sync",
    });

    expect(calls).toEqual([
      "pull",
      "derive",
      "pending-deletes",
      "queue",
      "ignore-pulled",
    ]);
    const [paths, matchesHead] = ignorePulledWatchPaths.mock.calls[0] ?? [];
    expect(paths).toEqual(["note/changed.md", "note/deleted.md"]);
    expect(await matchesHead?.(["note/changed.md", "note/deleted.md"])).toEqual(
      ["note/deleted.md"],
    );
    // The deletions wait on the batch that deletes them: the one queued next.
    expect(recordPendingPullDeletes).toHaveBeenCalledWith(
      ["note/deleted.md"],
      expect.any(String),
    );
    const [, recordedBatch] = recordPendingPullDeletes.mock.calls[0] ?? [];
    expect(queueSyncBatch).toHaveBeenCalledWith(
      context,
      "periodic-sync",
      { batchId: recordedBatch },
      ["note/changed.md", "note/deleted.md"],
      ["note/deleted.md"],
    );
    expect(result.batch?.batchId).toBe("batch-1");
    expect(await service.getCheckpoint()).toEqual(TARGET);
  });

  it("queues only the changed files that are not the brain's own exports", async () => {
    // Auto-sync commits what the brain exports; the delta since the
    // checkpoint lists those files again. Importing them can only skip.
    const context = createContext();
    const service = new GitReconciliationService(context.runtimeState);
    await service.saveCheckpoint(BASELINE, []);
    const queueSyncBatch = mock(async () => ({
      batchId: "batch-1",
      operationCount: 2,
      exportOperationsCount: 0,
      importOperationsCount: 1,
      totalFiles: 2,
    }));
    const withoutStoredEchoes = mock(async (paths: string[]) =>
      paths.filter((path) => path !== "note/own.md"),
    );

    const result = await service.pullAndQueue({
      gitSync: createMockGitSync({
        getReconciliationDelta: mock(async () =>
          incremental({
            files: ["note/own.md", "note/changed.md", "note/deleted.md"],
          }),
        ),
      }),
      directorySync: createMockDirectorySync({
        queueSyncBatch,
        withoutStoredEchoes,
      }),
      context,
      source: "periodic-sync",
    });

    expect(withoutStoredEchoes).toHaveBeenCalledWith([
      "note/own.md",
      "note/changed.md",
      "note/deleted.md",
    ]);
    expect(queueSyncBatch).toHaveBeenCalledWith(
      context,
      "periodic-sync",
      { batchId: expect.any(String) },
      ["note/changed.md", "note/deleted.md"],
      ["note/deleted.md"],
    );
    expect(result.files).toEqual(["note/changed.md", "note/deleted.md"]);
    expect(await service.getCheckpoint()).toEqual(TARGET);
  });

  it("advances without a batch when every change is the brain's own export", async () => {
    const context = createContext();
    const service = new GitReconciliationService(context.runtimeState);
    await service.saveCheckpoint(BASELINE, []);
    const queueSyncBatch = mock(async (): Promise<null> => null);
    const ignorePulledWatchPaths = mock(
      (_paths: string[], _matchesHead: MatchesHead) => {},
    );

    const result = await service.pullAndQueue({
      gitSync: createMockGitSync({
        getReconciliationDelta: mock(async () =>
          incremental({ files: ["note/own.md"], deletedFiles: [] }),
        ),
      }),
      directorySync: createMockDirectorySync({
        queueSyncBatch,
        ignorePulledWatchPaths,
        withoutStoredEchoes: mock(async (): Promise<string[]> => []),
      }),
      context,
      source: "periodic-sync",
    });

    expect(queueSyncBatch).not.toHaveBeenCalled();
    expect(ignorePulledWatchPaths.mock.calls[0]?.[0]).toEqual(["note/own.md"]);
    expect(result).toMatchObject({
      files: [],
      batch: null,
      checkpointAdvanced: true,
    });
    expect(await service.getCheckpoint()).toEqual(TARGET);
  });

  it("does not advance when changed work could not be queued", async () => {
    const context = createContext();
    const service = new GitReconciliationService(context.runtimeState);
    await service.saveCheckpoint(BASELINE, []);

    const result = await service.pullAndQueue({
      gitSync: createMockGitSync({
        getReconciliationDelta: mock(async () => incremental()),
      }),
      directorySync: createMockDirectorySync({
        queueSyncBatch: mock(async () => null),
      }),
      context,
      source: "periodic-sync",
    });

    expect(result.batch).toBeNull();
    expect(result.checkpointAdvanced).toBe(false);
    expect(await service.getCheckpoint()).toEqual(BASELINE);
  });

  it("uses a full-scan fallback and checkpoints only after its batch is durable", async () => {
    const context = createContext();
    const service = new GitReconciliationService(context.runtimeState);
    const delta: GitReconciliationDelta = {
      mode: "full",
      checkpoint: TARGET,
      reason: "repository-identity-mismatch",
    };
    const queueSyncBatch = mock(async () => ({
      batchId: "full-batch",
      operationCount: 2,
      exportOperationsCount: 0,
      importOperationsCount: 1,
      totalFiles: 1,
    }));

    const result = await service.replayAndQueue({
      gitSync: createMockGitSync({
        getReconciliationDelta: mock(async () => delta),
      }),
      directorySync: createMockDirectorySync({ queueSyncBatch }),
      context,
      source: "startup-replay",
    });

    expect(queueSyncBatch).toHaveBeenCalledWith(
      context,
      "startup-replay",
      undefined,
    );
    expect(result.mode).toBe("full");
    expect(await service.getCheckpoint()).toEqual(TARGET);
  });

  it("queues every file past an existing checkpoint when asked for a full reconciliation", async () => {
    const context = createContext();
    const service = new GitReconciliationService(context.runtimeState);
    await service.saveCheckpoint(BASELINE, []);
    const getReconciliationDelta = mock(
      async (
        checkpoint?: GitReconciliationCheckpoint,
      ): Promise<GitReconciliationDelta> =>
        checkpoint
          ? incremental()
          : { mode: "full", checkpoint: TARGET, reason: "missing-checkpoint" },
    );
    const queueSyncBatch = mock(async () => ({
      batchId: "full-batch",
      operationCount: 2,
      exportOperationsCount: 0,
      importOperationsCount: 1,
      totalFiles: 1,
    }));

    const result = await service.pullAndQueue({
      gitSync: createMockGitSync({ getReconciliationDelta }),
      directorySync: createMockDirectorySync({ queueSyncBatch }),
      context,
      source: "initial-sync",
      full: true,
    });

    expect(getReconciliationDelta).toHaveBeenCalledWith(undefined);
    expect(queueSyncBatch).toHaveBeenCalledWith(
      context,
      "initial-sync",
      undefined,
    );
    expect(result.mode).toBe("full");
    expect(await service.getCheckpoint()).toEqual(TARGET);
  });

  it("advances a no-change checkpoint without allocating a batch", async () => {
    const context = createContext();
    const service = new GitReconciliationService(context.runtimeState);
    await service.saveCheckpoint(BASELINE, []);
    const queueSyncBatch = mock(async () => {
      throw new Error("no batch expected");
    });

    const result = await service.pullAndQueue({
      gitSync: createMockGitSync({
        getReconciliationDelta: mock(async () =>
          incremental({ files: [], deletedFiles: [] }),
        ),
      }),
      directorySync: createMockDirectorySync({ queueSyncBatch }),
      context,
      source: "periodic-sync",
    });

    expect(queueSyncBatch).not.toHaveBeenCalled();
    expect(result.checkpointAdvanced).toBe(true);
    expect(await service.getCheckpoint()).toEqual(TARGET);
  });

  const RENAMED: Partial<
    Extract<GitReconciliationDelta, { mode: "incremental" }>
  > = {
    files: ["old.md", "new.md", "taken.md", "other.md"],
    deletedFiles: ["old.md", "taken.md"],
    renames: [
      { from: "old.md", to: "new.md" },
      { from: "taken.md", to: "other.md" },
    ],
  };

  it("queues only what the renames it settled leave to do", async () => {
    const context = createContext();
    const service = new GitReconciliationService(context.runtimeState);
    await service.saveCheckpoint(BASELINE, []);
    const queueSyncBatch = mock(async () => QUEUED);
    const directorySync = createMockDirectorySync({
      queueSyncBatch,
      settleRenames: mock(async () => [{ from: "old.md", to: "new.md" }]),
    });

    await service.pullAndQueue({
      gitSync: createMockGitSync({
        getReconciliationDelta: mock(async () => incremental(RENAMED)),
      }),
      directorySync,
      context,
      source: "periodic-sync",
    });

    // The renamed file is still imported, for an edit made with the rename.
    expect(queueSyncBatch).toHaveBeenCalledWith(
      context,
      "periodic-sync",
      { batchId: expect.any(String) },
      ["new.md", "taken.md", "other.md"],
      ["taken.md"],
    );
    expect(directorySync.recordPendingPullDeletes).toHaveBeenCalledWith(
      ["taken.md"],
      expect.any(String),
    );
  });

  it("leaves renames to the next sync while plugins still register", async () => {
    const context = createContext();
    const service = new GitReconciliationService(context.runtimeState);
    await service.saveCheckpoint(BASELINE, []);
    const settleRenames = mock(async () => []);
    const settleMovedFiles = mock(async () => {});
    const queueSyncBatch = mock(async () => QUEUED);
    const getReconciliationDelta = mock(
      async (
        checkpoint?: GitReconciliationCheckpoint,
      ): Promise<GitReconciliationDelta> =>
        checkpoint
          ? incremental(RENAMED)
          : { mode: "full", checkpoint: TARGET, reason: "missing-checkpoint" },
    );
    const options = {
      gitSync: createMockGitSync({ getReconciliationDelta }),
      directorySync: createMockDirectorySync({
        queueSyncBatch,
        settleRenames,
        settleMovedFiles,
      }),
      context,
      source: "startup-replay",
    };

    await service.replayAndQueue({ ...options, entityTypesIncomplete: true });
    expect(settleRenames).not.toHaveBeenCalled();
    expect(queueSyncBatch).not.toHaveBeenCalled();

    const next = await service.pullAndQueue(options);
    expect(next.mode).toBe("full");
    expect(settleMovedFiles).toHaveBeenCalledTimes(1);
  });

  it("replays from the persisted checkpoint after service reconstruction", async () => {
    const runtimeState = createMockShell().getRuntimeState();
    const context = {
      ...createMockServicePluginContext(),
      runtimeState,
    };
    await new GitReconciliationService(runtimeState).saveCheckpoint(
      BASELINE,
      [],
    );
    const queueSyncBatch = mock(async () => ({
      batchId: "replayed-batch",
      operationCount: 1,
      exportOperationsCount: 0,
      importOperationsCount: 1,
      totalFiles: 2,
    }));

    const restartedService = new GitReconciliationService(runtimeState);
    await restartedService.replayAndQueue({
      gitSync: createMockGitSync({
        getReconciliationDelta: mock(async (checkpoint) => {
          expect(checkpoint).toEqual(BASELINE);
          return incremental();
        }),
      }),
      directorySync: createMockDirectorySync({ queueSyncBatch }),
      context,
      source: "startup-replay",
    });

    expect(queueSyncBatch).toHaveBeenCalledTimes(1);
    expect(await restartedService.getCheckpoint()).toEqual(TARGET);
  });

  it("replays a remote merge that completed before its batch was queued", async () => {
    const root = mkdtempSync(join(tmpdir(), "git-reconciliation-restart-"));
    const remoteDir = join(root, "remote.git");
    const dataDir = join(root, "brain-data");
    const writerDir = join(root, "writer");
    mkdirSync(remoteDir);
    mkdirSync(dataDir);
    await runGit(["init", "--bare", "--initial-branch=main"], remoteDir);
    const gitSync = await createBrokerGitSync({
      logger: createContext().logger,
      dataDir,
      gitUrl: remoteDir,
      authorName: "Test",
      authorEmail: "test@example.com",
    });

    try {
      await gitSync.initialize();
      writeFileSync(join(dataDir, "baseline.md"), "# Baseline");
      await gitSync.commit("baseline");
      await gitSync.push();

      const runtimeState = createMockShell().getRuntimeState();
      const context = {
        ...createMockServicePluginContext(),
        runtimeState,
      };
      const beforeCrash = new GitReconciliationService(runtimeState);
      await beforeCrash.saveCheckpoint(
        checkpointOf(await gitSync.getReconciliationDelta(undefined)),
        [],
      );

      await runGit(["clone", remoteDir, writerDir], root);
      writeFileSync(join(writerDir, "remote-after-checkpoint.md"), "# Remote");
      await runGit(["add", "-A"], writerDir);
      await runGit(
        [
          "-c",
          "user.name=Test",
          "-c",
          "user.email=test@example.com",
          "commit",
          "-m",
          "remote after checkpoint",
        ],
        writerDir,
      );
      await runGit(["push"], writerDir);

      // Simulate process loss after Git changed HEAD but before durable enqueue.
      await gitSync.pull();

      const queueSyncBatch = mock(async () => ({
        batchId: "recovered-batch",
        operationCount: 1,
        exportOperationsCount: 0,
        importOperationsCount: 1,
        totalFiles: 1,
      }));
      const restarted = new GitReconciliationService(runtimeState);
      const result = await restarted.replayAndQueue({
        gitSync,
        directorySync: createMockDirectorySync({ queueSyncBatch }),
        context,
        source: "startup-replay",
      });

      expect(result.mode).toBe("incremental");
      expect(result.files).toContain("remote-after-checkpoint.md");
      expect(queueSyncBatch).toHaveBeenCalledWith(
        context,
        "startup-replay",
        { batchId: expect.any(String) },
        ["remote-after-checkpoint.md"],
        [],
      );
      const current = await gitSync.getReconciliationDelta(undefined);
      expect(await restarted.getCheckpoint()).toEqual(checkpointOf(current));
    } finally {
      await gitSync.cleanup();
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("records the remote texts a pull hands back and acknowledges the ones it recorded", async () => {
    const { context } = createTypedContext(["doc"]);
    const service = new GitReconciliationService(context.runtimeState);
    const conflicts = [
      { id: "a".repeat(64), path: "doc/a.md", text: "Remote a\n" },
      { id: "b".repeat(64), path: "doc/b.md", text: "Remote b\n" },
    ];
    const recordPullConflicts = mock(async () => ["a".repeat(64)]);
    const acknowledgePullConflicts = mock(async () => {});

    await service.pullAndQueue({
      gitSync: createMockGitSync({
        pull: mock(async () => ({ files: [], conflicts })),
        acknowledgePullConflicts,
        getReconciliationDelta: fullOrIncremental(),
      }),
      directorySync: createMockDirectorySync({
        queueSyncBatch: mock(async () => QUEUED),
        recordPullConflicts,
      }),
      context,
      source: "periodic-sync",
    });

    expect(recordPullConflicts).toHaveBeenCalledWith(conflicts);
    expect(acknowledgePullConflicts).toHaveBeenCalledWith(["a".repeat(64)]);
  });
});

describe("GitReconciliationService history purge", () => {
  const purgedTypes = (
    types: Record<string, "kept" | "purged">,
  ): ReturnType<typeof createTypedContext> =>
    createTypedContext(Object.keys(types));

  it("purges the folders of the types whose deleted history goes, and keeps the checkpoint on the rewritten history", async () => {
    const { context } = purgedTypes({ talk: "purged", note: "kept" });
    context.entityService.getEntityTypeConfig = mock((type: string) =>
      type === "talk" ? { deletedHistory: "purged" as const } : {},
    );
    const service = new GitReconciliationService(createContext().runtimeState);
    await service.saveCheckpoint(BASELINE);
    const purgeDeletedHistory = mock(async () => ({
      purged: ["talk/gone.md"],
      checkpoint: TARGET,
    }));
    const gitSync = createMockGitSync({ purgeDeletedHistory });

    const purged = await service.purgeDeletedHistory({
      gitSync,
      context,
      deletedBefore: 1_000,
    });

    expect(purged).toEqual(["talk/gone.md"]);
    expect(purgeDeletedHistory).toHaveBeenCalledWith({
      directories: ["talk/"],
      deletedBefore: 1_000,
      checkpoint: BASELINE,
    });
    expect(await service.getCheckpoint()).toEqual(TARGET);
  });

  it("asks nothing of Git when no type purges its deleted history", async () => {
    const { context } = purgedTypes({ note: "kept" });
    context.entityService.getEntityTypeConfig = mock(() => ({}));
    const service = new GitReconciliationService(createContext().runtimeState);
    const purgeDeletedHistory = mock(async () => ({
      purged: [],
      checkpoint: null,
    }));

    await service.purgeDeletedHistory({
      gitSync: createMockGitSync({ purgeDeletedHistory }),
      context,
      deletedBefore: 1_000,
    });

    expect(purgeDeletedHistory).not.toHaveBeenCalled();
  });

  it("rescans rather than keep a checkpoint the rewrite could not carry over", async () => {
    const { context } = purgedTypes({ talk: "purged" });
    context.entityService.getEntityTypeConfig = mock(() => ({
      deletedHistory: "purged" as const,
    }));
    const service = new GitReconciliationService(createContext().runtimeState);
    await service.saveCheckpoint(BASELINE, ["talk"]);
    const getReconciliationDelta = fullOrIncremental();
    const gitSync = createMockGitSync({
      purgeDeletedHistory: mock(async () => ({
        purged: ["talk/gone.md"],
        checkpoint: null,
      })),
      getReconciliationDelta,
    });

    await service.purgeDeletedHistory({ gitSync, context, deletedBefore: 0 });
    await service.replayAndQueue({
      gitSync,
      directorySync: createMockDirectorySync(),
      context,
      source: "test",
    });

    expect(getReconciliationDelta).toHaveBeenCalledWith(undefined);
  });
});

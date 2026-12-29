import {
  createMockServicePluginContext,
  createMockShell,
} from "@brains/plugins/test";
import type { BatchJobStatus, ServicePluginContext } from "@brains/plugins";
import {
  createMockProgressReporter,
  createSilentLogger,
} from "@brains/test-utils";
import { Effect } from "@brains/utils/effect";
import { TestClock } from "@brains/utils/effect/test";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DirectoryImportJobHandler } from "../src/handlers/directoryImportJobHandler";
import { DirectorySyncOperationStatusService } from "../src/lib/directory-sync-operation-status";
import { DirectorySyncRuntime } from "../src/lib/directory-sync-runtime";
import { setupPeriodicGitSync } from "../src/lib/git-periodic-sync";
import { createImportResult } from "../src/lib/import-result";
import type { ImportResult } from "../src/types";
import { createMockDirectorySync, createMockGitSync } from "./fixtures";

let syncPath: string;

beforeEach(async () => {
  syncPath = await mkdtemp(join(tmpdir(), "directory-sync-run-"));
  await mkdir(join(syncPath, "post"));
  await writeFile(join(syncPath, "post", "broken.md"), "broken");
  await writeFile(join(syncPath, "post", "held.md.invalid"), "held");
});

afterEach(async () => {
  await rm(syncPath, { recursive: true, force: true });
});

const batches = new Map<string, BatchJobStatus["status"]>();

function createContext(): ServicePluginContext {
  const context = createMockServicePluginContext();
  return {
    ...context,
    runtimeState: createMockShell().getRuntimeState(),
    jobs: {
      ...context.jobs,
      getBatchStatus: async (batchId): Promise<BatchJobStatus | null> => {
        const status = batches.get(batchId);
        return status
          ? {
              batchId,
              totalOperations: 2,
              completedOperations: 2,
              failedOperations: 0,
              errors: [],
              status,
            }
          : null;
      },
    },
  };
}

function createStatus(
  context: ServicePluginContext,
): DirectorySyncOperationStatusService {
  return new DirectorySyncOperationStatusService(
    context.runtimeState,
    context.jobs,
    context.logger,
    syncPath,
  );
}

/** Run one import job of a batch, answering with `result`. */
async function importJob(
  context: ServicePluginContext,
  status: DirectorySyncOperationStatusService,
  batchId: string,
  paths: string[],
  result: Partial<ImportResult>,
): Promise<void> {
  const handler = new DirectoryImportJobHandler(
    createSilentLogger(),
    context,
    createMockDirectorySync({
      importEntitiesWithProgress: async () => ({
        ...createImportResult(),
        ...result,
      }),
    }),
    status,
  );
  await handler.process(
    {
      paths: paths.map((path) => join(syncPath, path)),
      projectionBatch: {
        operationId: batchId,
        rootJobId: batchId,
        childKey: paths.join(),
        expectedChildren: 2,
      },
    },
    `job-${paths.join()}`,
    createMockProgressReporter(),
  );
}

const broken = {
  failed: 1,
  errors: [{ path: "post/broken.md", error: "No title" }],
};

describe("the issues an import leaves", () => {
  it("stand while another job of the same batch imports its own files cleanly", async () => {
    const context = createContext();
    const status = createStatus(context);

    await importJob(
      context,
      status,
      "batch-1",
      ["post/broken.md", "post/held.md"],
      { ...broken, quarantined: 1, quarantinedFiles: ["post/held.md"] },
    );
    await importJob(context, status, "batch-1", ["post/good.md"], {
      imported: 1,
    });

    expect(
      (await status.getSnapshot()).issues.map(({ kind, path }) => ({
        kind,
        path,
      })),
    ).toEqual([
      { kind: "quarantined", path: "post/held.md" },
      { kind: "import", path: "post/broken.md" },
    ]);
  });

  it("go once their own file imports", async () => {
    const context = createContext();
    const status = createStatus(context);
    await importJob(context, status, "batch-1", ["post/broken.md"], broken);

    await importJob(context, status, "batch-2", ["post/broken.md"], {
      imported: 1,
    });

    expect((await status.getSnapshot()).issues).toEqual([]);
  });

  it("go once their file is gone", async () => {
    const context = createContext();
    const status = createStatus(context);
    await importJob(context, status, "batch-1", ["post/broken.md"], broken);
    await rm(join(syncPath, "post", "broken.md"));

    await importJob(context, status, "batch-2", ["post/good.md"], {
      imported: 1,
    });

    expect((await status.getSnapshot()).issues).toEqual([]);
  });

  it("that name no file go once a whole batch imported", async () => {
    const context = createContext();
    const status = createStatus(context);
    batches.set("batch-1", "processing");
    await status.recordIssue({ kind: "import", message: "The worker died" });
    const runId = await status.startRun("manual", "scanning");
    if (!runId) throw new Error("Expected a tracked run");
    await status.attachBatch(runId, "batch-1");

    await importJob(context, status, "batch-1", ["post/good.md"], {
      imported: 1,
    });
    expect((await status.getSnapshot()).issues).toHaveLength(1);
    batches.set("batch-1", "completed");

    expect((await status.getSnapshot()).issues).toEqual([]);
  });
});

describe("a sync run", () => {
  it("counts only the imports of its own batch", async () => {
    const context = createContext();
    const status = createStatus(context);
    batches.set("batch-1", "processing");
    const runId = await status.startRun("manual", "scanning");
    if (!runId) throw new Error("Expected a tracked run");
    await status.attachBatch(runId, "batch-1");

    await importJob(context, status, "batch-1", ["post/good.md"], {
      imported: 1,
    });
    await importJob(context, status, "batch-2", ["post/broken.md"], broken);

    expect((await status.getSnapshot()).activeRun).toMatchObject({
      imported: 1,
      failed: 0,
    });
  });

  it("makes way for the next once its batch has ended, though nobody read it", async () => {
    const context = createContext();
    const status = createStatus(context);
    const finished = await status.startRun("periodic", "pulling");
    if (!finished) throw new Error("Expected a tracked run");
    await status.attachBatch(finished, "batch-ended");
    batches.set("batch-ended", "completed");

    const next = await status.startRun("periodic", "pulling");

    expect(next).toBeString();
    expect(await status.getSnapshot()).toMatchObject({
      activeRun: { id: next },
      recentRuns: [{ id: finished, outcome: "succeeded" }],
    });
  });

  it("that could not start still has its Git failure recorded", async () => {
    const context = createContext();
    const status = createStatus(context);
    batches.set("batch-long", "processing");
    const importing = await status.startRun("manual", "scanning");
    if (!importing) throw new Error("Expected a tracked run");
    await status.attachBatch(importing, "batch-long");

    await Effect.runPromise(
      Effect.gen(function* () {
        const clock = yield* TestClock.testClockWith(Effect.succeed);
        const runtime = new DirectorySyncRuntime({ clock });
        setupPeriodicGitSync({
          gitSync: createMockGitSync(),
          directorySync: createMockDirectorySync(),
          context,
          intervalMinutes: 0.001,
          logger: createSilentLogger(),
          runtime,
          operationStatus: status,
          reconciliation: {
            pullAndQueue: async () => {
              throw new Error("The remote refused the connection");
            },
          },
        });
        yield* TestClock.adjust(60);
        yield* Effect.promise(() => runtime.close());
      }).pipe(Effect.provide(TestClock.layer())),
    );

    const snapshot = await status.getSnapshot();
    expect(snapshot.activeRun?.id).toBe(importing);
    expect(snapshot.issues).toMatchObject([
      { kind: "git", message: "The remote refused the connection" },
    ]);
  });
});

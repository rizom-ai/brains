import {
  createMockServicePluginContext,
  createMockShell,
} from "@brains/plugins/test";
import { describe, expect, it, mock } from "bun:test";
import { mkdtemp, rm, symlink, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BatchJobManager, JobQueueService } from "@brains/job-queue";
import { migrateJobQueue } from "@brains/job-queue/migrate";
import { createTestDatabase } from "@brains/test-utils";
import type {
  BatchJobStatus,
  JobInfo,
  ServicePluginContext,
} from "@brains/plugins";
import { z } from "@brains/utils/zod";
import { DirectorySyncOperationStatusService } from "../src/lib/directory-sync-operation-status";
import { GIT_CONNECT_REFUSED_AT_SYNC } from "../src/lib/git-connect-refusal";

function createContext(): ServicePluginContext {
  return {
    ...createMockServicePluginContext(),
    runtimeState: createMockShell().getRuntimeState(),
  };
}

function createService(
  context: ServicePluginContext,
  options?: {
    now?: () => number;
    inactivityTimeoutMs?: number;
    staleGraceMs?: number;
    progressPersistenceIntervalMs?: number;
  },
  syncPath: string = "/srv/brain-data",
): DirectorySyncOperationStatusService {
  return new DirectorySyncOperationStatusService(
    context.runtimeState,
    context.jobs,
    context.logger,
    syncPath,
    options,
  );
}

describe("DirectorySyncOperationStatusService", () => {
  // Five recent runs are kept, and periodic syncs push a start's import out
  // within minutes; the last startup import is kept on its own, so the status
  // can still say how the brain's last start went.
  it("keeps the last startup import after later runs push it out of the recent ones", async () => {
    const service = createService(createContext());
    const startup = await service.startRun("startup", "importing");
    if (!startup) throw new Error("Expected a tracked run");
    await service.failRun(startup, "1 file could not be imported", "import");
    for (const _ of Array.from({ length: 6 })) {
      const run = await service.startRun("periodic", "importing");
      if (!run) throw new Error("Expected a tracked run");
      await service.completeRun(run, "Nothing to import");
    }

    const snapshot = await service.getSnapshot();
    expect(snapshot.recentRuns.some((run) => run.source === "startup")).toBe(
      false,
    );
    expect(snapshot.lastStartupRun).toMatchObject({
      source: "startup",
      outcome: "failed",
      summary: "1 file could not be imported",
    });
  });

  describe("the files that could not be exported", () => {
    const failed = (
      entityType: string,
      entityId: string,
    ): { entityType: string; entityId: string; error: string } => ({
      entityType,
      entityId,
      error: "disk unavailable",
    });
    const paths = async (
      service: DirectorySyncOperationStatusService,
    ): Promise<(string | undefined)[]> =>
      (await service.getSnapshot()).issues.map(({ path }) => path).sort();

    it("stay on the list through an export of other types", async () => {
      const service = createService(createContext());
      await service.addExportResult({
        exported: 0,
        failed: 2,
        errors: [failed("note", "plan"), failed("doc", "guide")],
      });

      await service.addExportResult({ exported: 1, failed: 0, errors: [] }, [
        "doc",
      ]);
      expect(await paths(service)).toEqual(["note/plan.md"]);

      await service.addExportResult({ exported: 2, failed: 0, errors: [] });
      expect(await paths(service)).toEqual([]);
    });

    it("leave the list when they are exported, while another still fails", async () => {
      const service = createService(createContext());
      await service.addExportResult({
        exported: 0,
        failed: 2,
        errors: [failed("note", "plan"), failed("note", "idea")],
      });

      await service.addExportResult({
        exported: 1,
        failed: 1,
        errors: [failed("note", "idea")],
      });

      expect(await paths(service)).toEqual(["note/idea.md"]);
    });
  });

  // A refusal stands until a Git run connects: one recorded by a refused
  // start, which then runs without Git, outlasts every run that does not pull.
  it("keeps a refused connection standing until a Git run gets past its pull", async () => {
    const service = createService(createContext());
    const refused = await service.startRun("manual", "pulling");
    if (!refused) throw new Error("Expected a tracked run");
    await service.failRun(
      refused,
      `Failed to sync: ${GIT_CONNECT_REFUSED_AT_SYNC}`,
    );
    expect(
      (await service.getSnapshot()).issues.map(({ kind }) => kind),
    ).toEqual(["connection"]);
    expect(await service.connectionRefusal()).toContain(
      GIT_CONNECT_REFUSED_AT_SYNC,
    );

    for (const _ of Array.from({ length: 10 })) {
      const watched = await service.startRun("watcher", "importing");
      if (!watched) throw new Error("Expected a tracked run");
      await service.failRun(watched, "A file could not be imported", "import");
    }
    const imported = await service.startRun("watcher", "importing");
    if (!imported) throw new Error("Expected a tracked run");
    await service.completeRun(imported, "Imported");
    expect(await service.connectionRefusal()).toContain(
      GIT_CONNECT_REFUSED_AT_SYNC,
    );

    const pulled = await service.startRun("periodic", "pulling");
    if (!pulled) throw new Error("Expected a tracked run");
    await service.markScanning(pulled);
    expect(await service.connectionRefusal()).toBeUndefined();
  });

  it("records bounded, relative quarantine attention and run metrics", async () => {
    const context = createContext();
    const service = createService(context);
    await service.initialize();
    const runId = await service.startRun("manual", "importing");
    if (!runId) throw new Error("Expected a tracked run");

    await service.addImportResult({
      imported: 2,
      skipped: 1,
      failed: 0,
      quarantined: 1,
      quarantinedFiles: ["/srv/brain-data/post/broken.md.invalid"],
      errors: [],
      jobIds: [],
    });
    await service.completeRun(runId, "Import complete");

    const snapshot = await service.getSnapshot();
    expect(snapshot.activeRun).toBeUndefined();
    expect(snapshot.recentRuns[0]).toMatchObject({
      source: "manual",
      outcome: "attention",
      imported: 2,
      skipped: 1,
      quarantined: 1,
    });
    expect(snapshot.issues[0]).toMatchObject({
      kind: "quarantined",
      path: "post/broken.md.invalid",
    });
    expect(JSON.stringify(snapshot)).not.toContain("/srv/brain-data");
  });

  it("follows a real queue batch across a serving process restart", async () => {
    const context = createContext();
    const db = await createTestDatabase({
      prefix: "directory-sync-restart-",
      filename: "jobs.db",
      migrate: (url) => migrateJobQueue({ url }, context.logger),
    });
    const open = (
      mode: "validation-only" | "execution-only",
    ): JobQueueService => {
      const queue = db.track(
        JobQueueService.createFresh({ url: db.url }, context.logger, {
          handlerRegistrationMode: mode,
        }),
      );
      queue.registerHandler("sync:import", {
        validateAndParse: (data) => data,
        process: async () => {},
      });
      return queue;
    };
    const producer = open("validation-only");
    const batches = BatchJobManager.createFresh(producer, context.logger);
    try {
      context.jobs.getBatchStatus = batches.getBatchStatus.bind(batches);
      const serving = createService(context);
      const runId = await serving.startRun("startup", "importing");
      if (!runId) throw new Error("Expected an import run");
      const batchId = await batches.enqueueBatch(
        [{ type: "sync:import", data: { path: "note.md" } }],
        {
          source: "directory-sync",
          metadata: { operationType: "file_operations" },
        },
        "import-batch",
      );
      await serving.attachBatch(runId, batchId);
      await batches.stop();
      producer.close();
      const worker = open("execution-only");
      const job = await worker.dequeue();
      if (!job?.attemptId) throw new Error("Expected an import attempt");
      const reader = BatchJobManager.createFresh(
        open("validation-only"),
        context.logger,
      );
      context.jobs.getBatchStatus = reader.getBatchStatus.bind(reader);
      const restarted = createService(context);
      await restarted.initialize();
      expect((await restarted.getSnapshot()).activeRun).toMatchObject({
        id: runId,
        batchId,
      });
      await worker.complete(job.id, {}, job.attemptId);
      const snapshot = await restarted.getSnapshot();
      expect(snapshot.activeRun).toBeUndefined();
      expect(snapshot.recentRuns[0]).toMatchObject({
        id: runId,
        summary: "1 sync operations completed",
      });
    } finally {
      await batches.stop();
      await db.cleanup();
    }
  });

  it("keeps the existing failure for an unrecoverable pre-upgrade batch", async () => {
    const context = createContext();
    const serving = createService(context);
    const runId = await serving.startRun("startup", "importing");
    if (!runId) throw new Error("Expected an import run");
    await serving.attachBatch(runId, "legacy");
    context.jobs.getBatchStatus = mock(async () => null);
    const restarted = createService(context);
    await restarted.initialize();
    expect((await restarted.getSnapshot()).recentRuns[0]).toMatchObject({
      outcome: "failed",
      summary: "The active sync batch could not be recovered after restart",
    });
  });

  it("leaves the serving process's run alone when a worker process starts", async () => {
    const context = createContext();
    const serving = createService(context);
    await serving.initialize();
    const runId = await serving.startRun("startup", "pulling");
    if (!runId) throw new Error("Expected a tracked run");
    await serving.attachBatch(runId, "startup-batch");
    context.jobs.getBatchStatus = mock(async () => null);

    const worker = createService(context);
    expect(await worker.initialize({ executionOnly: true })).toBeUndefined();

    // Read back through a process that can still see the batch.
    const stored = await createService({
      ...context,
      jobs: {
        ...context.jobs,
        getBatchStatus: mock(async (): Promise<BatchJobStatus> => ({
          batchId: "startup-batch",
          totalOperations: 1,
          completedOperations: 0,
          failedOperations: 0,
          errors: [],
          status: "processing",
        })),
      },
    }).getSnapshot();
    expect(stored.activeRun).toMatchObject({
      id: runId,
      batchId: "startup-batch",
    });
    expect(stored.recentRuns).toEqual([]);
  });

  it("records skipped import issues without counting them as failures", async () => {
    const context = createContext();
    const service = createService(context);
    await service.initialize();

    await service.addImportResult({
      imported: 0,
      skipped: 1,
      failed: 0,
      quarantined: 0,
      quarantinedFiles: [],
      errors: [],
      issues: [
        {
          path: "/srv/brain-data/note/oversized.md",
          message: "File is 9 bytes; import limit is 8 bytes",
        },
      ],
      jobIds: [],
    });

    const snapshot = await service.getSnapshot();
    expect(snapshot.issues[0]).toMatchObject({
      kind: "import",
      path: "note/oversized.md",
      message: "File is 9 bytes; import limit is 8 bytes",
    });
  });

  it("keeps the issue of a link that leads nowhere until the link is gone", async () => {
    const syncPath = await mkdtemp(join(tmpdir(), "status-link-"));
    await symlink(join(syncPath, "nowhere"), join(syncPath, "leak.md"));
    const service = createService(createContext(), undefined, syncPath);
    await service.initialize();
    const nothing = {
      imported: 0,
      skipped: 0,
      failed: 0,
      quarantined: 0,
      quarantinedFiles: [],
      errors: [],
      jobIds: [],
    };
    const other = { batchId: "other", paths: ["other.md"] };
    await service.addImportResult({
      ...nothing,
      skipped: 1,
      issues: [{ path: "leak.md", message: "leak.md is a symbolic link" }],
    });

    await service.addImportResult(nothing, other);
    expect((await service.getSnapshot()).issues).toMatchObject([
      { path: "leak.md" },
    ]);

    await unlink(join(syncPath, "leak.md"));
    await service.addImportResult(nothing, other);
    expect((await service.getSnapshot()).issues).toEqual([]);
    await rm(syncPath, { recursive: true, force: true });
  });

  it("keeps what a pull said of a document's details through its own import, until the next one", async () => {
    const syncPath = await mkdtemp(join(tmpdir(), "status-details-"));
    const details = "contract.pdf.meta.json";
    await writeFile(join(syncPath, details), "{}");
    let now = Date.parse("2027-01-01T10:00:00.000Z");
    const service = createService(
      createContext(),
      { now: () => now },
      syncPath,
    );
    await service.initialize();
    const nothing = {
      imported: 0,
      skipped: 0,
      failed: 0,
      quarantined: 0,
      quarantinedFiles: [],
      errors: [],
      jobIds: [],
    };
    const document = { batchId: "batch", paths: ["contract.pdf"] };
    const paths = async (): Promise<(string | undefined)[]> =>
      (await service.getSnapshot()).issues.map(({ path }) => path);
    const pull = await service.startRun("periodic", "importing");
    if (!pull) throw new Error("Expected a tracked run");
    now += 1_000;
    await service.recordIssue({
      kind: "import",
      path: details,
      message: "Lost",
    });

    await service.addImportResult(nothing, document);
    await service.completeRun(pull, "Pulled");
    expect(await paths()).toEqual([details]);

    now += 1_000;
    await service.addImportResult(nothing, { ...document, paths: ["b.md"] });
    expect(await paths()).toEqual([details]);
    await service.startRun("watcher", "importing");
    await service.addImportResult(nothing, document);
    expect(await paths()).toEqual([]);
    await rm(syncPath, { recursive: true, force: true });
  });

  it("reconciles a completed Git request through its terminal import batch", async () => {
    const base = createContext();
    const getStatus = mock(async (): Promise<JobInfo> => ({
      id: "job-1",
      type: "sync-request",
      data: "{}",
      status: "completed" as const,
      source: null,
      priority: 3,
      retryCount: 0,
      maxRetries: 0,
      lastError: null,
      lastErrorPublic: null,
      createdAt: Date.now(),
      scheduledFor: Date.now(),
      startedAt: Date.now(),
      completedAt: Date.now(),
      attemptId: "attempt-1",
      workerSlotId: "worker-a",
      workerSessionId: "session-a",
      leaseExpiresAt: Date.now(),
      attemptHeartbeatAt: Date.now(),
      runtimeUpdatedAt: Date.now(),
      progress: null,
      metadata: {
        rootJobId: "job-1",
        operationType: "file_operations",
      },
      result: JSON.stringify({
        gitPulled: true,
        batchQueued: true,
        batchId: "batch-1",
        importOperations: 2,
        totalFiles: 5,
      }),
    }));
    const getBatchStatus = mock(async (): Promise<BatchJobStatus> => ({
      batchId: "batch-1",
      totalOperations: 2,
      completedOperations: 2,
      failedOperations: 0,
      errors: [],
      status: "completed" as const,
    }));
    const context = {
      ...base,
      jobs: { ...base.jobs, getStatus, getBatchStatus },
    };
    const service = createService(context);
    await service.initialize();
    const runId = await service.startRun("manual", "pulling");
    if (!runId) throw new Error("Expected a tracked run");
    await service.attachJob(runId, "job-1");

    const snapshot = await service.getSnapshot();
    expect(getStatus).toHaveBeenCalledWith("job-1");
    expect(getBatchStatus).toHaveBeenCalledWith("batch-1");
    expect(snapshot.activeRun).toBeUndefined();
    expect(snapshot.recentRuns[0]).toMatchObject({
      id: runId,
      outcome: "succeeded",
      summary: "2 sync operations completed",
    });
  });

  it("migrates an active run from before durable progress tracking", async () => {
    const context = createContext();
    const legacyStore = context.runtimeState.scoped<unknown>({
      namespace: "directory-sync.operation-status",
      schema: z.unknown(),
    });
    await legacyStore.set("current", {
      activeRun: {
        id: "legacy-run",
        source: "periodic",
        state: "pulling",
        startedAt: "2025-01-01T00:00:00.000Z",
        imported: 0,
        skipped: 0,
        failed: 0,
        quarantined: 0,
        exported: 0,
      },
      recentRuns: [],
      issues: [],
    });

    const service = createService(context);
    expect(await service.initialize()).toMatchObject({
      id: "legacy-run",
      lastProgressAt: "2025-01-01T00:00:00.000Z",
    });
  });

  it("persists progress at phase boundaries and throttles output progress", async () => {
    const context = createContext();
    let now = 1_000;
    const service = createService(context, {
      now: () => now,
      progressPersistenceIntervalMs: 100,
    });
    await service.initialize();
    const runId = await service.startRun("manual", "pulling");
    if (!runId) throw new Error("Expected a tracked run");

    expect((await service.getSnapshot()).activeRun?.lastProgressAt).toBe(
      "1970-01-01T00:00:01.000Z",
    );

    now = 1_050;
    await service.markProgress(runId);
    expect((await service.getSnapshot()).activeRun?.lastProgressAt).toBe(
      "1970-01-01T00:00:01.000Z",
    );

    now = 1_100;
    await service.markProgress(runId);
    expect((await service.getSnapshot()).activeRun?.lastProgressAt).toBe(
      "1970-01-01T00:00:01.100Z",
    );

    now = 1_125;
    await service.markScanning(runId);
    expect((await service.getSnapshot()).activeRun).toMatchObject({
      state: "scanning",
      lastProgressAt: "1970-01-01T00:00:01.125Z",
    });
  });

  it("classifies stale pulls from progress age without mutating run state", async () => {
    const context = createContext();
    let now = 10_000;
    const service = createService(context, {
      now: () => now,
      inactivityTimeoutMs: 1_000,
      staleGraceMs: 250,
    });
    await service.initialize();
    const runId = await service.startRun("periodic", "pulling");
    if (!runId) throw new Error("Expected a tracked run");

    now = 11_250;
    expect(await service.getOperationalHealth()).toEqual({
      status: "healthy",
      message: "No stale directory Git pull",
    });

    now = 11_251;
    expect(await service.getOperationalHealth()).toEqual({
      status: "degraded",
      message: "Directory Git pull has made no progress for 1251ms",
      details: {
        runId,
        source: "periodic",
        state: "pulling",
        lastProgressAt: "1970-01-01T00:00:10.000Z",
        inactivityMs: 1_251,
        staleAfterMs: 1_250,
      },
    });
    expect((await service.getSnapshot()).activeRun).toMatchObject({
      id: runId,
      state: "pulling",
      lastProgressAt: "1970-01-01T00:00:10.000Z",
    });
  });

  it("only applies stale-pull health to a processing Git job", async () => {
    const base = createContext();
    let jobStatus: JobInfo["status"] = "pending";
    const job: JobInfo = {
      id: "job-health",
      type: "sync-request",
      data: "{}",
      status: "pending",
      source: null,
      priority: 3,
      retryCount: 0,
      maxRetries: 0,
      lastError: null,
      lastErrorPublic: null,
      createdAt: 1,
      scheduledFor: 1,
      startedAt: null,
      completedAt: null,
      attemptId: null,
      workerSlotId: null,
      workerSessionId: null,
      leaseExpiresAt: null,
      attemptHeartbeatAt: null,
      runtimeUpdatedAt: 1,
      progress: null,
      metadata: {
        rootJobId: "job-health",
        operationType: "file_operations",
      },
      result: null,
    };
    const context = {
      ...base,
      jobs: {
        ...base.jobs,
        getStatus: async (): Promise<JobInfo> => ({
          ...job,
          status: jobStatus,
        }),
      },
    };
    let now = 10_000;
    const service = createService(context, {
      now: () => now,
      inactivityTimeoutMs: 1_000,
      staleGraceMs: 250,
    });
    await service.initialize();
    const runId = await service.startRun("manual", "pulling");
    if (!runId) throw new Error("Expected a tracked run");
    await service.attachJob(runId, "job-health");
    now = 20_000;

    expect(await service.getOperationalHealth()).toMatchObject({
      status: "healthy",
    });
    jobStatus = "processing";
    expect(await service.getOperationalHealth()).toMatchObject({
      status: "degraded",
      details: { runId, inactivityMs: 10_000 },
    });
    jobStatus = "completed";
    expect(await service.getOperationalHealth()).toMatchObject({
      status: "healthy",
    });
  });

  it("preserves and records recovery of an unlinked pulling run after restart", async () => {
    const context = createContext();
    let now = 20_000;
    const first = createService(context, { now: () => now });
    await first.initialize();
    const runId = await first.startRun("manual", "pulling");
    if (!runId) throw new Error("Expected a tracked run");

    now = 25_000;
    const restarted = createService(context, { now: () => now });
    const interrupted = await restarted.initialize();

    expect(interrupted).toMatchObject({ id: runId, state: "pulling" });
    expect((await restarted.getSnapshot()).activeRun?.id).toBe(runId);

    await restarted.finishInterruptedPull(runId, {
      recovered: true,
      message:
        "Recovered https://operator:secret@example.com/org/content.git?token=hidden",
    });

    const snapshot = await restarted.getSnapshot();
    expect(snapshot.activeRun).toBeUndefined();
    expect(snapshot.recentRuns[0]).toMatchObject({
      id: runId,
      outcome: "attention",
      summary:
        "Recovered https://[redacted]@example.com/org/content.git?token=[redacted]",
    });
    expect(snapshot.issues[0]).toMatchObject({
      kind: "git",
      message:
        "Recovered https://[redacted]@example.com/org/content.git?token=[redacted]",
    });
  });

  it("does not let watcher activity replace an active manual run", async () => {
    const context = createContext();
    const service = createService(context);
    await service.initialize();
    const manualRunId = await service.startRun("manual", "pulling");

    expect(await service.startRun("watcher", "importing")).toBeUndefined();
    expect((await service.getSnapshot()).activeRun).toMatchObject({
      id: manualRunId,
      source: "manual",
      state: "pulling",
    });
  });

  it("redacts credential-bearing errors and caps terminal history", async () => {
    const context = createContext();
    const service = createService(context);
    await service.initialize();

    for (let index = 0; index < 6; index++) {
      await service.recordTerminal(
        "save",
        "succeeded",
        `Commit ${index} complete`,
      );
    }
    await service.recordIssue({
      kind: "git",
      message:
        "Failed https://operator:supersecret@example.com/org/repo.git?token=abc123",
    });

    const snapshot = await service.getSnapshot();
    expect(snapshot.recentRuns).toHaveLength(5);
    expect(JSON.stringify(snapshot)).not.toContain("supersecret");
    expect(JSON.stringify(snapshot)).not.toContain("abc123");
    expect(snapshot.issues[0]?.message).toContain("[redacted]");
  });
});

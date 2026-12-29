import {
  createMockJobQueueService,
  type MockJobQueueServiceReturns,
} from "../src/test/index";
import {
  describe,
  it,
  expect,
  beforeEach,
  afterEach,
  mock,
  spyOn,
} from "bun:test";
import { JobQueueWorker } from "../src/job-queue-worker";
import { JobQueueService } from "../src/job-queue-service";
import { createTestJobQueueDatabase } from "./helpers/test-job-queue-db";
import { createClient } from "@libsql/client";
import type {
  IJobQueueService,
  JobClaimOptions,
  JobInfo,
  JobQueueWorkerConfig,
} from "../src/types";
import {
  createMockLogger,
  createSilentLogger,
  createMockProgressReporter,
  waitUntil,
} from "@brains/test-utils";
import { createId } from "@brains/utils/id";
import type { Logger } from "@brains/utils/logger";
import { ReportedError } from "@brains/utils/error";
import type {
  IJobProgressMonitor,
  ProgressReporter,
} from "@brains/utils/progress";
import { Effect } from "@brains/utils/effect";
import type { Clock } from "@brains/utils/effect";
import { TestClock } from "@brains/utils/effect/test";
import { OperationContext } from "@brains/operation-context";
import type { ResettableAmbientScope } from "../src/job-attempt-runner";

const mockProgressReporter = createMockProgressReporter();

class MockProgressMonitor implements IJobProgressMonitor {
  start(): void {}
  async stop(): Promise<void> {}

  createProgressReporter(): ProgressReporter {
    return mockProgressReporter;
  }

  async emitJobCompletion(_jobId: string): Promise<void> {}
  async emitJobFailure(_jobId: string): Promise<void> {}

  async handleJobStatusChange(
    _jobId: string,
    _status: "completed" | "failed",
    _metadata?: Record<string, unknown>,
  ): Promise<void> {}
}

const testJob: JobInfo = {
  id: "test-job-123",
  type: "embedding",
  data: JSON.stringify({ id: "entity-123", content: "test" }),
  result: null,
  status: "processing",
  priority: 0,
  retryCount: 0,
  maxRetries: 3,
  lastError: null,
  lastErrorPublic: null,
  createdAt: Date.now(),
  scheduledFor: Date.now(),
  startedAt: Date.now(),
  completedAt: null,
  attemptId: "attempt-123",
  workerSlotId: "worker-a",
  workerSessionId: "session-a",
  leaseExpiresAt: Date.now() + 30_000,
  attemptHeartbeatAt: Date.now(),
  runtimeUpdatedAt: Date.now(),
  progress: null,
  metadata: {
    rootJobId: createId(),
    operationType: "data_processing",
  },
  source: null,
};

interface MockHandler {
  executionTimeoutMs?: number;
  process: ReturnType<typeof mock>;
  onTerminalSuccess: ReturnType<typeof mock>;
  onError: ReturnType<typeof mock>;
  onTerminalError: ReturnType<typeof mock>;
  validateAndParse: ReturnType<typeof mock>;
}

function createMockHandler(): MockHandler {
  return {
    process: mock(() => Promise.resolve({ success: true })),
    onTerminalSuccess: mock(() => Promise.resolve()),
    onError: mock(() => Promise.resolve()),
    onTerminalError: mock(() => Promise.resolve()),
    validateAndParse: mock(() => ({ id: "entity-123", content: "test" })),
  };
}

function createWorkerWithClock(
  service: IJobQueueService,
  progressMonitor: IJobProgressMonitor,
  config: JobQueueWorkerConfig,
  clock: Clock.Clock,
): JobQueueWorker {
  // createFresh already declares runtimeOptions; the cast this replaces
  // re-stated a signature that was there all along.
  return JobQueueWorker.createFresh(
    service,
    progressMonitor,
    createSilentLogger(),
    config,
    { clock },
  );
}

function createWorkerWithSingleJob(handler: MockHandler): {
  worker: JobQueueWorker;
  mockService: IJobQueueService;
} {
  let callCount = 0;
  const mockService = createMockJobQueueService({
    returns: { getHandler: handler },
  });

  spyOn(mockService, "dequeue").mockImplementation(() => {
    callCount++;
    return callCount === 1 ? Promise.resolve(testJob) : Promise.resolve(null);
  });

  const worker = JobQueueWorker.createFresh(
    mockService,
    new MockProgressMonitor(),
    createSilentLogger(),
    { pollInterval: 50 },
  );

  return { worker, mockService };
}

describe("JobQueueWorker", () => {
  let worker: JobQueueWorker;
  let mockService: IJobQueueService;
  let mockProgressMonitor: IJobProgressMonitor;

  beforeEach(() => {
    mockProgressMonitor = new MockProgressMonitor();

    mockService = createMockJobQueueService({
      returns: { getHandler: createMockHandler() },
    });

    worker = JobQueueWorker.createFresh(
      mockService,
      mockProgressMonitor,
      createSilentLogger(),
      { pollInterval: 50 },
    );
  });

  afterEach(async () => {
    if (worker.isWorkerRunning()) {
      await worker.stop();
    }
  });

  describe("Basic lifecycle", () => {
    it("should start and stop correctly", async () => {
      expect(worker.isWorkerRunning()).toBe(false);

      await worker.start();
      expect(worker.isWorkerRunning()).toBe(true);

      await worker.stop();
      expect(worker.isWorkerRunning()).toBe(false);
    });

    it("stops quietly when never started or already stopped", async () => {
      const logger = createMockLogger();
      worker = JobQueueWorker.createFresh(
        mockService,
        mockProgressMonitor,
        logger,
        { pollInterval: 50 },
      );
      await worker.stop();
      await worker.start();
      await worker.stop();
      await worker.stop();
      expect(logger.warn).not.toHaveBeenCalled();
    });

    it("should handle multiple start/stop calls", async () => {
      await worker.start();
      await worker.start();
      expect(worker.isWorkerRunning()).toBe(true);

      await worker.stop();
      await worker.stop();
      expect(worker.isWorkerRunning()).toBe(false);
    });

    it("serializes a restart requested while stop is draining", async () => {
      const handler = createMockHandler();
      let signalStarted: (() => void) | undefined;
      const started = new Promise<void>((resolve) => {
        signalStarted = resolve;
      });
      let releaseJob: (() => void) | undefined;
      const blocked = new Promise<void>((resolve) => {
        releaseJob = resolve;
      });
      handler.process.mockImplementation(async () => {
        signalStarted?.();
        await blocked;
        return { success: true };
      });
      const result = createWorkerWithSingleJob(handler);
      worker = result.worker;
      await worker.start();
      await started;

      const stopping = worker.stop();
      const joinedStop = worker.stop();
      const restarting = worker.start();
      expect(joinedStop).toBe(stopping);
      releaseJob?.();
      await Promise.all([stopping, restarting]);

      expect(worker.isWorkerRunning()).toBe(true);
      await worker.stop();
    });

    it("should create a fresh fiber scope when restarted", async () => {
      await worker.start();
      await worker.stop();
      await worker.start();

      expect(worker.isWorkerRunning()).toBe(true);

      await worker.stop();
      expect(worker.isWorkerRunning()).toBe(false);
    });
  });

  describe("Fenced worker lifecycle", () => {
    it("is stopped, and may start again, when its session cannot be registered", async () => {
      spyOn(mockService, "startWorkerSession").mockRejectedValueOnce(
        new Error("no session"),
      );
      const claim = spyOn(mockService, "dequeue");
      await expect(worker.start()).rejects.toThrow("no session");
      expect(worker.getStats()).toMatchObject({ isRunning: false, uptime: 0 });
      expect(claim).not.toHaveBeenCalled();
      await worker.start();
      expect(worker.isWorkerRunning()).toBe(true);
      await worker.stop();
    });

    it("takes a stop up again when its session could not be ended", async () => {
      const end = spyOn(mockService, "endWorkerSession").mockRejectedValueOnce(
        new Error("queue is busy"),
      );
      await worker.start();
      await expect(worker.stop()).rejects.toThrow("queue is busy");
      expect(worker.isWorkerRunning()).toBe(true);
      await worker.stop();
      expect(worker.isWorkerRunning()).toBe(false);
      expect(end).toHaveBeenCalledTimes(2);
    });

    it("processes an earlier claim even when the next dequeue fails", async () => {
      const handler = createMockHandler();
      mockService = createMockJobQueueService({
        returns: { getHandler: handler },
      });
      let calls = 0;
      spyOn(mockService, "dequeue").mockImplementation(async () => {
        calls++;
        if (calls === 1) return testJob;
        if (calls === 2) throw new Error("SQLITE_BUSY: database is locked");
        return null;
      });
      worker = JobQueueWorker.createFresh(
        mockService,
        mockProgressMonitor,
        createSilentLogger(),
        {
          concurrency: 2,
          pollInterval: 10,
        },
      );
      await worker.start();
      await waitUntil(
        () => worker.getStats().processedJobs === 1,
        "the already-claimed job to finish despite the next claim failing",
      );
      expect(handler.process).toHaveBeenCalledTimes(1);
      expect(mockService.complete).toHaveBeenCalledWith(
        testJob.id,
        { success: true },
        testJob.attemptId,
      );
      expect(mockService.fail).not.toHaveBeenCalled();
      expect(worker.getStats().isHealthy).toBe(true);
    });

    it("runs the handler's terminal error callback for an attempt the claim terminally fails", async () => {
      const handler = createMockHandler();
      mockService = createMockJobQueueService({
        returns: { getHandler: handler },
      });
      const terminallyFailed: JobInfo = {
        ...testJob,
        status: "failed",
        retryCount: 4,
        lastError: "Attempt lease expired",
      };
      let calls = 0;
      spyOn(mockService, "dequeue").mockImplementation(async (claim) => {
        calls++;
        if (calls === 1) await claim?.onTerminalReclaim?.(terminallyFailed);
        return null;
      });
      worker = JobQueueWorker.createFresh(
        mockService,
        mockProgressMonitor,
        createSilentLogger(),
        { pollInterval: 10 },
      );

      await worker.start();
      await waitUntil(
        () => handler.onTerminalError.mock.calls.length === 1,
        "the terminal error callback for the reclaimed attempt",
      );

      expect(handler.onTerminalError.mock.calls[0]?.[0]).toEqual(
        new Error("Attempt lease expired"),
      );
      expect(handler.onTerminalError.mock.calls[0]?.[2]).toBe(testJob.id);
      expect(handler.process).not.toHaveBeenCalled();
    });

    it("does not leave a durable processing row behind after a later claim error", async () => {
      const database = await createTestJobQueueDatabase();
      const service = JobQueueService.createFresh(
        database.config,
        createSilentLogger(),
      );
      const handler = createMockHandler();
      service.registerHandler("shell:embedding", handler);
      const dequeue = service.dequeue.bind(service);
      let calls = 0;
      spyOn(service, "dequeue").mockImplementation(async (claim) => {
        if (++calls === 2) throw new Error("SQLITE_BUSY: database is locked");
        return dequeue(claim);
      });
      worker = JobQueueWorker.createFresh(
        service,
        mockProgressMonitor,
        createSilentLogger(),
        {
          concurrency: 2,
          pollInterval: 10,
        },
      );
      try {
        const id = await service.enqueue({
          type: "shell:embedding",
          data: { id: "entity-123", content: "test" },
          options: {
            source: "test",
            metadata: { operationType: "data_processing" },
          },
        });
        await worker.start();
        await waitUntil(
          async () => (await service.getStatus(id))?.status === "completed",
          "the persisted claim to reach completion",
        );
        expect(handler.process).toHaveBeenCalledTimes(1);
        expect((await service.getStatus(id))?.retryCount).toBe(0);
        expect((await service.getDiagnostics()).totals.processing).toBe(0);
      } finally {
        await worker.stop();
        service.close();
        await database.cleanup();
      }
    });

    it("resets the provided projection-batch scope around every job", async () => {
      // Jobs are dispatched as Effect fibers, which AsyncLocalStorage has no
      // notion of, so an unrelated job's leftover ambient scope (e.g.
      // entity-service's projection-batch coordinator) can appear current to
      // a later one. The worker must force any registered scope back to
      // empty before running each job so that can't happen.
      const database = await createTestJobQueueDatabase();
      const service = JobQueueService.createFresh(
        database.config,
        createSilentLogger(),
      );
      const handler = createMockHandler();
      service.registerHandler("shell:embedding", handler);
      const resetCalls: string[] = [];
      const projectionBatchScope: ResettableAmbientScope = {
        runFreshBatchScope: (fn) => {
          resetCalls.push("start");
          try {
            return fn();
          } finally {
            resetCalls.push("end");
          }
        },
      };
      worker = JobQueueWorker.createFresh(
        service,
        mockProgressMonitor,
        createSilentLogger(),
        { concurrency: 1, pollInterval: 10 },
        { projectionBatchScope },
      );
      try {
        const id = await service.enqueue({
          type: "shell:embedding",
          data: { id: "entity-reset", content: "test" },
          options: {
            source: "test",
            metadata: { operationType: "data_processing" },
          },
        });
        await worker.start();
        await waitUntil(
          async () => (await service.getStatus(id))?.status === "completed",
          "the job to reach completion",
        );
        expect(resetCalls).toEqual(["start", "end"]);
      } finally {
        await worker.stop();
        service.close();
        await database.cleanup();
      }
    });

    it("retries a contended completion write without replaying the handler", async () => {
      const database = await createTestJobQueueDatabase();
      const service = JobQueueService.createFresh(
        database.config,
        createSilentLogger(),
      );
      const writer = createClient({ url: database.url });
      const handler = createMockHandler();
      service.registerHandler("shell:embedding", handler);
      const complete = service.complete.bind(service);
      const fail = spyOn(service, "fail");
      spyOn(service, "complete").mockImplementation(async (...args) => {
        const transaction = await writer.transaction("write");
        const release = Bun.sleep(40).then(async () => {
          await transaction.commit();
          transaction.close();
        });
        try {
          return await complete(...args);
        } finally {
          await release;
        }
      });
      worker = JobQueueWorker.createFresh(
        service,
        mockProgressMonitor,
        createSilentLogger(),
        { concurrency: 1, pollInterval: 10 },
      );
      try {
        const id = await service.enqueue({
          type: "shell:embedding",
          data: { id: "entity-123", content: "test" },
          options: {
            source: "test",
            metadata: { operationType: "data_processing" },
          },
        });
        await worker.start();
        await waitUntil(
          () => worker.getStats().processedJobs === 1,
          "a contended completion to persist",
        );
        expect(handler.process).toHaveBeenCalledTimes(1);
        expect(handler.onTerminalSuccess).toHaveBeenCalledTimes(1);
        expect(handler.onError).not.toHaveBeenCalled();
        expect(fail).not.toHaveBeenCalled();
        expect(await service.getStatus(id)).toMatchObject({
          status: "completed",
          retryCount: 0,
        });
        expect((await service.getDiagnostics()).totals.processing).toBe(0);
      } finally {
        await worker.stop();
        writer.close();
        service.close();
        await database.cleanup();
      }
    });

    it("starts attempt heartbeats before a later dequeue settles", async () => {
      const handler = createMockHandler();
      let releaseHandler: () => void = () => undefined;
      const handling = new Promise<void>((resolve) => {
        releaseHandler = resolve;
      });
      handler.process.mockImplementation(async () => {
        await handling;
        return { success: true };
      });
      mockService = createMockJobQueueService({
        returns: { getHandler: handler },
      });
      let releaseClaim: (job: JobInfo | null) => void = () => undefined;
      const claiming = new Promise<JobInfo | null>((resolve) => {
        releaseClaim = resolve;
      });
      let calls = 0;
      spyOn(mockService, "dequeue").mockImplementation(async () => {
        calls++;
        if (calls === 1) return testJob;
        if (calls === 2) return claiming;
        return null;
      });
      const renew = spyOn(mockService, "renewAttemptLease");
      worker = JobQueueWorker.createFresh(
        mockService,
        mockProgressMonitor,
        createSilentLogger(),
        {
          concurrency: 2,
          pollInterval: 10,
          attemptHeartbeatIntervalMs: 5,
        },
      );
      try {
        await worker.start();
        await waitUntil(
          () => renew.mock.calls.length > 0,
          "the first claim to renew while the next claim is suspended",
        );
        expect(handler.process).toHaveBeenCalledTimes(1);
        expect(worker.getStats().activeJobs).toBe(1);
      } finally {
        releaseClaim(null);
        releaseHandler();
        await worker.stop();
      }
    });

    it("registers a fresh session before claiming and ends it after a clean stop", async () => {
      const startWorkerSession = spyOn(mockService, "startWorkerSession");
      let observeClaim: (claim: JobClaimOptions) => void = () => undefined;
      const claimed = new Promise<JobClaimOptions>((resolve) => {
        observeClaim = resolve;
      });
      spyOn(mockService, "dequeue").mockImplementation(async (claim) => {
        if (claim) observeClaim(claim);
        return null;
      });
      worker = JobQueueWorker.createFresh(
        mockService,
        mockProgressMonitor,
        createSilentLogger(),
        {
          pollInterval: 10,
          workerSlotId: "stable-slot",
          leaseDurationMs: 5_000,
          workerSessionTimeoutMs: 15_000,
        },
      );

      await worker.start();
      const observedClaim = await claimed;

      expect(startWorkerSession).toHaveBeenCalledTimes(1);
      const startCall = startWorkerSession.mock.calls[0];
      if (!startCall) throw new Error("Worker session was not registered");
      expect(startCall[0]).toBe("stable-slot");
      expect(startCall[1]).toBeString();
      expect(startCall[2]).toBe(15_000);
      expect(observedClaim).toEqual({
        workerSlotId: "stable-slot",
        workerSessionId: startCall[1],
        leaseDurationMs: 5_000,
        executingJobIds: [],
        onTerminalReclaim: expect.any(Function),
      });

      await worker.stop();
      expect(mockService.endWorkerSession).toHaveBeenCalledWith(
        "stable-slot",
        startCall[1],
      );
    });

    it("uses a new session token each time the same worker restarts", async () => {
      const startWorkerSession = spyOn(mockService, "startWorkerSession");
      worker = JobQueueWorker.createFresh(
        mockService,
        mockProgressMonitor,
        createSilentLogger(),
        { pollInterval: 10, workerSlotId: "stable-slot" },
      );

      await worker.start();
      await worker.stop();
      await worker.start();
      await worker.stop();

      const sessionIds = startWorkerSession.mock.calls.map((call) => call[1]);
      expect(sessionIds).toHaveLength(2);
      expect(sessionIds[0]).not.toBe(sessionIds[1]);
    });

    it("fails closed when a claimed processing job has no fencing token", async () => {
      const handler = createMockHandler();
      let dequeueCalls = 0;
      const service = createMockJobQueueService({
        returns: { getHandler: handler },
      });
      spyOn(service, "dequeue").mockImplementation(async () => {
        dequeueCalls++;
        return dequeueCalls === 1 ? { ...testJob, attemptId: null } : null;
      });
      const logger = createMockLogger();
      let signalUnhealthy: () => void = () => undefined;
      const unhealthy = new Promise<void>((resolve) => {
        signalUnhealthy = resolve;
      });
      spyOn(logger, "error").mockImplementation((message) => {
        if (message === "Job queue worker is unhealthy") signalUnhealthy();
      });
      const onUnhealthy = mock((_reason: string) => undefined);
      worker = JobQueueWorker.createFresh(
        service,
        mockProgressMonitor,
        logger,
        { pollInterval: 5, onUnhealthy },
      );

      await worker.start();
      await unhealthy;

      expect(handler.process).not.toHaveBeenCalled();
      expect(service.complete).not.toHaveBeenCalled();
      expect(service.fail).not.toHaveBeenCalled();
      expect(onUnhealthy).toHaveBeenCalledTimes(1);
      expect(onUnhealthy).toHaveBeenCalledWith(
        "Claimed job test-job-123 has no attempt fencing token",
      );
      await worker.stop();
      expect(worker.getStats()).toMatchObject({
        isHealthy: false,
        failedJobs: 1,
      });
    });

    it("heartbeats the worker session and renews a running attempt lease", async () => {
      const handler = createMockHandler();
      let release: () => void = () => {};
      let signalJobStarted: () => void = () => undefined;
      const jobStarted = new Promise<void>((resolve) => {
        signalJobStarted = resolve;
      });
      handler.process.mockImplementation(
        () =>
          new Promise((resolve) => {
            signalJobStarted();
            release = (): void => resolve({ success: true });
          }),
      );
      const result = createWorkerWithSingleJob(handler);
      mockService = result.mockService;
      let signalWorkerHeartbeat: () => void = () => undefined;
      const workerHeartbeat = new Promise<void>((resolve) => {
        signalWorkerHeartbeat = resolve;
      });
      spyOn(mockService, "heartbeatWorkerSession").mockImplementation(
        async () => {
          signalWorkerHeartbeat();
          return true;
        },
      );
      let signalAttemptHeartbeat: () => void = () => undefined;
      const attemptHeartbeat = new Promise<void>((resolve) => {
        signalAttemptHeartbeat = resolve;
      });
      spyOn(mockService, "renewAttemptLease").mockImplementation(async () => {
        signalAttemptHeartbeat();
        return true;
      });
      worker = JobQueueWorker.createFresh(
        mockService,
        mockProgressMonitor,
        createSilentLogger(),
        {
          pollInterval: 5,
          workerSlotId: "stable-slot",
          workerHeartbeatIntervalMs: 10,
          attemptHeartbeatIntervalMs: 10,
          leaseDurationMs: 100,
        },
      );

      await worker.start();
      try {
        await jobStarted;
        await Promise.all([workerHeartbeat, attemptHeartbeat]);

        expect(mockService.heartbeatWorkerSession).toHaveBeenCalled();
        expect(mockService.renewAttemptLease).toHaveBeenCalledWith(
          testJob.id,
          testJob.attemptId,
          100,
        );
      } finally {
        release();
      }
      await worker.stop();
    });

    // A suspended laptop or paused VM: the wall clock jumps past the lease
    // while the handler is still in flight and no heartbeat has fired yet.
    it("does not reclaim its own running job when the process stalls past the lease", async () => {
      const database = await createTestJobQueueDatabase();
      const service = JobQueueService.createFresh(
        database.config,
        createSilentLogger(),
      );
      const handler = createMockHandler();
      const releases: Array<() => void> = [];
      handler.process.mockImplementation(
        () =>
          new Promise((resolve) => {
            releases.push((): void => resolve({ success: true }));
          }),
      );
      service.registerHandler("shell:embedding", handler);
      const onUnhealthy = mock((_reason: string): void => undefined);
      const realNow = Date.now.bind(Date);
      const clock = { stalledMs: 0 };
      const now = spyOn(Date, "now").mockImplementation(
        () => realNow() + clock.stalledMs,
      );
      const leaseDurationMs = 30_000;
      try {
        const id = await service.enqueue({
          type: "shell:embedding",
          data: { id: "entity-123", content: "test" },
          options: {
            source: "test",
            metadata: { operationType: "data_processing" },
          },
        });
        worker = JobQueueWorker.createFresh(
          service,
          mockProgressMonitor,
          createSilentLogger(),
          {
            // A free slot beside the running job, as any real worker has.
            concurrency: 2,
            pollInterval: 5,
            workerSlotId: "stalled-slot",
            workerHeartbeatIntervalMs: 10,
            attemptHeartbeatIntervalMs: 250,
            leaseDurationMs,
            onUnhealthy,
          },
        );
        await worker.start();
        await waitUntil(
          () => releases.length > 0,
          "the worker to start the long job",
        );
        const claimed = await service.getStatus(id);

        clock.stalledMs = leaseDurationMs + 1_000;
        // The first heartbeat after the stall renews the lease it still holds.
        await waitUntil(
          async () =>
            ((await service.getStatus(id))?.leaseExpiresAt ?? 0) > Date.now(),
          "the stalled attempt to renew its own lease",
        );

        expect(handler.process).toHaveBeenCalledTimes(1);
        expect(onUnhealthy).not.toHaveBeenCalled();
        expect(await service.getStatus(id)).toMatchObject({
          status: "processing",
          attemptId: claimed?.attemptId,
          retryCount: 0,
        });

        releases.forEach((release) => release());
        await waitUntil(
          async () => (await service.getStatus(id))?.status === "completed",
          "the job to complete on its first attempt",
        );
        expect(handler.process).toHaveBeenCalledTimes(1);
        expect(worker.getStats().isHealthy).toBe(true);
      } finally {
        releases.forEach((release) => release());
        if (worker.isWorkerRunning()) await worker.stop();
        now.mockRestore();
        service.close();
        await database.cleanup();
      }
    });
  });

  describe("Job deadlines", () => {
    // The deadline catches a stuck job, not a long one: each report that
    // advances the job's progress renews it.
    it("renews the deadline while the handler reports advancing progress", async () => {
      const handler = createMockHandler();
      handler.executionTimeoutMs = 40;
      handler.process.mockImplementation(
        async (_data: unknown, _jobId: string, reporter: ProgressReporter) => {
          for (const step of Array.from({ length: 8 }, (_, index) => index)) {
            await Bun.sleep(15);
            await reporter.report({ progress: step + 1, total: 8 });
          }
          return { success: true };
        },
      );
      const result = createWorkerWithSingleJob(handler);
      mockService = result.mockService;
      const fail = spyOn(mockService, "fail");
      let signalCompleted: () => void = () => undefined;
      const completed = new Promise<void>((resolve) => {
        signalCompleted = resolve;
      });
      spyOn(mockService, "complete").mockImplementation(async () => {
        signalCompleted();
        return true;
      });
      worker = JobQueueWorker.createFresh(
        mockService,
        mockProgressMonitor,
        createSilentLogger(),
        { pollInterval: 5, cancellationGraceMs: 30 },
      );

      await worker.start();
      await completed;

      expect(fail).not.toHaveBeenCalled();
      expect(worker.getStats().isHealthy).toBe(true);
    });

    it("does not renew the deadline for a report that repeats the last one", async () => {
      const handler = createMockHandler();
      handler.executionTimeoutMs = 40;
      handler.process.mockImplementation(
        async (
          _data: unknown,
          _jobId: string,
          reporter: ProgressReporter,
          signal: AbortSignal,
        ) => {
          const repeat = async (): Promise<{ success: true }> => {
            if (signal.aborted) return { success: true };
            await reporter.report({ progress: 1, total: 8, message: "busy" });
            await Bun.sleep(10);
            return repeat();
          };
          return repeat();
        },
      );
      const result = createWorkerWithSingleJob(handler);
      mockService = result.mockService;
      let signalFailed: () => void = () => undefined;
      const failed = new Promise<void>((resolve) => {
        signalFailed = resolve;
      });
      const fail = spyOn(mockService, "fail").mockImplementation(async () => {
        signalFailed();
        return true;
      });
      worker = JobQueueWorker.createFresh(
        mockService,
        mockProgressMonitor,
        createSilentLogger(),
        { pollInterval: 5, cancellationGraceMs: 30 },
      );

      await worker.start();
      await failed;

      expect(fail).toHaveBeenCalledWith(
        testJob.id,
        expect.objectContaining({
          message: expect.stringContaining("deadline"),
        }),
        testJob.attemptId,
      );
      expect(mockService.complete).not.toHaveBeenCalled();
    });

    it("passes an AbortSignal and fails a cooperative timed-out attempt only after it settles", async () => {
      const handler = createMockHandler();
      handler.executionTimeoutMs = 15;
      let receivedSignal: AbortSignal | undefined;
      let signalAborted: () => void = () => undefined;
      const aborted = new Promise<void>((resolve) => {
        signalAborted = resolve;
      });
      let releaseSettlement: () => void = () => undefined;
      const settlementAllowed = new Promise<void>((resolve) => {
        releaseSettlement = resolve;
      });
      let settled = false;
      handler.process.mockImplementation(
        (
          _data: unknown,
          _jobId: string,
          _reporter: ProgressReporter,
          signal: AbortSignal,
        ) =>
          new Promise((resolve) => {
            receivedSignal = signal;
            signal.addEventListener(
              "abort",
              () => {
                signalAborted();
                void settlementAllowed.then(() => {
                  settled = true;
                  resolve({ success: true });
                });
              },
              { once: true },
            );
          }),
      );
      const result = createWorkerWithSingleJob(handler);
      mockService = result.mockService;
      let signalFailed: () => void = () => undefined;
      const failed = new Promise<void>((resolve) => {
        signalFailed = resolve;
      });
      const fail = spyOn(mockService, "fail").mockImplementation(async () => {
        signalFailed();
        return true;
      });
      worker = JobQueueWorker.createFresh(
        mockService,
        mockProgressMonitor,
        createSilentLogger(),
        { pollInterval: 5, cancellationGraceMs: 30 },
      );

      await worker.start();
      await aborted;
      expect(fail).not.toHaveBeenCalled();
      releaseSettlement();
      await failed;

      expect(receivedSignal).toBeInstanceOf(AbortSignal);
      expect(receivedSignal?.aborted).toBe(true);
      expect(settled).toBe(true);
      expect(fail).toHaveBeenCalledWith(
        testJob.id,
        expect.objectContaining({
          message: expect.stringContaining("deadline"),
        }),
        testJob.attemptId,
      );
      expect(mockService.complete).not.toHaveBeenCalled();
      expect(worker.getStats().isHealthy).toBe(true);
    });

    it("keeps an uncooperative timed-out handler fenced in place and stops claiming work", async () => {
      const handler = createMockHandler();
      handler.executionTimeoutMs = 10;
      let release: () => void = () => undefined;
      handler.process.mockImplementation(
        () =>
          new Promise((resolve) => {
            release = (): void => resolve({ success: true });
          }),
      );
      const result = createWorkerWithSingleJob(handler);
      mockService = result.mockService;
      let signalFailed: () => void = () => undefined;
      const failed = new Promise<void>((resolve) => {
        signalFailed = resolve;
      });
      const fail = spyOn(mockService, "fail").mockImplementation(async () => {
        signalFailed();
        return true;
      });
      const logger = createMockLogger();
      let signalUnhealthy: () => void = () => undefined;
      const unhealthy = new Promise<void>((resolve) => {
        signalUnhealthy = resolve;
      });
      spyOn(logger, "error").mockImplementation((message) => {
        if (message === "Job queue worker is unhealthy") signalUnhealthy();
      });
      worker = JobQueueWorker.createFresh(
        mockService,
        mockProgressMonitor,
        logger,
        { pollInterval: 5, cancellationGraceMs: 10 },
      );

      await worker.start();
      try {
        await unhealthy;

        expect(worker.getStats()).toMatchObject({
          isHealthy: false,
          activeJobs: 1,
        });
        expect(mockService.dequeue).toHaveBeenCalledTimes(1);
        expect(fail).not.toHaveBeenCalled();
        expect(mockService.complete).not.toHaveBeenCalled();
      } finally {
        release();
      }
      await failed;
      expect(fail).toHaveBeenCalledWith(
        testJob.id,
        expect.any(Error),
        testJob.attemptId,
      );
    });

    it("bounds an uncooperative handler error callback", async () => {
      const handler = createMockHandler();
      handler.process.mockRejectedValue(new Error("processing failed"));
      let errorSignal: AbortSignal | undefined;
      let releaseOnError: () => void = () => undefined;
      handler.onError.mockImplementation(
        (
          _error: Error,
          _data: unknown,
          _jobId: string,
          _reporter: ProgressReporter,
          signal: AbortSignal,
        ) =>
          new Promise<void>((resolve) => {
            errorSignal = signal;
            releaseOnError = resolve;
          }),
      );
      const result = createWorkerWithSingleJob(handler);
      mockService = result.mockService;
      let signalUnhealthy: () => void = () => undefined;
      const unhealthy = new Promise<void>((resolve) => {
        signalUnhealthy = resolve;
      });
      const onUnhealthy = mock((_reason: string) => signalUnhealthy());
      worker = JobQueueWorker.createFresh(
        mockService,
        mockProgressMonitor,
        createSilentLogger(),
        {
          pollInterval: 5,
          errorCallbackTimeoutMs: 10,
          cancellationGraceMs: 10,
          onUnhealthy,
        },
      );

      await worker.start();
      try {
        await unhealthy;
        expect(errorSignal?.aborted).toBe(true);
        expect(mockService.fail).not.toHaveBeenCalled();
        expect(worker.getStats()).toMatchObject({
          isHealthy: false,
          activeJobs: 1,
        });
      } finally {
        releaseOnError();
      }
    });
  });

  describe("Configuration", () => {
    it("should accept custom configuration", () => {
      const customWorker = JobQueueWorker.createFresh(
        mockService,
        mockProgressMonitor,
        createSilentLogger(),
        {
          concurrency: 5,
          pollInterval: 2000,
          maxJobs: 100,
          autoStart: false,
        },
      );

      expect(customWorker.isWorkerRunning()).toBe(false);
    });

    it("should auto-start when configured", async () => {
      const autoWorker = JobQueueWorker.createFresh(
        mockService,
        mockProgressMonitor,
        createSilentLogger(),
        { autoStart: true },
      );

      await autoWorker.start();
      expect(autoWorker.isWorkerRunning()).toBe(true);
      await autoWorker.stop();
      expect(autoWorker.isWorkerRunning()).toBe(false);
    });
  });

  describe("Statistics", () => {
    it("should track basic stats", () => {
      const stats = worker.getStats();

      expect(stats.processedJobs).toBe(0);
      expect(stats.failedJobs).toBe(0);
      expect(stats.activeJobs).toBe(0);
      expect(stats.isRunning).toBe(false);
      expect(stats.uptime).toBe(0);
    });

    it("should show running state when started", async () => {
      await worker.start();

      // uptime is the thing under test, so wait for it rather than for a
      // duration chosen to be comfortably longer than one clock tick.
      await waitUntil(
        () => worker.getStats().uptime > 0,
        "the worker's uptime to advance past zero",
      );

      const stats = worker.getStats();
      expect(stats.isRunning).toBe(true);
      expect(stats.uptime).toBeGreaterThan(0);
    });
  });

  describe("Job processing integration", () => {
    it("runs a type with its own slots beside full shared slots", async () => {
      const database = await createTestJobQueueDatabase();
      const service = JobQueueService.createFresh(
        database.config,
        createSilentLogger(),
      );
      const { promise: released, resolve: release } =
        Promise.withResolvers<void>();
      const running = { shared: 0, slotted: 0 };
      const blocking = (lane: keyof typeof running): MockHandler => ({
        ...createMockHandler(),
        process: mock(async () => {
          running[lane]++;
          await released;
          running[lane]--;
          return { success: true };
        }),
      });
      service.registerHandler("shell:embedding", blocking("shared"));
      service.registerHandler("shell:slotted", {
        ...blocking("slotted"),
        slots: 2,
      });
      worker = JobQueueWorker.createFresh(
        service,
        mockProgressMonitor,
        createSilentLogger(),
        { concurrency: 1, pollInterval: 10 },
      );
      const enqueue = (type: string): Promise<string> =>
        service.enqueue({
          type,
          data: { id: "entity-123", content: "test" },
          options: {
            source: "test",
            metadata: { operationType: "data_processing" },
          },
        });
      try {
        const ids = [
          await enqueue("shell:embedding"),
          await enqueue("shell:embedding"),
          await enqueue("shell:slotted"),
          await enqueue("shell:slotted"),
          await enqueue("shell:slotted"),
        ];
        await worker.start();
        await waitUntil(
          () => running.shared === 1 && running.slotted === 2,
          "one shared job and two slotted jobs to run at once",
        );
        // A full lane leaves its third job waiting, and the shared slot too.
        await Bun.sleep(50);
        expect(running).toEqual({ shared: 1, slotted: 2 });

        release();
        await waitUntil(
          async () =>
            (await Promise.all(ids.map((id) => service.getStatus(id)))).every(
              (job) => job?.status === "completed",
            ),
          "every job to complete",
        );
      } finally {
        release();
        await worker.stop();
        service.close();
        await database.cleanup();
      }
    });

    it("should poll on schedule and stop polling when stopped", async () => {
      const program = Effect.gen(function* () {
        const clock = yield* TestClock.testClockWith(Effect.succeed);
        worker = createWorkerWithClock(
          mockService,
          mockProgressMonitor,
          { pollInterval: 50 },
          clock,
        );

        try {
          yield* Effect.promise(() => worker.start());
          yield* Effect.yieldNow;

          yield* TestClock.adjust(49);
          expect(mockService.dequeue).not.toHaveBeenCalled();

          yield* TestClock.adjust(1);
          yield* Effect.yieldNow;
          expect(mockService.dequeue).toHaveBeenCalledTimes(1);

          yield* Effect.promise(() => worker.stop());
          yield* TestClock.adjust(500);
          yield* Effect.yieldNow;
          expect(mockService.dequeue).toHaveBeenCalledTimes(1);
        } finally {
          if (worker.isWorkerRunning()) {
            yield* Effect.promise(() => worker.stop());
          }
        }
      }).pipe(Effect.provide(TestClock.layer()));

      await Effect.runPromise(program);
    });

    it("should process jobs when available", async () => {
      const handler = createMockHandler();
      const result = createWorkerWithSingleJob(handler);
      worker = result.worker;

      await worker.start();

      await waitUntil(
        () => worker.getStats().processedJobs > 0,
        "the worker to process the available job",
      );

      expect(result.mockService.getHandler).toHaveBeenCalledWith(testJob.type);
    });

    it("should handle service errors gracefully", async () => {
      await worker.start();
      expect(worker.isWorkerRunning()).toBe(true);
    });
  });

  describe("Causal execution context", () => {
    it("restores persisted provenance only for the claimed attempt", async () => {
      const operationContext = OperationContext.createFresh();
      const provenance = {
        rootJobId: "root-job",
        causationId: "topics-message",
        projectionId: "skill-derivation",
        projectionLineage: ["topics-projection", "skill-derivation"],
        derivationDepth: 2,
      };
      let handlerContext: ReturnType<OperationContext["current"]>;
      let handlerEntered!: () => void;
      const entered = new Promise<void>((resolve) => {
        handlerEntered = resolve;
      });
      const handler = createMockHandler();
      handler.process.mockImplementation(async () => {
        handlerContext = operationContext.current();
        handlerEntered();
        return { success: true };
      });
      const service = createMockJobQueueService({
        returns: { getHandler: handler },
      });
      let dequeueCount = 0;
      spyOn(service, "dequeue").mockImplementation(() => {
        dequeueCount++;
        return Promise.resolve(
          dequeueCount === 1
            ? {
                ...testJob,
                metadata: {
                  ...testJob.metadata,
                  provenance,
                },
              }
            : null,
        );
      });
      worker = JobQueueWorker.createFresh(
        service,
        new MockProgressMonitor(),
        createSilentLogger(),
        { pollInterval: 20 },
        { operationContext },
      );

      await worker.start();
      await entered;
      await worker.stop();

      expect(handlerContext).toEqual({
        provenance,
        operationId: testJob.id,
      });
      expect(operationContext.current()).toBeUndefined();
    });
  });

  describe("Max jobs limit", () => {
    it("should accept maxJobs configuration", () => {
      const limitedWorker = JobQueueWorker.createFresh(
        mockService,
        mockProgressMonitor,
        createSilentLogger(),
        { maxJobs: 5 },
      );

      expect(limitedWorker.isWorkerRunning()).toBe(false);
    });

    it("should count failed jobs toward maxJobs", async () => {
      const handler = createMockHandler();
      handler.process.mockImplementation(() => {
        throw new Error("boom");
      });

      let dequeueCount = 0;
      const service = createMockJobQueueService({
        returns: {
          getHandler: handler,
          getStatus: { ...testJob, status: "failed", lastError: "boom" },
        },
      });
      spyOn(service, "dequeue").mockImplementation(() => {
        dequeueCount++;
        return Promise.resolve({ ...testJob, id: `failed-${dequeueCount}` });
      });

      worker = JobQueueWorker.createFresh(
        service,
        new MockProgressMonitor(),
        createSilentLogger(),
        { pollInterval: 20, maxJobs: 1 },
      );

      await worker.start();
      await waitUntil(
        () => worker.getStats().failedJobs > 0,
        "the worker to count the failed job",
      );

      const stats = worker.getStats();
      expect(stats.failedJobs).toBe(1);
      expect(service.dequeue).toHaveBeenCalledTimes(1);
    });
  });

  describe("Graceful shutdown", () => {
    async function shutdownQueue(): Promise<{
      service: JobQueueService;
      enqueue: (maxRetries?: number) => Promise<string>;
      cleanup: () => Promise<void>;
    }> {
      const database = await createTestJobQueueDatabase();
      const service = JobQueueService.createFresh(
        database.config,
        createSilentLogger(),
      );
      return {
        service,
        enqueue: (maxRetries?: number) =>
          service.enqueue({
            type: "shell:embedding",
            data: { id: "entity-123", content: "test" },
            options: {
              ...(maxRetries === undefined ? {} : { maxRetries }),
              source: "test",
              metadata: { operationType: "data_processing" },
            },
          }),
        cleanup: async (): Promise<void> => {
          service.close();
          await database.cleanup();
        },
      };
    }

    function shutdownWorker(
      service: IJobQueueService,
      config: JobQueueWorkerConfig = {},
    ): JobQueueWorker {
      return JobQueueWorker.createFresh(
        service,
        mockProgressMonitor,
        createSilentLogger(),
        {
          pollInterval: 10,
          workerSlotId: "drain-slot",
          shutdownDrainMs: 50,
          ...config,
        },
      );
    }

    it("interrupts a job still running at the drain deadline and retries it later", async () => {
      const queue = await shutdownQueue();
      const handler = createMockHandler();
      const signals: AbortSignal[] = [];
      handler.process.mockImplementationOnce(
        (
          _data: unknown,
          _jobId: string,
          _reporter: ProgressReporter,
          signal: AbortSignal,
        ) =>
          new Promise((_resolve, reject) => {
            signals.push(signal);
            signal.addEventListener("abort", () => reject(signal.reason), {
              once: true,
            });
          }),
      );
      queue.service.registerHandler("shell:embedding", handler);
      try {
        const id = await queue.enqueue();
        worker = shutdownWorker(queue.service);
        await worker.start();
        await waitUntil(
          () => worker.getStats().activeJobs > 0,
          "the worker to start the long job",
        );

        const started = performance.now();
        await worker.stop();

        expect(performance.now() - started).toBeLessThan(1_000);
        expect(signals[0]?.aborted).toBe(true);
        expect(handler.onError).not.toHaveBeenCalled();
        expect(handler.onTerminalError).not.toHaveBeenCalled();
        // Shutdown is not the job's failure: it waits with its retries intact.
        expect(await queue.service.getStatus(id)).toMatchObject({
          status: "pending",
          retryCount: 0,
          attemptId: null,
        });

        worker = shutdownWorker(queue.service);
        await worker.start();
        await waitUntil(
          async () =>
            (await queue.service.getStatus(id))?.status === "completed",
          "the interrupted job to run again",
        );
        expect(handler.process).toHaveBeenCalledTimes(2);
      } finally {
        if (worker.isWorkerRunning()) await worker.stop();
        await queue.cleanup();
      }
    });

    it("fails an at-most-once job interrupted at the drain deadline, as a crash would", async () => {
      const queue = await shutdownQueue();
      const handler = createMockHandler();
      handler.process.mockImplementationOnce(
        (
          _data: unknown,
          _jobId: string,
          _reporter: ProgressReporter,
          signal: AbortSignal,
        ) =>
          new Promise((_resolve, reject) => {
            signal.addEventListener("abort", () => reject(signal.reason), {
              once: true,
            });
          }),
      );
      queue.service.registerHandler("shell:embedding", handler);
      try {
        const id = await queue.enqueue(0);
        worker = shutdownWorker(queue.service);
        await worker.start();
        await waitUntil(
          () => worker.getStats().activeJobs > 0,
          "the worker to start the long job",
        );

        await worker.stop();

        expect(await queue.service.getStatus(id)).toMatchObject({
          status: "failed",
        });
        expect(handler.onTerminalError).toHaveBeenCalledTimes(1);
      } finally {
        if (worker.isWorkerRunning()) await worker.stop();
        await queue.cleanup();
      }
    });

    it("returns a job to the queue when its handler answers the interruption with a failure result", async () => {
      const queue = await shutdownQueue();
      const handler = createMockHandler();
      handler.process.mockImplementationOnce(
        (
          _data: unknown,
          _jobId: string,
          _reporter: ProgressReporter,
          signal: AbortSignal,
        ) =>
          new Promise((resolve) => {
            signal.addEventListener(
              "abort",
              () => resolve({ success: false, error: "aborted" }),
              { once: true },
            );
          }),
      );
      queue.service.registerHandler("shell:embedding", handler);
      try {
        const id = await queue.enqueue();
        worker = shutdownWorker(queue.service);
        await worker.start();
        await waitUntil(
          () => worker.getStats().activeJobs > 0,
          "the worker to start the long job",
        );

        await worker.stop();

        expect(handler.onTerminalError).not.toHaveBeenCalled();
        expect(await queue.service.getStatus(id)).toMatchObject({
          status: "pending",
          retryCount: 0,
        });
      } finally {
        if (worker.isWorkerRunning()) await worker.stop();
        await queue.cleanup();
      }
    });

    it("completes a job whose handler still succeeds after the interruption", async () => {
      const queue = await shutdownQueue();
      const handler = createMockHandler();
      handler.process.mockImplementationOnce(
        (
          _data: unknown,
          _jobId: string,
          _reporter: ProgressReporter,
          signal: AbortSignal,
        ) =>
          new Promise((resolve) => {
            // Its effect is committed; a rerun would repeat it.
            signal.addEventListener("abort", () => resolve({ success: true }), {
              once: true,
            });
          }),
      );
      queue.service.registerHandler("shell:embedding", handler);
      try {
        const id = await queue.enqueue();
        worker = shutdownWorker(queue.service);
        await worker.start();
        await waitUntil(
          () => worker.getStats().activeJobs > 0,
          "the worker to start the long job",
        );

        await worker.stop();

        expect(await queue.service.getStatus(id)).toMatchObject({
          status: "completed",
        });
      } finally {
        if (worker.isWorkerRunning()) await worker.stop();
        await queue.cleanup();
      }
    });

    it("lets an in-flight lease renewal finish before closing the database", async () => {
      const database = await createTestJobQueueDatabase();
      const service = JobQueueService.createFresh(
        database.config,
        createSilentLogger(),
      );
      const writer = createClient({ url: database.url });
      try {
        service.registerHandler("shell:embedding", createMockHandler());
        const id = await service.enqueue({
          type: "shell:embedding",
          data: { id: "entity-123", content: "test" },
          options: {
            source: "test",
            metadata: { operationType: "data_processing" },
          },
        });
        const job = await service.dequeue();
        if (!job?.attemptId) throw new Error("Expected a claimed job");
        const transaction = await writer.transaction("write");
        try {
          const renewal = service.renewAttemptLease(id, job.attemptId, 30_000);
          service.close();
          await transaction.commit();
          expect(await renewal).toBe(true);
          expect(
            await service.renewAttemptLease(id, job.attemptId, 30_000),
          ).toBe(false);
        } finally {
          transaction.close();
        }
      } finally {
        writer.close();
        service.close();
        await database.cleanup();
      }
    });

    it("stops renewing a stuck attempt when the queue closes after shutdown", async () => {
      const queue = await shutdownQueue();
      const handler = createMockHandler();
      const pending = Promise.withResolvers<{ success: true }>();
      handler.process.mockImplementationOnce(() => pending.promise);
      queue.service.registerHandler("shell:embedding", handler);
      const renew = spyOn(queue.service, "renewAttemptLease");
      const complete = spyOn(queue.service, "complete");
      const release = spyOn(queue.service, "release");
      const onUnhealthy = mock(() => {});
      try {
        await queue.enqueue();
        worker = shutdownWorker(queue.service, {
          attemptHeartbeatIntervalMs: 10,
          onUnhealthy,
        });
        await worker.start();
        await waitUntil(
          () => renew.mock.calls.length > 0,
          "a live lease renewal",
        );
        await worker.stop();
        const afterDrain = renew.mock.calls.length;
        await waitUntil(
          () => renew.mock.calls.length > afterDrain,
          "the live queue to retain the stuck attempt after worker shutdown",
        );
        expect(await renew.mock.results[afterDrain]?.value).toBe(true);
        queue.service.close();
        const stoppedAt = renew.mock.calls.length;
        await Bun.sleep(50);
        expect(renew.mock.calls.length).toBe(stoppedAt);
        expect(onUnhealthy).not.toHaveBeenCalled();
        pending.resolve({ success: true });
        await waitUntil(
          () => worker.getStats().activeJobs === 0,
          "the late handler to settle",
        );
        expect(complete).not.toHaveBeenCalled();
        expect(release).not.toHaveBeenCalled();
        expect(worker.getStats().failedJobs).toBe(0);
      } finally {
        pending.resolve({ success: true });
        if (worker.isWorkerRunning()) await worker.stop();
        await queue.cleanup();
      }
    });

    it("leaves a job that ignores the interruption to be reclaimed once the worker is gone", async () => {
      const queue = await shutdownQueue();
      const handler = createMockHandler();
      handler.process.mockImplementationOnce(
        () => new Promise<never>(() => undefined),
      );
      queue.service.registerHandler("shell:embedding", handler);
      const endWorkerSession = spyOn(queue.service, "endWorkerSession");
      try {
        const id = await queue.enqueue();
        // A short lease the worker never renews stands in for the process
        // exiting: the abandoned attempt lapses soon after the stop.
        worker = shutdownWorker(queue.service, {
          leaseDurationMs: 300,
          attemptHeartbeatIntervalMs: 60_000,
        });
        await worker.start();
        await waitUntil(
          () => worker.getStats().activeJobs > 0,
          "the worker to start the stuck job",
        );

        const started = performance.now();
        await worker.stop();

        expect(performance.now() - started).toBeLessThan(2_000);
        // Its session stays, so no other worker claims the job while this
        // process may still be running it.
        expect(endWorkerSession).not.toHaveBeenCalled();
        expect(await queue.service.getStatus(id)).toMatchObject({
          status: "processing",
        });

        // Once its lease lapses, the next worker reclaims it.
        worker = shutdownWorker(queue.service);
        await worker.start();
        await waitUntil(
          async () =>
            (await queue.service.getStatus(id))?.status === "completed",
          "the abandoned job to be reclaimed",
        );
        expect(handler.process).toHaveBeenCalledTimes(2);
      } finally {
        if (worker.isWorkerRunning()) await worker.stop();
        await queue.cleanup();
      }
    });

    it("should wait for active jobs before stopping", async () => {
      const handler = createMockHandler();
      let releaseProcessing = (): void => {};
      const processing = new Promise<void>((resolve) => {
        releaseProcessing = resolve;
      });
      handler.process.mockImplementation(async () => {
        await processing;
        return { success: true };
      });
      const result = createWorkerWithSingleJob(handler);
      worker = result.worker;

      await worker.start();
      await waitUntil(
        () => worker.getStats().activeJobs > 0,
        "the worker to claim a job and begin processing it",
      );

      let stopped = false;
      const stopPromise = worker.stop().then(() => {
        stopped = true;
      });
      await Promise.resolve();
      expect(stopped).toBe(false);
      releaseProcessing();
      await stopPromise;

      const stats = worker.getStats();
      expect(stats.isRunning).toBe(false);
      expect(stats.processedJobs).toBeGreaterThanOrEqual(1);
    });

    it("should wait for jobs claimed by an in-flight poll during stop", async () => {
      const handler = createMockHandler();
      let releaseProcessing = (): void => {};
      let signalProcessingStarted = (): void => {};
      const processing = new Promise<void>((resolve) => {
        releaseProcessing = resolve;
      });
      const processingStarted = new Promise<void>((resolve) => {
        signalProcessingStarted = resolve;
      });
      handler.process.mockImplementation(async () => {
        signalProcessingStarted();
        await processing;
        return { success: true };
      });

      let releaseDequeue: (job: JobInfo | null) => void = () => {};
      let signalDequeueStarted: () => void = () => {};
      const dequeueStarted = new Promise<void>((resolve) => {
        signalDequeueStarted = resolve;
      });

      let dequeueCalls = 0;
      const service = createMockJobQueueService({
        returns: { getHandler: handler },
      });
      spyOn(service, "dequeue").mockImplementation(() => {
        dequeueCalls++;
        if (dequeueCalls === 1) {
          signalDequeueStarted();
          return new Promise<JobInfo | null>((resolve) => {
            releaseDequeue = resolve;
          });
        }
        return Promise.resolve(null);
      });

      // concurrency 2 so the poll loop would try a second dequeue after stop
      worker = JobQueueWorker.createFresh(
        service,
        new MockProgressMonitor(),
        createSilentLogger(),
        { pollInterval: 10, concurrency: 2 },
      );
      await worker.start();

      // Poll is past its shouldStop check and blocked inside dequeue()
      await dequeueStarted;
      let stopped = false;
      const stopPromise = worker.stop().then(() => {
        stopped = true;
      });
      // The in-flight dequeue claims a job after stop() was called.
      releaseDequeue(testJob);
      await processingStarted;
      expect(stopped).toBe(false);
      releaseProcessing();
      await stopPromise;

      // The claimed job must be fully processed before stop() resolves,
      // and no further dequeue may happen once stop was requested
      expect(worker.getStats().processedJobs).toBe(1);
      expect(dequeueCalls).toBe(1);
    });
  });

  describe("Handler failure propagation", () => {
    it("should call fail() when handler returns { success: false }", async () => {
      const handler = createMockHandler();
      handler.process.mockImplementation(() =>
        Promise.resolve({ success: false, error: "Title is required" }),
      );
      const result = createWorkerWithSingleJob(handler);
      worker = result.worker;

      await worker.start();
      await waitUntil(
        () => worker.getStats().failedJobs > 0,
        "the worker to finish failing the job",
      );

      expect(result.mockService.fail).toHaveBeenCalled();
      expect(result.mockService.complete).not.toHaveBeenCalled();
    });

    it("should call complete() when handler returns { success: true }", async () => {
      const handler = createMockHandler();
      handler.process.mockImplementation(() =>
        Promise.resolve({ success: true, entityId: "abc" }),
      );
      const result = createWorkerWithSingleJob(handler);
      worker = result.worker;

      await worker.start();
      await waitUntil(
        () => worker.getStats().processedJobs > 0,
        "the worker to finish completing the job",
      );

      expect(result.mockService.complete).toHaveBeenCalledWith(
        testJob.id,
        { success: true, entityId: "abc" },
        testJob.attemptId,
      );
      expect(result.mockService.fail).not.toHaveBeenCalled();
      expect(handler.onTerminalSuccess).toHaveBeenCalledWith(
        { id: "entity-123", content: "test" },
        testJob.id,
        expect.any(Object),
        expect.any(AbortSignal),
      );
    });

    it("should report failed status to progress monitor when handler returns failure", async () => {
      const handler = createMockHandler();
      handler.process.mockImplementation(() =>
        Promise.resolve({ success: false, error: "No content source" }),
      );

      const progressMonitor = new MockProgressMonitor();
      const handleStatusChange = spyOn(
        progressMonitor,
        "handleJobStatusChange",
      );

      let callCount = 0;
      const service = createMockJobQueueService({
        returns: {
          getHandler: handler,
          getStatus: {
            ...testJob,
            status: "failed",
            lastError: "No content source",
          },
        },
      });
      spyOn(service, "dequeue").mockImplementation(() => {
        callCount++;
        return callCount === 1
          ? Promise.resolve(testJob)
          : Promise.resolve(null);
      });

      worker = JobQueueWorker.createFresh(
        service,
        progressMonitor,
        createSilentLogger(),
        {
          pollInterval: 50,
        },
      );

      await worker.start();
      await waitUntil(
        () => worker.getStats().failedJobs > 0,
        "the worker to finish failing the job",
      );

      expect(handleStatusChange).toHaveBeenCalledWith(
        testJob.id,
        "failed",
        testJob.metadata,
      );
      expect(handler.onTerminalError).toHaveBeenCalledTimes(1);
    });

    it("should not report failed status for controlled failure while retry is pending", async () => {
      const handler = createMockHandler();
      handler.process.mockImplementation(() =>
        Promise.resolve({ success: false, error: "Retry me" }),
      );

      const progressMonitor = new MockProgressMonitor();
      const handleStatusChange = spyOn(
        progressMonitor,
        "handleJobStatusChange",
      );

      let callCount = 0;
      const service = createMockJobQueueService({
        returns: {
          getHandler: handler,
          getStatus: { ...testJob, status: "pending", lastError: "Retry me" },
        },
      });
      spyOn(service, "dequeue").mockImplementation(() => {
        callCount++;
        return callCount === 1
          ? Promise.resolve(testJob)
          : Promise.resolve(null);
      });

      worker = JobQueueWorker.createFresh(
        service,
        progressMonitor,
        createSilentLogger(),
        {
          pollInterval: 50,
        },
      );

      await worker.start();
      // Both assertions below are negative, and nothing can wait for an event
      // that never arrives. Wait instead for the job to be done with — once the
      // worker has counted it, the reporting decision has already been made.
      await waitUntil(
        () => worker.getStats().failedJobs > 0,
        "the worker to finish processing the retryable failure",
      );

      expect(handleStatusChange).not.toHaveBeenCalled();
      expect(handler.onTerminalError).not.toHaveBeenCalled();
    });

    it("should count handler { success: false } as a failed job in stats", async () => {
      const handler = createMockHandler();
      handler.process.mockImplementation(() =>
        Promise.resolve({ success: false, error: "Missing title" }),
      );
      const result = createWorkerWithSingleJob(handler);
      worker = result.worker;

      await worker.start();
      await waitUntil(
        () => worker.getStats().failedJobs > 0,
        "the worker to count the failed job",
      );

      const stats = worker.getStats();
      expect(stats.failedJobs).toBe(1);
      expect(stats.processedJobs).toBe(0);
    });
  });

  describe("Failure outcomes", () => {
    function startLoggedSingleJob(
      handler: MockHandler | undefined,
      returns: MockJobQueueServiceReturns = {},
      job: JobInfo = testJob,
    ): {
      service: IJobQueueService;
      logger: Logger;
      statusChanges: ReturnType<typeof spyOn>;
    } {
      const service = createMockJobQueueService({
        returns: { ...returns, getHandler: handler },
      });
      let dequeueCalls = 0;
      spyOn(service, "dequeue").mockImplementation(async () => {
        dequeueCalls++;
        return dequeueCalls === 1 ? job : null;
      });
      const logger = createMockLogger();
      const progressMonitor = new MockProgressMonitor();
      const statusChanges = spyOn(progressMonitor, "handleJobStatusChange");
      worker = JobQueueWorker.createFresh(service, progressMonitor, logger, {
        pollInterval: 5,
      });
      return { service, logger, statusChanges };
    }

    const terminallyFailed = {
      getStatus: { ...testJob, status: "failed" as const },
    };

    async function jobSettled(): Promise<void> {
      await waitUntil(
        () =>
          worker.getStats().failedJobs + worker.getStats().processedJobs > 0,
        "the worker to settle the job",
      );
    }

    function reportedFailure(error: string): unknown[] {
      return ["Job failed", { jobId: testJob.id, type: testJob.type, error }];
    }

    it("records a reported failure and runs callbacks without logging the incident again", async () => {
      const handler = createMockHandler();
      const error = new ReportedError("Provider credentials rejected");
      handler.process.mockRejectedValue(error);
      const { service, logger } = startLoggedSingleJob(
        handler,
        terminallyFailed,
      );
      await worker.start();
      await jobSettled();
      expect(service.fail).toHaveBeenCalledWith(
        testJob.id,
        error,
        testJob.attemptId,
      );
      expect(worker.getStats().failedJobs).toBe(1);
      expect(handler.onError).toHaveBeenCalledTimes(1);
      expect(handler.onTerminalError).toHaveBeenCalledTimes(1);
      expect(logger.warn).not.toHaveBeenCalled();
    });

    it("reports a claim without a fencing token as failed", async () => {
      const { logger } = startLoggedSingleJob(
        createMockHandler(),
        {},
        {
          ...testJob,
          attemptId: null,
        },
      );

      await worker.start();
      await jobSettled();

      expect(logger.warn).toHaveBeenCalledWith(
        ...reportedFailure(
          "Claimed job test-job-123 has no attempt fencing token",
        ),
      );
    });

    it("fails a job whose type has no handler, without terminal failure events", async () => {
      const { service, logger, statusChanges } = startLoggedSingleJob(
        undefined,
        terminallyFailed,
      );

      await worker.start();
      await jobSettled();

      expect(service.fail).toHaveBeenCalledWith(
        testJob.id,
        new Error("No handler registered for job type: embedding"),
        testJob.attemptId,
      );
      expect(logger.warn).toHaveBeenCalledWith(
        ...reportedFailure("No handler registered for job type: embedding"),
      );
      expect(statusChanges).not.toHaveBeenCalled();
    });

    it("fails a handler's failure result without running onError", async () => {
      const handler = createMockHandler();
      handler.process.mockResolvedValue({
        success: false,
        error: "Title is required",
      });
      const { service, logger, statusChanges } = startLoggedSingleJob(
        handler,
        terminallyFailed,
      );

      await worker.start();
      await jobSettled();

      expect(handler.onError).not.toHaveBeenCalled();
      expect(service.fail).toHaveBeenCalledWith(
        testJob.id,
        new Error("Title is required"),
        testJob.attemptId,
      );
      expect(handler.onTerminalError).toHaveBeenCalledWith(
        new Error("Title is required"),
        { id: "entity-123", content: "test" },
        testJob.id,
        expect.any(Object),
        expect.any(AbortSignal),
      );
      expect(statusChanges).toHaveBeenCalledWith(
        testJob.id,
        "failed",
        testJob.metadata,
      );
      expect(logger.warn).toHaveBeenCalledWith(
        ...reportedFailure("Title is required"),
      );
    });

    it("names a failure result that carries no message", async () => {
      const handler = createMockHandler();
      handler.process.mockResolvedValue({ success: false });
      const { service, logger } = startLoggedSingleJob(handler);

      await worker.start();
      await jobSettled();

      expect(service.fail).toHaveBeenCalledWith(
        testJob.id,
        new Error("Handler returned failure"),
        testJob.attemptId,
      );
      expect(logger.warn).toHaveBeenCalledWith(
        ...reportedFailure("Handler returned failure"),
      );
    });

    it("runs onError before failing a job whose handler throws", async () => {
      const handler = createMockHandler();
      const thrown = new Error("processing failed");
      handler.process.mockRejectedValue(thrown);
      const order: string[] = [];
      handler.onError.mockImplementation(async () => {
        order.push("onError");
      });
      const { service, logger, statusChanges } = startLoggedSingleJob(
        handler,
        terminallyFailed,
      );
      spyOn(service, "fail").mockImplementation(async () => {
        order.push("fail");
        return true;
      });

      await worker.start();
      await jobSettled();

      expect(order).toEqual(["onError", "fail"]);
      expect(handler.onError).toHaveBeenCalledWith(
        thrown,
        { id: "entity-123", content: "test" },
        testJob.id,
        expect.any(Object),
        expect.any(AbortSignal),
      );
      expect(service.fail).toHaveBeenCalledWith(
        testJob.id,
        thrown,
        testJob.attemptId,
      );
      expect(handler.onTerminalError).toHaveBeenCalledWith(
        thrown,
        { id: "entity-123", content: "test" },
        testJob.id,
        expect.any(Object),
        expect.any(AbortSignal),
      );
      expect(statusChanges).toHaveBeenCalledWith(
        testJob.id,
        "failed",
        testJob.metadata,
      );
      expect(logger.warn).toHaveBeenCalledWith(
        ...reportedFailure("processing failed"),
      );
    });

    it("fails a job whose data does not validate, skipping the callbacks that need it", async () => {
      const handler = createMockHandler();
      handler.validateAndParse.mockReturnValue(null);
      const { service, logger, statusChanges } = startLoggedSingleJob(
        handler,
        terminallyFailed,
      );

      await worker.start();
      await jobSettled();

      expect(handler.process).not.toHaveBeenCalled();
      expect(handler.onError).not.toHaveBeenCalled();
      expect(handler.onTerminalError).not.toHaveBeenCalled();
      expect(service.fail).toHaveBeenCalledWith(
        testJob.id,
        new Error("Invalid job data for type: embedding"),
        testJob.attemptId,
      );
      expect(statusChanges).toHaveBeenCalledWith(
        testJob.id,
        "failed",
        testJob.metadata,
      );
      expect(logger.warn).toHaveBeenCalledWith(
        ...reportedFailure("Invalid job data for type: embedding"),
      );
    });

    it("reports a completion the attempt no longer owns as failed", async () => {
      const handler = createMockHandler();
      const { service, logger, statusChanges } = startLoggedSingleJob(handler);
      spyOn(service, "complete").mockResolvedValue(false);

      await worker.start();
      await jobSettled();

      expect(service.fail).not.toHaveBeenCalled();
      expect(handler.onTerminalSuccess).not.toHaveBeenCalled();
      expect(statusChanges).not.toHaveBeenCalled();
      expect(worker.getStats()).toMatchObject({
        processedJobs: 0,
        failedJobs: 1,
      });
      expect(logger.warn).toHaveBeenCalledWith(
        ...reportedFailure("Job attempt no longer owns the claim"),
      );
    });

    it("logs a failing success callback and still completes the job", async () => {
      const handler = createMockHandler();
      const callbackError = new Error("success callback broke");
      handler.onTerminalSuccess.mockRejectedValue(callbackError);
      const { logger, statusChanges } = startLoggedSingleJob(handler);

      await worker.start();
      await jobSettled();

      expect(logger.error).toHaveBeenCalledWith(
        "Terminal job success callback failed",
        { jobId: testJob.id, type: testJob.type, error: callbackError },
      );
      expect(statusChanges).toHaveBeenCalledWith(
        testJob.id,
        "completed",
        testJob.metadata,
      );
      expect(worker.getStats().processedJobs).toBe(1);
    });

    it("logs failing error callbacks and still fails the job", async () => {
      const handler = createMockHandler();
      handler.process.mockRejectedValue(new Error("processing failed"));
      const onErrorError = new Error("onError broke");
      const onTerminalErrorError = new Error("onTerminalError broke");
      handler.onError.mockRejectedValue(onErrorError);
      handler.onTerminalError.mockRejectedValue(onTerminalErrorError);
      const { service, logger, statusChanges } = startLoggedSingleJob(
        handler,
        terminallyFailed,
      );

      await worker.start();
      await jobSettled();

      expect(logger.error).toHaveBeenCalledWith(
        "Job handler error callback failed",
        { jobId: testJob.id, error: onErrorError },
      );
      expect(logger.error).toHaveBeenCalledWith(
        "Job handler terminal error callback failed",
        { jobId: testJob.id, error: onTerminalErrorError },
      );
      expect(service.fail).toHaveBeenCalledTimes(1);
      expect(statusChanges).toHaveBeenCalledWith(
        testJob.id,
        "failed",
        testJob.metadata,
      );
    });
  });
});

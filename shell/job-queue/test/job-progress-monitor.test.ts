import { createMockBatchJobManager } from "../src/test/index";
import { deferred } from "@brains/utils/deferred";
import { z } from "@brains/utils/zod";
import {
  describe,
  it,
  expect,
  beforeEach,
  afterEach,
  mock,
  spyOn,
} from "bun:test";
import type { Mock } from "bun:test";
import { JOB_CHANNELS } from "@brains/contracts";
import { JobProgressMonitor } from "../src/job-progress-monitor";
import { jobProgressChannel } from "../src/schemas";
import type {
  IBatchJobManager,
  IJobQueueService,
  JobContext,
} from "../src/types";
import type { JobQueue } from "../src/schema/job-queue";
import type { BatchJobStatus } from "../src/batch-schemas";
import { createSilentLogger } from "@brains/test-utils";
import { createMockMessageBus } from "@brains/messaging-service/test";
import type { Logger } from "@brains/utils/logger";
import type { IMessageBus } from "@brains/messaging-service";

const testRootJobId = "test-root-job-id";

function createMockJob(overrides: Partial<JobQueue> = {}): JobQueue {
  return {
    id: "job-123",
    type: "test-job",
    status: "processing",
    data: "{}",
    priority: 5,
    retryCount: 0,
    createdAt: Date.now(),
    maxRetries: 3,
    lastError: null,
    lastErrorPublic: null,
    result: null,
    progress: null,
    completedAt: null,
    startedAt: null,
    scheduledFor: Date.now(),
    metadata: {
      rootJobId: "job-123",
      operationType: "data_processing",
    },
    source: "test-source",
    attemptId: "attempt-123",
    workerSlotId: "worker-a",
    workerSessionId: "session-a",
    leaseExpiresAt: Date.now() + 10_000,
    attemptHeartbeatAt: Date.now(),
    runtimeUpdatedAt: Date.now(),
    brainVersion: null,
    brainVersionSortKey: null,
    ...overrides,
  };
}

describe("JobProgressMonitor", () => {
  let monitor: JobProgressMonitor;
  let mockJobQueueService: IJobQueueService;
  let mockBatchJobManager: IBatchJobManager;
  let mockMessageBus: IMessageBus;
  let mockLogger: Logger;

  let getStatusMock: Mock<(id: string) => Promise<JobQueue | null>>;
  let recordAttemptProgressMock: Mock<
    IJobQueueService["recordAttemptProgress"]
  >;
  let messageBusSendMock: ReturnType<typeof mock>;
  let getRuntimeUpdatesMock: Mock<IJobQueueService["getRuntimeUpdates"]>;

  beforeEach(() => {
    getStatusMock = mock(() => Promise.resolve(null));
    recordAttemptProgressMock = mock(() => Promise.resolve(true));
    getRuntimeUpdatesMock = mock(() => Promise.resolve([]));

    mockJobQueueService = {
      enqueue: mock(() => Promise.resolve("job-id")),
      dequeue: mock(() => Promise.resolve(null)),
      getSlottedTypes: mock(() => []),
      startWorkerSession: mock(() => Promise.resolve()),
      heartbeatWorkerSession: mock(() => Promise.resolve(true)),
      endWorkerSession: mock(() => Promise.resolve(true)),
      renewAttemptLease: mock(() => Promise.resolve(true)),
      recordAttemptProgress: recordAttemptProgressMock,
      getStatus: getStatusMock,
      getJobsByRootJobId: mock(() => Promise.resolve([])),
      complete: mock(() => Promise.resolve(true)),
      flagForReconciliation: mock(() => Promise.resolve(true)),
      fail: mock(() => Promise.resolve(true)),
      release: mock(() => Promise.resolve(true)),
      getActiveJobs: mock(() => Promise.resolve([])),
      getRecentJobs: mock(() => Promise.resolve([])),
      getFailedJobs: mock(() => Promise.resolve([])),
      registerHandler: mock(() => {}),
      unregisterHandler: mock(() => {}),
      unregisterPluginHandlers: mock(() => {}),
      getRegisteredTypes: mock(() => []),
      getHandler: mock(() => undefined),
      getValidator: mock(() => undefined),
      finalizeHandlerRegistrations: mock(() => []),
      getExecutionRegistrations: mock(() => []),
      update: mock(() => Promise.resolve(true)),
      getStatusByEntityId: mock(() => Promise.resolve(null)),
      getStats: mock(() =>
        Promise.resolve({
          pending: 0,
          processing: 0,
          failed: 0,
          completed: 0,
          total: 0,
        }),
      ),
      getDiagnostics: mock(() =>
        Promise.resolve({
          totals: { pending: 0, processing: 0, failed: 0, completed: 0 },
          byType: [],
          oldestPendingAgeMs: null,
          duePending: 0,
          oldestDuePendingAgeMs: null,
          latestClaimAgeMs: null,
          oldestProcessingAgeMs: null,
          staleLeaseCount: 0,
          unclaimablePending: 0,
          workerSessions: {
            total: 1,
            active: 1,
            stale: 0,
            latestHeartbeatAgeMs: 0,
          },
        }),
      ),
      waitForIdle: mock(() => Promise.resolve()),
      getRuntimeUpdates: getRuntimeUpdatesMock,
      cleanup: mock(() => Promise.resolve(0)),
      close: mock(() => {}),
    };

    mockBatchJobManager = createMockBatchJobManager();
    mockMessageBus = createMockMessageBus();
    messageBusSendMock = spyOn(mockMessageBus, "send");
    mockLogger = createSilentLogger();

    monitor = JobProgressMonitor.createFresh(
      mockJobQueueService,
      mockMessageBus,
      mockBatchJobManager,
      mockLogger,
    );
  });

  afterEach(async () => {
    await monitor.stop();
  });

  describe("basic functionality", () => {
    it("should be running in event-driven mode", () => {
      const stats = monitor.getStats();
      expect(stats.isRunning).toBe(true);
    });

    it("reports terminal stop and rejects restart", async () => {
      monitor.start();
      await monitor.stop();
      expect(monitor.getStats().isRunning).toBe(false);
      expect(() => monitor.start()).toThrow("stopped job progress monitor");
    });

    it.each(["read", "publish"] as const)(
      "joins stop callers and drains an admitted %s",
      async (phase) => {
        const entered = deferred();
        const release = deferred();
        const job = createMockJob({
          progress: { progress: 1, total: 2, message: "Admitted" },
        });
        getRuntimeUpdatesMock.mockImplementation(async () => {
          if (phase === "read") {
            entered.resolve();
            await release.promise;
          }
          return [{ job, cursor: { updatedAt: 2_000, jobId: job.id } }];
        });
        messageBusSendMock.mockImplementation(async () => {
          if (phase === "publish") {
            entered.resolve();
            await release.promise;
          }
          return { success: true };
        });
        const reader = JobProgressMonitor.createFresh(
          mockJobQueueService,
          mockMessageBus,
          mockBatchJobManager,
          mockLogger,
          "durable-reader",
        );
        expect(reader.getStats().isRunning).toBe(false);
        reader.start();
        expect(reader.getStats().isRunning).toBe(true);
        const polling = reader.pollDurableUpdates();
        expect(reader.pollDurableUpdates()).toBe(polling);
        await entered.promise;
        const stopping = reader.stop();
        let settled = false;
        void stopping.then(() => {
          settled = true;
        });
        try {
          expect(reader.stop()).toBe(stopping);
          await reader.pollDurableUpdates();
          expect(settled).toBe(false);
          expect(reader.getStats().isRunning).toBe(false);
          expect(getRuntimeUpdatesMock).toHaveBeenCalledTimes(1);
        } finally {
          release.resolve();
          await Promise.all([polling, stopping]);
        }
        expect(messageBusSendMock).toHaveBeenCalledTimes(1);
        await reader.pollDurableUpdates();
        expect(getRuntimeUpdatesMock).toHaveBeenCalledTimes(1);
        expect(messageBusSendMock).toHaveBeenCalledTimes(1);
      },
    );

    it("drains a poll that re-enters stop while beginning its queue read", async () => {
      const reader = JobProgressMonitor.createFresh(
        mockJobQueueService,
        mockMessageBus,
        mockBatchJobManager,
        mockLogger,
        "durable-reader",
      );
      const release = deferred();
      const entered = deferred();
      let stopping: Promise<void> | undefined;
      getRuntimeUpdatesMock.mockImplementation(async () => {
        stopping = reader.stop();
        entered.resolve();
        await release.promise;
        return [];
      });
      const polling = reader.pollDurableUpdates();
      await entered.promise;
      let settled = false;
      void stopping?.then(() => {
        settled = true;
      });
      try {
        await Promise.resolve();
        expect(settled).toBe(false);
      } finally {
        release.resolve();
        await Promise.all([polling, stopping]);
      }
      expect(getRuntimeUpdatesMock).toHaveBeenCalledTimes(1);
    });
  });

  describe("progress reporting", () => {
    it("should emit progress event when progress is reported", async () => {
      getStatusMock.mockResolvedValue(createMockJob());

      const progressReporter = monitor.createProgressReporter("job-123");
      await progressReporter.report({
        progress: 5,
        total: 10,
        message: "Processing step 5",
      });

      expect(messageBusSendMock).toHaveBeenCalledWith({
        type: "job-progress",
        payload: {
          id: "job-123",
          type: "job",
          status: "processing",
          message: "Processing step 5",
          metadata: {
            rootJobId: "job-123",
            operationType: "data_processing",
          },
          progress: {
            current: 5,
            total: 10,
            percentage: 50,
          },
        },
        sender: "job-progress-monitor",
        broadcast: true,
      });
    });

    it("should handle progress without totals", async () => {
      getStatusMock.mockResolvedValue(createMockJob());

      const progressReporter = monitor.createProgressReporter("job-123");
      await progressReporter.report({
        progress: 5,
        message: "Processing...",
      });

      expect(messageBusSendMock).toHaveBeenCalledWith({
        type: "job-progress",
        payload: {
          id: "job-123",
          type: "job",
          status: "processing",
          message: "Processing...",
          metadata: {
            rootJobId: "job-123",
            operationType: "data_processing",
          },
        },
        sender: "job-progress-monitor",
        broadcast: true,
      });
    });

    it("should handle missing job gracefully", async () => {
      getStatusMock.mockResolvedValue(null);

      const progressReporter = monitor.createProgressReporter("missing-job");
      await progressReporter.report({
        progress: 1,
        total: 10,
        message: "Processing...",
      });

      expect(messageBusSendMock).not.toHaveBeenCalled();
    });

    it("drops progress from an obsolete fenced attempt", async () => {
      recordAttemptProgressMock.mockResolvedValue(false);
      getStatusMock.mockResolvedValue(createMockJob());

      const progressReporter = monitor.createProgressReporter(
        "job-123",
        "obsolete-attempt",
      );
      await progressReporter.report({
        progress: 5,
        total: 10,
        message: "Stale progress",
      });

      expect(recordAttemptProgressMock).toHaveBeenCalledWith(
        "job-123",
        "obsolete-attempt",
        { progress: 5, total: 10, message: "Stale progress" },
      );
      expect(getStatusMock).not.toHaveBeenCalled();
      expect(messageBusSendMock).not.toHaveBeenCalled();
    });

    it("persists worker progress without publishing on its local bus", async () => {
      const writerMonitor = JobProgressMonitor.createFresh(
        mockJobQueueService,
        mockMessageBus,
        mockBatchJobManager,
        mockLogger,
        "durable-writer",
      );
      getStatusMock.mockResolvedValue(createMockJob());

      await writerMonitor
        .createProgressReporter("job-123", "attempt-123")
        .report({ progress: 4, total: 10, message: "Durable" });

      expect(recordAttemptProgressMock).toHaveBeenCalledWith(
        "job-123",
        "attempt-123",
        { progress: 4, total: 10, message: "Durable" },
      );
      expect(getStatusMock).not.toHaveBeenCalled();
      expect(messageBusSendMock).not.toHaveBeenCalled();
    });

    it("retries the same page after a batch read failure and uses its terminal snapshots", async () => {
      const reader = JobProgressMonitor.createFresh(
        mockJobQueueService,
        mockMessageBus,
        mockBatchJobManager,
        mockLogger,
        "durable-reader",
      );
      const job = createMockJob({
        status: "failed",
        lastError: "worker failure",
      });
      const silent = createMockJob({
        id: "hidden",
        status: "completed",
        metadata: { ...job.metadata, silent: true },
      });
      const page = [job, silent].map((entry, index) => ({
        job: entry,
        cursor: { updatedAt: 100 + index, jobId: entry.id },
      }));
      getRuntimeUpdatesMock
        .mockResolvedValueOnce(page)
        .mockResolvedValueOnce(page);
      const progress = spyOn(mockBatchJobManager, "getBatchProgress")
        .mockRejectedValueOnce(new Error("busy"))
        .mockResolvedValueOnce([]);
      try {
        await reader.pollDurableUpdates();
        expect(messageBusSendMock).not.toHaveBeenCalled();
        await reader.pollDurableUpdates();
        expect(getRuntimeUpdatesMock.mock.calls[1]).toEqual(
          getRuntimeUpdatesMock.mock.calls[0],
        );
        expect(progress).toHaveBeenCalledWith([job.id, silent.id]);
        expect(getStatusMock).not.toHaveBeenCalled();
        expect(messageBusSendMock).toHaveBeenCalledTimes(1);
        expect(messageBusSendMock).toHaveBeenCalledWith(
          expect.objectContaining({
            payload: expect.objectContaining({
              id: job.id,
              status: "failed",
              message: "worker failure",
            }),
          }),
        );
      } finally {
        await reader.stop();
      }
    });

    it("publishes durable worker progress from the web process", async () => {
      const job = createMockJob({
        progress: { progress: 4, total: 10, message: "Durable" },
        attemptHeartbeatAt: 2_000,
      });
      getRuntimeUpdatesMock
        .mockResolvedValueOnce([
          { job, cursor: { updatedAt: 2_000, jobId: job.id } },
        ])
        .mockResolvedValueOnce([]);
      const readerMonitor = JobProgressMonitor.createFresh(
        mockJobQueueService,
        mockMessageBus,
        mockBatchJobManager,
        mockLogger,
        "durable-reader",
      );

      await readerMonitor.pollDurableUpdates();

      expect(messageBusSendMock).toHaveBeenCalledWith({
        type: "job-progress",
        payload: expect.objectContaining({
          id: "job-123",
          status: "processing",
          message: "Durable",
          progress: { current: 4, total: 10, percentage: 40 },
        }),
        sender: "job-progress-monitor",
        broadcast: true,
      });
    });
  });

  // The channel is the contract between the monitor and every plugin that
  // follows job progress: what the monitor sends must be what it takes.
  describe("job progress channel", () => {
    it("names the job progress event", () => {
      expect(jobProgressChannel.name).toBe(JOB_CHANNELS.progress);
    });

    it("takes every event the monitor sends", async () => {
      getStatusMock.mockResolvedValue(createMockJob());
      await monitor
        .createProgressReporter("job-123")
        .report({ progress: 5, total: 10, message: "Halfway" });
      getStatusMock.mockResolvedValue(
        createMockJob({ status: "completed", completedAt: Date.now() }),
      );
      await monitor.emitJobCompletion("job-123");
      getStatusMock.mockResolvedValue(
        createMockJob({
          status: "failed",
          completedAt: Date.now(),
          lastError: "Something went wrong",
        }),
      );
      await monitor.emitJobFailure("job-123");
      await monitor.emitBatchProgress(
        "batch-456",
        {
          batchId: "batch-456",
          totalOperations: 2,
          completedOperations: 1,
          failedOperations: 1,
          errors: ["one failed"],
          status: "processing",
          currentOperation: "Second",
        },
        { rootJobId: testRootJobId, operationType: "batch_processing" },
      );

      const sent: unknown[] = messageBusSendMock.mock.calls.map(
        ([request]) => request,
      );
      expect(sent).toHaveLength(4);
      for (const request of sent) {
        expect(request).toMatchObject({ type: jobProgressChannel.name });
        const payload = z
          .object({ payload: z.unknown() })
          .parse(request).payload;
        const parsed = jobProgressChannel.schema.safeParse(payload);
        expect(parsed.success).toBe(true);
        // Nothing the monitor sends is lost to the schema.
        expect(payload).toEqual(parsed.success ? parsed.data : undefined);
      }
    });

    it("refuses an event without the job's routing metadata", () => {
      expect(
        jobProgressChannel.schema.safeParse({
          id: "job-123",
          type: "job",
          status: "completed",
        }).success,
      ).toBe(false);
    });
  });

  describe("batch progress", () => {
    it("should emit batch progress event", async () => {
      const batchStatus: BatchJobStatus = {
        batchId: "batch-456",
        totalOperations: 10,
        completedOperations: 3,
        failedOperations: 0,
        errors: [],
        status: "processing",
        currentOperation: "Processing operation 4",
      };

      const metadata: JobContext = {
        rootJobId: testRootJobId,
        operationType: "batch_processing",
      };

      await monitor.emitBatchProgress("batch-456", batchStatus, metadata);

      expect(messageBusSendMock).toHaveBeenCalledWith({
        type: "job-progress",
        payload: {
          id: "batch-456",
          type: "batch",
          status: "processing",
          metadata,
          batchDetails: {
            totalOperations: 10,
            completedOperations: 3,
            failedOperations: 0,
            currentOperation: "Processing operation 4",
            errors: [],
          },
          progress: {
            current: 3,
            total: 10,
            percentage: 30,
          },
        },
        sender: "job-progress-monitor",
        broadcast: true,
      });
    });

    it("should calculate percentage correctly", async () => {
      const batchStatus: BatchJobStatus = {
        batchId: "batch-456",
        totalOperations: 4,
        completedOperations: 3,
        failedOperations: 0,
        errors: [],
        status: "processing",
      };

      const metadata: JobContext = {
        rootJobId: testRootJobId,
        operationType: "batch_processing",
      };

      await monitor.emitBatchProgress("batch-456", batchStatus, metadata);

      const call = messageBusSendMock.mock.calls[0];
      if (call) {
        expect(call[0]).toMatchObject({
          payload: {
            progress: {
              current: 3,
              total: 4,
              percentage: 75,
            },
          },
        });
      }
    });
  });

  describe("completion events", () => {
    it("should emit job completion event", async () => {
      const mockJob = createMockJob({
        status: "completed",
        completedAt: Date.now(),
        metadata: {
          rootJobId: "job-123",
          operationType: "data_processing",
        },
      });
      getStatusMock.mockResolvedValue(mockJob);

      await monitor.emitJobCompletion("job-123");

      expect(messageBusSendMock).toHaveBeenCalledWith({
        type: "job-progress",
        payload: {
          id: "job-123",
          type: "job",
          status: "completed",
          metadata: {
            rootJobId: "job-123",
            operationType: "data_processing",
          },
          jobDetails: {
            jobType: "test-job",
            priority: 5,
            retryCount: 0,
          },
        },
        sender: "job-progress-monitor",
        broadcast: true,
      });
    });

    it("should emit job failure event", async () => {
      const mockJob = createMockJob({
        status: "failed",
        completedAt: Date.now(),
        lastError: "Something went wrong",
        metadata: {
          rootJobId: "job-123",
          operationType: "data_processing",
        },
      });
      getStatusMock.mockResolvedValue(mockJob);

      await monitor.emitJobFailure("job-123");

      expect(messageBusSendMock).toHaveBeenCalledWith({
        type: "job-progress",
        payload: {
          id: "job-123",
          type: "job",
          status: "failed",
          message: "Something went wrong",
          metadata: {
            rootJobId: "job-123",
            operationType: "data_processing",
          },
          jobDetails: {
            jobType: "test-job",
            priority: 5,
            retryCount: 0,
          },
        },
        sender: "job-progress-monitor",
        broadcast: true,
      });
    });

    it("should handle missing job in completion gracefully", async () => {
      getStatusMock.mockResolvedValue(null);

      await monitor.emitJobCompletion("missing-job");
      await monitor.emitJobFailure("missing-job");

      expect(messageBusSendMock).not.toHaveBeenCalled();
    });

    it("should skip individual job completion for batch operations", async () => {
      const mockJob = createMockJob({
        id: "child-job-456",
        status: "completed",
        completedAt: Date.now(),
        metadata: {
          rootJobId: "batch-789",
          operationType: "data_processing",
        },
      });
      getStatusMock.mockResolvedValue(mockJob);

      await monitor.emitJobCompletion("child-job-456");

      expect(messageBusSendMock).not.toHaveBeenCalled();
    });

    it("should skip individual job failure for batch operations", async () => {
      const mockJob = createMockJob({
        id: "child-job-456",
        status: "failed",
        completedAt: Date.now(),
        lastError: "Something went wrong",
        metadata: {
          rootJobId: "batch-789",
          operationType: "data_processing",
        },
      });
      getStatusMock.mockResolvedValue(mockJob);

      await monitor.emitJobFailure("child-job-456");

      expect(messageBusSendMock).not.toHaveBeenCalled();
    });
  });

  describe("silent jobs", () => {
    const silentMetadata: JobContext = {
      rootJobId: "job-123",
      operationType: "data_processing",
      silent: true,
    };

    it("does not emit progress events", async () => {
      getStatusMock.mockResolvedValue(
        createMockJob({ metadata: silentMetadata }),
      );

      const progressReporter = monitor.createProgressReporter("job-123");
      await progressReporter.report({
        progress: 5,
        total: 10,
        message: "Processing step 5",
      });

      expect(messageBusSendMock).not.toHaveBeenCalled();
    });

    it("does not emit completion or failure events", async () => {
      getStatusMock.mockResolvedValue(
        createMockJob({
          status: "completed",
          completedAt: Date.now(),
          metadata: silentMetadata,
        }),
      );

      await monitor.emitJobCompletion("job-123");
      await monitor.emitJobFailure("job-123");

      expect(messageBusSendMock).not.toHaveBeenCalled();
    });

    it("checks batch membership without fetching or publishing the silent job", async () => {
      getStatusMock.mockResolvedValue(
        createMockJob({
          status: "completed",
          completedAt: Date.now(),
          metadata: silentMetadata,
        }),
      );
      const progress = spyOn(mockBatchJobManager, "getBatchProgress");

      await monitor.handleJobStatusChange(
        "job-123",
        "completed",
        silentMetadata,
      );

      expect(messageBusSendMock).not.toHaveBeenCalled();
      expect(progress).toHaveBeenCalledWith(["job-123"]);
      expect(getStatusMock).not.toHaveBeenCalled();
    });
  });

  describe("error handling", () => {
    it("should handle message bus errors gracefully", async () => {
      messageBusSendMock.mockRejectedValue(new Error("Message bus error"));
      getStatusMock.mockResolvedValue(createMockJob());

      const progressReporter = monitor.createProgressReporter("job-123");

      try {
        await progressReporter.report({
          progress: 1,
          total: 10,
          message: "Processing...",
        });
      } catch (error) {
        expect(error).toEqual(new Error("Message bus error"));
      }
    });
  });
});

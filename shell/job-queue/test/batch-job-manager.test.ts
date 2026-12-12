import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import { BatchJobManager } from "../src/batch-job-manager";
import { JobQueueService } from "../src/job-queue-service";
import type { JobHandler, JobQueueDbConfig } from "../src/types";
import type { BatchOperation } from "../src/batch-schemas";
import type { JobOptions } from "../src/schema/types";
import { JOB_STATUS } from "../src/schemas";
import { createTestJobQueueDatabase } from "./helpers/test-job-queue-db";
import { createSilentLogger } from "@brains/test-utils";
import { deferred } from "@brains/utils/deferred";
import { createId } from "@brains/utils/id";
import { Effect } from "@brains/utils/effect";
import { TestClock } from "@brains/utils/effect/test";

const defaultBatchOptions: JobOptions = {
  source: "test:batch-manager",
  metadata: { operationType: "data_processing" },
};

function batchOpts(overrides: Partial<JobOptions> = {}): JobOptions {
  return { ...defaultBatchOptions, ...overrides };
}

class MockEmbeddingHandler implements JobHandler {
  public processCallCount = 0;
  public shouldFail = false;

  async process(_data: unknown, _jobId: string): Promise<void> {
    this.processCallCount++;
    if (this.shouldFail) {
      throw new Error("Embedding operation failed");
    }
  }

  async onError(_error: Error, _data: unknown, _jobId: string): Promise<void> {}

  validateAndParse(data: unknown): unknown {
    return data;
  }
}

describe("BatchJobManager", () => {
  let batchManager: BatchJobManager;
  let jobQueueService: JobQueueService;
  let config: JobQueueDbConfig;
  let cleanup: () => Promise<void>;
  let embeddingHandler: MockEmbeddingHandler;

  beforeEach(async () => {
    const dbResult = await createTestJobQueueDatabase();
    config = dbResult.config;
    cleanup = dbResult.cleanup;

    const logger = createSilentLogger();
    jobQueueService = JobQueueService.createFresh(config, logger);
    batchManager = BatchJobManager.createFresh(jobQueueService, logger);

    embeddingHandler = new MockEmbeddingHandler();
    jobQueueService.registerHandler("embedding", embeddingHandler);
  });

  afterEach(async () => {
    await batchManager.stop();
    jobQueueService.close();
    await cleanup();
  });

  function enqueueBatch(
    operations: BatchOperation[],
    options: JobOptions = defaultBatchOptions,
    batchId: string = createId(),
  ): Promise<string> {
    return batchManager.enqueueBatch(operations, options, batchId);
  }

  describe("enqueueBatch", () => {
    it("should enqueue a batch of operations successfully", async () => {
      const operations: BatchOperation[] = [
        {
          type: "embedding",
          data: { entityId: "entity-1", entityType: "note" },
        },
        {
          type: "embedding",
          data: { entityId: "entity-2", entityType: "note" },
        },
      ];

      const batchId = createId();
      const returnedBatchId = await batchManager.enqueueBatch(
        operations,
        defaultBatchOptions,
        batchId,
      );

      expect(returnedBatchId).toBe(batchId);

      const status = await batchManager.getBatchStatus(batchId);
      expect(status).toBeDefined();
      expect(status?.totalOperations).toBe(2);
      expect(status?.status).toBe(JOB_STATUS.PROCESSING);
    });

    it("should enqueue batch with options", async () => {
      const batchId = createId();
      const returnedBatchId = await batchManager.enqueueBatch(
        [{ type: "embedding", data: { entityId: "entity-1" } }],
        batchOpts({ priority: 5, maxRetries: 1 }),
        batchId,
      );
      expect(returnedBatchId).toBe(batchId);

      const status = await batchManager.getBatchStatus(batchId);
      expect(status).toBeDefined();
      expect(status?.totalOperations).toBe(1);
    });

    it("should register batch metadata before enqueueing child jobs", async () => {
      const batchId = createId();
      const observed: Array<{ status: string; total: number } | null> = [];
      const originalEnqueue = jobQueueService.enqueue.bind(jobQueueService);
      jobQueueService.enqueue = async (
        request,
      ): ReturnType<typeof originalEnqueue> => {
        // Simulates a fast child resolving its batch while enqueueing is
        // still in progress — the batch must already be visible and must
        // not look terminal
        const status = await batchManager.getBatchStatus(batchId);
        observed.push(
          status
            ? { status: status.status, total: status.totalOperations }
            : null,
        );
        return originalEnqueue(request);
      };

      try {
        await batchManager.enqueueBatch(
          [
            { type: "embedding", data: { entityId: "entity-1" } },
            { type: "embedding", data: { entityId: "entity-2" } },
          ],
          defaultBatchOptions,
          batchId,
        );
      } finally {
        jobQueueService.enqueue = originalEnqueue;
      }

      expect(observed).toEqual([
        { status: JOB_STATUS.PROCESSING, total: 2 },
        { status: JOB_STATUS.PROCESSING, total: 2 },
      ]);
    });

    it("retains admitted work and fails remaining slots on interrupted admission", async () => {
      const batchId = createId();
      const originalEnqueue = jobQueueService.enqueue.bind(jobQueueService);
      let calls = 0;
      jobQueueService.enqueue = async (
        request,
      ): ReturnType<typeof originalEnqueue> => {
        calls++;
        if (calls === 2) {
          throw new Error("enqueue exploded");
        }
        return originalEnqueue(request);
      };

      try {
        expect(
          batchManager.enqueueBatch(
            [
              { type: "embedding", data: { entityId: "entity-1" } },
              { type: "embedding", data: { entityId: "entity-2" } },
            ],
            defaultBatchOptions,
            batchId,
          ),
        ).rejects.toThrow("enqueue exploded");
      } finally {
        jobQueueService.enqueue = originalEnqueue;
      }

      expect(await batchManager.getBatchStatus(batchId)).toMatchObject({
        status: "processing",
        failedOperations: 1,
      });
      const child = await jobQueueService.dequeue();
      if (!child) throw new Error("Missing admitted job");
      await jobQueueService.complete(
        child.id,
        {},
        child.attemptId ?? undefined,
      );
      expect(await batchManager.getBatchStatus(batchId)).toMatchObject({
        status: "failed",
        completedOperations: 1,
        failedOperations: 1,
        errors: ["Batch admission interrupted"],
      });
    });

    it("should throw error for empty batch", async () => {
      expect(async () => {
        await enqueueBatch([]);
      }).toThrow("Cannot enqueue empty batch");
    });

    it("should preflight handlers before enqueueing any batch operations", async () => {
      const batchId = createId();

      expect(async () => {
        await batchManager.enqueueBatch(
          [
            { type: "embedding", data: { entityId: "entity-1" } },
            { type: "missing-handler", data: { entityId: "entity-2" } },
          ],
          defaultBatchOptions,
          batchId,
        );
      }).toThrow("No job type declared: missing-handler");

      expect(await batchManager.getBatchStatus(batchId)).toBeNull();
      expect(await jobQueueService.getActiveJobs()).toHaveLength(0);
    });

    it("should preflight data validation before enqueueing any batch operations", async () => {
      jobQueueService.registerHandler("invalid", {
        process: async () => undefined,
        validateAndParse: () => null,
      });
      const batchId = createId();

      expect(async () => {
        await batchManager.enqueueBatch(
          [
            { type: "embedding", data: { entityId: "entity-1" } },
            { type: "invalid", data: { entityId: "entity-2" } },
          ],
          defaultBatchOptions,
          batchId,
        );
      }).toThrow("Invalid job data for type: invalid");

      expect(await batchManager.getBatchStatus(batchId)).toBeNull();
      expect(await jobQueueService.getActiveJobs()).toHaveLength(0);
    });
  });

  describe("validation-only registration mode (web process)", () => {
    let webService: JobQueueService;
    let webBatchManager: BatchJobManager;

    beforeEach(() => {
      const logger = createSilentLogger();
      webService = JobQueueService.createFresh(config, logger, {
        handlerRegistrationMode: "validation-only",
      });
      webBatchManager = BatchJobManager.createFresh(webService, logger);
      webService.registerHandler("embedding", new MockEmbeddingHandler());
    });

    afterEach(async () => {
      await webBatchManager.stop();
      webService.close();
    });

    it("should enqueue a batch for a declared job type", async () => {
      const batchId = createId();
      const returnedBatchId = await webBatchManager.enqueueBatch(
        [{ type: "embedding", data: { entityId: "entity-1" } }],
        defaultBatchOptions,
        batchId,
      );

      expect(returnedBatchId).toBe(batchId);
      const status = await webBatchManager.getBatchStatus(batchId);
      expect(status?.totalOperations).toBe(1);
    });

    it("should still reject undeclared job types", async () => {
      expect(async () => {
        await webBatchManager.enqueueBatch(
          [{ type: "missing-handler", data: { entityId: "entity-1" } }],
          defaultBatchOptions,
          createId(),
        );
      }).toThrow("No job type declared: missing-handler");
    });

    it("should still preflight data validation", async () => {
      webService.registerHandler("invalid", {
        process: async () => undefined,
        validateAndParse: () => null,
      });

      expect(async () => {
        await webBatchManager.enqueueBatch(
          [{ type: "invalid", data: { entityId: "entity-1" } }],
          defaultBatchOptions,
          createId(),
        );
      }).toThrow("Invalid job data for type: invalid");
    });
  });

  describe("getBatchStatus", () => {
    it("should return null for non-existent batch", async () => {
      const status = await batchManager.getBatchStatus("non-existent");
      expect(status).toBeNull();
    });

    it("should return basic status for simple batch", async () => {
      const batchId = createId();
      await batchManager.enqueueBatch(
        [{ type: "embedding", data: { entityId: "entity-1" } }],
        defaultBatchOptions,
        batchId,
      );
      const status = await batchManager.getBatchStatus(batchId);

      expect(status).toBeDefined();
      expect(status?.batchId).toBe(batchId);
      expect(status?.totalOperations).toBe(1);
      expect(status?.completedOperations).toBe(0);
      expect(status?.failedOperations).toBe(0);
      expect(status?.status).toBe(JOB_STATUS.PROCESSING);
      expect(status?.errors).toEqual([]);
    });

    it("should track multiple operations in batch", async () => {
      const batchId = createId();
      await batchManager.enqueueBatch(
        [
          { type: "embedding", data: { entityId: "entity-1" } },
          { type: "embedding", data: { entityId: "entity-2" } },
        ],
        defaultBatchOptions,
        batchId,
      );
      const status = await batchManager.getBatchStatus(batchId);

      expect(status?.totalOperations).toBe(2);
      expect(status?.batchId).toBe(batchId);
    });

    it("keeps a batch active when its first child finishes before the second is admitted", async () => {
      const batchId = createId();
      const secondEnqueue = deferred();
      const admitSecond = deferred();
      const enqueue = jobQueueService.enqueue.bind(jobQueueService);
      let calls = 0;
      jobQueueService.enqueue = async (request): ReturnType<typeof enqueue> => {
        if (++calls === 2) {
          secondEnqueue.resolve();
          await admitSecond.promise;
        }
        return enqueue(request);
      };

      const admission = enqueueBatch(
        [
          { type: "embedding", data: { entityId: "entity-1" } },
          { type: "embedding", data: { entityId: "entity-2" } },
        ],
        defaultBatchOptions,
        batchId,
      );
      await secondEnqueue.promise;
      const first = await jobQueueService.dequeue();
      if (!first) throw new Error("expected the first child");
      await jobQueueService.complete(
        first.id,
        {},
        first.attemptId ?? undefined,
      );

      // Capture the durable snapshot while the second admission is blocked.
      const reading = await batchManager.getBatchStatus(batchId);
      admitSecond.resolve();
      await admission;
      expect(reading).toMatchObject({
        status: JOB_STATUS.PROCESSING,
        totalOperations: 2,
        completedOperations: 1,
      });
      expect(await batchManager.cleanup(0)).toBe(0);
      expect(await jobQueueService.cleanup(0)).toBe(0);

      const second = await jobQueueService.dequeue();
      if (!second) throw new Error("expected the second child");
      await jobQueueService.complete(
        second.id,
        {},
        second.attemptId ?? undefined,
      );
      expect(await batchManager.getBatchStatus(batchId)).toMatchObject({
        status: JOB_STATUS.COMPLETED,
        completedOperations: 2,
      });
    });

    it("should treat missing child jobs as failed operations", async () => {
      const batchId = createId();
      await batchManager.registerBatch(
        batchId,
        ["missing-job-id"],
        [{ type: "embedding", data: { entityId: "entity-1" } }],
        defaultBatchOptions.source,
        { ...defaultBatchOptions.metadata, rootJobId: batchId },
      );

      const status = await batchManager.getBatchStatus(batchId);

      expect(status?.status).toBe(JOB_STATUS.FAILED);
      expect(status?.failedOperations).toBe(1);
      expect(status?.errors).toContain(
        "Missing job missing-job-id for embedding",
      );
    });
  });

  describe("batch status tracking", () => {
    it("should show correct status as jobs complete", async () => {
      const batchId = createId();
      await batchManager.enqueueBatch(
        [{ type: "embedding", data: { entityId: "entity-1" } }],
        defaultBatchOptions,
        batchId,
      );
      const status = await batchManager.getBatchStatus(batchId);

      expect(status?.totalOperations).toBe(1);
      expect(status?.completedOperations).toBe(0);
      expect(status?.failedOperations).toBe(0);
    });

    it("should handle cleanup of old batches", async () => {
      const batchId = createId();
      await batchManager.enqueueBatch(
        [{ type: "embedding", data: { entityId: "entity-1" } }],
        defaultBatchOptions,
        batchId,
      );

      const statusBefore = await batchManager.getBatchStatus(batchId);
      expect(statusBefore).toBeDefined();

      const cleaned = await batchManager.cleanup(0);
      expect(cleaned).toBe(0);

      const statusAfter = await batchManager.getBatchStatus(batchId);
      expect(statusAfter).toBeDefined();
    });
  });

  describe("getActiveBatches", () => {
    it("should return only active batches", async () => {
      const batch1Id = createId();
      await batchManager.enqueueBatch(
        [{ type: "embedding", data: { entityId: "entity-1" } }],
        defaultBatchOptions,
        batch1Id,
      );

      const batch2Id = createId();
      await batchManager.enqueueBatch(
        [
          { type: "embedding", data: { entityId: "entity-2" } },
          { type: "embedding", data: { entityId: "entity-3" } },
        ],
        defaultBatchOptions,
        batch2Id,
      );

      const batch3Id = createId();
      const returnedBatch3Id = await batchManager.enqueueBatch(
        [{ type: "embedding", data: { entityId: "entity-4" } }],
        defaultBatchOptions,
        batch3Id,
      );
      expect(returnedBatch3Id).toBe(batch3Id);

      const job = await jobQueueService.dequeue();
      if (job) {
        await jobQueueService.complete(job.id, {}, job.attemptId ?? undefined);
      }

      const activeBatches = await batchManager.getActiveBatches();

      expect(activeBatches.length).toBeGreaterThanOrEqual(2);

      for (const batch of activeBatches) {
        expect(batch.batchId).toBeDefined();
        expect(batch.status).toBeDefined();
        expect(batch.metadata).toBeDefined();
        expect(batch.metadata.operations).toBeInstanceOf(Array);
        expect(batch.metadata.startedAt).toBeDefined();
      }

      const batch3 = activeBatches.find((b) => b.batchId === batch3Id);
      expect(batch3?.metadata.metadata.rootJobId).toBeDefined();

      for (const batch of activeBatches) {
        expect(batch.metadata.source).toBe("test:batch-manager");
      }
    });

    it("should return empty array when no active batches", async () => {
      const batchId = createId();
      await batchManager.enqueueBatch(
        [{ type: "embedding", data: { entityId: "entity-1" } }],
        defaultBatchOptions,
        batchId,
      );

      const job = await jobQueueService.dequeue();
      if (job) {
        await jobQueueService.complete(job.id, {}, job.attemptId ?? undefined);
      }

      const activeBatches = await batchManager.getActiveBatches();

      expect(activeBatches.length).toBe(0);
    });

    it("should include processing batches", async () => {
      const batchId = createId();
      const returnedBatchId = await batchManager.enqueueBatch(
        [
          { type: "embedding", data: { entityId: "entity-1" } },
          { type: "embedding", data: { entityId: "entity-2" } },
        ],
        defaultBatchOptions,
        batchId,
      );
      expect(returnedBatchId).toBe(batchId);

      await jobQueueService.dequeue();

      const activeBatches = await batchManager.getActiveBatches();

      expect(activeBatches.length).toBe(1);
      expect(activeBatches[0]?.batchId).toBe(batchId);
      expect(activeBatches[0]?.status.status).toBe("processing");
    });
  });

  describe("durable retention", () => {
    async function driveBatchToCompletion(batchId: string): Promise<void> {
      await batchManager.enqueueBatch(
        [{ type: "embedding", data: { entityId: "entity-1" } }],
        defaultBatchOptions,
        batchId,
      );
      const job = await jobQueueService.dequeue();
      if (!job) throw new Error("expected to dequeue a job");
      await jobQueueService.complete(
        job.id,
        { ok: true },
        job.attemptId ?? undefined,
      );
    }

    it("retains terminal summaries after queue row cleanup, before any status read", async () => {
      const batchId = createId();
      await driveBatchToCompletion(batchId);
      expect(await jobQueueService.cleanup(0)).toBe(1);
      expect(await batchManager.cleanup(60_000)).toBe(0);
      expect(await batchManager.getBatchStatus(batchId)).toMatchObject({
        status: JOB_STATUS.COMPLETED,
        completedOperations: 1,
      });
    });

    it("expires observed terminal batches without reading their children", async () => {
      const batchId = createId();
      await driveBatchToCompletion(batchId);
      await batchManager.getBatchStatus(batchId);

      let getStatusCalls = 0;
      const originalGetStatus = jobQueueService.getStatus.bind(jobQueueService);
      jobQueueService.getStatus = async (
        id: string,
      ): ReturnType<typeof jobQueueService.getStatus> => {
        getStatusCalls++;
        return originalGetStatus(id);
      };

      try {
        const cleaned = await batchManager.cleanup(0);
        expect(cleaned).toBe(1);
        expect(getStatusCalls).toBe(0);
        expect(await batchManager.getBatchStatus(batchId)).toBeNull();
      } finally {
        jobQueueService.getStatus = originalGetStatus;
      }
    });

    it("expires unobserved terminal batches without reading their children", async () => {
      const batchId = createId();
      await driveBatchToCompletion(batchId);

      let getStatusCalls = 0;
      const originalGetStatus = jobQueueService.getStatus.bind(jobQueueService);
      jobQueueService.getStatus = async (
        id: string,
      ): ReturnType<typeof originalGetStatus> => {
        getStatusCalls++;
        return originalGetStatus(id);
      };

      try {
        const cleaned = await batchManager.cleanup(0);
        expect(cleaned).toBe(1);
        expect(getStatusCalls).toBe(0);
        expect(await batchManager.getBatchStatus(batchId)).toBeNull();
      } finally {
        jobQueueService.getStatus = originalGetStatus;
      }
    });
  });

  describe("lifecycle", () => {
    it("should run cleanup on schedule and stop when stopped", async () => {
      const program = Effect.gen(function* () {
        const clock = yield* TestClock.testClockWith(Effect.succeed);
        // createFresh takes options directly now; the overload that hid them
        // from callers is gone.
        const testManager = BatchJobManager.createFresh(
          jobQueueService,
          createSilentLogger(),
          { clock },
        );
        let cleanupCalls = 0;
        testManager.cleanup = async (): Promise<number> => {
          cleanupCalls++;
          return 0;
        };

        try {
          yield* Effect.promise(() => testManager.start(1_000));
          yield* Effect.yieldNow;
          yield* TestClock.adjust(999);
          expect(cleanupCalls).toBe(0);

          yield* TestClock.adjust(1);
          yield* Effect.yieldNow;
          expect(cleanupCalls).toBe(1);

          yield* Effect.promise(() => testManager.stop());
          yield* TestClock.adjust(5_000);
          yield* Effect.yieldNow;
          expect(cleanupCalls).toBe(1);
        } finally {
          yield* Effect.promise(() => testManager.stop());
        }
      }).pipe(Effect.provide(TestClock.layer()));

      await Effect.runPromise(program);
    });

    it("joins an admission and its lease heartbeat before shutdown", async () => {
      const entered = deferred();
      const release = deferred();
      const enqueue = jobQueueService.enqueue.bind(jobQueueService);
      jobQueueService.enqueue = async (request): ReturnType<typeof enqueue> => {
        entered.resolve();
        await release.promise;
        return enqueue(request);
      };
      const operations = [
        { type: "embedding", data: { entityId: "first" } },
        { type: "embedding", data: { entityId: "second" } },
      ];
      const admission = enqueueBatch(operations);
      await entered.promise;
      operations.pop();
      const order: string[] = [];
      const stopping = batchManager.stop().then(() => order.push("stop"));
      release.resolve();
      const batchId = await admission;
      order.push("admitted");
      await stopping;
      expect(order).toEqual(["admitted", "stop"]);
      expect(await jobQueueService.getJobsByRootJobId(batchId)).toHaveLength(2);
    });

    it("drains an admitted registration and refuses late writes until restarted", async () => {
      const entered = deferred();
      const release = deferred();
      const store = jobQueueService.batchStore;
      const register = store.register.bind(store);
      store.register = async (...args): Promise<void> => {
        entered.resolve();
        await release.promise;
        await register(...args);
      };
      const operations = [{ type: "embedding", data: { entityId: "test" } }];
      const registerBatch = (id: string): Promise<void> =>
        batchManager.registerBatch(
          id,
          ["existing"],
          operations,
          defaultBatchOptions.source,
          { ...defaultBatchOptions.metadata, rootJobId: id },
        );
      const admitted = registerBatch("admitted");
      await entered.promise;
      const order: string[] = [];
      const stopping = batchManager.stop().then(() => order.push("stop"));
      try {
        const rejected = await enqueueBatch(
          operations,
          defaultBatchOptions,
          "late",
        ).catch((error: unknown) => error);
        expect(rejected).toMatchObject({ message: "Batch manager is stopped" });
        expect(await batchManager.getBatchStatus("late")).toBeNull();
      } finally {
        release.resolve();
        await admitted;
        order.push("registered");
        await stopping;
      }
      expect(order).toEqual(["registered", "stop"]);
      const rejected = await registerBatch("after-stop").catch(
        (error: unknown) => error,
      );
      expect(rejected).toMatchObject({ message: "Batch manager is stopped" });
      expect(await batchManager.getBatchStatus("after-stop")).toBeNull();
      await batchManager.start();
      await registerBatch("after-restart");
      expect(await batchManager.getBatchStatus("after-restart")).not.toBeNull();
    });

    it("closes admission immediately even when stop queues behind start", async () => {
      const starting = batchManager.start();
      const stopping = batchManager.stop();
      const late = enqueueBatch([
        { type: "embedding", data: { entityId: "late" } },
      ]);
      const result = await late.catch((error: unknown) => error);
      await Promise.all([starting, stopping]);
      expect(result).toMatchObject({ message: "Batch manager is stopped" });
      expect(await jobQueueService.getActiveJobs()).toEqual([]);
    });

    it("should drain enqueue-triggered cleanup before stopping", async () => {
      let signalCleanupStarted: () => void = () => {};
      const cleanupStarted = new Promise<void>((resolve) => {
        signalCleanupStarted = resolve;
      });
      let releaseCleanup: () => void = () => {};
      const cleanupGate = new Promise<void>((resolve) => {
        releaseCleanup = resolve;
      });
      batchManager.cleanup = async (): Promise<number> => {
        signalCleanupStarted();
        await cleanupGate;
        return 0;
      };

      await enqueueBatch([
        { type: "embedding", data: { entityId: "entity-1" } },
      ]);
      await cleanupStarted;

      let stopped = false;
      const stopPromise = batchManager.stop().then(() => {
        stopped = true;
      });
      await Promise.resolve();
      expect(stopped).toBe(false);

      releaseCleanup();
      await stopPromise;
      expect(stopped).toBe(true);
    });

    it("serializes restarted cleanup after the prior stop settles", async () => {
      let cleanupCalls = 0;
      let signalFirstCleanup: (() => void) | undefined;
      const firstCleanupStarted = new Promise<void>((resolve) => {
        signalFirstCleanup = resolve;
      });
      let releaseFirstCleanup: (() => void) | undefined;
      const firstCleanupGate = new Promise<void>((resolve) => {
        releaseFirstCleanup = resolve;
      });
      batchManager.cleanup = async (): Promise<number> => {
        cleanupCalls++;
        if (cleanupCalls === 1) {
          signalFirstCleanup?.();
          await firstCleanupGate;
        }
        return 0;
      };
      await enqueueBatch([
        { type: "embedding", data: { entityId: "entity-1" } },
      ]);
      await firstCleanupStarted;

      let stopSettled = false;
      const stopping = batchManager.stop().then(() => {
        stopSettled = true;
      });
      const restarting = batchManager.start(60_000);
      try {
        const result = await enqueueBatch([
          { type: "embedding", data: { entityId: "entity-2" } },
        ]).catch((error: unknown) => error);
        expect(result).toMatchObject({ message: "Batch manager is stopped" });
        expect(stopSettled).toBe(false);
        expect(cleanupCalls).toBe(1);
      } finally {
        releaseFirstCleanup?.();
        await Promise.all([stopping, restarting]);
      }

      await enqueueBatch([
        { type: "embedding", data: { entityId: "entity-3" } },
      ]);
      while (cleanupCalls < 2) {
        await Promise.resolve();
      }
      expect(cleanupCalls).toBe(2);
    });

    it("should be idempotent for both start and stop", async () => {
      const firstStart = batchManager.start(60_000);
      const secondStart = batchManager.start(60_000);
      expect(secondStart).toBe(firstStart);
      await Promise.all([firstStart, secondStart]);

      const firstStop = batchManager.stop();
      const secondStop = batchManager.stop();
      expect(secondStop).toBe(firstStop);
      await Promise.all([firstStop, secondStop]);
    });
  });
});

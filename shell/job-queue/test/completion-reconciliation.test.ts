import { afterEach, beforeEach, expect, it, mock, spyOn } from "bun:test";
import { createClient } from "@libsql/client";
import {
  createMockProgressReporter,
  createSilentLogger,
  waitUntil,
} from "@brains/test-utils";
import {
  BatchJobManager,
  type JobHandler,
  JobQueueService,
  JobQueueWorker,
} from "../src";
import {
  createTestJobQueueDatabase,
  type TestJobQueueDatabase,
} from "./helpers/test-job-queue-db";

const logger = createSilentLogger();
const operation = { type: "test:send", data: { id: "message" } };
const options = {
  source: "test",
  maxRetries: 3,
  metadata: { operationType: "data_processing" },
} as const;

let db: TestJobQueueDatabase;
let queue: JobQueueService;
let worker: JobQueueWorker;
let handler: JobHandler;
const notify = mock(async () => {});

beforeEach(async () => {
  db = await createTestJobQueueDatabase();
  queue = db.track(JobQueueService.createFresh(db.config, logger));
  handler = {
    validateAndParse: (data: unknown): unknown => data,
    process: mock(async () => ({ success: true })),
    onError: mock(async () => {}),
    onTerminalError: mock(async () => {}),
    onTerminalSuccess: mock(async () => {}),
  };
  queue.registerHandler(operation.type, handler);
  notify.mockReset();
  notify.mockResolvedValue(undefined);
  worker = JobQueueWorker.createFresh(
    queue,
    {
      start: () => {},
      stop: async () => {},
      createProgressReporter: () => createMockProgressReporter(),
      emitJobCompletion: async () => {},
      emitJobFailure: async () => {},
      handleJobStatusChange: notify,
    },
    logger,
    { concurrency: 1, pollInterval: 5 },
  );
});

afterEach(async () => {
  await worker.stop();
  await db.cleanup();
});

async function runAttempt(): Promise<void> {
  await worker.start();
  await waitUntil(
    () => {
      const stats = worker.getStats();
      return stats.processedJobs + stats.failedJobs > 0;
    },
    "first attempt to settle",
    { timeoutMs: 6_000 },
  );
  await worker.stop();
  expect(handler.process).toHaveBeenCalledTimes(1);
  expect(handler.onError).not.toHaveBeenCalled();
  expect(handler.onTerminalError).not.toHaveBeenCalled();
}

it("flags a refused completion for reconciliation across restart and settles the batch", async () => {
  const client = db.track(createClient({ url: db.url }));
  // Only the completion write is refused. A retryable failure would schedule
  // another send, even though the handler already sent the message.
  await client.execute(`CREATE TRIGGER refuse_completion BEFORE UPDATE OF status ON job_queue
    WHEN NEW.status = 'completed' BEGIN SELECT RAISE(ABORT, 'private write detail'); END`);
  const batches = BatchJobManager.createFresh(queue, logger);
  try {
    await batches.enqueueBatch([operation], options, "batch");
    await runAttempt();
    expect(handler.onTerminalSuccess).not.toHaveBeenCalled();
    const reopened = db.track(JobQueueService.createFresh(db.config, logger));
    reopened.registerHandler(operation.type, handler);
    const [job] = await reopened.getFailedJobs();
    expect(job).toMatchObject({
      retryCount: 0,
      maxRetries: 3,
      lastError: expect.stringContaining("Reconciliation required"),
      lastErrorPublic: {
        code: "conflict",
        message: expect.stringContaining("Reconciliation required"),
      },
    });
    expect(job?.lastError).not.toContain("private write detail");
    expect(await reopened.dequeue()).toBeNull();
    expect(await batches.getBatchStatus("batch")).toMatchObject({
      failedOperations: 1,
      errors: [expect.stringContaining("Reconciliation required")],
    });
    expect(notify).toHaveBeenCalledWith(job?.id, "failed", expect.anything());
  } finally {
    await batches.stop();
  }
});

it("retries only the reconciliation flag if the database is still unavailable", async () => {
  // Hold a real SQLite lock for the entire completion write budget, not a
  // guessed duration. Then refuse the first flag write too.
  const writer = db.track(createClient({ url: db.url }));
  const persist = queue.complete.bind(queue);
  const complete = spyOn(queue, "complete").mockImplementation(
    async (...args) => {
      const lock = await writer.transaction("write");
      try {
        return await persist(...args);
      } finally {
        await lock.rollback();
        lock.close();
      }
    },
  );
  const renew = spyOn(queue, "renewAttemptLease");
  const flag = spyOn(queue, "flagForReconciliation").mockRejectedValueOnce(
    new Error("Still locked"),
  );
  const id = await queue.enqueue({ ...operation, options });
  await runAttempt();
  expect(complete).toHaveBeenCalledTimes(1);
  expect(flag).toHaveBeenCalledTimes(2);
  expect(renew).toHaveBeenCalledWith(
    id,
    expect.any(String),
    expect.any(Number),
  );
  expect(await queue.getStatus(id)).toMatchObject({
    status: "failed",
    retryCount: 0,
  });
}, 10_000);

it("honors a committed completion when only its acknowledgement was lost", async () => {
  const complete = queue.complete.bind(queue);
  spyOn(queue, "complete").mockImplementation(async (...args) => {
    await complete(...args);
    throw new Error("Lost acknowledgement");
  });
  const id = await queue.enqueue({ ...operation, options });
  await runAttempt();
  expect((await queue.getStatus(id))?.status).toBe("completed");
  expect(handler.onTerminalSuccess).toHaveBeenCalledTimes(1);
  expect(notify).toHaveBeenCalledWith(id, "completed", expect.anything());
  expect(worker.getStats().processedJobs).toBe(1);
});

it("reports a persisted reconciliation flag after its acknowledgement was lost", async () => {
  spyOn(queue, "complete").mockRejectedValueOnce(new Error("Refused"));
  const flag = queue.flagForReconciliation.bind(queue);
  spyOn(queue, "flagForReconciliation").mockImplementationOnce(
    async (...args) => {
      await flag(...args);
      throw new Error("Lost acknowledgement");
    },
  );
  const id = await queue.enqueue({ ...operation, options });
  await runAttempt();
  expect(await queue.getStatus(id)).toMatchObject({
    status: "failed",
    retryCount: 0,
    lastErrorPublic: { reconciliationRequired: true },
  });
  expect(notify).toHaveBeenCalledTimes(1);
  expect(notify).toHaveBeenCalledWith(id, "failed", expect.anything());
  expect(handler.onTerminalSuccess).not.toHaveBeenCalled();
});

it("does not overwrite a lease reclaimed by a second worker during an outage", async () => {
  const client = db.track(createClient({ url: db.url }));
  const other = db.track(JobQueueService.createFresh(db.config, logger));
  other.registerHandler(operation.type, handler);
  spyOn(queue, "complete").mockRejectedValueOnce(new Error("Offline"));
  spyOn(queue, "flagForReconciliation").mockRejectedValueOnce(
    new Error("Offline"),
  );
  const reclaim = spyOn(queue, "renewAttemptLease").mockImplementationOnce(
    async (id) => {
      // Simulate an outage longer than the lease without a wall-clock wait.
      await client.execute({
        sql: "UPDATE job_queue SET leaseExpiresAt = 0 WHERE id = ?",
        args: [id],
      });
      await other.dequeue();
      throw new Error("Offline");
    },
  );
  const id = await queue.enqueue({ ...operation, options });
  await runAttempt();
  expect(reclaim).toHaveBeenCalledTimes(1);
  expect(await other.getStatus(id)).toMatchObject({
    status: "processing",
    retryCount: 1,
    lastError: "Attempt lease expired",
  });
  expect(handler.onTerminalSuccess).not.toHaveBeenCalled();
  expect(notify).not.toHaveBeenCalled();
});

it("does not turn a notification failure into a handler failure", async () => {
  notify.mockRejectedValueOnce(new Error("Monitor offline"));
  const id = await queue.enqueue({ ...operation, options });
  await runAttempt();
  expect((await queue.getStatus(id))?.status).toBe("completed");
  expect(handler.onTerminalSuccess).toHaveBeenCalledTimes(1);
  expect(worker.getStats().processedJobs).toBe(1);
});

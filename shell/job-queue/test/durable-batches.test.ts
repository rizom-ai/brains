import { describe, expect, it, spyOn } from "bun:test";
import { createClient } from "@libsql/client";
import { createMockMessageBus } from "@brains/messaging-service/test";
import { createSilentLogger } from "@brains/test-utils";
import { deferred } from "@brains/utils/deferred";
import {
  BatchJobManager,
  JobProgressEventSchema,
  JobProgressMonitor,
  JobQueueService,
} from "../src";
import type { JobHandlerRegistrationMode, JobOptions } from "../src";
import { migrateJobQueue } from "../src/migrate";
import { beforeRetirement } from "./helpers/retired-job-type";
import { createTestJobQueueDatabase } from "./helpers/test-job-queue-db";

const logger = createSilentLogger();
const options: JobOptions = {
  source: "test:sync",
  metadata: {
    operationType: "file_operations",
    interfaceId: "matrix-a",
    progressToken: 14,
  },
  maxRetries: 0,
};
const operation = { type: "import", data: { path: "note.md" } };
const metadata = { ...options.metadata, rootJobId: "batch" };

function open(
  url: string,
  handlerRegistrationMode: JobHandlerRegistrationMode = "combined",
): JobQueueService {
  const queue = JobQueueService.createFresh({ url }, logger, {
    handlerRegistrationMode,
  });
  queue.registerHandler(operation.type, {
    validateAndParse: (data) => data,
    process: async () => {},
  });
  return queue;
}

async function claim(
  queue: JobQueueService,
): Promise<{ id: string; attemptId: string }> {
  const job = await queue.dequeue();
  if (!job?.attemptId) throw new Error("Expected a claimed import");
  return { id: job.id, attemptId: job.attemptId };
}

describe("durable batch membership", () => {
  it("upgrades with pending jobs, a live claim and a worker session without inferring old batches", async () => {
    const db = await beforeRetirement("0012_durable_batches");
    const queue = open(db.url);
    const client = createClient({ url: db.url });
    try {
      const legacy = {
        ...operation,
        options: { ...options, rootJobId: "old-root" },
      };
      await queue.enqueue(legacy);
      const first = await claim(queue);
      const pending = await queue.enqueue(legacy);
      const snapshot = async (): Promise<unknown> =>
        (
          await client.batch(
            [
              "PRAGMA table_info(job_queue)",
              "SELECT * FROM job_queue ORDER BY id",
              "SELECT * FROM job_worker_sessions",
            ],
            "read",
          )
        ).map((result) => result.rows);
      const before = await snapshot();
      await migrateJobQueue({ url: db.url }, logger);
      expect(await snapshot()).toEqual(before);
      const manager = BatchJobManager.createFresh(queue, logger);
      expect(await manager.getBatchStatus("old-root")).toBeNull();
      expect(await queue.complete(first.id, {}, first.attemptId)).toBe(true);
      const second = await claim(queue);
      expect(second.id).toBe(pending);
      expect(await queue.complete(second.id, {}, second.attemptId)).toBe(true);
      expect(await manager.getActiveBatches()).toEqual([]);
    } finally {
      queue.close();
      client.close();
      await db.cleanup();
    }
  });

  it("recovers the web producer's batch during a worker attempt and retains ordered errors after job cleanup", async () => {
    const db = await createTestJobQueueDatabase();
    const web = db.track(open(db.url, "validation-only"));
    const worker = db.track(open(db.url, "execution-only"));
    const producer = BatchJobManager.createFresh(web, logger);
    const observer = BatchJobManager.createFresh(worker, logger);
    try {
      const operations = [
        operation,
        { type: "import", data: { path: "two.md" } },
      ];
      await producer.enqueueBatch(operations, options, "batch");
      const first = await claim(worker);
      await producer.stop();
      web.close();
      await migrateJobQueue(db.config, logger);
      const reopened = db.track(open(db.url, "validation-only"));
      const reader = BatchJobManager.createFresh(reopened, logger);
      expect(await reader.getActiveBatches()).toMatchObject([
        {
          batchId: "batch",
          metadata: { source: options.source, metadata, operations },
          status: {
            status: "processing",
            totalOperations: 2,
            currentOperation: "Processing import",
          },
        },
      ]);
      expect(await worker.complete(first.id, {}, "obsolete")).toBe(false);
      expect(await worker.complete(first.id, {}, first.attemptId)).toBe(true);
      expect(await worker.complete(first.id, {}, first.attemptId)).toBe(false);
      expect(await reader.getBatchStatus("batch")).toMatchObject({
        completedOperations: 1,
        status: "processing",
      });
      expect(await worker.cleanup(0)).toBe(0);
      const second = await claim(worker);
      await worker.fail(second.id, new Error("bad note"), second.attemptId);
      const status = await observer.getBatchStatus("batch");
      expect(status).toMatchObject({
        status: "failed",
        completedOperations: 1,
        failedOperations: 1,
        errors: ["bad note"],
        metadata,
      });
      expect(await worker.cleanup(0)).toBe(2);
      expect(await reader.getBatchStatus("batch")).toEqual(status);
      expect(await reader.getActiveBatches()).toEqual([]);
      expect(await reader.cleanup(60_000)).toBe(0);
      expect(await reader.cleanup(0)).toBe(1);
      expect(await observer.getBatchStatus("batch")).toBeNull();
      const client = db.track(createClient({ url: db.url }));
      expect(
        (await client.execute("SELECT * FROM job_batch_members")).rows,
      ).toEqual([]);
    } finally {
      await producer.stop();
      await db.cleanup();
    }
  });

  it("expires only abandoned admission and rolls back a fenced producer's late enqueue", async () => {
    const db = await createTestJobQueueDatabase();
    const queue = db.track(open(db.url));
    const client = db.track(createClient({ url: db.url }));
    const manager = BatchJobManager.createFresh(queue, logger);
    try {
      const admissionId = await queue.batchStore.begin(
        "batch",
        2,
        options.source,
        metadata,
      );
      const slot = { batchId: "batch", admissionId, ordinal: 0 };
      const id = await queue.enqueue({
        ...operation,
        options,
        batchSlot: slot,
      });
      await client.execute("UPDATE job_batches SET expiresAt = 0");
      await queue.batchStore.renew("batch", admissionId);
      await queue.batchStore.begin("live", 1, options.source, {
        ...metadata,
        rootJobId: "live",
      });
      expect(await manager.getBatchStatus("batch")).toMatchObject({
        status: "processing",
        failedOperations: 1,
      });
      await expect(
        queue.enqueue({
          ...operation,
          options,
          batchSlot: { ...slot, ordinal: 1 },
        }),
      ).rejects.toThrow("Batch admission closed");
      expect((await queue.getActiveJobs()).map((job) => job.id)).toEqual([id]);
      const child = await claim(queue);
      await queue.complete(child.id, {}, child.attemptId);
      expect(await manager.getBatchStatus("batch")).toMatchObject({
        status: "failed",
        completedOperations: 1,
        failedOperations: 1,
        errors: ["Batch admission interrupted"],
      });
      expect(await manager.getBatchStatus("live")).toMatchObject({
        status: "processing",
        failedOperations: 0,
      });
    } finally {
      await db.cleanup();
    }
  });

  it("does not count retries, unrelated descendants or later rewrites of a terminal member", async () => {
    const db = await createTestJobQueueDatabase();
    const queue = db.track(open(db.url));
    const client = db.track(createClient({ url: db.url }));
    const manager = BatchJobManager.createFresh(queue, logger);
    try {
      await manager.enqueueBatch(
        [operation],
        { ...options, maxRetries: 1 },
        "batch",
      );
      const first = await claim(queue);
      await queue.fail(first.id, new Error("try again"), first.attemptId);
      expect(await manager.getBatchProgress([first.id])).toEqual([]);
      const other = await queue.enqueue({
        ...operation,
        options: { ...options, rootJobId: "batch" },
      });
      const descendant = await claim(queue);
      expect(descendant.id).toBe(other);
      await queue.complete(other, {}, descendant.attemptId);
      expect(await manager.getBatchProgress([other])).toEqual([]);
      expect(await manager.getBatchStatus("batch")).toMatchObject({
        status: "processing",
        completedOperations: 0,
        failedOperations: 0,
        errors: [],
      });
      await client.execute({
        sql: "UPDATE job_queue SET scheduledFor=0 WHERE id=?",
        args: [first.id],
      });
      const retry = await claim(queue);
      expect(await queue.complete(first.id, {}, first.attemptId)).toBe(false);
      await queue.complete(first.id, {}, retry.attemptId);
      const settled = await manager.getBatchStatus("batch");
      if (!settled) throw new Error("Expected a retained terminal batch");
      expect(await manager.getBatchProgress([first.id, first.id])).toEqual([
        settled,
      ]);
      expect(await manager.getBatchProgress([first.id])).toEqual([settled]);
      await manager.registerBatch(
        "registered",
        [first.id, first.id],
        [operation, operation],
        options.source,
        metadata,
      );
      await client.execute(
        "UPDATE job_queue SET status='failed', lastError='late write'",
      );
      expect(await manager.getBatchStatus("batch")).toMatchObject({
        status: "completed",
        completedOperations: 1,
        failedOperations: 0,
      });
      expect(await manager.getBatchStatus("registered")).toMatchObject({
        status: "completed",
        completedOperations: 2,
        failedOperations: 0,
      });
    } finally {
      await manager.stop();
      await db.cleanup();
    }
  });

  it("accounts for a missing child once, even if it occupied two slots", async () => {
    const db = await createTestJobQueueDatabase();
    const queue = db.track(open(db.url));
    const client = db.track(createClient({ url: db.url }));
    const manager = BatchJobManager.createFresh(queue, logger);
    try {
      const id = await queue.enqueue({ ...operation, options });
      await manager.registerBatch(
        "batch",
        [id, id],
        [operation, operation],
        options.source,
        metadata,
      );
      await client.execute("DELETE FROM job_queue");
      const error = `Missing job ${id} for import`;
      expect(await manager.getBatchStatus("batch")).toMatchObject({
        status: "failed",
        failedOperations: 2,
        errors: [error, error],
      });
    } finally {
      await db.cleanup();
    }
  });

  it.each(["combined", "durable-reader"] as const)(
    "%s publishes the end of a batch whose producer broke off after its jobs finished",
    async (mode) => {
      const db = await createTestJobQueueDatabase();
      const queue = db.track(open(db.url));
      const manager = BatchJobManager.createFresh(queue, logger);
      const bus = createMockMessageBus();
      const ended = deferred<unknown>();
      spyOn(bus, "send").mockImplementation(async (message) => {
        const event = JobProgressEventSchema.parse(message.payload);
        if (event.status === "failed") ended.resolve(event);
        return { success: true };
      });
      const monitor = JobProgressMonitor.createFresh(
        queue,
        bus,
        manager,
        logger,
        mode,
      );
      monitor.start();
      try {
        const admissionId = await queue.batchStore.begin(
          "batch",
          2,
          options.source,
          metadata,
        );
        await queue.enqueue({
          ...operation,
          options,
          batchSlot: { batchId: "batch", admissionId, ordinal: 0 },
        });
        const child = await claim(queue);
        await queue.complete(child.id, {}, child.attemptId);
        // Nothing of it was admitted, so nobody was told it had begun.
        const unseen = await queue.batchStore.begin("unseen", 1, "test", {
          ...metadata,
          rootJobId: "unseen",
        });
        await queue.batchStore.interrupt({
          batchId: "unseen",
          admissionId: unseen,
        });
        await queue.batchStore.interrupt({ batchId: "batch", admissionId });
        expect(await ended.promise).toMatchObject({
          id: "batch",
          type: "batch",
          status: "failed",
          batchDetails: {
            totalOperations: 2,
            completedOperations: 1,
            failedOperations: 1,
            errors: ["Batch admission interrupted"],
          },
        });
      } finally {
        await monitor.stop();
        await manager.stop();
        await db.cleanup();
      }
    },
  );

  it.each([
    ["combined", "visible", "completed"],
    ["combined", "silent", "completed"],
    ["combined", "silent", "failed"],
    ["durable-reader", "visible", "completed"],
    ["durable-reader", "silent", "completed"],
    ["durable-reader", "silent", "failed"],
  ] as const)(
    "%s routes a shared job to each visible batch (%s first, %s)",
    async (mode, first, status) => {
      const silentFirst = first === "silent";
      const db = await createTestJobQueueDatabase();
      const queue = db.track(open(db.url));
      const manager = BatchJobManager.createFresh(queue, logger);
      const bus = createMockMessageBus();
      const sent = spyOn(bus, "send");
      const monitor = JobProgressMonitor.createFresh(
        queue,
        bus,
        manager,
        logger,
        mode,
      );
      try {
        const dedup = {
          ...options,
          deduplication: "skip" as const,
          deduplicationKey: "note",
        };
        const enqueueSilent = (): Promise<string> =>
          manager.enqueueBatch(
            [operation],
            { ...dedup, metadata: { ...metadata, silent: true } },
            "silent",
          );
        if (silentFirst) await enqueueSilent();
        await manager.enqueueBatch([operation, operation], dedup, "batch");
        await manager.enqueueBatch(
          [operation],
          { ...dedup, metadata: { ...metadata, interfaceId: "matrix-b" } },
          "also",
        );
        if (!silentFirst) await enqueueSilent();
        const job = await queue.dequeue();
        if (!job?.attemptId) throw new Error("Expected a shared import job");
        expect(job.metadata.silent === true).toBe(silentFirst);
        expect(await queue.dequeue()).toBeNull();
        if (status === "completed")
          await queue.complete(job.id, {}, job.attemptId);
        else
          await queue.fail(job.id, new Error("import failed"), job.attemptId);
        if (mode === "combined")
          await monitor.handleJobStatusChange(job.id, status, job.metadata);
        else await monitor.pollDurableUpdates();
        expect(sent).toHaveBeenCalledTimes(2);
        for (const [id, interfaceId, count] of [
          ["batch", "matrix-a", 2],
          ["also", "matrix-b", 1],
        ] as const) {
          expect(sent).toHaveBeenCalledWith(
            expect.objectContaining({
              payload: expect.objectContaining({
                id,
                type: "batch",
                status,
                metadata: expect.objectContaining({
                  interfaceId,
                  progressToken: 14,
                }),
                batchDetails: expect.objectContaining({
                  totalOperations: count,
                  completedOperations: status === "completed" ? count : 0,
                  failedOperations: status === "failed" ? count : 0,
                }),
              }),
            }),
          );
        }
        expect(await manager.getBatchStatus("silent")).toMatchObject({
          status,
        });
      } finally {
        await monitor.stop();
        await manager.stop();
        await db.cleanup();
      }
    },
  );
});

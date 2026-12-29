import { expect, it, spyOn } from "bun:test";
import {
  createClient,
  type InArgs,
  type InStatement,
  type ResultSet,
} from "@libsql/client";
import { createSilentLogger } from "@brains/test-utils";
import { createMockMessageBus } from "@brains/messaging-service/test";
import { BatchJobManager, JobProgressMonitor, JobQueueService } from "../src";
import { BatchStore } from "../src/batch-store";
import { createMockJobQueueService } from "../src/test";
import { createTestJobQueueDatabase } from "./helpers/test-job-queue-db";

// Count statements and their input/output rows, and check the query plan:
// returning a single row from a full member scan would still be quadratic.
it.each([10, 100, 1000])(
  "bounds combined and paged progress reads for %i completions",
  async (count) => {
    const db = await createTestJobQueueDatabase();
    const logger = createSilentLogger();
    const queue = db.track(JobQueueService.createFresh(db.config, logger));
    const writer = db.track(createClient({ url: db.url }));
    const reader = db.track(createClient({ url: db.url }));
    const store = new BatchStore(reader, (_name, operation) => operation());
    const manager = BatchJobManager.createFresh(
      { ...createMockJobQueueService(), batchStore: store },
      logger,
    );
    const bus = createMockMessageBus();
    const sent = spyOn(bus, "send");
    const combined = JobProgressMonitor.createFresh(
      queue,
      bus,
      manager,
      logger,
    );
    const web = JobProgressMonitor.createFresh(
      queue,
      bus,
      manager,
      logger,
      "durable-reader",
    );
    try {
      const metadata = {
        rootJobId: "batch",
        operationType: "batch_processing",
      } as const;
      const ids = Array.from({ length: count }, (_, i) => `child-${i}`);
      await writer.execute({
        sql: `INSERT INTO job_queue (id,type,data,metadata,createdAt,scheduledFor)
      SELECT value,'import','{}',?,1,1 FROM json_each(?)`,
        args: [JSON.stringify(metadata), JSON.stringify(ids)],
      });
      await manager.registerBatch(
        "batch",
        ids,
        ids.map(() => ({ type: "import", data: {} })),
        "test:progress",
        metadata,
      );
      const getStatus = spyOn(queue, "getStatus");
      const getBatchStatus = spyOn(manager, "getBatchStatus");
      const execute = reader.execute.bind(reader);
      const queriesBySql = new Map<string, InStatement>();
      let queries = 0;
      let rows = 0;
      spyOn(reader, "execute").mockImplementation(
        async (stmt: InStatement, args?: InArgs): Promise<ResultSet> => {
          queries++;
          if (typeof stmt !== "string") queriesBySql.set(stmt.sql, stmt);
          const result =
            typeof stmt === "string"
              ? await execute(stmt, args)
              : await execute(stmt);
          rows += result.rows.length;
          return result;
        },
      );
      // Each SQL update stands for a committed worker outcome. A growing error
      // list must not be reread on each notification or backlog page.
      for (const [i, id] of ids.entries()) {
        const status = i % 2 ? "failed" : "completed";
        await writer.execute({
          sql: "UPDATE job_queue SET status=?, lastError=?, runtimeUpdatedAt=?, completedAt=1 WHERE id=?",
          args: [status, status === "failed" ? `error ${i}` : null, i + 1, id],
        });
        await combined.handleJobStatusChange(id, status, metadata);
      }
      expect(queries).toBe(count);
      expect(rows).toBe(count);
      expect(sent).toHaveBeenCalledTimes(count);
      const final = sent.mock.calls.at(-1)?.[0];
      const recount = await writer.execute(
        "SELECT sum(status='completed') AS completedOperations, sum(status='failed') AS failedOperations FROM job_queue",
      );
      expect(final?.payload).toMatchObject({
        status: "failed",
        batchDetails: {
          ...recount.rows[0],
          errors: ids.flatMap((_, i) => (i % 2 ? [`error ${i}`] : [])),
        },
      });
      queries = 0;
      rows = 0;
      sent.mockClear();
      const pages = spyOn(queue, "getRuntimeUpdates");
      const pageCount = Math.ceil(count / 100);
      for (let i = 0; i < pageCount; i++) await web.pollDurableUpdates();
      expect(pages).toHaveBeenCalledTimes(pageCount);
      expect(queries).toBe(pageCount);
      expect(rows).toBe(1);
      expect(sent).toHaveBeenCalledTimes(1);
      expect(sent.mock.calls[0]?.[0]).toEqual(final);
      expect(getStatus).not.toHaveBeenCalled();
      expect(getBatchStatus).not.toHaveBeenCalled();
      expect(queriesBySql.size).toBe(1);
      for (const [sql, stmt] of queriesBySql) {
        if (typeof stmt === "string") throw new Error("Expected bound job IDs");
        const plan = await execute({
          ...stmt,
          sql: `EXPLAIN QUERY PLAN ${sql}`,
        });
        const steps = plan.rows.map((row) => String(row["detail"])).join("\n");
        expect(steps).toContain("job_batch_members_job");
        expect(steps).toContain("job_batch_members_active");
        expect(steps).toContain("job_batch_members_errors");
        expect(steps).not.toMatch(/SCAN (job_batch_members|b\b|job_batches)/);
      }
    } finally {
      await combined.stop();
      await web.stop();
      await db.cleanup();
    }
  },
  20_000,
);

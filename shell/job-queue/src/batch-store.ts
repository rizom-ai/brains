import type { Client, InStatement, Transaction } from "@libsql/client";
import { createId } from "@brains/utils/id";
import { z } from "@brains/utils/zod";
import { JobContextSchema, type JobContext } from "./schema/types";
import { batchMachine, batchState, inBatchStates } from "./batch-machine";
import {
  BatchOperationSchema,
  type Batch,
  type BatchJobStatus,
} from "./batch-schemas";

// A producer renews even when validation or enqueue is stalled. Expiry and
// append compete under the queue write lock; a fenced producer cannot resume.
export const ADMISSION_LEASE_MS = 60_000;
const INTERRUPTED_PAGE_SIZE = 100;

/** The place of a batch among those that ended by interruption. */
export interface BatchEndCursor {
  endedAt: number;
  batchId: string;
}

export interface InterruptedBatch {
  batch: BatchJobStatus;
  cursor: BatchEndCursor;
}

export interface BatchSlot {
  batchId: string;
  admissionId: string;
  ordinal: number;
}

export async function appendBatchSlot(
  transaction: Transaction,
  slot: BatchSlot,
  jobId: string,
  type: string,
): Promise<void> {
  const result = await transaction.execute({
    sql: `INSERT INTO job_batch_members (batchId, ordinal, jobId, type)
      SELECT id, admitted, ?, ? FROM job_batches
      WHERE id = ? AND admissionId = ? AND admitted = ? AND expiresAt > ?`,
    args: [
      jobId,
      type,
      slot.batchId,
      slot.admissionId,
      slot.ordinal,
      Date.now(),
    ],
  });
  if (result.rowsAffected !== 1)
    throw new Error(`Batch admission closed: ${slot.batchId}`);
}

const header = z.object({
  id: z.string(),
  expected: z.number(),
  completed: z.number(),
  failed: z.number(),
  source: z.string(),
  metadata: z.string(),
  startedAt: z.number(),
  admissionError: z.string().nullable(),
  expiresAt: z.number().nullable(),
  terminalAt: z.number().nullable(),
  currentType: z.string().nullable(),
  errors: z.string(),
});
type Header = z.output<typeof header>;

function statusOf(row: Header): BatchJobStatus {
  const state = batchState(row);
  const errors = z.array(z.string()).parse(JSON.parse(row.errors));
  if (row.admissionError) errors.push(row.admissionError);
  return {
    batchId: row.id,
    totalOperations: row.expected,
    completedOperations: row.completed,
    failedOperations: row.failed,
    errors,
    status: state === "completed" || state === "failed" ? state : "processing",
    currentOperation: row.currentType
      ? `Processing ${row.currentType}`
      : undefined,
    metadata: JobContextSchema.parse(JSON.parse(row.metadata)),
  };
}

// Both correlated lookups have partial indexes. Intermediate progress sends
// counts, not an ever-growing error history. Final and explicit reads include it.
function selectHeaders(mode: "status" | "progress" | "active"): string {
  const operations =
    mode === "active"
      ? `
    (SELECT json_group_array(json_object('type', type, 'data', json(data))) FROM (
      SELECT m.type, coalesce(j.data, '{}') AS data FROM job_batch_members m
      LEFT JOIN job_queue j ON j.id = m.jobId WHERE m.batchId = b.id ORDER BY m.ordinal
    )) AS operations,`
      : "";
  return `SELECT b.*, ${operations}
    (SELECT type FROM job_batch_members WHERE batchId = b.id AND outcome IS NULL ORDER BY ordinal LIMIT 1) AS currentType,
    CASE WHEN b.failed = 0 ${mode === "progress" ? "OR b.terminalAt IS NULL" : ""} THEN '[]' ELSE
      (SELECT json_group_array(error) FROM (SELECT error FROM job_batch_members
        WHERE batchId = b.id AND error IS NOT NULL ORDER BY ordinal)) END AS errors
    FROM job_batches b`;
}

function startBatch(
  id: string,
  expected: number,
  source: string,
  metadata: JobContext,
  admissionId: string,
): InStatement {
  const now = Date.now();
  return {
    sql: `INSERT INTO job_batches (id, expected, source, metadata, startedAt, admissionId, expiresAt)
          VALUES (?, ?, ?, ?, ?, ?, ?)`,
    args: [
      id,
      expected,
      source,
      JSON.stringify(JobContextSchema.parse(metadata)),
      now,
      admissionId,
      now + ADMISSION_LEASE_MS,
    ],
  };
}

type Write = <T>(name: string, operation: () => Promise<T>) => Promise<T>;

/** Queue-private persistence; callers never need a connection or a transaction. */
export class BatchStore {
  private readonly client: Client;
  private readonly write: Write;
  constructor(client: Client, write: Write) {
    this.client = client;
    this.write = write;
  }

  async begin(
    id: string,
    expected: number,
    source: string,
    metadata: JobContext,
  ): Promise<string> {
    const token = createId();
    const start = startBatch(id, expected, source, metadata, token);
    await this.write("begin batch", () => this.client.execute(start));
    return token;
  }

  async renew(id: string, token: string): Promise<void> {
    await this.write("renew batch", () =>
      this.client.execute({
        sql: "UPDATE job_batches SET expiresAt = ? WHERE id = ? AND admissionId = ? AND expiresAt > ?",
        args: [Date.now() + ADMISSION_LEASE_MS, id, token, Date.now()],
      }),
    );
  }

  /**
   * Close the admission of a batch whose producer broke off, or of every
   * batch whose producer let its lease lapse. One with no job left to finish
   * ends here, at a time later than every end before it, so a reader that
   * keeps its place finds it.
   */
  async interrupt(
    owner?: Pick<BatchSlot, "batchId" | "admissionId">,
  ): Promise<void> {
    const now = Date.now();
    await this.write("close interrupted admission", () =>
      this.client.execute({
        sql: `UPDATE job_batches SET admissionError = 'Batch admission interrupted', expiresAt = NULL,
        failed = failed + expected - admitted,
        terminalAt = CASE WHEN completed + failed = admitted
          THEN max(?, coalesce((SELECT max(terminalAt) FROM job_batches), 0) + 1) END
        WHERE ${inBatchStates(batchMachine.steps.interrupt.from)}
          AND ${owner ? "id = ? AND admissionId = ?" : "expiresAt <= ?"}`,
        args: owner ? [now, owner.batchId, owner.admissionId] : [now, now],
      }),
    );
  }

  async register(
    id: string,
    members: { jobId: string; type: string }[],
    source: string,
    metadata: JobContext,
  ): Promise<void> {
    const start = startBatch(id, members.length, source, metadata, createId());
    await this.write("register batch", () =>
      this.client.batch(
        [
          start,
          {
            sql: `INSERT INTO job_batch_members (batchId, ordinal, jobId, type, outcome, error)
        SELECT ?, m.key, m.value->>'jobId', m.value->>'type',
          CASE WHEN j.id IS NULL THEN 'failed' WHEN j.status IN ('completed','failed') THEN j.status END,
          CASE WHEN j.id IS NULL THEN 'Missing job ' || (m.value->>'jobId') || ' for ' || (m.value->>'type')
            WHEN j.status = 'failed' THEN NULLIF(j.lastError, '') END
        FROM json_each(?) m LEFT JOIN job_queue j ON j.id = (m.value->>'jobId')`,
            args: [id, JSON.stringify(members)],
          },
        ],
        "write",
      ),
    );
  }

  async status(id: string): Promise<BatchJobStatus | null> {
    const read = async (): Promise<Header | null> => {
      const result = await this.client.execute({
        sql: `${selectHeaders("status")} WHERE b.id = ?`,
        args: [id],
      });
      return result.rows.length ? header.parse(result.rows[0]) : null;
    };
    let row = await read();
    if (row && row.expiresAt !== null && row.expiresAt <= Date.now()) {
      await this.interrupt();
      row = await read();
    }
    return row ? statusOf(row) : null;
  }

  async progress(jobIds: string[]): Promise<BatchJobStatus[]> {
    if (!jobIds.length) return [];
    // A poll can span many pages of an already failed batch. Only its
    // settling job publishes the terminal summary (and reads all errors).
    const result = await this.client.execute({
      sql: `WITH changed AS (SELECT value FROM json_each(?))
        ${selectHeaders("progress")} WHERE b.id IN (SELECT batchId FROM job_batch_members
          WHERE jobId IN (SELECT value FROM changed) AND outcome IS NOT NULL)
        AND (b.terminalAt IS NULL OR b.terminalJobId IN (SELECT value FROM changed))`,
      args: [JSON.stringify(jobIds)],
    });
    return result.rows.map((row) => statusOf(header.parse(row)));
  }

  /**
   * The batches that ended by interruption after `cursor`, oldest first. No
   * job settled last in them, so `progress` never reports their end. One
   * that had admitted no job is left out: nobody was told it had begun.
   */
  async interrupted(cursor: BatchEndCursor): Promise<InterruptedBatch[]> {
    const result = await this.client.execute({
      sql: `${selectHeaders("status")}
        WHERE (b.terminalAt, b.id) > (?, ?) AND b.terminalJobId IS NULL
          AND b.admissionError IS NOT NULL AND b.admitted > 0
        ORDER BY b.terminalAt, b.id LIMIT ${INTERRUPTED_PAGE_SIZE}`,
      args: [cursor.endedAt, cursor.batchId],
    });
    return result.rows.map((raw) => {
      const row = header.parse(raw);
      return {
        batch: statusOf(row),
        cursor: { endedAt: row.terminalAt ?? cursor.endedAt, batchId: row.id },
      };
    });
  }

  async active(): Promise<Batch[]> {
    // Avoid acquiring the write lock for a healthy queue. Read headers and
    // ordered operations in one snapshot, repeating only after lease repair.
    const sql = `${selectHeaders("active")} WHERE b.terminalAt IS NULL ORDER BY b.startedAt`;
    let result = await this.client.execute(sql);
    if (
      result.rows.some(
        (row) =>
          typeof row["expiresAt"] === "number" &&
          row["expiresAt"] <= Date.now(),
      )
    ) {
      await this.interrupt();
      result = await this.client.execute(sql);
    }
    return result.rows.map((raw) => {
      const row = header.parse(raw);
      return {
        batchId: row.id,
        status: statusOf(row),
        metadata: {
          source: row.source,
          startedAt: new Date(row.startedAt).toISOString(),
          metadata: JobContextSchema.parse(JSON.parse(row.metadata)),
          operations: z
            .array(BatchOperationSchema)
            .parse(JSON.parse(z.string().parse(raw["operations"]))),
        },
      };
    });
  }

  async cleanup(olderThanMs: number): Promise<number> {
    await this.interrupt();
    const result = await this.write("cleanup batches", () =>
      this.client.execute({
        sql: "DELETE FROM job_batches WHERE terminalAt <= ?",
        args: [Date.now() - olderThanMs],
      }),
    );
    return result.rowsAffected;
  }
}

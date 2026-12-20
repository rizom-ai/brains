import {
  and,
  asc,
  desc,
  eq,
  exists,
  gt,
  inArray,
  isNull,
  lte,
  notExists,
  notInArray,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import { appendBatchSlot, type BatchSlot } from "./batch-store";
import { jobQueue, jobWorkerSessions } from "./schema/job-queue";
import type { InsertJobQueue, JobQueue } from "./schema/job-queue";
import { getErrorMessage, ReportedError } from "@brains/utils/error";
import { SdkError, toSdkError, type SdkErrorCode } from "@brains/contracts";

/** A code's public form, stored as the JSON a raw statement writes. */
function publicFailure(code: SdkErrorCode): string {
  return JSON.stringify(new SdkError(code).toJSON());
}
import { z } from "@brains/utils/zod";
import type { Logger } from "@brains/utils/logger";
import { KeyedSerialQueue } from "@brains/utils/serial-queue";
import { JOB_STATUS } from "./schemas";
import type { LibSQLDatabase } from "drizzle-orm/libsql";
import type { Row, Transaction } from "@libsql/client";
import {
  DEFAULT_WORKER_SESSION_TIMEOUT_MS,
  type JobInfo,
  type JobQueueDiagnostics,
  type JobQueueStats,
  type JobRuntimeUpdate,
  type JobRuntimeUpdateCursor,
} from "./types";
import type { ProgressNotification } from "@brains/utils/progress";
import type { DeduplicationStrategy } from "./schema/types";
import {
  JobDeduplicator,
  type DeduplicationCandidate,
} from "./job-deduplicator";
import { brainVersionSortKey, type BrainVersion } from "./brain-version";

export interface JobAttemptClaim {
  now: number;
  attemptId: string;
  workerSlotId: string;
  workerSessionId: string;
  leaseDurationMs: number;
  executableTypes: readonly string[];
  /** Types claimed only while no other job of the type holds a live lease. */
  exclusiveTypes?: readonly string[] | undefined;
  /** Jobs the claiming worker is still running; never claimed again by it. */
  executingJobIds?: readonly string[] | undefined;
  /**
   * The claiming worker's brain version. It claims no job a newer brain
   * queued, and nothing while a live session of a newer brain exists.
   * Without a version the claim is not gated.
   */
  brainVersion?: BrainVersion | undefined;
}

export interface RetireUnownedActiveJobRequest {
  jobId: string;
  expectedType: string;
  reason: string;
  now: number;
}

/** What a brain can claim: the job types it declares, at its version. */
export interface JobClaimability {
  types: readonly string[];
  brainVersion?: BrainVersion | undefined;
}

export type EnqueueDecision =
  | { kind: "inserted"; jobId: string }
  | { kind: "skipped"; jobId: string }
  | { kind: "coalesced"; jobId: string }
  | { kind: "replaced"; jobId: string; replacedJobId: string };

export interface AtomicJobData {
  id: string;
  type: string;
  data: string;
  status: "pending";
  priority: number;
  retryCount: number;
  maxRetries: number;
  lastError: string | null;
  createdAt: number;
  scheduledFor: number;
  startedAt: number | null;
  completedAt: number | null;
  source: string | null;
  metadata: JobInfo["metadata"];
  result: unknown;
  /** The enqueuing brain's version; absent for an unversioned queue. */
  brainVersion?: BrainVersion | undefined;
}

export interface AtomicEnqueueRequest {
  jobData: AtomicJobData;
  batchSlot?: BatchSlot | undefined;
  strategy?: DeduplicationStrategy | undefined;
  deduplicationKey?: string | undefined;
  beforeInsert?: (() => Promise<void>) | undefined;
  onInsertRollback?: (() => void) | undefined;
}

export interface JobQueueWriteTransactionClient {
  transaction(mode: "write"): Promise<Transaction>;
}

// The job queue's client surfaces every refusal, so these retries are its only
// contention policy (busy_timeout would block the event loop on local libSQL).
// The retry budget is time, not attempts: it must absorb a slow winner's entire
// write-transaction stream under real cross-process contention. Any fixed
// attempt cap re-becomes a flake on a starved runner.
const WRITE_RETRY_BUDGET_MS = 2_000;
const WRITE_RETRY_BASE_DELAY_MS = 5;
const WRITE_RETRY_MAX_DELAY_MS = 40;

// One delete statement removes at most this many expired jobs, so the first
// sweep of a long-lived database never holds the write lock for its backlog.
const CLEANUP_CHUNK_SIZE = 500;

// Match the service's existing default; negative SQLite LIMITs are unbounded.
const runtimeUpdatePageLimitSchema: z.ZodNumber = z
  .number()
  .int()
  .min(0)
  .max(1_000);

// Local libSQL begins a write transaction synchronously and can block the event
// loop on busy_timeout when two clients in one process share a file. This turn
// queue prevents that self-deadlock; the explicit database write transaction is
// still the correctness boundary across processes.
const writeTransactions = new KeyedSerialQueue();

/**
 * Database-backed job queue operations.
 * Keeps persistence details out of JobQueueService orchestration logic.
 */
export class JobQueueRepository {
  private db: LibSQLDatabase<Record<string, unknown>>;
  private transactionClient: JobQueueWriteTransactionClient;
  private databaseUrl: string;
  private logger: Logger;
  private deduplicator = new JobDeduplicator();
  private writeRetryBudgetMs: number;
  private cleanupChunkSize: number;

  constructor(
    db: LibSQLDatabase<Record<string, unknown>>,
    transactionClient: JobQueueWriteTransactionClient,
    databaseUrl: string,
    logger: Logger,
    options?: { writeRetryBudgetMs?: number; cleanupChunkSize?: number },
  ) {
    this.db = db;
    this.transactionClient = transactionClient;
    this.databaseUrl = databaseUrl;
    this.logger = logger.child("JobQueueRepository");
    this.writeRetryBudgetMs =
      options?.writeRetryBudgetMs ?? WRITE_RETRY_BUDGET_MS;
    this.cleanupChunkSize = options?.cleanupChunkSize ?? CLEANUP_CHUNK_SIZE;
  }

  public async insert(jobData: InsertJobQueue): Promise<void> {
    await this.write("insert", async () =>
      this.db.insert(jobQueue).values(jobData),
    );
  }

  public async enqueueAtomic(
    request: AtomicEnqueueRequest,
  ): Promise<EnqueueDecision> {
    return writeTransactions.run(this.databaseUrl, async () => {
      const deadline = Date.now() + this.writeRetryBudgetMs;
      return this.attemptEnqueue(request, deadline, 1);
    });
  }

  /**
   * One complete transaction per step. A failed COMMIT can leave libSQL with a
   * statement in progress, so a conflict retries the whole transaction rather
   * than reusing a poisoned one; the previous one is always closed first.
   */
  private async attemptEnqueue(
    request: AtomicEnqueueRequest,
    deadline: number,
    commitAttempt: number,
  ): Promise<EnqueueDecision> {
    const outcome = await this.runEnqueueTransaction(
      request,
      deadline,
      commitAttempt,
    );
    if (outcome.retry)
      return this.attemptEnqueue(request, deadline, commitAttempt + 1);
    return outcome.decision;
  }

  private async runEnqueueTransaction(
    request: AtomicEnqueueRequest,
    deadline: number,
    commitAttempt: number,
  ): Promise<{ retry: true } | { retry: false; decision: EnqueueDecision }> {
    const transaction = await this.acquireWriteTransaction(request, deadline);
    const insertPreparation = { prepared: false };
    let commitStarted = false;

    try {
      const decision = await this.decideEnqueue(transaction, request, () => {
        insertPreparation.prepared = true;
      });
      if (request.batchSlot) {
        await appendBatchSlot(
          transaction,
          request.batchSlot,
          decision.jobId,
          request.jobData.type,
        );
      }
      commitStarted = true;
      await transaction.commit();
      return { retry: false, decision };
    } catch (error) {
      const retryCommit =
        commitStarted &&
        this.isSerializationConflict(error) &&
        !transaction.closed;
      let rollbackSucceeded = true;

      if (!transaction.closed) {
        try {
          await transaction.rollback();
        } catch (rollbackError) {
          rollbackSucceeded = false;
          this.logger.error("Failed to roll back atomic enqueue", {
            type: request.jobData.type,
            rollbackError,
          });
        }
      }
      if (insertPreparation.prepared) request.onInsertRollback?.();
      if (!retryCommit || !rollbackSucceeded) throw error;

      await this.waitForConflictRetry(
        "commit",
        request,
        deadline,
        commitAttempt,
        error,
      );
      return { retry: true };
    } finally {
      transaction.close();
    }
  }

  private async decideEnqueue(
    transaction: Transaction,
    request: AtomicEnqueueRequest,
    markInsertPrepared: () => void,
  ): Promise<EnqueueDecision> {
    const { jobData, strategy, deduplicationKey, beforeInsert } = request;
    const effectiveStrategy = strategy ?? "none";
    const prepareInsert = async (): Promise<void> => {
      await beforeInsert?.();
      markInsertPrepared();
    };
    const insert = async (): Promise<void> => {
      await prepareInsert();
      await this.insertJob(transaction, jobData);
    };

    if (effectiveStrategy === "none") {
      await insert();
      return { kind: "inserted", jobId: jobData.id };
    }

    // A skip or coalesce hands the request to the job it joins. A job a newer
    // brain queued is one this brain's workers never claim, so joining it
    // would leave the request unrun for as long as this version is the one
    // deployed (after a rollback, for good): it gets a job of its own.
    const activeJobs = await this.getActiveDeduplicationCandidates(
      transaction,
      jobData.type,
      deduplicationKey,
      effectiveStrategy === "replace" ? undefined : jobData.brainVersion,
    );
    const duplicate = this.deduplicator.findDuplicate(
      activeJobs,
      effectiveStrategy,
      deduplicationKey,
    );

    if (!duplicate) {
      await insert();
      return { kind: "inserted", jobId: jobData.id };
    }

    if (effectiveStrategy === "skip") {
      await this.raiseBrainVersion(transaction, duplicate.id, jobData);
      return { kind: "skipped", jobId: duplicate.id };
    }

    if (effectiveStrategy === "coalesce") {
      await this.raiseBrainVersion(transaction, duplicate.id, jobData);
      const updated = await transaction.execute({
        sql: "UPDATE `job_queue` SET `scheduledFor` = ? WHERE `id` = ? AND `status` = ?",
        args: [Date.now(), duplicate.id, duplicate.status],
      });
      if (updated.rowsAffected !== 1) {
        throw new Error(`Atomic coalesce lost selected job ${duplicate.id}`);
      }
      return { kind: "coalesced", jobId: duplicate.id };
    }

    await prepareInsert();
    const now = Date.now();
    const replaced = await transaction.execute({
      sql: `UPDATE \`job_queue\`
            SET \`status\` = ?,
                \`lastError\` = ?,
                \`lastErrorPublic\` = ?,
                \`completedAt\` = ?,
                \`runtimeUpdatedAt\` = max(?, coalesce((SELECT max(\`runtimeUpdatedAt\`) FROM \`job_queue\`), 0) + 1)
            WHERE \`id\` = ? AND \`status\` = ?`,
      args: [
        JOB_STATUS.FAILED,
        "Replaced by newer job",
        publicFailure("cancelled"),
        now,
        now,
        duplicate.id,
        JOB_STATUS.PENDING,
      ],
    });
    if (replaced.rowsAffected !== 1) {
      throw new Error(`Atomic replace lost selected job ${duplicate.id}`);
    }
    await this.insertJob(transaction, jobData);
    return {
      kind: "replaced",
      jobId: jobData.id,
      replacedJobId: duplicate.id,
    };
  }

  /**
   * The type's active jobs a new one could duplicate: with a key, only that
   * key's, found through the deduplication index. Reading every active job of
   * the type made each enqueue cost as much as the queue was long, so a burst
   * of thousands of jobs held the thread for seconds.
   */
  private async getActiveDeduplicationCandidates(
    transaction: Transaction,
    type: string,
    deduplicationKey: string | undefined,
    claimableBy: BrainVersion | undefined,
  ): Promise<DeduplicationCandidate[]> {
    const admissible = claimableBy
      ? {
          sql: ` AND (\`brainVersionSortKey\` IS NULL OR \`brainVersionSortKey\` <= ?)`,
          args: [brainVersionSortKey(claimableBy)],
        }
      : { sql: "", args: [] };
    const result = await transaction.execute(
      deduplicationKey
        ? {
            sql: `SELECT \`id\`, \`status\`, \`createdAt\`, \`metadata\`
                  FROM \`job_queue\`
                  WHERE \`type\` = ?
                    AND json_extract(\`metadata\`, '$.deduplicationKey') = ?
                    AND \`status\` IN (?, ?)${admissible.sql}`,
            args: [
              type,
              deduplicationKey,
              JOB_STATUS.PENDING,
              JOB_STATUS.PROCESSING,
              ...admissible.args,
            ],
          }
        : {
            sql: `SELECT \`id\`, \`status\`, \`createdAt\`, \`metadata\`
                  FROM \`job_queue\`
                  WHERE \`type\` = ? AND \`status\` IN (?, ?)${admissible.sql}`,
            args: [
              type,
              JOB_STATUS.PENDING,
              JOB_STATUS.PROCESSING,
              ...admissible.args,
            ],
          },
    );
    return result.rows.map((row) => this.parseDeduplicationCandidate(row));
  }

  private parseDeduplicationCandidate(row: Row): DeduplicationCandidate {
    const id = row["id"];
    const status = row["status"];
    const createdAt = row["createdAt"];
    const rawMetadata = row["metadata"];
    if (
      typeof id !== "string" ||
      (status !== JOB_STATUS.PENDING && status !== JOB_STATUS.PROCESSING) ||
      (typeof createdAt !== "number" && typeof createdAt !== "bigint") ||
      typeof rawMetadata !== "string"
    ) {
      throw new Error("Invalid active job row returned during atomic enqueue");
    }

    const metadata: unknown = JSON.parse(rawMetadata);
    return {
      id,
      status,
      createdAt: Number(createdAt),
      metadata,
    };
  }

  /**
   * A newer brain asking again for work an older brain queued wants it done by
   * its own code: the kept job takes the newer version, so no older worker
   * runs it. An older or equal request leaves the version as it is.
   */
  private async raiseBrainVersion(
    transaction: Transaction,
    jobId: string,
    jobData: AtomicJobData,
  ): Promise<void> {
    if (!jobData.brainVersion) return;
    const sortKey = brainVersionSortKey(jobData.brainVersion);
    await transaction.execute({
      sql: `UPDATE \`job_queue\`
            SET \`brainVersion\` = ?, \`brainVersionSortKey\` = ?
            WHERE \`id\` = ?
              AND (\`brainVersionSortKey\` IS NULL OR \`brainVersionSortKey\` < ?)`,
      args: [jobData.brainVersion, sortKey, jobId, sortKey],
    });
  }

  private async insertJob(
    transaction: Transaction,
    jobData: AtomicJobData,
  ): Promise<void> {
    const inserted = await transaction.execute({
      sql: `INSERT INTO \`job_queue\` (
              \`id\`, \`type\`, \`data\`, \`result\`, \`source\`, \`metadata\`,
              \`status\`, \`priority\`, \`retryCount\`, \`maxRetries\`,
              \`lastError\`, \`createdAt\`, \`scheduledFor\`, \`startedAt\`,
              \`completedAt\`, \`brainVersion\`, \`brainVersionSortKey\`
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        jobData.id,
        jobData.type,
        jobData.data,
        this.serializeJson(jobData.result),
        jobData.source,
        JSON.stringify(jobData.metadata),
        jobData.status,
        jobData.priority,
        jobData.retryCount,
        jobData.maxRetries,
        jobData.lastError,
        jobData.createdAt,
        jobData.scheduledFor,
        jobData.startedAt,
        jobData.completedAt,
        jobData.brainVersion ?? null,
        jobData.brainVersion ? brainVersionSortKey(jobData.brainVersion) : null,
      ],
    });
    if (inserted.rowsAffected !== 1) {
      throw new Error(`Atomic enqueue did not insert job ${jobData.id}`);
    }
  }

  private serializeJson(value: unknown): string | null {
    if (value === undefined || value === null) return null;
    return JSON.stringify(value);
  }

  private acquireWriteTransaction(
    request: AtomicEnqueueRequest,
    deadline: number,
  ): Promise<Transaction> {
    return this.retryOnConflict(
      "acquire",
      request,
      () => this.transactionClient.transaction("write"),
      (error) => this.isSerializationConflict(error),
      deadline,
    );
  }

  private async waitForConflictRetry(
    phase: "acquire" | "commit" | "write",
    request: AtomicEnqueueRequest | string,
    deadline: number,
    attempt: number,
    cause: unknown,
  ): Promise<void> {
    const backoff = Math.min(
      WRITE_RETRY_BASE_DELAY_MS * 2 ** (attempt - 1),
      WRITE_RETRY_MAX_DELAY_MS,
    );
    // Jitter half the window so contending processes fall out of lockstep.
    const delay = backoff / 2 + Math.random() * (backoff / 2);
    if (Date.now() + delay >= deadline) {
      throw this.transactionConflictError(phase, request, attempt, cause);
    }
    await new Promise((resolve) => setTimeout(resolve, delay));
  }

  private async retryOnConflict<T>(
    phase: "acquire" | "commit" | "write",
    request: AtomicEnqueueRequest | string,
    operation: () => Promise<T>,
    isRetryable: (error: unknown) => boolean,
    deadline = Date.now() + this.writeRetryBudgetMs,
    attempt = 1,
  ): Promise<T> {
    try {
      return await operation();
    } catch (error) {
      if (!isRetryable(error)) throw error;
      await this.waitForConflictRetry(phase, request, deadline, attempt, error);
      return this.retryOnConflict(
        phase,
        request,
        operation,
        isRetryable,
        deadline,
        attempt + 1,
      );
    }
  }

  private transactionConflictError(
    phase: "acquire" | "commit" | "write",
    request: AtomicEnqueueRequest | string,
    attempts: number,
    cause: unknown,
  ): Error {
    if (typeof request === "string") {
      return new Error(
        `Failed job queue write "${request}" within ${this.writeRetryBudgetMs}ms after ${attempts} attempts`,
        { cause },
      );
    }
    const strategy = request.strategy ?? "none";
    const keyPresence = request.deduplicationKey ? "present" : "absent";
    return new Error(
      `Failed to ${phase} atomic enqueue transaction for type "${request.jobData.type}" within ${this.writeRetryBudgetMs}ms after ${attempts} attempts (strategy: ${strategy}, key: ${keyPresence})`,
      { cause },
    );
  }

  /** Retry only the rejected database statement, never a handler or its callbacks. */
  public write<T>(name: string, operation: () => Promise<T>): Promise<T> {
    // These writes can contend with enqueue transactions on another connection
    // even through the same client. Async backoff lets that transaction finish;
    // joining its serial turn could deadlock an enqueue preparation callback.
    return this.retryOnConflict("write", name, operation, (error) => {
      const seen = new Set<unknown>();
      for (let current = error; current !== undefined && !seen.has(current);) {
        seen.add(current);
        if (
          typeof current === "object" &&
          current !== null &&
          "code" in current &&
          /^SQLITE_(?:BUSY|LOCKED)(?:_|$)/u.test(String(current.code))
        )
          return true;
        // Do not mistake payload text in a Drizzle query error for a lock error.
        current = current instanceof Error ? current.cause : undefined;
      }
      return false;
    });
  }

  private isSerializationConflict(error: unknown): boolean {
    for (let current = error; current !== undefined;) {
      const code =
        typeof current === "object" && current !== null && "code" in current
          ? String(current.code)
          : "";
      const message = getErrorMessage(current, "");
      if (
        /SQLITE_(?:BUSY|LOCKED)/u.test(code) ||
        /SQLITE_(?:BUSY|LOCKED)|database is locked|transaction (?:busy|conflict)/iu.test(
          message,
        )
      ) {
        return true;
      }
      current = current instanceof Error ? current.cause : undefined;
    }
    return false;
  }

  /**
   * Atomically register a new session, superseding the slot's prior session.
   * `stableSlotId` names the stable worker the session runs as: of the live
   * sessions sharing one, only the newest claims work.
   */
  public async startWorkerSession(
    workerSlotId: string,
    workerSessionId: string,
    now: number = Date.now(),
    workerSessionTimeoutMs: number = DEFAULT_WORKER_SESSION_TIMEOUT_MS,
    brainVersion?: BrainVersion,
    stableSlotId?: string,
  ): Promise<void> {
    const expiresAt = now + workerSessionTimeoutMs;
    const identity = {
      brainVersion: brainVersion ?? null,
      brainVersionSortKey: brainVersion
        ? brainVersionSortKey(brainVersion)
        : null,
      stableSlotId: stableSlotId ?? null,
    };
    await this.write("start worker session", async () => {
      await this.db
        .insert(jobWorkerSessions)
        .values({
          slotId: workerSlotId,
          sessionId: workerSessionId,
          startedAt: now,
          heartbeatAt: now,
          expiresAt,
          ...identity,
        })
        .onConflictDoUpdate({
          target: jobWorkerSessions.slotId,
          set: {
            sessionId: workerSessionId,
            startedAt: now,
            heartbeatAt: now,
            expiresAt,
            ...identity,
          },
        });
      await this.pruneDeadWorkerSessions(now, workerSessionTimeoutMs);
    });
  }

  /** Update liveness only if this session still owns its slot. */
  public async heartbeatWorkerSession(
    workerSlotId: string,
    workerSessionId: string,
    now: number = Date.now(),
    workerSessionTimeoutMs: number = DEFAULT_WORKER_SESSION_TIMEOUT_MS,
  ): Promise<boolean> {
    const result = await this.write("heartbeat worker session", async () => {
      const renewed = await this.db
        .update(jobWorkerSessions)
        .set({
          heartbeatAt: now,
          expiresAt: now + workerSessionTimeoutMs,
        })
        .where(
          and(
            eq(jobWorkerSessions.slotId, workerSlotId),
            eq(jobWorkerSessions.sessionId, workerSessionId),
          ),
        )
        .returning({ slotId: jobWorkerSessions.slotId });
      await this.pruneDeadWorkerSessions(now, workerSessionTimeoutMs);
      return renewed;
    });
    return result.length === 1;
  }

  /**
   * Remove sessions whose worker died: expired for longer than `graceMs`,
   * with no attempt under a live lease. Every attempt such a session owned is
   * already reclaimable, so removing it releases nothing early; it keeps a
   * crashed worker from showing as a stale session forever.
   */
  private async pruneDeadWorkerSessions(
    now: number,
    graceMs: number,
  ): Promise<void> {
    const liveAttempt = this.db
      .select({ id: jobQueue.id })
      .from(jobQueue)
      .where(
        and(
          eq(jobQueue.workerSlotId, jobWorkerSessions.slotId),
          eq(jobQueue.workerSessionId, jobWorkerSessions.sessionId),
          eq(jobQueue.status, JOB_STATUS.PROCESSING),
          gt(jobQueue.leaseExpiresAt, now),
        ),
      );
    await this.db
      .delete(jobWorkerSessions)
      .where(
        and(
          lte(jobWorkerSessions.expiresAt, now - graceMs),
          notExists(liveAttempt),
        ),
      );
  }

  /** Remove a normally stopped session without touching a replacement. */
  public async endWorkerSession(
    workerSlotId: string,
    workerSessionId: string,
  ): Promise<boolean> {
    const result = await this.write("end worker session", async () =>
      this.db
        .delete(jobWorkerSessions)
        .where(
          and(
            eq(jobWorkerSessions.slotId, workerSlotId),
            eq(jobWorkerSessions.sessionId, workerSessionId),
          ),
        )
        .returning({ slotId: jobWorkerSessions.slotId }),
    );
    return result.length === 1;
  }

  /** Mark a job completed only if the supplied attempt still owns it. */
  public async complete(
    jobId: string,
    result: unknown,
    attemptId?: string,
  ): Promise<boolean> {
    const now = Date.now();
    const updated = await this.write("complete", async () =>
      this.db
        .update(jobQueue)
        .set({
          status: JOB_STATUS.COMPLETED,
          result,
          lastError: null,
          lastErrorPublic: null,
          completedAt: now,
          runtimeUpdatedAt: this.nextRuntimeUpdatedAt(now),
        })
        .where(this.attemptWriteGuard(jobId, attemptId))
        .returning({ id: jobQueue.id }),
    );

    const applied = updated.length === 1;
    if (applied) {
      this.logger.debug("Job completed", {
        jobId,
        hasResult: result !== undefined,
      });
    }
    return applied;
  }

  /** Update job data only if the supplied attempt still owns it. */
  public async update(
    jobId: string,
    data: unknown,
    attemptId?: string,
  ): Promise<boolean> {
    const updated = await this.write("update", async () =>
      this.db
        .update(jobQueue)
        .set({ data: JSON.stringify(data) })
        .where(this.attemptWriteGuard(jobId, attemptId))
        .returning({ id: jobQueue.id }),
    );

    const applied = updated.length === 1;
    if (applied) this.logger.debug("Job data updated", { jobId });
    return applied;
  }

  /** Record progress only while the attempt token remains current. */
  public async recordAttemptProgress(
    jobId: string,
    attemptId: string,
    progress: ProgressNotification,
    now: number = Date.now(),
  ): Promise<boolean> {
    const updated = await this.write("record progress", async () =>
      this.db
        .update(jobQueue)
        .set({
          attemptHeartbeatAt: now,
          runtimeUpdatedAt: this.nextRuntimeUpdatedAt(now),
          progress,
        })
        .where(this.attemptWriteGuard(jobId, attemptId))
        .returning({ id: jobQueue.id }),
    );
    return updated.length === 1;
  }

  /** Renew the attempt heartbeat and lease under the fencing token. */
  public async renewAttemptLease(
    jobId: string,
    attemptId: string,
    now: number,
    leaseDurationMs: number,
  ): Promise<boolean> {
    const updated = await this.write("renew attempt lease", async () =>
      this.db
        .update(jobQueue)
        .set({
          attemptHeartbeatAt: now,
          leaseExpiresAt: now + leaseDurationMs,
        })
        .where(this.attemptWriteGuard(jobId, attemptId))
        .returning({ id: jobQueue.id }),
    );
    return updated.length === 1;
  }

  /**
   * Return a current attempt's job to pending, due now, with its retry count
   * as it was: the worker stopped the attempt, so it is not the job's failure.
   */
  public async release(
    jobId: string,
    attemptId: string,
    now: number = Date.now(),
  ): Promise<boolean> {
    const updated = await this.write("release", async () =>
      this.db
        .update(jobQueue)
        .set({
          status: JOB_STATUS.PENDING,
          scheduledFor: now,
          startedAt: null,
          attemptId: null,
          workerSlotId: null,
          workerSessionId: null,
          leaseExpiresAt: null,
          attemptHeartbeatAt: null,
        })
        .where(this.attemptWriteGuard(jobId, attemptId))
        .returning({ id: jobQueue.id }),
    );
    return updated.length === 1;
  }

  /** Mark a current attempt failed and apply bounded retry policy. */
  public async fail(
    jobId: string,
    error: Error,
    attemptId?: string,
    now: number = Date.now(),
  ): Promise<boolean> {
    const current = await this.db
      .select({
        retryCount: jobQueue.retryCount,
        maxRetries: jobQueue.maxRetries,
        type: jobQueue.type,
        scheduledFor: jobQueue.scheduledFor,
        startedAt: jobQueue.startedAt,
        runtimeUpdatedAt: jobQueue.runtimeUpdatedAt,
      })
      .from(jobQueue)
      .where(this.attemptWriteGuard(jobId, attemptId))
      .limit(1);
    const job = current[0];
    if (!job) return false;

    const canRetry = job.retryCount < job.maxRetries;
    const nextRetryCount = canRetry ? job.retryCount + 1 : job.retryCount;
    const backoffMs = Math.min(1000 * 2 ** job.retryCount, 60_000);
    const scheduledFor = canRetry ? now + backoffMs : job.scheduledFor;
    const updated = await this.write("fail", async () =>
      this.db
        .update(jobQueue)
        .set({
          status: canRetry ? JOB_STATUS.PENDING : JOB_STATUS.FAILED,
          retryCount: nextRetryCount,
          lastError: error.message,
          // The public form is what a caller may be told; the message stays
          // diagnostic.
          lastErrorPublic: toSdkError(error).toJSON(),
          scheduledFor,
          completedAt: canRetry ? null : now,
          runtimeUpdatedAt: canRetry
            ? job.runtimeUpdatedAt
            : this.nextRuntimeUpdatedAt(now),
          startedAt: canRetry ? null : job.startedAt,
          attemptId: null,
          workerSlotId: null,
          workerSessionId: null,
          leaseExpiresAt: null,
          attemptHeartbeatAt: null,
        })
        .where(
          and(
            this.attemptWriteGuard(jobId, attemptId),
            eq(jobQueue.retryCount, job.retryCount),
          ),
        )
        .returning({ id: jobQueue.id }),
    );
    if (updated.length !== 1) return false;

    if (canRetry) {
      this.logger.debug("Job scheduled for retry", {
        jobId,
        retryCount: nextRetryCount,
        backoffMs,
        scheduledFor: new Date(scheduledFor).toISOString(),
      });
    } else if (!(error instanceof ReportedError)) {
      this.logger.error("Job failed after max retries", {
        jobId,
        type: job.type,
        retryCount: job.retryCount,
        error: error.message,
      });
    }
    return true;
  }

  /**
   * Terminally retire an exact legacy job only when no attempt can still own or
   * mutate it. This is intentionally stricter than fail(): retired handlers
   * cannot consume retries or run terminal callbacks.
   */
  public async retireUnownedActiveJob(
    request: RetireUnownedActiveJobRequest,
  ): Promise<JobInfo | null> {
    const reason = request.reason.trim();
    if (reason.length === 0) {
      throw new Error("Retired job reason must not be empty");
    }

    const updated = await this.write("retire unowned job", async () =>
      this.db
        .update(jobQueue)
        .set({
          status: JOB_STATUS.FAILED,
          lastError: reason,
          lastErrorPublic: new SdkError("no_handler").toJSON(),
          completedAt: request.now,
          runtimeUpdatedAt: this.nextRuntimeUpdatedAt(request.now),
        })
        .where(
          and(
            eq(jobQueue.id, request.jobId),
            eq(jobQueue.type, request.expectedType),
            or(
              eq(jobQueue.status, JOB_STATUS.PENDING),
              eq(jobQueue.status, JOB_STATUS.PROCESSING),
            ),
            isNull(jobQueue.attemptId),
            isNull(jobQueue.workerSlotId),
            isNull(jobQueue.workerSessionId),
            isNull(jobQueue.leaseExpiresAt),
            isNull(jobQueue.attemptHeartbeatAt),
            isNull(jobQueue.progress),
            isNull(jobQueue.result),
          ),
        )
        .returning(),
    );
    const retired = updated[0] ?? null;
    if (retired) {
      this.logger.warn("Retired unowned legacy job", {
        jobId: retired.id,
        type: retired.type,
        reason,
      });
    }
    return retired;
  }

  public async getStatus(jobId: string): Promise<JobInfo | null> {
    const jobs = await this.db
      .select()
      .from(jobQueue)
      .where(eq(jobQueue.id, jobId))
      .limit(1);

    return jobs[0] ?? null;
  }

  public async getJobsByRootJobId(rootJobId: string): Promise<JobInfo[]> {
    return this.db
      .select()
      .from(jobQueue)
      .where(
        sql`json_extract(${jobQueue.metadata}, '$.rootJobId') = ${rootJobId}`,
      )
      .orderBy(asc(jobQueue.createdAt), asc(jobQueue.id));
  }

  public async getStatusByEntityId(entityId: string): Promise<JobInfo | null> {
    const jobs = await this.db
      .select()
      .from(jobQueue)
      .where(sql`json_extract(${jobQueue.data}, '$.id') = ${entityId}`)
      .orderBy(desc(jobQueue.createdAt))
      .limit(1);

    return jobs[0] ?? null;
  }

  public async getStats(): Promise<JobQueueStats> {
    const stats = await this.db
      .select({
        status: jobQueue.status,
        count: sql<number>`count(*)`,
      })
      .from(jobQueue)
      .groupBy(jobQueue.status);

    const result: JobQueueStats = {
      pending: 0,
      processing: 0,
      failed: 0,
      completed: 0,
      total: 0,
    };

    for (const row of stats) {
      const count = Number(row.count);
      result[row.status] = count;
      result.total += count;
    }

    return result;
  }

  /**
   * `claimer` says what the reporting brain can run; pending jobs outside it
   * are counted as unclaimable. Without one, every pending job is claimable.
   */
  public async getDiagnostics(
    now: number = Date.now(),
    claimer?: JobClaimability,
  ): Promise<JobQueueDiagnostics> {
    const unclaimable = claimer
      ? or(
          claimer.types.length === 0
            ? sql`1 = 1`
            : notInArray(jobQueue.type, [...claimer.types]),
          claimer.brainVersion
            ? gt(
                jobQueue.brainVersionSortKey,
                brainVersionSortKey(claimer.brainVersion),
              )
            : undefined,
        )
      : undefined;
    const [byTypeRows, ageRows, workerSessionRows] = await Promise.all([
      this.db
        .select({
          type: jobQueue.type,
          status: jobQueue.status,
          count: sql<number>`count(*)`,
        })
        .from(jobQueue)
        .groupBy(jobQueue.type, jobQueue.status),
      this.db
        .select({
          oldestPendingAt: sql<
            number | null
          >`min(case when ${jobQueue.status} = ${JOB_STATUS.PENDING} then ${jobQueue.createdAt} end)`,
          duePending: sql<number>`coalesce(sum(case when ${jobQueue.status} = ${JOB_STATUS.PENDING} and ${jobQueue.scheduledFor} <= ${now} then 1 else 0 end), 0)`,
          unclaimablePending: unclaimable
            ? sql<number>`coalesce(sum(case when ${jobQueue.status} = ${JOB_STATUS.PENDING} and ${unclaimable} then 1 else 0 end), 0)`
            : sql<number>`0`,
          oldestDuePendingAt: sql<
            number | null
          >`min(case when ${jobQueue.status} = ${JOB_STATUS.PENDING} and ${jobQueue.scheduledFor} <= ${now} then ${jobQueue.scheduledFor} end)`,
          latestClaimAt: sql<number | null>`max(${jobQueue.startedAt})`,
          oldestProcessingAt: sql<
            number | null
          >`min(case when ${jobQueue.status} = ${JOB_STATUS.PROCESSING} then ${jobQueue.startedAt} end)`,
          staleLeaseCount: sql<number>`coalesce(sum(case when ${jobQueue.status} = ${JOB_STATUS.PROCESSING} and ${jobQueue.leaseExpiresAt} is not null and ${jobQueue.leaseExpiresAt} <= ${now} then 1 else 0 end), 0)`,
        })
        .from(jobQueue),
      this.db
        .select({
          total: sql<number>`count(*)`,
          active: sql<number>`coalesce(sum(case when ${jobWorkerSessions.expiresAt} > ${now} then 1 else 0 end), 0)`,
          stale: sql<number>`coalesce(sum(case when ${jobWorkerSessions.expiresAt} <= ${now} then 1 else 0 end), 0)`,
          latestHeartbeatAt: sql<
            number | null
          >`max(${jobWorkerSessions.heartbeatAt})`,
        })
        .from(jobWorkerSessions),
    ]);

    const totals: JobQueueDiagnostics["totals"] = {
      pending: 0,
      processing: 0,
      completed: 0,
      failed: 0,
    };
    const byType = byTypeRows.map((row) => {
      const count = Number(row.count);
      totals[row.status] += count;
      return { type: row.type, status: row.status, count };
    });
    const ages = ageRows[0];
    const workerSessions = workerSessionRows[0];
    const ageSince = (timestamp: number | null | undefined): number | null =>
      timestamp === null || timestamp === undefined
        ? null
        : Math.max(0, now - Number(timestamp));

    return {
      totals,
      byType,
      oldestPendingAgeMs: ageSince(ages?.oldestPendingAt),
      duePending: Number(ages?.duePending ?? 0),
      unclaimablePending: Number(ages?.unclaimablePending ?? 0),
      oldestDuePendingAgeMs: ageSince(ages?.oldestDuePendingAt),
      latestClaimAgeMs: ageSince(ages?.latestClaimAt),
      oldestProcessingAgeMs: ageSince(ages?.oldestProcessingAt),
      staleLeaseCount: Number(ages?.staleLeaseCount ?? 0),
      workerSessions: {
        total: Number(workerSessions?.total ?? 0),
        active: Number(workerSessions?.active ?? 0),
        stale: Number(workerSessions?.stale ?? 0),
        latestHeartbeatAgeMs: ageSince(workerSessions?.latestHeartbeatAt),
      },
    };
  }

  public async getRuntimeUpdates(
    cursor: JobRuntimeUpdateCursor,
    limit: number,
  ): Promise<JobRuntimeUpdate[]> {
    const pageLimit = runtimeUpdatePageLimitSchema.parse(limit);
    if (pageLimit === 0) return [];

    const rows = await this.db
      .select()
      .from(jobQueue)
      .where(
        sql`(${jobQueue.runtimeUpdatedAt}, ${jobQueue.id}) > (${cursor.updatedAt}, ${cursor.jobId})`,
      )
      .orderBy(asc(jobQueue.runtimeUpdatedAt), asc(jobQueue.id))
      .limit(pageLimit);

    return rows.map((job) => ({
      job,
      cursor: {
        updatedAt: job.runtimeUpdatedAt ?? 0,
        jobId: job.id,
      },
    }));
  }

  /**
   * Delete the jobs that finished longer ago than their retention: completed
   * ones after `completedOlderThanMs`, failed ones after `failedOlderThanMs`.
   * Failed jobs of `keepFailedTypes` stay, whatever their age. A job of a
   * batch still running stays too: the batch lists its operations from it.
   * Deletes in chunks, each its own write; how many jobs were deleted.
   */
  public async cleanup(
    completedOlderThanMs: number,
    failedOlderThanMs: number = completedOlderThanMs,
    keepFailedTypes: readonly string[] = [],
  ): Promise<number> {
    const now = Date.now();
    const expired = and(
      or(
        and(
          eq(jobQueue.status, JOB_STATUS.COMPLETED),
          lte(jobQueue.completedAt, now - completedOlderThanMs),
        ),
        and(
          eq(jobQueue.status, JOB_STATUS.FAILED),
          lte(jobQueue.completedAt, now - failedOlderThanMs),
          keepFailedTypes.length === 0
            ? undefined
            : notInArray(jobQueue.type, [...keepFailedTypes]),
        ),
      ),
      sql`NOT EXISTS (SELECT 1 FROM job_batch_members m JOIN job_batches b ON b.id = m.batchId WHERE m.jobId = ${jobQueue.id} AND b.terminalAt IS NULL)`,
    );
    return this.deleteInChunks(expired, 0);
  }

  private async deleteInChunks(
    expired: SQL | undefined,
    deleted: number,
  ): Promise<number> {
    const chunk = this.db
      .select({ id: jobQueue.id })
      .from(jobQueue)
      .where(expired)
      .limit(this.cleanupChunkSize);
    const result = await this.write("cleanup", async () =>
      this.db.delete(jobQueue).where(inArray(jobQueue.id, chunk)),
    );
    const total = deleted + result.rowsAffected;
    if (result.rowsAffected < this.cleanupChunkSize) return total;
    // Let a waiting enqueue or claim take the write lock between chunks.
    await new Promise((resolve) => setTimeout(resolve, 0));
    return this.deleteInChunks(expired, total);
  }

  public async getActiveJobs(types?: string[]): Promise<JobInfo[]> {
    const activeStatusFilter = or(
      eq(jobQueue.status, JOB_STATUS.PENDING),
      eq(jobQueue.status, JOB_STATUS.PROCESSING),
    );

    const whereClause =
      types && types.length > 0
        ? and(activeStatusFilter, inArray(jobQueue.type, types))
        : activeStatusFilter;

    return this.db
      .select()
      .from(jobQueue)
      .where(whereClause)
      .orderBy(desc(jobQueue.createdAt));
  }

  public async getRecentJobs(types?: string[], limit = 20): Promise<JobInfo[]> {
    const whereClause =
      types && types.length > 0 ? inArray(jobQueue.type, types) : undefined;

    return this.db
      .select()
      .from(jobQueue)
      .where(whereClause)
      .orderBy(desc(jobQueue.createdAt))
      .limit(limit);
  }

  public async getFailedJobs(types?: string[]): Promise<JobInfo[]> {
    const failedStatusFilter = eq(jobQueue.status, JOB_STATUS.FAILED);
    const whereClause =
      types && types.length > 0
        ? and(failedStatusFilter, inArray(jobQueue.type, types))
        : failedStatusFilter;

    return this.db
      .select()
      .from(jobQueue)
      .where(whereClause)
      .orderBy(desc(jobQueue.createdAt));
  }

  /**
   * Atomically claim the highest-priority executable pending or reclaimable job.
   * A superseded session is reclaimable immediately; any other attempt once
   * its lease expires, since a live worker renews the leases it still runs.
   * The claimer is never handed a job it names as still executing.
   * A reclaim past the job's retries fails it instead and returns it with
   * status failed, so the caller can surface that terminal failure.
   */
  public async claimNextReady(
    claim: JobAttemptClaim,
  ): Promise<JobQueue | null> {
    const {
      now,
      attemptId,
      workerSlotId,
      workerSessionId,
      leaseDurationMs,
      executableTypes,
      exclusiveTypes = [],
      executingJobIds = [],
      brainVersion,
    } = claim;
    const versionGate = brainVersion
      ? this.brainVersionGate(brainVersion, now)
      : { admissible: undefined, noNewerWorker: undefined };

    const claimingSession = this.db
      .select({ slotId: jobWorkerSessions.slotId })
      .from(jobWorkerSessions)
      .where(
        and(
          eq(jobWorkerSessions.slotId, workerSlotId),
          eq(jobWorkerSessions.sessionId, workerSessionId),
          gt(jobWorkerSessions.expiresAt, now),
        ),
      );
    const noNewerInstance = this.noNewerLiveInstance(
      workerSlotId,
      workerSessionId,
      now,
    );
    const matchingOwnerSession = this.db
      .select({ slotId: jobWorkerSessions.slotId })
      .from(jobWorkerSessions)
      .where(
        and(
          eq(jobWorkerSessions.slotId, jobQueue.workerSlotId),
          eq(jobWorkerSessions.sessionId, jobQueue.workerSessionId),
        ),
      );
    const processingReclaimable = and(
      eq(jobQueue.status, JOB_STATUS.PROCESSING),
      or(
        isNull(jobQueue.attemptId),
        notExists(matchingOwnerSession),
        lte(jobQueue.leaseExpiresAt, now),
      ),
    );
    // Another job of the same type running under a live lease: an exclusive
    // type waits in the queue until it settles or its lease lapses.
    const running = alias(jobQueue, "running");
    const liveSibling = this.db
      .select({ id: running.id })
      .from(running)
      .where(
        and(
          eq(running.type, jobQueue.type),
          eq(running.status, JOB_STATUS.PROCESSING),
          gt(running.leaseExpiresAt, now),
          sql`${running.id} <> ${jobQueue.id}`,
        ),
      );
    const exclusiveFree =
      exclusiveTypes.length === 0
        ? undefined
        : or(
            notInArray(jobQueue.type, [...exclusiveTypes]),
            notExists(liveSibling),
          );
    const terminalReclaim = sql`${jobQueue.status} = ${JOB_STATUS.PROCESSING} AND ${jobQueue.retryCount} + 1 > ${jobQueue.maxRetries}`;

    const candidate = this.db
      .select({ id: jobQueue.id })
      .from(jobQueue)
      .where(
        and(
          inArray(jobQueue.type, executableTypes),
          // An expired lease on a job this worker still runs is the worker's
          // own stall, not an abandoned attempt: its heartbeat renews it.
          executingJobIds.length === 0
            ? undefined
            : notInArray(jobQueue.id, [...executingJobIds]),
          exclusiveFree,
          versionGate.admissible,
          or(
            and(
              eq(jobQueue.status, JOB_STATUS.PENDING),
              lte(jobQueue.scheduledFor, now),
            ),
            processingReclaimable,
          ),
        ),
      )
      .orderBy(asc(jobQueue.priority), asc(jobQueue.createdAt))
      .limit(1);

    const result = await this.write("claim", async () =>
      this.db
        .update(jobQueue)
        .set({
          status: sql`CASE WHEN ${terminalReclaim} THEN ${JOB_STATUS.FAILED} ELSE ${JOB_STATUS.PROCESSING} END`,
          retryCount: sql`CASE WHEN ${jobQueue.status} = ${JOB_STATUS.PROCESSING} THEN ${jobQueue.retryCount} + 1 ELSE ${jobQueue.retryCount} END`,
          lastError: sql`CASE WHEN ${jobQueue.status} = ${JOB_STATUS.PROCESSING} THEN 'Attempt lease expired' ELSE ${jobQueue.lastError} END`,
          lastErrorPublic: sql`CASE WHEN ${jobQueue.status} = ${JOB_STATUS.PROCESSING} THEN ${publicFailure("deadline_exceeded")} ELSE ${jobQueue.lastErrorPublic} END`,
          startedAt: sql`CASE WHEN ${terminalReclaim} THEN ${jobQueue.startedAt} ELSE ${now} END`,
          completedAt: sql`CASE WHEN ${terminalReclaim} THEN ${now} ELSE NULL END`,
          attemptId: sql`CASE WHEN ${terminalReclaim} THEN ${jobQueue.attemptId} ELSE ${attemptId} END`,
          workerSlotId: sql`CASE WHEN ${terminalReclaim} THEN ${jobQueue.workerSlotId} ELSE ${workerSlotId} END`,
          workerSessionId: sql`CASE WHEN ${terminalReclaim} THEN ${jobQueue.workerSessionId} ELSE ${workerSessionId} END`,
          leaseExpiresAt: sql`CASE WHEN ${terminalReclaim} THEN ${jobQueue.leaseExpiresAt} ELSE ${now + leaseDurationMs} END`,
          attemptHeartbeatAt: sql`CASE WHEN ${terminalReclaim} THEN ${jobQueue.attemptHeartbeatAt} ELSE ${now} END`,
          runtimeUpdatedAt: sql`CASE WHEN ${terminalReclaim} THEN ${this.nextRuntimeUpdatedAt(now)} ELSE ${jobQueue.runtimeUpdatedAt} END`,
        })
        .where(
          and(
            inArray(jobQueue.id, candidate),
            exists(claimingSession),
            noNewerInstance,
            versionGate.noNewerWorker,
          ),
        )
        .returning(),
    );

    const claimed = result[0];
    if (!claimed) return null;
    if (claimed.status === JOB_STATUS.FAILED) return claimed;

    this.logger.debug("Job claimed", {
      jobId: claimed.id,
      attemptId: claimed.attemptId,
      workerSlotId,
      workerSessionId,
    });
    return claimed;
  }

  /**
   * No live session of the claimer's stable slot started after it, ties
   * broken by slot. Two processes of one stable worker overlap during a
   * redeploy of the same version: the newest takes new work while the older
   * one only finishes what it holds, so one process claims at a time.
   */
  private noNewerLiveInstance(
    workerSlotId: string,
    workerSessionId: string,
    now: number,
  ): SQL {
    const claimer = alias(jobWorkerSessions, "claimer");
    const peer = alias(jobWorkerSessions, "peer");
    const newerInstance = this.db
      .select({ slotId: peer.slotId })
      .from(peer)
      .innerJoin(
        claimer,
        and(
          eq(claimer.slotId, workerSlotId),
          eq(claimer.sessionId, workerSessionId),
        ),
      )
      .where(
        and(
          eq(peer.stableSlotId, claimer.stableSlotId),
          gt(peer.expiresAt, now),
          or(
            gt(peer.startedAt, claimer.startedAt),
            and(
              eq(peer.startedAt, claimer.startedAt),
              gt(peer.slotId, claimer.slotId),
            ),
          ),
        ),
      );
    return notExists(newerInstance);
  }

  /**
   * The claim conditions for a worker of `version`: a job is admissible when
   * an older or equal brain queued it, or it predates versions; the worker
   * claims nothing while a live session of a newer brain exists. Both hold
   * inside the claim statement, so a newer job or worker appearing
   * concurrently is never missed. Reclaiming an expired attempt is a claim
   * too, so recovery obeys the same gate.
   */
  private brainVersionGate(
    version: BrainVersion,
    now: number,
  ): { admissible: SQL | undefined; noNewerWorker: SQL } {
    const sortKey = brainVersionSortKey(version);
    const newerLiveSession = this.db
      .select({ slotId: jobWorkerSessions.slotId })
      .from(jobWorkerSessions)
      .where(
        and(
          gt(jobWorkerSessions.expiresAt, now),
          gt(jobWorkerSessions.brainVersionSortKey, sortKey),
        ),
      );
    return {
      admissible: or(
        isNull(jobQueue.brainVersionSortKey),
        lte(jobQueue.brainVersionSortKey, sortKey),
      ),
      noNewerWorker: notExists(newerLiveSession),
    };
  }

  /** Allocate a globally increasing cursor value within the serialized write. */
  private nextRuntimeUpdatedAt(now: number): SQL<number> {
    return sql<number>`max(${now}, coalesce((select max(${jobQueue.runtimeUpdatedAt}) from ${jobQueue}), 0) + 1)`;
  }

  private attemptWriteGuard(
    jobId: string,
    attemptId?: string,
  ): SQL | undefined {
    return attemptId
      ? and(
          eq(jobQueue.id, jobId),
          eq(jobQueue.status, JOB_STATUS.PROCESSING),
          eq(jobQueue.attemptId, attemptId),
        )
      : and(
          eq(jobQueue.id, jobId),
          isNull(jobQueue.attemptId),
          or(
            eq(jobQueue.status, JOB_STATUS.PENDING),
            eq(jobQueue.status, JOB_STATUS.PROCESSING),
          ),
        );
  }
}

import {
  and,
  asc,
  desc,
  eq,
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
import { jobQueue, jobWorkerSessions } from "./schema/job-queue";
import type { InsertJobQueue, JobQueue } from "./schema/job-queue";
import { ReportedError } from "@brains/utils/error";
import { SdkError, toSdkError } from "@brains/contracts";
import { z } from "@brains/utils/zod";
import type { Logger } from "@brains/utils/logger";
import { jobRefusalIn } from "./job-refusal";
import { JOB_STATUS } from "./schemas";
import type { LibSQLDatabase } from "drizzle-orm/libsql";
import {
  DEFAULT_WORKER_SESSION_TIMEOUT_MS,
  type JobInfo,
  type JobQueueDiagnostics,
  type JobQueueStats,
  type JobRuntimeUpdate,
  type JobRuntimeUpdateCursor,
} from "./types";
import type { ProgressNotification } from "@brains/utils/progress";
import { brainVersionSortKey, type BrainVersion } from "./brain-version";
import {
  JobQueueWrites,
  type AtomicEnqueueRequest,
  type EnqueueDecision,
  type JobQueueWriteTransactionClient,
} from "./job-queue-writes";
import { ACTIVE_JOB_STATES, jobMachine } from "./job-machine";
import { JobAttemptClaimer, type JobAttemptClaim } from "./job-attempt-claim";
import {
  attemptWriteGuard,
  nextRuntimeUpdatedAt,
} from "./job-queue-write-fragments";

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

// One delete statement removes at most this many expired jobs, so the first
// sweep of a long-lived database never holds the write lock for its backlog.
const CLEANUP_CHUNK_SIZE = 500;

// Match the service's existing default; negative SQLite LIMITs are unbounded.
const runtimeUpdatePageLimitSchema: z.ZodNumber = z
  .number()
  .int()
  .min(0)
  .max(1_000);

/**
 * Database-backed job queue operations.
 * Keeps persistence details out of JobQueueService orchestration logic.
 */
export class JobQueueRepository {
  private db: LibSQLDatabase<Record<string, unknown>>;
  private logger: Logger;
  private cleanupChunkSize: number;
  private readonly writes: JobQueueWrites;
  private readonly claimer: JobAttemptClaimer;

  constructor(
    db: LibSQLDatabase<Record<string, unknown>>,
    transactionClient: JobQueueWriteTransactionClient,
    databaseUrl: string,
    logger: Logger,
    options?: { writeRetryBudgetMs?: number; cleanupChunkSize?: number },
  ) {
    this.db = db;
    this.logger = logger.child("JobQueueRepository");
    this.writes = new JobQueueWrites(
      transactionClient,
      databaseUrl,
      this.logger,
      options?.writeRetryBudgetMs,
    );
    this.cleanupChunkSize = options?.cleanupChunkSize ?? CLEANUP_CHUNK_SIZE;
    this.claimer = new JobAttemptClaimer(
      db,
      (name, operation) => this.write(name, operation),
      this.logger,
    );
  }

  public async insert(jobData: InsertJobQueue): Promise<void> {
    await this.write("insert", async () =>
      this.db.insert(jobQueue).values(jobData),
    );
  }

  /** Enqueue in one write transaction, deduplicated; see JobQueueWrites. */
  public enqueueAtomic(
    request: AtomicEnqueueRequest,
  ): Promise<EnqueueDecision> {
    return this.writes.enqueueAtomic(request);
  }

  /** Retry only the rejected database statement, never a handler or its callbacks. */
  public write<T>(name: string, operation: () => Promise<T>): Promise<T> {
    return this.writes.write(name, operation);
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
          status: jobMachine.steps.complete.to,
          result,
          lastError: null,
          lastErrorPublic: null,
          completedAt: now,
          runtimeUpdatedAt: nextRuntimeUpdatedAt(now),
        })
        .where(
          attemptWriteGuard(jobId, attemptId, jobMachine.steps.complete.from),
        )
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

  /**
   * Never schedule a second execution for a result we could not store. Like
   * completion, this keeps the attempt token so a lost acknowledgement can
   * be distinguished from a different attempt's outcome.
   */
  public async flagForReconciliation(
    jobId: string,
    attemptId: string,
    error: Error,
  ): Promise<boolean> {
    if (!attemptId) return false;
    const step = jobMachine.steps.reconcile;
    const now = Date.now();
    const updated = await this.write("flag for reconciliation", async () =>
      this.db
        .update(jobQueue)
        .set({
          status: step.to,
          lastError: error.message,
          // Status readers parse just the SDK code and message. Diagnostics
          // use the explicit flag, never the human-readable failure text.
          lastErrorPublic: {
            ...toSdkError(error).toJSON(),
            reconciliationRequired: true,
          },
          completedAt: now,
          runtimeUpdatedAt: nextRuntimeUpdatedAt(now),
        })
        .where(attemptWriteGuard(jobId, attemptId, step.from))
        .returning({ id: jobQueue.id }),
    );
    return updated.length === 1;
  }

  /** Page only operator-safe fields, without loading job inputs or results. */
  public async *listForReconciliation(): AsyncGenerator<
    Pick<JobInfo, "id" | "type" | "completedAt">
  > {
    let after: string | undefined;
    const pageSize = 100;
    do {
      const rows = await this.db
        .select({
          id: jobQueue.id,
          type: jobQueue.type,
          completedAt: jobQueue.completedAt,
        })
        .from(jobQueue)
        .where(
          and(
            eq(jobQueue.status, JOB_STATUS.FAILED),
            sql`CASE WHEN json_valid(${jobQueue.lastErrorPublic}) THEN json_type(${jobQueue.lastErrorPublic}, '$.reconciliationRequired') = 'true' ELSE 0 END`,
            after === undefined ? undefined : gt(jobQueue.id, after),
          ),
        )
        .orderBy(asc(jobQueue.id))
        .limit(pageSize);
      yield* rows;
      after = rows.length === pageSize ? rows.at(-1)?.id : undefined;
    } while (after !== undefined);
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
        .where(attemptWriteGuard(jobId, attemptId))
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
          runtimeUpdatedAt: nextRuntimeUpdatedAt(now),
          progress,
        })
        .where(attemptWriteGuard(jobId, attemptId))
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
        .where(attemptWriteGuard(jobId, attemptId))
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
          status: jobMachine.steps.release.to,
          scheduledFor: now,
          startedAt: null,
          attemptId: null,
          workerSlotId: null,
          workerSessionId: null,
          leaseExpiresAt: null,
          attemptHeartbeatAt: null,
        })
        .where(
          attemptWriteGuard(jobId, attemptId, jobMachine.steps.release.from),
        )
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
      .where(attemptWriteGuard(jobId, attemptId))
      .limit(1);
    const job = current[0];
    if (!job) return false;

    // What was refused stays refused, however often it is tried.
    const refused = jobRefusalIn(error) !== undefined;
    const canRetry = !refused && job.retryCount < job.maxRetries;
    const step = jobMachine.steps[canRetry ? "retry" : "fail"];
    const nextRetryCount = canRetry ? job.retryCount + 1 : job.retryCount;
    const backoffMs = Math.min(1000 * 2 ** job.retryCount, 60_000);
    const scheduledFor = canRetry ? now + backoffMs : job.scheduledFor;
    const updated = await this.write("fail", async () =>
      this.db
        .update(jobQueue)
        .set({
          status: step.to,
          retryCount: nextRetryCount,
          lastError: error.message,
          // The public form is what a caller may be told; the message stays
          // diagnostic.
          lastErrorPublic: toSdkError(error).toJSON(),
          scheduledFor,
          completedAt: canRetry ? null : now,
          runtimeUpdatedAt: canRetry
            ? job.runtimeUpdatedAt
            : nextRuntimeUpdatedAt(now),
          startedAt: canRetry ? null : job.startedAt,
          attemptId: null,
          workerSlotId: null,
          workerSessionId: null,
          leaseExpiresAt: null,
          attemptHeartbeatAt: null,
        })
        .where(
          and(
            attemptWriteGuard(jobId, attemptId, step.from),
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
    } else if (refused) {
      this.logger.info("Job wrote nothing", {
        jobId,
        type: job.type,
        reason: error.message,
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
          status: jobMachine.steps.fail.to,
          lastError: reason,
          lastErrorPublic: new SdkError("no_handler").toJSON(),
          completedAt: request.now,
          runtimeUpdatedAt: nextRuntimeUpdatedAt(request.now),
        })
        .where(
          and(
            eq(jobQueue.id, request.jobId),
            eq(jobQueue.type, request.expectedType),
            inArray(jobQueue.status, [...jobMachine.steps.fail.from]),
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

  /** Inspect payloads without loading the queue or exposing job details. */
  public async activeJobMentions(id: string): Promise<boolean> {
    const [match] = await this.db
      .select({ id: jobQueue.id })
      .from(jobQueue)
      .where(
        and(
          this.activeStatus(),
          or(
            sql`instr(${jobQueue.data}, ${id}) > 0`,
            sql`instr(${jobQueue.data}, ${encodeURIComponent(id)}) > 0`,
          ),
        ),
      )
      .limit(1);
    return match !== undefined;
  }

  private activeStatus(): SQL {
    return inArray(jobQueue.status, [...ACTIVE_JOB_STATES]);
  }

  public async getActiveJobs(types?: string[]): Promise<JobInfo[]> {
    const activeStatusFilter = this.activeStatus();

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

  /** Claim the next job a worker may run; see JobAttemptClaimer. */
  public claimNextReady(claim: JobAttemptClaim): Promise<JobQueue | null> {
    return this.claimer.claimNextReady(claim);
  }
}

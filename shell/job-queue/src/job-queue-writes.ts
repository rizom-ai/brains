import type { Row, Transaction } from "@libsql/client";
import type { Logger } from "@brains/utils/logger";
import { getErrorMessage } from "@brains/utils/error";
import { KeyedSerialQueue } from "@brains/utils/serial-queue";
import { appendBatchSlot, type BatchSlot } from "./batch-store";
import { brainVersionSortKey, type BrainVersion } from "./brain-version";
import {
  JobDeduplicator,
  type DeduplicationCandidate,
} from "./job-deduplicator";
import { publicFailure } from "./job-queue-write-fragments";
import { jobMachine } from "./job-machine";
import type { DeduplicationStrategy } from "./schema/types";
import { JOB_STATUS } from "./schemas";
import type { JobInfo } from "./types";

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

// Local libSQL begins a write transaction synchronously and can block the event
// loop on busy_timeout when two clients in one process share a file. This turn
// queue prevents that self-deadlock; the explicit database write transaction is
// still the correctness boundary across processes.
const writeTransactions = new KeyedSerialQueue();

/**
 * How the job queue writes under contention: one statement retried on a
 * lock conflict, or an atomic enqueue run as its own write transaction and
 * retried whole. Neither waits longer than the write retry budget.
 */
export class JobQueueWrites {
  private readonly transactionClient: JobQueueWriteTransactionClient;
  private readonly databaseUrl: string;
  private readonly logger: Logger;
  private deduplicator = new JobDeduplicator();
  private readonly writeRetryBudgetMs: number;

  constructor(
    transactionClient: JobQueueWriteTransactionClient,
    databaseUrl: string,
    logger: Logger,
    writeRetryBudgetMs: number = WRITE_RETRY_BUDGET_MS,
  ) {
    this.transactionClient = transactionClient;
    this.databaseUrl = databaseUrl;
    this.logger = logger;
    this.writeRetryBudgetMs = writeRetryBudgetMs;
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

    if (effectiveStrategy === "once") {
      const queued = await this.findQueuedOnce(
        transaction,
        jobData.type,
        deduplicationKey,
      );
      if (queued) return { kind: "skipped", jobId: queued };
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
            WHERE \`id\` = ? AND \`status\` IN (${jobMachine.steps.replace.from.map(() => "?").join(", ")})`,
      args: [
        jobMachine.steps.replace.to,
        "Replaced by newer job",
        publicFailure("cancelled"),
        now,
        now,
        duplicate.id,
        ...jobMachine.steps.replace.from,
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
   * The key's job, whatever became of it: waiting, running, done or failed.
   * A job leaves the queue only when its retention ends.
   */
  private async findQueuedOnce(
    transaction: Transaction,
    type: string,
    deduplicationKey: string | undefined,
  ): Promise<string | undefined> {
    if (!deduplicationKey)
      throw new Error("A job queued once needs a deduplication key");
    const result = await transaction.execute({
      sql: `SELECT \`id\` FROM \`job_queue\`
            WHERE \`type\` = ?
              AND json_extract(\`metadata\`, '$.deduplicationKey') = ?
            ORDER BY \`createdAt\` DESC, \`id\` DESC
            LIMIT 1`,
      args: [type, deduplicationKey],
    });
    const id = result.rows[0]?.["id"];
    return typeof id === "string" ? id : undefined;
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
}

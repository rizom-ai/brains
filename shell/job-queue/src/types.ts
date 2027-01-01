import { JobContextSchema } from "./schema/types";
import type {
  BatchEndCursor,
  BatchSlot,
  BatchStore,
  InterruptedBatch,
} from "./batch-store";
import type {
  JobOptions,
  JobContext,
  ProjectionJobContext,
} from "./schema/types";
import type { BatchOperation, BatchJobStatus, Batch } from "./batch-schemas";
import type { DbConfig } from "@brains/contracts";
import type {
  ProgressNotification,
  ProgressReporter,
} from "@brains/utils/progress";
import { z } from "@brains/utils/zod";

// Re-export types that are used internally
export type { JobOptions, JobContext, ProjectionJobContext, BatchOperation };

/**
 * Request for enqueueing a job in the core job queue service.
 */
export interface JobQueueEnqueueRequest {
  /** Internal: record this operation in the same transaction as enqueue. */
  readonly batchSlot?: BatchSlot;
  /** Job type to enqueue */
  type: string;
  /** Job payload passed to the registered handler */
  data: unknown;
  /** Optional queue behavior, routing metadata, and retry settings */
  options?: JobOptions;
}

/** The types one set of a worker's slots claims. */
export interface JobLane {
  readonly types: readonly string[];
}

/** A type that runs in slots of its own. */
export interface SlottedType {
  readonly type: string;
  readonly slots: number;
}

/** Ownership attached atomically when a worker dequeues a job. */
export interface JobClaimOptions {
  workerSlotId: string;
  workerSessionId: string;
  leaseDurationMs: number;
  /**
   * The jobs the claiming worker is running right now. It is never handed one
   * of them again: a process that stalled past a lease (suspend, VM pause)
   * still holds the handler, and renews the lease instead.
   */
  executingJobIds?: readonly string[] | undefined;
  /**
   * Called for an expired attempt the claim fails terminally instead of
   * reclaiming, because its retries are spent. Its handler never ran to the
   * end, so this is the only place its terminal failure surfaces.
   */
  onTerminalReclaim?: ((job: JobInfo) => Promise<void>) | undefined;
}

type JobInfoSchema = z.ZodObject<{
  id: z.ZodString;
  type: z.ZodString;
  data: z.ZodString;
  status: z.ZodEnum<{
    pending: "pending";
    processing: "processing";
    completed: "completed";
    failed: "failed";
  }>;
  source: z.ZodNullable<z.ZodString>;
  priority: z.ZodNumber;
  retryCount: z.ZodNumber;
  maxRetries: z.ZodNumber;
  lastError: z.ZodNullable<z.ZodString>;
  lastErrorPublic: z.ZodUnknown;
  createdAt: z.ZodNumber;
  scheduledFor: z.ZodNumber;
  startedAt: z.ZodNullable<z.ZodNumber>;
  completedAt: z.ZodNullable<z.ZodNumber>;
  attemptId: z.ZodNullable<z.ZodString>;
  workerSlotId: z.ZodNullable<z.ZodString>;
  workerSessionId: z.ZodNullable<z.ZodString>;
  leaseExpiresAt: z.ZodNullable<z.ZodNumber>;
  attemptHeartbeatAt: z.ZodNullable<z.ZodNumber>;
  runtimeUpdatedAt: z.ZodNullable<z.ZodNumber>;
  metadata: typeof JobContextSchema;
  progress: z.ZodNullable<
    z.ZodCustom<ProgressNotification, ProgressNotification>
  >;
  result: z.ZodOptional<z.ZodNullable<z.ZodUnknown>>;
}>;

/**
 * Simplified job info schema for external packages
 * Avoids exposing the complex Drizzle-inferred JobQueue type
 */
export const JobInfoSchema: JobInfoSchema = z.object({
  id: z.string(),
  type: z.string(),
  data: z.string(),
  status: z.enum(["pending", "processing", "completed", "failed"]),
  source: z.string().nullable(),
  priority: z.number(),
  retryCount: z.number(),
  maxRetries: z.number(),
  lastError: z.string().nullable(),
  /**
   * The failure's public form as stored (SdkError data, `{ code, message }`),
   * or null. Validate it with `sdkErrorSchema` before telling a caller;
   * lastError stays diagnostic.
   */
  lastErrorPublic: z.unknown(),
  createdAt: z.number(),
  scheduledFor: z.number(),
  startedAt: z.number().nullable(),
  completedAt: z.number().nullable(),
  attemptId: z.string().nullable(),
  workerSlotId: z.string().nullable(),
  workerSessionId: z.string().nullable(),
  leaseExpiresAt: z.number().nullable(),
  attemptHeartbeatAt: z.number().nullable(),
  runtimeUpdatedAt: z.number().nullable(),
  metadata: JobContextSchema,
  progress: z
    .custom<ProgressNotification>(
      (value) =>
        typeof value === "object" &&
        value !== null &&
        "progress" in value &&
        typeof value.progress === "number",
    )
    .nullable(),
  result: z.unknown().nullable().optional(), // Job result (type varies by job type)
});

export type JobInfo = z.output<typeof JobInfoSchema>;

export type JobHandlerRegistrationMode =
  "combined" | "validation-only" | "execution-only";

export interface JobValidator<TInput = unknown> {
  /** Validate and parse job data before durable enqueue. */
  validateAndParse(data: unknown): TInput | null;
}

/** Immutable declaration derived from a registered durable handler. */
export interface JobExecutionRegistration {
  readonly type: string;
  readonly pluginId: string | undefined;
}

/**
 * Job handler interface for processing specific job types
 *
 * @template TJobType - The job type string (can be any string for plugin extensibility)
 * @template TInput - The input data type for the job
 * @template TOutput - The output data type for the job
 */
export interface JobHandler<
  _TJobType extends string = string,
  TInput = unknown,
  TOutput = unknown,
> extends JobValidator<TInput> {
  /** Per-type execution deadline; falls back to the worker default. */
  readonly executionTimeoutMs?: number | undefined;

  /**
   * At most one job of this type runs at a time, across every worker: a
   * second is not claimed while another holds a live lease.
   */
  readonly exclusive?: boolean | undefined;

  /**
   * This type runs in slots of its own, at most this many at once in each
   * worker, beside the shared slots: long waits on another service never
   * hold up the brain's own work, and its work never holds them up.
   */
  readonly slots?: number | undefined;

  /**
   * Failed jobs of this type are read later as lasting state (which work
   * failed for good), so the retention sweep never deletes them.
   */
  readonly retainFailures?: boolean | undefined;

  /**
   * Process a job of this type
   * @param data - The job input data
   * @param jobId - Unique identifier for this job
   * @param progressReporter - Progress reporter for granular updates
   */
  process(
    data: TInput,
    jobId: string,
    progressReporter: ProgressReporter,
    signal: AbortSignal,
  ): Promise<TOutput>;

  /**
   * Handle job failure (optional)
   */
  /** Runs after successful terminal state is durably persisted. */
  onTerminalSuccess?(
    data: TInput,
    jobId: string,
    progressReporter: ProgressReporter,
    signal: AbortSignal,
  ): Promise<void>;

  onError?(
    error: Error,
    data: TInput,
    jobId: string,
    progressReporter: ProgressReporter,
    signal: AbortSignal,
  ): Promise<void>;

  /** Runs once after the queue exhausts retries and persists terminal failure. */
  onTerminalError?(
    error: Error,
    data: TInput,
    jobId: string,
    progressReporter: ProgressReporter,
    signal: AbortSignal,
  ): Promise<void>;
}

export interface JobQueueStats {
  pending: number;
  processing: number;
  failed: number;
  completed: number;
  total: number;
}

export interface JobRuntimeUpdateCursor {
  readonly updatedAt: number;
  readonly jobId: string;
}

export interface JobRuntimeUpdate {
  readonly job: JobInfo;
  readonly cursor: JobRuntimeUpdateCursor;
}

export interface JobWorkerSessionDiagnostics {
  total: number;
  active: number;
  stale: number;
  latestHeartbeatAgeMs: number | null;
}

export interface JobQueueDiagnostics {
  totals: Omit<JobQueueStats, "total">;
  byType: Array<{
    type: string;
    status: JobInfo["status"];
    count: number;
  }>;
  oldestPendingAgeMs: number | null;
  duePending: number;
  /**
   * Pending jobs, counted in `totals.pending`, that the reporting brain never
   * claims: a newer brain version queued them, or no plugin of this brain
   * declares their type. They wait for a brain that can run them.
   */
  unclaimablePending: number;
  oldestDuePendingAgeMs: number | null;
  latestClaimAgeMs: number | null;
  oldestProcessingAgeMs: number | null;
  staleLeaseCount: number;
  workerSessions: JobWorkerSessionDiagnostics;
}

export interface JobQueueIdleOptions {
  /** How long the queue must stay empty before it counts as settled. */
  quietMs?: number;
  /** Give up after this long and report what is still outstanding. */
  timeoutMs?: number;
  pollIntervalMs?: number;
  signal?: AbortSignal;
}

/**
 * Job queue service interface
 */
export interface IJobQueueService {
  /** Present on database-backed queues; not part of the plugin namespace. */
  readonly batchStore?: BatchStore;
  /** Settle database readiness work before runtime services start. */
  initialize?(): Promise<void>;

  /**
   * Register a job handler for a specific type
   */
  registerHandler(type: string, handler: JobHandler, pluginId?: string): void;

  /**
   * Unregister a job handler for a specific type
   */
  unregisterHandler(type: string): void;

  /**
   * Unregister all handlers for a specific plugin
   */
  unregisterPluginHandlers(pluginId: string): void;

  /**
   * Get a handler for a specific job type
   */
  getHandler(type: string): JobHandler | undefined;

  /**
   * Get the validator for a declared job type. Present in every registration
   * mode, including validation-only processes that hold no executable handler.
   */
  getValidator(type: string): JobValidator | undefined;

  /** Freeze handler declarations before runtime services can admit work. */
  finalizeHandlerRegistrations(): readonly JobExecutionRegistration[];

  /**
   * Read the immutable handler declarations derived during boot; undefined
   * while plugins are still registering.
   */
  getExecutionRegistrations(): readonly JobExecutionRegistration[] | undefined;

  /**
   * Enqueue a job for processing
   */
  enqueue(request: JobQueueEnqueueRequest): Promise<string>;

  /**
   * Dequeue and attach explicit attempt ownership. Without a lane, the
   * shared slots' work: every type without slots of its own. With one, only
   * the lane's types.
   */
  dequeue(claim?: JobClaimOptions, lane?: JobLane): Promise<JobInfo | null>;

  /** The registered types that run in slots of their own, and how many. */
  getSlottedTypes(): SlottedType[];

  /** Register a worker session in its own slot within a stable worker slot. */
  startWorkerSession(
    workerSlotId: string,
    workerSessionId: string,
    workerSessionTimeoutMs?: number,
  ): Promise<void>;

  /** Persist worker liveness only while the session still owns its slot. */
  heartbeatWorkerSession(
    workerSlotId: string,
    workerSessionId: string,
    workerSessionTimeoutMs?: number,
  ): Promise<boolean>;

  /** Remove a normally stopped worker session. */
  endWorkerSession(
    workerSlotId: string,
    workerSessionId: string,
  ): Promise<boolean>;

  /** Renew a processing attempt's fenced lease. */
  renewAttemptLease(
    jobId: string,
    attemptId: string,
    leaseDurationMs: number,
  ): Promise<boolean>;

  /** Fence and persist a progress snapshot without extending the lease. */
  recordAttemptProgress(
    jobId: string,
    attemptId: string,
    progress: ProgressNotification,
  ): Promise<boolean>;

  /** Mark job as completed, fenced when an attempt token is supplied. */
  complete(
    jobId: string,
    result: unknown,
    attemptId?: string,
  ): Promise<boolean>;

  /** Mark job as failed, fenced when an attempt token is supplied. */
  fail(jobId: string, error: Error, attemptId?: string): Promise<boolean>;

  /** Terminally flag a successful handler whose result could not be recorded. */
  flagForReconciliation(
    jobId: string,
    attemptId: string,
    error: Error,
  ): Promise<boolean>;

  /**
   * Hand a current attempt's job back to the queue without spending a retry:
   * the worker stopped it, not the job itself.
   */
  release(jobId: string, attemptId: string): Promise<boolean>;

  /** Update job data, fenced when an attempt token is supplied. */
  update(jobId: string, data: unknown, attemptId?: string): Promise<boolean>;

  /**
   * Get job status by job ID
   */
  getStatus(jobId: string): Promise<JobInfo | null>;

  /** Read all durable jobs belonging to one root operation. */
  getJobsByRootJobId(rootJobId: string): Promise<JobInfo[]>;

  /**
   * Get job status by entity ID (for embedding jobs)
   */
  getStatusByEntityId(entityId: string): Promise<JobInfo | null>;

  /**
   * Get queue statistics
   */
  getStats(): Promise<JobQueueStats>;

  /** Get bounded operational diagnostics without loading queue rows. */
  getDiagnostics(now?: number): Promise<JobQueueDiagnostics>;

  /** Settle once nothing is in flight and nothing new has arrived. */
  waitForIdle(options?: JobQueueIdleOptions): Promise<void>;

  /**
   * Read one durable update page after the cursor for web-owned publication.
   * Limit must be an integer from 0 to 1,000 (default 1,000); zero returns no rows.
   */
  getRuntimeUpdates(
    cursor: JobRuntimeUpdateCursor,
    limit?: number,
  ): Promise<JobRuntimeUpdate[]>;

  /**
   * Delete completed jobs that finished more than `olderThanMs` ago and
   * failed jobs that finished more than `failedOlderThanMs` ago (the same,
   * when omitted). Failed jobs of a type whose handler sets `retainFailures`
   * are kept.
   */
  cleanup(olderThanMs: number, failedOlderThanMs?: number): Promise<number>;

  /**
   * Get active jobs (pending or processing)
   */
  getActiveJobs(types?: string[]): Promise<JobInfo[]>;

  /** Exclude queue writes until release; null if in use or not protected. */
  reserveUnusedArtifact?(id: string): Promise<(() => void) | null>;

  /**
   * Get recent jobs of any status, newest first
   */
  getRecentJobs(types?: string[], limit?: number): Promise<JobInfo[]>;

  /**
   * Get failed jobs
   */
  getFailedJobs(types?: string[]): Promise<JobInfo[]>;

  /**
   * Get registered job types
   */
  getRegisteredTypes(): string[];

  /** Database-backed queues signal when close starts, before closing the client. */
  readonly closeSignal?: AbortSignal;

  /**
   * Close the underlying database connection.
   */
  close(): void;
}

/**
 * Job enqueue function
 */
export type EnqueueJob = (request: JobQueueEnqueueRequest) => Promise<string>;

/**
 * Database configuration for job queue
 */
export type { DbConfig as JobQueueDbConfig } from "@brains/contracts";

/**
 * Configuration for the JobQueueService.
 */
export type JobQueueServiceConfig = DbConfig & {
  /**
   * Legacy fallback lease/session duration for direct dequeue() callers.
   * Worker-owned claims pass explicit lease and liveness settings.
   */
  claimTimeoutMs?: number;
  /**
   * The running brain's semver version. Every job this service queues records
   * it, and its workers claim no job a newer brain queued and nothing while a
   * newer brain's worker is live. Omitted, nothing is version-gated.
   */
  brainVersion?: string | undefined;
};

export const DEFAULT_WORKER_SESSION_TIMEOUT_MS = 15_000;

/**
 * How long a stopping worker waits for its running jobs before it interrupts
 * them. With the web role's drain it stays under the supervisor's 15 s grace.
 */
export const DEFAULT_WORKER_SHUTDOWN_DRAIN_MS = 8_000;

/**
 * Configuration for the JobQueueWorker
 */
export interface JobQueueWorkerConfig {
  /** Number of concurrent jobs to process */
  concurrency?: number;
  /** Polling interval in milliseconds */
  pollInterval?: number;
  /** Maximum number of jobs to process before stopping (0 for unlimited) */
  maxJobs?: number;
  /** Whether to start the worker automatically */
  autoStart?: boolean;
  /** The stable worker this process's sessions run as. */
  workerSlotId?: string;
  /** Default deadline when a handler has no per-type override. */
  defaultExecutionTimeoutMs?: number;
  /** Time allowed for a handler to settle after cancellation. */
  cancellationGraceMs?: number;
  /** Deadline for an optional handler failure callback. */
  errorCallbackTimeoutMs?: number;
  /** Duration granted by each attempt lease renewal. */
  leaseDurationMs?: number;
  /** Attempt lease renewal cadence. */
  attemptHeartbeatIntervalMs?: number;
  /** Worker-session heartbeat cadence. */
  workerHeartbeatIntervalMs?: number;
  /** Liveness timeout used to reclaim another worker's attempts. */
  workerSessionTimeoutMs?: number;
  /**
   * How long stop() waits for running jobs before it interrupts them; see
   * {@link DEFAULT_WORKER_SHUTDOWN_DRAIN_MS}.
   */
  shutdownDrainMs?: number;
  /** Called once when this process can no longer safely execute queue work. */
  onUnhealthy?: (reason: string) => void;
}

/**
 * Statistics for the JobQueueWorker
 */
export interface JobQueueWorkerStats {
  /** Number of jobs processed successfully */
  processedJobs: number;
  /** Number of jobs that failed */
  failedJobs: number;
  /** Number of jobs currently being processed */
  activeJobs: number;
  /** Worker uptime in milliseconds */
  uptime: number;
  /** Whether the worker is currently running */
  isRunning: boolean;
  /** Whether this process can safely claim additional work. */
  isHealthy: boolean;
  /** Why the worker stopped accepting work. */
  unhealthyReason?: string;
  /** Last error encountered */
  lastError?: string;
}

/**
 * Interface for job queue worker
 */
export interface IJobQueueWorker {
  /** Start the worker */
  start(): Promise<void>;
  /** Stop the worker */
  stop(): Promise<void>;
  /** Get worker statistics */
  getStats(): JobQueueWorkerStats;
  /** Check if worker is running */
  isWorkerRunning(): boolean;
}

/**
 * Interface for batch job manager
 */
export interface IBatchJobManager {
  /** Start periodic cleanup and reopen batch admission after a stop. */
  start(intervalMs?: number): void | Promise<void>;

  /** Close admission immediately and drain enqueues, registrations and cleanup. */
  stop(): void | Promise<void>;

  /** Register a batch for tracking */
  registerBatch(
    batchId: string,
    jobIds: string[],
    operations: BatchOperation[],
    source: string,
    metadata: JobContext,
  ): Promise<void>;

  /** Enqueue a batch of operations */
  enqueueBatch(
    operations: BatchOperation[],
    options: JobOptions,
    batchId: string,
    source: string,
  ): Promise<string>;

  /** Get status of a specific batch */
  getBatchStatus(batchId: string): Promise<BatchJobStatus | null>;

  /** Queue-internal publication, coalesced by explicit membership. */
  getBatchProgress(jobIds: string[]): Promise<BatchJobStatus[]>;

  /** Queue-internal publication of batches no job settled last. */
  getInterruptedBatches(cursor: BatchEndCursor): Promise<InterruptedBatch[]>;

  /** Get all active batches */
  getActiveBatches(): Promise<Batch[]>;
}

/**
 * Unified jobs namespace interface
 * Combines job queue and batch operations for shell/context usage
 */
export interface IJobsNamespace {
  // === Job Monitoring ===

  /** Get active jobs, optionally filtered by type */
  getActiveJobs(types?: string[]): Promise<JobInfo[]>;

  /** Get recent jobs of any status, newest first, optionally filtered by type */
  getRecentJobs(types?: string[], limit?: number): Promise<JobInfo[]>;

  /** Get status of a specific job */
  getStatus(jobId: string): Promise<JobInfo | null>;

  // === Batch Operations ===

  /** Enqueue multiple operations as a batch */
  enqueueBatch(
    operations: BatchOperation[],
    options: JobOptions,
    batchId: string,
    pluginId: string,
  ): Promise<string>;

  /** Get all active batches */
  getActiveBatches(): Promise<Batch[]>;

  /** Get status of a specific batch */
  getBatchStatus(batchId: string): Promise<BatchJobStatus | null>;
}

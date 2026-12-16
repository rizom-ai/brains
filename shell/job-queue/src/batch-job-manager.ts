import type { IJobQueueService, JobContext, JobOptions } from "./types";
import type { BatchOperation, BatchJobStatus, Batch } from "./batch-schemas";
import { ADMISSION_LEASE_MS, type BatchStore } from "./batch-store";
import { deferred } from "@brains/utils/deferred";
import type { Logger } from "@brains/utils/logger";
import {
  Effect,
  Exit,
  Fiber,
  FiberSet,
  Schedule,
  Scope,
  withOptionalClock,
} from "@brains/utils/effect";
import type { Clock } from "@brains/utils/effect";

const TERMINAL_BATCH_RETENTION_MS = 24 * 60 * 60 * 1000;
// A finished job's row is read after the fact only to reconcile a pointer
// another store kept to it (an active sync run, a site build, a projection
// batch) and to answer a status lookup by id. A week outlasts any outage
// those reconcile across, and matches the activity feed's window.
const COMPLETED_JOB_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;
// A failed job keeps its error for diagnosis and feeds the failed-job count.
const FAILED_JOB_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
const CLEANUP_INTERVAL_MS = 60 * 60 * 1000;

interface BatchJobManagerOptions {
  /** Internal clock boundary used for deterministic scheduling tests. */
  clock?: Clock.Clock;
}

interface CleanupSupervisor {
  scope: Scope.Closeable;
  fibers: FiberSet.FiberSet<void, never>;
}

type BatchManagerTransitionKind = "start" | "stop";

interface BatchManagerTransition {
  kind: BatchManagerTransitionKind;
  intervalMs: number;
  promise: Promise<void>;
  resolve: () => void;
  reject: (error: unknown) => void;
}

/**
 * Batch job manager for tracking groups of related jobs
 *
 * This manager tracks multiple related jobs as a logical batch without
 * creating a special "batch-operation" job type. Instead, it monitors
 * the individual jobs and provides aggregated status.
 */
export class BatchJobManager {
  private jobQueue: IJobQueueService;
  private logger: Logger;
  private get store(): BatchStore {
    if (!this.jobQueue.batchStore)
      throw new Error("Batch tracking requires a database-backed queue");
    return this.jobQueue.batchStore;
  }

  // Sweep terminal batches and jobs even when no new batches are arriving.
  private cleanupFiber: Fiber.Fiber<void, never> | null = null;
  private cleanupSupervisor: CleanupSupervisor | null = null;
  private readonly inFlightCleanups = new Set<Promise<number>>();
  private readonly admissions = new Set<Promise<void>>();
  private activeTransition: BatchManagerTransition | null = null;
  private readonly transitionQueue: BatchManagerTransition[] = [];
  private acceptingWork = true;
  private readonly clock: Clock.Clock | undefined;

  public static createFresh(
    jobQueue: IJobQueueService,
    logger: Logger,
    options?: BatchJobManagerOptions,
  ): BatchJobManager {
    return new BatchJobManager(jobQueue, logger, options);
  }

  private constructor(
    jobQueue: IJobQueueService,
    logger: Logger,
    options?: BatchJobManagerOptions,
  ) {
    this.jobQueue = jobQueue;
    this.logger = logger;
    this.clock = options?.clock;
  }

  /** Start the periodic cleanup fiber. Idempotent across repeated calls. */
  public start(intervalMs: number = CLEANUP_INTERVAL_MS): Promise<void> {
    return this.requestTransition("start", intervalMs);
  }

  public stop(): Promise<void> {
    // Close admission synchronously, even when a start is still settling.
    this.acceptingWork = false;
    return this.requestTransition("stop", CLEANUP_INTERVAL_MS);
  }

  private async startCleanup(intervalMs: number): Promise<void> {
    // A restart cannot reopen admission over a later stop request.
    this.acceptingWork = !this.transitionQueue.some(
      ({ kind }) => kind === "stop",
    );
    if (this.cleanupFiber) return;
    this.cleanupFiber = Effect.runFork(this.runCleanupLoop(intervalMs));
  }

  private runCleanupLoop(intervalMs: number): Effect.Effect<void> {
    const scheduledCleanup = this.runCleanup("terminal batches and jobs", () =>
      this.sweep(),
    ).pipe(Effect.schedule(Schedule.spaced(intervalMs)), Effect.asVoid);
    return withOptionalClock(scheduledCleanup, this.clock);
  }

  private scheduleTerminalBatchCleanup(): void {
    if (!this.acceptingWork) return;
    this.cleanupSupervisor ??= this.createCleanupSupervisor();
    const fiber = Effect.runFork(
      this.runCleanup("terminal batch metadata", () =>
        this.cleanup(TERMINAL_BATCH_RETENTION_MS),
      ),
    );
    FiberSet.addUnsafe(this.cleanupSupervisor.fibers, fiber);
  }

  private async stopCleanup(): Promise<void> {
    const cleanupFiber = this.cleanupFiber;
    this.cleanupFiber = null;
    if (cleanupFiber) {
      await Effect.runPromise(Fiber.interrupt(cleanupFiber));
    }

    // Both enqueue and registration can still be using the queue connection.
    await Promise.all(this.admissions);
    const cleanupSupervisor = this.cleanupSupervisor;
    if (cleanupSupervisor) {
      await Effect.runPromise(FiberSet.awaitEmpty(cleanupSupervisor.fibers));
    }
    while (this.inFlightCleanups.size > 0) {
      await Promise.allSettled(this.inFlightCleanups);
    }
    if (cleanupSupervisor) {
      await Effect.runPromise(Scope.close(cleanupSupervisor.scope, Exit.void));
      this.cleanupSupervisor = null;
    }
  }

  private requestTransition(
    kind: BatchManagerTransitionKind,
    intervalMs: number,
  ): Promise<void> {
    const tail = this.transitionQueue.at(-1) ?? this.activeTransition;
    if (tail?.kind === kind) return tail.promise;

    let resolveTransition: () => void = () => undefined;
    let rejectTransition: (error: unknown) => void = () => undefined;
    const promise = new Promise<void>((resolve, reject) => {
      resolveTransition = resolve;
      rejectTransition = reject;
    });
    const transition: BatchManagerTransition = {
      kind,
      intervalMs,
      promise,
      resolve: resolveTransition,
      reject: rejectTransition,
    };
    this.transitionQueue.push(transition);
    this.runNextTransition();
    return promise;
  }

  private runNextTransition(): void {
    if (this.activeTransition) return;
    const transition = this.transitionQueue.shift();
    if (!transition) return;
    this.activeTransition = transition;

    const operation =
      transition.kind === "start"
        ? this.startCleanup(transition.intervalMs)
        : this.stopCleanup();
    void operation.then(
      () => this.completeTransition(transition, true),
      (error: unknown) => this.completeTransition(transition, false, error),
    );
  }

  private completeTransition(
    transition: BatchManagerTransition,
    succeeded: boolean,
    error?: unknown,
  ): void {
    if (this.activeTransition !== transition) return;
    this.activeTransition = null;
    if (succeeded) {
      transition.resolve();
    } else {
      transition.reject(error);
    }
    queueMicrotask(() => this.runNextTransition());
  }

  private createCleanupSupervisor(): CleanupSupervisor {
    const scope = Effect.runSync(Scope.make());
    const fibers = Effect.runSync(
      Scope.provide(FiberSet.make<void, never>(), scope),
    );
    return { scope, fibers };
  }

  /** The scheduled sweep: expired batches, then expired job rows. */
  private async sweep(): Promise<number> {
    const batches = await this.cleanup(TERMINAL_BATCH_RETENTION_MS);
    const jobs = await this.jobQueue.cleanup(
      COMPLETED_JOB_RETENTION_MS,
      FAILED_JOB_RETENTION_MS,
    );
    return batches + jobs;
  }

  private runCleanup(
    what: string,
    run: () => Promise<number>,
  ): Effect.Effect<void> {
    return Effect.tryPromise({
      try: () => {
        const cleanup = run();
        this.inFlightCleanups.add(cleanup);
        void cleanup.then(
          () => this.inFlightCleanups.delete(cleanup),
          () => this.inFlightCleanups.delete(cleanup),
        );
        return cleanup;
      },
      catch: (error) => error,
    }).pipe(
      Effect.asVoid,
      Effect.catch((error) =>
        Effect.sync(() => {
          this.logger.warn(`Failed to clean up ${what}`, { error });
        }),
      ),
    );
  }

  private validateOperations(operations: BatchOperation[]): void {
    for (const operation of operations) {
      // Enqueue-side preflight uses the declared validator, not an executable
      // handler — web processes register validation-only and hold no handlers.
      const validator = this.jobQueue.getValidator(operation.type);
      if (!validator) {
        throw new Error(`No job type declared: ${operation.type}`);
      }

      if (validator.validateAndParse(operation.data) === null) {
        throw new Error(`Invalid job data for type: ${operation.type}`);
      }
    }
  }

  private async runAdmission<T>(run: () => Promise<T>): Promise<T> {
    if (!this.acceptingWork) throw new Error("Batch manager is stopped");
    // Own the drain before a validator or store callback can re-enter stop().
    const done = deferred();
    this.admissions.add(done.promise);
    try {
      return await run();
    } finally {
      this.admissions.delete(done.promise);
      done.resolve();
    }
  }

  /** Enqueue a batch of operations as individual jobs. */
  enqueueBatch(
    operations: BatchOperation[],
    options: JobOptions,
    batchId: string,
    _pluginId?: string,
  ): Promise<string> {
    return this.runAdmission(() =>
      this.admit(operations.slice(), options, batchId),
    );
  }

  private async admit(
    operations: BatchOperation[],
    options: JobOptions,
    batchId: string,
  ): Promise<string> {
    if (operations.length === 0) {
      throw new Error("Cannot enqueue empty batch");
    }
    this.validateOperations(operations);
    const admissionId = await this.store.begin(
      batchId,
      operations.length,
      options.source,
      {
        ...options.metadata,
        rootJobId: batchId,
      },
    );
    let renewal: Promise<void> | undefined;
    const heartbeat = setInterval(() => {
      renewal ??= this.store
        .renew(batchId, admissionId)
        .catch((error: unknown) => {
          this.logger.warn("Failed to renew batch admission", {
            batchId,
            error,
          });
        })
        .finally(() => {
          renewal = undefined;
        });
    }, ADMISSION_LEASE_MS / 3);
    heartbeat.unref();
    try {
      for (const [ordinal, operation] of operations.entries()) {
        // Build job options for each individual job
        // Set rootJobId to batchId so CLI progress tracking works through inheritance
        const jobOptions: JobOptions = {
          ...options,
          rootJobId: batchId, // Individual jobs inherit from batch
          metadata: {
            ...options.metadata,
            operationTarget: operation.type,
          },
        };

        await this.jobQueue.enqueue({
          type: operation.type,
          data: operation.data,
          options: jobOptions,
          batchSlot: { batchId, ordinal, admissionId },
        });
      }
      this.scheduleTerminalBatchCleanup();
      return batchId;
    } catch (error) {
      await this.store
        .interrupt({ batchId, admissionId })
        .catch((reason: unknown) => {
          this.logger.error("Batch admission will expire by lease", {
            batchId,
            reason,
          });
        });
      throw error;
    } finally {
      clearInterval(heartbeat);
      await renewal;
    }
  }

  getBatchStatus(batchId: string): Promise<BatchJobStatus | null> {
    return this.store.status(batchId);
  }

  getBatchProgress(jobIds: string[]): Promise<BatchJobStatus[]> {
    return this.store.progress(jobIds);
  }

  cleanup(olderThanMs: number): Promise<number> {
    return this.store.cleanup(olderThanMs);
  }

  /**
   * Register batch metadata for tracking (used when jobs are enqueued separately)
   */
  public registerBatch(
    batchId: string,
    jobIds: string[],
    operations: BatchOperation[],
    source: string,
    metadata: JobContext,
  ): Promise<void> {
    return this.runAdmission(() => {
      if (!operations.length || operations.length !== jobIds.length) {
        throw new Error("Batch registration requires one job ID per operation");
      }
      const members = operations.map(({ type }, index) => {
        const jobId = jobIds[index];
        if (!jobId) throw new Error("Missing job ID for batch registration");
        return { type, jobId };
      });
      return this.store.register(batchId, members, source, metadata);
    });
  }

  /**
   * Get all active batches (pending or processing)
   */
  getActiveBatches(): Promise<Batch[]> {
    return this.store.active();
  }
}

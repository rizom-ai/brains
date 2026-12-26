import { getErrorMessage } from "@brains/utils/error";
import { createId } from "@brains/utils/id";
import type { Logger } from "@brains/utils/logger";
import type { IJobProgressMonitor } from "@brains/utils/progress";
import {
  DEFAULT_WORKER_SESSION_TIMEOUT_MS,
  DEFAULT_WORKER_SHUTDOWN_DRAIN_MS,
  type IJobQueueService,
  type JobInfo,
  type JobLane,
  type JobQueueWorkerConfig,
  type JobQueueWorkerStats,
} from "./types";
import {
  Effect,
  Exit,
  Fiber,
  FiberMap,
  Schedule,
  Scope,
  withOptionalClock,
} from "@brains/utils/effect";
import type { Clock } from "@brains/utils/effect";
import { OperationContext } from "@brains/operation-context";
import {
  JobAttemptRunner,
  WorkerShutdownError,
  type ResettableAmbientScope,
} from "./job-attempt-runner";
import {
  raceOutcome,
  startHeartbeatLoop,
  type OperationOutcome,
} from "./worker-timers";

export interface JobQueueWorkerRuntimeOptions {
  /** Internal clock boundary used for deterministic polling tests. */
  clock?: Clock.Clock;
  /** Shared app-scoped causal context. */
  operationContext?: OperationContext;
  /** Ambient async context(s) to reset to empty before each job runs. */
  projectionBatchScope?: ResettableAmbientScope;
}

/** How long interrupted jobs get to settle before the worker stops anyway. */
const SHUTDOWN_INTERRUPT_GRACE_MS = 1_000;

type WorkerTransitionKind = "start" | "stop";

interface WorkerTransition {
  kind: WorkerTransitionKind;
  awaitInFlightPoll: boolean;
  promise: Promise<void>;
  resolve: () => void;
  reject: (error: unknown) => void;
}

/** A lane with free slots: the shared slots (no lane), or one type's own. */
interface FreeLane {
  readonly key: string | null;
  readonly lane?: JobLane;
  readonly free: number;
}

/**
 * Generic job queue worker that processes jobs from the queue
 * Supports configurable concurrency and polling intervals
 */
export class JobQueueWorker {
  private logger: Logger;
  private jobQueueService: IJobQueueService;
  private progressMonitor: IJobProgressMonitor;
  private config: Required<JobQueueWorkerConfig>;
  private isRunning: boolean = false;
  private shouldStop: boolean = false;
  /** Each running job and the lane it runs in: null for the shared slots,
   * else the type whose own slots it fills. */
  private activeJobs: Map<string, string | null> = new Map();
  /** Each running job's cancellation, for interrupting it at shutdown. */
  private readonly jobControllers = new Map<string, AbortController>();
  private stats: JobQueueWorkerStats;
  private startTime: number = 0;
  private pollFiber: Fiber.Fiber<void, never> | null = null;
  private currentPoll: Promise<void> | null = null;
  private workerScope: Scope.Closeable | null = null;
  private jobFibers: FiberMap.FiberMap<string, void, never> | null = null;
  private activeTransition: WorkerTransition | null = null;
  private readonly transitionQueue: WorkerTransition[] = [];
  private readonly clock: Clock.Clock | undefined;
  private readonly operationContext: OperationContext;
  private readonly projectionBatchScope: ResettableAmbientScope | undefined;
  private workerSessionId: string | null = null;
  private workerHeartbeatStop: (() => Promise<void>) | null = null;
  private readonly attempts: JobAttemptRunner;

  public static createFresh(
    jobQueueService: IJobQueueService,
    progressMonitor: IJobProgressMonitor,
    logger: Logger,
    config?: JobQueueWorkerConfig,
    runtimeOptions?: JobQueueWorkerRuntimeOptions,
  ): JobQueueWorker;
  public static createFresh(
    jobQueueService: IJobQueueService,
    progressMonitor: IJobProgressMonitor,
    logger: Logger,
    config?: JobQueueWorkerConfig,
    runtimeOptions?: JobQueueWorkerRuntimeOptions,
  ): JobQueueWorker {
    return new JobQueueWorker(
      jobQueueService,
      progressMonitor,
      logger,
      config,
      runtimeOptions,
    );
  }

  private constructor(
    jobQueueService: IJobQueueService,
    progressMonitor: IJobProgressMonitor,
    logger: Logger,
    config?: JobQueueWorkerConfig,
    runtimeOptions?: JobQueueWorkerRuntimeOptions,
  ) {
    this.logger = logger.child("JobQueueWorker");
    this.jobQueueService = jobQueueService;
    this.progressMonitor = progressMonitor;
    this.clock = runtimeOptions?.clock;
    this.operationContext =
      runtimeOptions?.operationContext ?? OperationContext.createFresh();
    this.projectionBatchScope = runtimeOptions?.projectionBatchScope;
    this.config = {
      concurrency: config?.concurrency ?? 1,
      pollInterval: config?.pollInterval ?? 1000,
      maxJobs: config?.maxJobs ?? 0,
      autoStart: config?.autoStart ?? false,
      workerSlotId:
        config?.workerSlotId ??
        process.env["BRAIN_JOB_WORKER_SLOT_ID"] ??
        "default",
      defaultExecutionTimeoutMs: config?.defaultExecutionTimeoutMs ?? 300_000,
      cancellationGraceMs: config?.cancellationGraceMs ?? 5_000,
      errorCallbackTimeoutMs: config?.errorCallbackTimeoutMs ?? 10_000,
      leaseDurationMs: config?.leaseDurationMs ?? 30_000,
      attemptHeartbeatIntervalMs: config?.attemptHeartbeatIntervalMs ?? 10_000,
      workerHeartbeatIntervalMs: config?.workerHeartbeatIntervalMs ?? 5_000,
      workerSessionTimeoutMs:
        config?.workerSessionTimeoutMs ?? DEFAULT_WORKER_SESSION_TIMEOUT_MS,
      shutdownDrainMs:
        config?.shutdownDrainMs ?? DEFAULT_WORKER_SHUTDOWN_DRAIN_MS,
      onUnhealthy: config?.onUnhealthy ?? ((): void => undefined),
    };
    this.attempts = new JobAttemptRunner({
      jobQueueService: this.jobQueueService,
      progressMonitor: this.progressMonitor,
      config: this.config,
      logger: this.logger,
      operationContext: this.operationContext,
      projectionBatchScope: this.projectionBatchScope,
      jobControllers: this.jobControllers,
      markUnhealthy: (reason): void => this.markUnhealthy(reason),
    });

    this.stats = {
      processedJobs: 0,
      failedJobs: 0,
      activeJobs: 0,
      uptime: 0,
      isRunning: false,
      isHealthy: true,
    };

    this.logger.debug("JobQueueWorker initialized", {
      concurrency: this.config.concurrency,
      pollInterval: this.config.pollInterval,
      maxJobs: this.config.maxJobs,
      autoStart: this.config.autoStart,
    });

    if (this.config.autoStart) {
      void this.start().catch((error: unknown) => {
        this.logger.error("Failed to auto-start JobQueueWorker", { error });
      });
    }
  }

  /**
   * Start the worker
   */
  public start(): Promise<void> {
    return this.requestTransition("start", true);
  }

  private async startWorker(): Promise<void> {
    if (this.isRunning) {
      this.logger.warn("Worker is already running");
      return;
    }

    this.logger.debug("Starting JobQueueWorker");
    const workerSessionId = createId();
    await this.jobQueueService.startWorkerSession(
      this.config.workerSlotId,
      workerSessionId,
      this.config.workerSessionTimeoutMs,
    );
    this.workerSessionId = workerSessionId;
    this.isRunning = true;
    this.shouldStop = false;
    this.startTime = Date.now();
    this.stats.isRunning = true;
    this.stats.isHealthy = true;
    delete this.stats.unhealthyReason;
    this.startWorkerHeartbeat();

    this.workerScope = Effect.runSync(Scope.make());
    this.jobFibers = Effect.runSync(
      Scope.provide(FiberMap.make<string, void, never>(), this.workerScope),
    );

    // Start the supervised polling fiber.
    this.pollFiber = Effect.runFork(this.runPollingLoop());
  }

  /**
   * Stop the worker gracefully
   */
  public stop(): Promise<void> {
    return this.requestTransition("stop", true);
  }

  private async stopWorker(options: {
    awaitInFlightPoll: boolean;
  }): Promise<void> {
    // Register-only CLI boots also run shutdown, without starting a worker.
    if (!this.isRunning) return;

    this.logger.debug("Stopping JobQueueWorker");
    this.shouldStop = true;

    // Interrupting the polling fiber cancels its sleep immediately. A Promise
    // already dequeuing work may continue underneath, so currentPoll is still
    // awaited below to preserve claim-and-drain semantics.
    if (options.awaitInFlightPoll && this.pollFiber) {
      const pollFiber = this.pollFiber;
      await Effect.runPromise(Fiber.interrupt(pollFiber));
      this.pollFiber = null;
    }

    // A poll already past its shouldStop check may still claim jobs; wait for
    // it so those jobs are registered in the FiberMap before we drain.
    // Skipped when the poll itself initiates the stop (maxJobs reached),
    // which would deadlock on its own promise.
    if (options.awaitInFlightPoll && this.currentPoll) {
      await this.currentPoll;
      this.currentPoll = null;
    }

    // The in-flight poll is settled, so no more fibers can be added.
    const drained = this.jobFibers
      ? await this.drainJobs(this.jobFibers)
      : true;

    await this.closeWorkerScope();
    await this.stopWorkerHeartbeat();
    const workerSessionId = this.workerSessionId;
    this.workerSessionId = null;
    // A job that ignored its interruption may still be running in this
    // process. Its session stays until it expires, so no other worker claims
    // the job before this process is gone.
    if (workerSessionId && drained) {
      await this.jobQueueService.endWorkerSession(
        this.config.workerSlotId,
        workerSessionId,
      );
    }
    this.isRunning = false;
    this.stats.isRunning = false;
    this.logger.debug("JobQueueWorker stopped");
  }

  /**
   * Wait for the running jobs until the drain deadline, then interrupt those
   * left and give them a moment to settle. False when one is still running.
   */
  private async drainJobs(
    jobFibers: FiberMap.FiberMap<string, void, never>,
  ): Promise<boolean> {
    this.logger.debug("Waiting for active jobs to complete", {
      activeJobs: this.activeJobs.size,
    });
    const empty = Effect.runPromise(FiberMap.awaitEmpty(jobFibers)).then(
      (): OperationOutcome<void> => ({ kind: "success", value: undefined }),
    );
    if (
      (await raceOutcome(empty, this.config.shutdownDrainMs)).kind !== "timeout"
    ) {
      return true;
    }

    const running = [...this.jobControllers.keys()];
    this.logger.warn(
      `Job drain passed ${this.config.shutdownDrainMs}ms with ${running.length} job(s) running; interrupting them`,
      { jobIds: running },
    );
    const reason = new WorkerShutdownError();
    for (const controller of this.jobControllers.values()) {
      controller.abort(reason);
    }
    if (
      (await raceOutcome(empty, SHUTDOWN_INTERRUPT_GRACE_MS)).kind !== "timeout"
    ) {
      return true;
    }

    this.logger.warn(
      `${this.activeJobs.size} job(s) ignored the interruption; they are reclaimed once this worker's session lapses`,
      { jobIds: [...this.activeJobs.keys()] },
    );
    return false;
  }

  /**
   * Get current worker statistics
   */
  public getStats(): JobQueueWorkerStats {
    return {
      ...this.stats,
      activeJobs: this.activeJobs.size,
      uptime: this.isRunning ? Date.now() - this.startTime : 0,
    };
  }

  /**
   * Check if the worker is running
   */
  public isWorkerRunning(): boolean {
    return this.isRunning;
  }

  /**
   * Read `shouldStop` via a call so TS doesn't narrow it to `false` across
   * awaits — stop() can flip it while a poll is suspended on a dequeue.
   */
  private isStopRequested(): boolean {
    return this.shouldStop;
  }

  /**
   * Process available jobs from the queue
   */
  private async processAvailableJobs(): Promise<void> {
    if (!this.isRunning || this.shouldStop) {
      return;
    }

    try {
      const lanes = this.freeLanes();
      let available = lanes.reduce((sum, lane) => sum + lane.free, 0);
      if (available <= 0) {
        return;
      }

      // Check if we've reached the maximum job attempt limit.
      // Include failed and active jobs so concurrency cannot exceed maxJobs.
      if (this.config.maxJobs > 0) {
        const completedAttempts =
          this.stats.processedJobs + this.stats.failedJobs;
        const remainingJobs =
          this.config.maxJobs - completedAttempts - this.activeJobs.size;

        if (remainingJobs <= 0) {
          this.logger.debug("Maximum job limit reached, stopping worker", {
            maxJobs: this.config.maxJobs,
            processedJobs: this.stats.processedJobs,
            failedJobs: this.stats.failedJobs,
          });
          await this.requestTransition("stop", false);
          return;
        }

        available = Math.min(available, remainingJobs);
      }

      // Establish supervision before acquiring any durable attempt ownership.
      const jobFibers = this.jobFibers;
      if (!jobFibers) {
        throw new Error("Worker job fiber scope is not available");
      }

      await lanes.reduce(async (left, lane) => {
        const remaining = await left;
        const claimed = await this.claimInto(
          lane,
          Math.min(lane.free, remaining),
          jobFibers,
        );
        return remaining - claimed;
      }, Promise.resolve(available));
    } catch (error) {
      this.logger.error("Error processing available jobs", { error });
      this.stats.lastError = getErrorMessage(error);
    }
  }

  /**
   * The lanes with room: the shared slots, and each type with slots of its
   * own, filled only by its own jobs.
   */
  private freeLanes(): FreeLane[] {
    const running = (key: string | null): number =>
      [...this.activeJobs.values()].filter((lane) => lane === key).length;
    const lanes: FreeLane[] = [
      { key: null, free: this.config.concurrency - running(null) },
      ...this.jobQueueService.getSlottedTypes().map(({ type, slots }) => ({
        key: type,
        lane: { types: [type] },
        free: slots - running(type),
      })),
    ];
    return lanes.filter((lane) => lane.free > 0);
  }

  /**
   * Claim up to `count` jobs into a lane; how many were claimed. Each claim
   * is handed off before the next is requested: a later dequeue can fail or
   * stall, and must not strand an earlier claim without a heartbeat.
   */
  private async claimInto(
    lane: FreeLane,
    count: number,
    jobFibers: FiberMap.FiberMap<string, void, never>,
  ): Promise<number> {
    // Re-checked before every claim: stop() may have been requested while
    // awaiting a previous dequeue.
    if (count <= 0 || this.isStopRequested()) return 0;
    const workerSessionId = this.workerSessionId;
    if (!workerSessionId) {
      throw new Error("Worker session is not available");
    }
    const claim = {
      workerSlotId: this.config.workerSlotId,
      workerSessionId,
      leaseDurationMs: this.config.leaseDurationMs,
      executingJobIds: [...this.activeJobs.keys()],
      onTerminalReclaim: (failed: JobInfo): Promise<void> =>
        this.attempts.emitTerminalReclaim(failed),
    };
    const job = lane.lane
      ? await this.jobQueueService.dequeue(claim, lane.lane)
      : await this.jobQueueService.dequeue(claim);
    if (!job) return 0;

    this.activeJobs.set(job.id, lane.key);
    await Effect.runPromise(
      FiberMap.run(
        jobFibers,
        job.id,
        Effect.promise(() => this.processJobWrapper(job)),
      ),
    );
    return 1 + (await this.claimInto(lane, count - 1, jobFibers));
  }

  /**
   * Wrapper for processing a single job with error handling
   */
  private async processJobWrapper(job: JobInfo): Promise<void> {
    const jobId = job.id;

    try {
      this.logger.debug("Processing job", {
        jobId,
        type: job.type,
        priority: job.priority,
        retryCount: job.retryCount,
      });

      // Process the job
      const result = await this.attempts.processJob(job);

      if (result.status === "abandoned") return;
      if (result.status === "released") {
        this.logger.debug("Job returned to the queue at shutdown", {
          jobId,
          type: result.type,
        });
      } else if (result.status === "completed") {
        this.stats.processedJobs++;
        this.logger.debug("Job completed successfully", {
          jobId,
          type: result.type,
        });
      } else {
        this.stats.failedJobs++;
        if (result.alreadyReported) return;
        this.logger.warn("Job failed", {
          jobId,
          type: result.type,
          error: result.error,
        });
      }
    } catch (error) {
      this.stats.failedJobs++;
      this.logger.error("Error processing job", {
        jobId,
        type: job.type,
        error,
      });
      this.stats.lastError = getErrorMessage(error);
    } finally {
      this.activeJobs.delete(jobId);
    }
  }

  /**
   * Poll on a spaced schedule until stop is requested. The fiber is
   * interrupted by stop() while waiting or between polls.
   */
  private runPollingLoop(): Effect.Effect<void> {
    const poll = Effect.suspend(() => {
      if (!this.isWorkerRunning() || this.isStopRequested()) {
        return Effect.interrupt;
      }

      // Keep the Promise reference because dequeue itself is not abortable.
      // stop() waits for it before draining any jobs claimed by that poll.
      this.currentPoll = this.processAvailableJobs();
      return Effect.promise(() => this.currentPoll ?? Promise.resolve()).pipe(
        Effect.andThen(
          Effect.suspend(() => {
            this.currentPoll = null;
            return !this.isWorkerRunning() || this.isStopRequested()
              ? Effect.interrupt
              : Effect.void;
          }),
        ),
      );
    });

    const scheduledPolling = poll.pipe(
      Effect.schedule(Schedule.spaced(this.config.pollInterval)),
      Effect.asVoid,
    );
    const loop = withOptionalClock(scheduledPolling, this.clock);

    return loop.pipe(
      Effect.ensuring(
        Effect.sync(() => {
          this.pollFiber = null;
        }),
      ),
    );
  }

  private requestTransition(
    kind: WorkerTransitionKind,
    awaitInFlightPoll: boolean,
  ): Promise<void> {
    const tail = this.transitionQueue.at(-1) ?? this.activeTransition;
    if (tail?.kind === kind) return tail.promise;

    let resolveTransition: () => void = () => undefined;
    let rejectTransition: (error: unknown) => void = () => undefined;
    const promise = new Promise<void>((resolve, reject) => {
      resolveTransition = resolve;
      rejectTransition = reject;
    });
    const transition: WorkerTransition = {
      kind,
      awaitInFlightPoll,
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
        ? this.startWorker()
        : this.stopWorker({
            awaitInFlightPoll: transition.awaitInFlightPoll,
          });
    void operation.then(
      () => this.completeTransition(transition, true),
      (error: unknown) => this.completeTransition(transition, false, error),
    );
  }

  private completeTransition(
    transition: WorkerTransition,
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

  private async closeWorkerScope(): Promise<void> {
    const scope = this.workerScope;
    this.workerScope = null;
    this.jobFibers = null;
    if (scope) {
      await Effect.runPromise(Scope.close(scope, Exit.void));
    }
  }

  private startWorkerHeartbeat(): void {
    this.workerHeartbeatStop = startHeartbeatLoop({
      intervalMs: this.config.workerHeartbeatIntervalMs,
      beat: async (): Promise<boolean> => {
        const workerSessionId = this.workerSessionId;
        if (!workerSessionId) return true;
        return this.jobQueueService.heartbeatWorkerSession(
          this.config.workerSlotId,
          workerSessionId,
          this.config.workerSessionTimeoutMs,
        );
      },
      onStale: () => this.markUnhealthy("Worker session was superseded"),
      onError: (error) =>
        this.markUnhealthy(
          `Worker session heartbeat failed: ${getErrorMessage(error)}`,
        ),
    });
  }

  private async stopWorkerHeartbeat(): Promise<void> {
    await this.workerHeartbeatStop?.();
    this.workerHeartbeatStop = null;
  }

  private markUnhealthy(reason: string): void {
    if (!this.stats.isHealthy) return;
    this.stats.isHealthy = false;
    this.stats.unhealthyReason = reason;
    this.stats.lastError = reason;
    this.shouldStop = true;
    this.logger.error("Job queue worker is unhealthy", { reason });
    try {
      this.config.onUnhealthy(reason);
    } catch (error) {
      this.logger.error("Job queue worker unhealthy callback failed", {
        reason,
        error: getErrorMessage(error),
      });
    }
  }
}

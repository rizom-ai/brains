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
import { LifecycleQueue } from "./lifecycle-queue";
import { workerMachine, type WorkerState } from "./worker-machine";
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

/** What a worker holds from the start of its session until it has stopped. */
interface WorkerSession {
  readonly id: string;
  readonly startedAt: number;
  readonly scope: Scope.Closeable;
  readonly jobFibers: FiberMap.FiberMap<string, void, never>;
  readonly stopHeartbeat: () => Promise<void>;
  pollFiber: Fiber.Fiber<void, never> | null;
  /** The poll under way: its dequeue goes on when the fiber is interrupted. */
  currentPoll: Promise<void> | null;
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
  private state: WorkerState = "stopped";
  private session: WorkerSession | null = null;
  private unhealthyReason: string | undefined;
  private readonly lifecycle = new LifecycleQueue<"start" | "stop">();
  /** Each running job and the lane it runs in: null for the shared slots,
   * else the type whose own slots it fills. */
  private activeJobs: Map<string, string | null> = new Map();
  /** Each running job's cancellation, for interrupting it at shutdown. */
  private readonly jobControllers = new Map<string, AbortController>();
  private readonly stats: Pick<
    JobQueueWorkerStats,
    "processedJobs" | "failedJobs" | "lastError"
  > = { processedJobs: 0, failedJobs: 0 };
  private readonly clock: Clock.Clock | undefined;
  private readonly operationContext: OperationContext;
  private readonly projectionBatchScope: ResettableAmbientScope | undefined;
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
    return this.lifecycle.request("start", () => this.startWorker());
  }

  private async startWorker(): Promise<void> {
    if (this.isWorkerRunning()) {
      this.logger.warn("Worker is already running");
      return;
    }

    this.logger.debug("Starting JobQueueWorker");
    this.state = workerMachine.take(this.state, "start");
    const id = createId();
    try {
      await this.jobQueueService.startWorkerSession(
        this.config.workerSlotId,
        id,
        this.config.workerSessionTimeoutMs,
      );
    } catch (error) {
      this.state = workerMachine.take(this.state, "abandonStart");
      throw error;
    }
    this.unhealthyReason = undefined;

    const scope = Effect.runSync(Scope.make());
    const session: WorkerSession = {
      id,
      startedAt: Date.now(),
      scope,
      jobFibers: Effect.runSync(
        Scope.provide(FiberMap.make<string, void, never>(), scope),
      ),
      stopHeartbeat: this.startWorkerHeartbeat(id),
      pollFiber: null,
      currentPoll: null,
    };
    this.session = session;
    this.state = workerMachine.take(this.state, "run");

    // Start the supervised polling fiber.
    session.pollFiber = Effect.runFork(this.runPollingLoop(session));
  }

  /**
   * Stop the worker gracefully
   */
  public stop(): Promise<void> {
    return this.lifecycle.request("stop", () => this.stopWorker(true));
  }

  private async stopWorker(awaitInFlightPoll: boolean): Promise<void> {
    // Register-only CLI boots also run shutdown, without starting a worker.
    const session = this.session;
    if (!session) return;

    this.logger.debug("Stopping JobQueueWorker");
    this.state = workerMachine.take(this.state, "drain");

    // Interrupting the polling fiber cancels its sleep immediately. A Promise
    // already dequeuing work may continue underneath, so currentPoll is still
    // awaited below to preserve claim-and-drain semantics.
    if (awaitInFlightPoll && session.pollFiber) {
      await Effect.runPromise(Fiber.interrupt(session.pollFiber));
      session.pollFiber = null;
    }

    // A poll already past its claiming check may still claim jobs; wait for
    // it so those jobs are registered in the FiberMap before we drain.
    // Skipped when the poll itself initiates the stop (maxJobs reached),
    // which would deadlock on its own promise.
    if (awaitInFlightPoll && session.currentPoll) {
      await session.currentPoll;
      session.currentPoll = null;
    }

    // The in-flight poll is settled, so no more fibers can be added.
    const drained = await this.drainJobs(session.jobFibers);

    await Effect.runPromise(Scope.close(session.scope, Exit.void));
    await session.stopHeartbeat();
    // A job that ignored its interruption may still be running in this
    // process. Its session stays until it expires, so no other worker claims
    // the job before this process is gone.
    if (drained) {
      await this.jobQueueService.endWorkerSession(
        this.config.workerSlotId,
        session.id,
      );
    }
    this.session = null;
    this.state = workerMachine.take(this.state, "stop");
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

    this.state = workerMachine.take(this.state, "interrupt");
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
      uptime: this.session ? Date.now() - this.session.startedAt : 0,
      isRunning: this.isWorkerRunning(),
      isHealthy: this.unhealthyReason === undefined,
      ...(this.unhealthyReason !== undefined && {
        unhealthyReason: this.unhealthyReason,
      }),
    };
  }

  /**
   * Check if the worker is running: from its session's start until every
   * job it drains has settled
   */
  public isWorkerRunning(): boolean {
    return this.session !== null;
  }

  /**
   * Whether the worker may claim. Read through a call: it changes while a
   * poll waits on a dequeue.
   */
  private isClaiming(): boolean {
    return this.state === "running";
  }

  /**
   * Process available jobs from the queue
   */
  private async processAvailableJobs(session: WorkerSession): Promise<void> {
    if (!this.isClaiming()) return;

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
          await this.lifecycle.request("stop", () => this.stopWorker(false));
          return;
        }

        available = Math.min(available, remainingJobs);
      }

      await lanes.reduce(async (left, lane) => {
        const remaining = await left;
        const claimed = await this.claimInto(
          lane,
          Math.min(lane.free, remaining),
          session,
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
    session: WorkerSession,
  ): Promise<number> {
    // Re-checked before every claim: stop() may have been requested while
    // awaiting a previous dequeue.
    if (count <= 0 || !this.isClaiming()) return 0;
    const claim = {
      workerSlotId: this.config.workerSlotId,
      workerSessionId: session.id,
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
        session.jobFibers,
        job.id,
        Effect.promise(() => this.processJobWrapper(job)),
      ),
    );
    return 1 + (await this.claimInto(lane, count - 1, session));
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
  private runPollingLoop(session: WorkerSession): Effect.Effect<void> {
    const poll = Effect.suspend(() => {
      if (!this.isClaiming()) return Effect.interrupt;

      // Keep the Promise reference because dequeue itself is not abortable.
      // stop() waits for it before draining any jobs claimed by that poll.
      const currentPoll = this.processAvailableJobs(session);
      session.currentPoll = currentPoll;
      return Effect.promise(() => currentPoll).pipe(
        Effect.andThen(
          Effect.suspend(() => {
            session.currentPoll = null;
            return this.isClaiming() ? Effect.void : Effect.interrupt;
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
          session.pollFiber = null;
        }),
      ),
    );
  }

  private startWorkerHeartbeat(workerSessionId: string): () => Promise<void> {
    return startHeartbeatLoop({
      intervalMs: this.config.workerHeartbeatIntervalMs,
      beat: () =>
        this.jobQueueService.heartbeatWorkerSession(
          this.config.workerSlotId,
          workerSessionId,
          this.config.workerSessionTimeoutMs,
        ),
      onStale: () => this.markUnhealthy("Worker session was superseded"),
      onError: (error) =>
        this.markUnhealthy(
          `Worker session heartbeat failed: ${getErrorMessage(error)}`,
        ),
    });
  }

  private markUnhealthy(reason: string): void {
    if (this.unhealthyReason !== undefined) return;
    this.unhealthyReason = reason;
    this.stats.lastError = reason;
    // A worker that is stopping already claims nothing.
    this.state = workerMachine.next(this.state, "sicken") ?? this.state;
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

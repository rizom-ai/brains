import { ReportedError, toError } from "@brains/utils/error";
import type { Logger } from "@brains/utils/logger";
import type {
  IJobProgressMonitor,
  ProgressReporter,
} from "@brains/utils/progress";
import {
  trackPeerContent,
  type OperationContext,
} from "@brains/operation-context";
import { JobRefusal, jobRefusalIn } from "./job-refusal";
import { HandlerFailureSchema, JOB_STATUS, type JobResult } from "./schemas";
import { persistCompletion, RECONCILIATION_REQUIRED } from "./job-completion";
import type {
  IJobQueueService,
  JobHandler,
  JobInfo,
  JobQueueWorkerConfig,
} from "./types";
import {
  createRenewableDeadline,
  renewOnAdvance,
  type RenewableDeadline,
} from "./progress-deadline";
import {
  raceOutcome,
  startHeartbeatLoop,
  type OperationOutcome,
} from "./worker-timers";

/**
 * Anything that can force its own ambient async context to empty for the
 * duration of a callback. Jobs are dispatched as Effect fibers, which have
 * no relationship to Node's AsyncLocalStorage tracking, so a job handler's
 * ambient context (e.g. entity-service's projection-batch scope) can appear
 * to carry over from an unrelated, previously-processed job. The worker
 * resets every registered scope before running each job so that can't
 * happen; see ProjectionBatchCoordinator.runFreshBatchScope for the concrete
 * case this exists for.
 */
export interface ResettableAmbientScope {
  runFreshBatchScope<T>(fn: () => T): T;
}

class JobDeadlineExceededError extends Error {
  constructor(jobType: string, timeoutMs: number) {
    super(`Job ${jobType} exceeded its ${timeoutMs}ms execution deadline`);
    this.name = "JobDeadlineExceededError";
  }
}

/**
 * The reason a stopping worker aborts the jobs still running at its drain
 * deadline. A job that settles with it goes back to the queue untouched.
 */
export class WorkerShutdownError extends Error {
  constructor() {
    super("The worker stopped before the job finished");
    this.name = "WorkerShutdownError";
  }
}

/** A job's run: its result, or handed back to the queue at shutdown. */
export type ProcessOutcome =
  | (JobResult & { alreadyReported?: boolean })
  | { jobId: string; type: string; status: "released" }
  | { jobId: string; type: string; status: "abandoned" };

export interface JobAttemptRunnerDeps {
  jobQueueService: IJobQueueService;
  progressMonitor: IJobProgressMonitor;
  config: Required<JobQueueWorkerConfig>;
  logger: Logger;
  operationContext: OperationContext;
  projectionBatchScope: ResettableAmbientScope | undefined;
  /** Each running job's cancellation, shared with the worker that stops them. */
  jobControllers: Map<string, AbortController>;
  markUnhealthy: (reason: string) => void;
}

/**
 * Runs one claimed job attempt: its handler under the job deadline and a
 * lease heartbeat, then settles what it returned or threw, with the
 * handler's callbacks and the job's status report.
 */
export class JobAttemptRunner {
  private readonly jobQueueService: IJobQueueService;
  private readonly progressMonitor: IJobProgressMonitor;
  private readonly config: Required<JobQueueWorkerConfig>;
  private readonly logger: Logger;
  private readonly operationContext: OperationContext;
  private readonly projectionBatchScope: ResettableAmbientScope | undefined;
  private readonly jobControllers: Map<string, AbortController>;
  private readonly markUnhealthy: (reason: string) => void;

  constructor(deps: JobAttemptRunnerDeps) {
    this.jobQueueService = deps.jobQueueService;
    this.progressMonitor = deps.progressMonitor;
    this.config = deps.config;
    this.logger = deps.logger;
    this.operationContext = deps.operationContext;
    this.projectionBatchScope = deps.projectionBatchScope;
    this.jobControllers = deps.jobControllers;
    this.markUnhealthy = deps.markUnhealthy;
  }

  private startAttemptHeartbeat(
    job: JobInfo,
    controller: AbortController,
  ): () => Promise<void> {
    const attemptId = job.attemptId;
    if (!attemptId) return async () => undefined;

    return startHeartbeatLoop({
      intervalMs: this.config.attemptHeartbeatIntervalMs,
      signal: this.jobQueueService.closeSignal,
      beat: () =>
        this.jobQueueService.renewAttemptLease(
          job.id,
          attemptId,
          this.config.leaseDurationMs,
        ),
      onStale: () => {
        const error = new Error("Job attempt was superseded");
        controller.abort(error);
        this.markUnhealthy(error.message);
      },
      onError: (error) => {
        const heartbeatError = toError(error);
        controller.abort(heartbeatError);
        this.markUnhealthy(
          `Attempt lease heartbeat failed: ${heartbeatError.message}`,
        );
      },
    });
  }

  /**
   * Run `operation` until it settles or its deadline passes. A renewable
   * deadline is pushed back by the job's progress, so it catches a stuck job
   * rather than a long one.
   */
  private async executeWithDeadline<T>(
    jobType: string,
    timeoutMs: number,
    controller: AbortController,
    operation: () => Promise<T>,
    deadline: RenewableDeadline = createRenewableDeadline(timeoutMs),
  ): Promise<T> {
    const outcome: Promise<OperationOutcome<T>> = Promise.resolve()
      .then(operation)
      .then(
        (value): OperationOutcome<T> => ({ kind: "success", value }),
        (error: unknown): OperationOutcome<T> => ({
          kind: "failure",
          error,
        }),
      );

    const first = await Promise.race([outcome, deadline.expired]).finally(() =>
      deadline.cancel(),
    );
    if (first.kind !== "timeout") {
      if (first.kind === "failure") throw first.error;
      return first.value;
    }

    const deadlineError = new JobDeadlineExceededError(jobType, timeoutMs);
    controller.abort(deadlineError);

    const afterCancellation = await raceOutcome(
      outcome,
      this.config.cancellationGraceMs,
    );
    if (afterCancellation.kind !== "timeout") {
      throw deadlineError;
    }

    this.markUnhealthy(
      `${deadlineError.message}; handler ignored cancellation grace`,
    );
    // Do not release this capacity or schedule a retry while user code can
    // still mutate state. Process supervision must terminate a handler that
    // never settles.
    await outcome;
    throw deadlineError;
  }

  /** Process a job using its registered handler. */
  public processJob(job: JobInfo): Promise<ProcessOutcome> {
    const provenance = job.metadata.provenance ?? {
      rootJobId: job.metadata.rootJobId,
      causationId: job.id,
      projectionLineage: [],
      derivationDepth: 0,
    };
    const run = (): Promise<ProcessOutcome> =>
      this.processJobWithinContext(job);
    // As the batch scope, set for every job: what it writes names the brains
    // whose shared content it read itself or the turn that queued it did, and
    // never what another job read.
    const track = (): Promise<ProcessOutcome> =>
      trackPeerContent(run, job.metadata.fromBrains);
    return this.operationContext.run(provenance, job.id, () => {
      const scope = this.projectionBatchScope;
      return scope ? scope.runFreshBatchScope(track) : track();
    });
  }

  private async processJobWithinContext(job: JobInfo): Promise<ProcessOutcome> {
    const attemptId = job.attemptId;
    if (!attemptId) {
      const error = new Error(
        `Claimed job ${job.id} has no attempt fencing token`,
      );
      this.markUnhealthy(error.message);
      return this.failed(job, error.message);
    }

    const handler = this.jobQueueService.getHandler(job.type);
    if (!handler) {
      const error = new Error(
        `No handler registered for job type: ${job.type}`,
      );
      await this.jobQueueService.fail(job.id, error, attemptId);
      return this.failed(job, error.message);
    }

    return this.runAttempt(job, handler, attemptId);
  }

  /**
   * Run a claimed attempt under its own cancellation and lease heartbeat,
   * then settle what the handler returned or threw.
   */
  private async runAttempt(
    job: JobInfo,
    handler: JobHandler,
    attemptId: string,
  ): Promise<ProcessOutcome> {
    // A handler may outlive the worker's shutdown grace. Once the queue
    // closes, leave its claim for recovery rather than writing a late result.
    const abandoned = {
      jobId: job.id,
      type: job.type,
      status: "abandoned",
    } as const;
    const controller = new AbortController();
    this.jobControllers.set(job.id, controller);
    const stopAttemptHeartbeat = this.startAttemptHeartbeat(job, controller);
    try {
      this.logger.debug("Processing job", {
        jobId: job.id,
        type: job.type,
        attemptId,
      });
      // Only a handler exception belongs to onError and the retry policy.
      // Settlement errors must never send a successful handler through it.
      let result: unknown;
      try {
        result = await this.executeHandler(job, handler, attemptId, controller);
      } catch (error) {
        await stopAttemptHeartbeat();
        if (this.jobQueueService.closeSignal?.aborted) return abandoned;
        return await this.settleThrown(
          job,
          handler,
          attemptId,
          controller,
          toError(error),
        );
      }
      await stopAttemptHeartbeat();
      if (this.jobQueueService.closeSignal?.aborted) return abandoned;
      return await this.settleReturned(
        job,
        handler,
        attemptId,
        controller,
        result,
      );
    } finally {
      this.jobControllers.delete(job.id);
    }
  }

  /** Parse the job's data and run its handler under the job deadline. */
  private executeHandler(
    job: JobInfo,
    handler: JobHandler,
    attemptId: string,
    controller: AbortController,
  ): Promise<unknown> {
    const rawData = JSON.parse(job.data);
    const parsedData = handler.validateAndParse(rawData);
    if (parsedData === null) {
      throw new Error(`Invalid job data for type: ${job.type}`);
    }

    const progressReporter = this.progressMonitor.createProgressReporter(
      job.id,
      attemptId,
    );
    const timeoutMs =
      handler.executionTimeoutMs ?? this.config.defaultExecutionTimeoutMs;
    const deadline = createRenewableDeadline(timeoutMs);
    return this.executeWithDeadline(
      job.type,
      timeoutMs,
      controller,
      () =>
        handler.process(
          parsedData,
          job.id,
          renewOnAdvance(progressReporter, deadline.renew),
          controller.signal,
        ),
      deadline,
    );
  }

  /** Settle a handler's return value: a failure result fails the job. */
  private async settleReturned(
    job: JobInfo,
    handler: JobHandler,
    attemptId: string,
    controller: AbortController,
    result: unknown,
  ): Promise<ProcessOutcome> {
    const failure = HandlerFailureSchema.safeParse(result);
    // A handler that answers the interruption with a failure result goes
    // back to the queue, as one that throws does. One that still succeeds
    // completes: its effects are committed.
    if (failure.success && this.interruptedAtShutdown(job, controller)) {
      return this.releaseInterrupted(job, attemptId);
    }
    if (!failure.success) {
      return this.completeAttempt(job, handler, attemptId, result);
    }

    // Unlike a thrown error, a returned failure does not run onError.
    const errorMessage = failure.data.error ?? "Handler returned failure";
    const error = failure.data.refused
      ? new JobRefusal(errorMessage)
      : new Error(errorMessage);
    await this.settleFailure(job, error, handler, attemptId);
    return this.failed(job, errorMessage, error);
  }

  /** Persist the completion, then run the success callback and report it. */
  private async completeAttempt(
    job: JobInfo,
    handler: JobHandler,
    attemptId: string,
    result: unknown,
  ): Promise<ProcessOutcome> {
    const completion = await persistCompletion(
      this.jobQueueService,
      this.logger,
      job,
      attemptId,
      result,
      this.config.leaseDurationMs,
    );
    if (completion === "abandoned") {
      return { jobId: job.id, type: job.type, status: "abandoned" };
    }
    if (completion === "stale") {
      return this.failed(job, "Job attempt no longer owns the claim");
    }
    if (completion === "flagged") {
      await this.reportTerminalStatus(job, "failed");
      return this.failed(job, RECONCILIATION_REQUIRED);
    }

    await this.runHandlerSuccessCallback(handler, job, attemptId);
    await this.reportTerminalStatus(job, "completed");
    return {
      jobId: job.id,
      type: job.type,
      status: JOB_STATUS.COMPLETED,
      result,
    };
  }

  /** Settle an attempt that threw, after running the handler's onError. */
  private async settleThrown(
    job: JobInfo,
    handler: JobHandler,
    attemptId: string,
    controller: AbortController,
    thrown: Error,
  ): Promise<ProcessOutcome> {
    // Told in its own words, whatever raised it again.
    const error = jobRefusalIn(thrown) ?? thrown;
    // Interrupted by the stopping worker.
    if (this.interruptedAtShutdown(job, controller)) {
      return this.releaseInterrupted(job, attemptId);
    }

    await this.runHandlerErrorCallback(
      "onError",
      handler,
      job,
      error,
      attemptId,
    );
    await this.settleFailure(job, error, handler, attemptId);
    return this.failed(job, error.message, error);
  }

  /** Fail the attempt; when the write applies, emit any terminal failure. */
  private async settleFailure(
    job: JobInfo,
    error: Error,
    handler: JobHandler,
    attemptId: string,
  ): Promise<void> {
    const applied = await this.jobQueueService.fail(job.id, error, attemptId);
    if (applied) {
      await this.emitTerminalFailure(job, error, handler, attemptId);
    }
  }

  private failed(
    job: JobInfo,
    error: string,
    cause?: Error,
  ): JobResult & { alreadyReported: boolean } {
    return {
      jobId: job.id,
      type: job.type,
      status: JOB_STATUS.FAILED,
      error,
      alreadyReported:
        cause instanceof ReportedError || cause instanceof JobRefusal,
    };
  }

  /**
   * Stopped by the worker's drain deadline, for a job that may run again. A
   * job enqueued without retries runs at most once, so it fails as it would
   * when its worker dies.
   */
  private interruptedAtShutdown(
    job: JobInfo,
    controller: AbortController,
  ): boolean {
    return (
      job.maxRetries > 0 &&
      controller.signal.reason instanceof WorkerShutdownError
    );
  }

  /** No failure callbacks and no retry spent: the next worker runs it again. */
  private async releaseInterrupted(
    job: JobInfo,
    attemptId: string,
  ): Promise<ProcessOutcome> {
    await this.jobQueueService.release(job.id, attemptId);
    return { jobId: job.id, type: job.type, status: "released" };
  }

  private async runHandlerSuccessCallback(
    handler: JobHandler,
    job: JobInfo,
    attemptId: string,
  ): Promise<void> {
    const callback = handler.onTerminalSuccess;
    if (!callback) return;
    await this.runCallback(
      "onTerminalSuccess",
      handler,
      job,
      attemptId,
      (data, progressReporter, signal) =>
        callback.call(handler, data, job.id, progressReporter, signal),
      (error) =>
        this.logger.error("Terminal job success callback failed", {
          jobId: job.id,
          type: job.type,
          error,
        }),
    );
  }

  private async emitTerminalFailure(
    job: JobInfo,
    error: Error,
    handler: JobHandler,
    attemptId: string,
  ): Promise<void> {
    const status = await this.jobQueueService.getStatus(job.id);
    if (status?.status !== JOB_STATUS.FAILED) return;

    await this.runHandlerErrorCallback(
      "onTerminalError",
      handler,
      job,
      error,
      attemptId,
    );

    await this.reportTerminalStatus(job, "failed");
  }

  private async reportTerminalStatus(
    job: JobInfo,
    status: "completed" | "failed",
  ): Promise<void> {
    try {
      await this.progressMonitor.handleJobStatusChange(
        job.id,
        status,
        job.metadata,
      );
    } catch (error) {
      this.logger.error("Could not report persisted job status", {
        jobId: job.id,
        status,
        error,
      });
    }
  }

  /**
   * A claim failed an expired attempt terminally: the attempt's process died
   * before its handler settled, so no handler callback has run for it yet.
   */
  public async emitTerminalReclaim(job: JobInfo): Promise<void> {
    const handler = this.jobQueueService.getHandler(job.type);
    if (handler) {
      await this.runHandlerErrorCallback(
        "onTerminalError",
        handler,
        job,
        new Error(job.lastError ?? "Attempt lease expired"),
        job.attemptId ?? job.id,
      );
    }
    await this.reportTerminalStatus(job, "failed");
  }

  /** Run a handler's failure callback under the callback deadline, logging errors. */
  private async runHandlerErrorCallback(
    kind: "onError" | "onTerminalError",
    handler: JobHandler,
    job: JobInfo,
    error: Error,
    attemptId: string,
  ): Promise<void> {
    const callback = handler[kind];
    if (!callback) return;
    await this.runCallback(
      kind,
      handler,
      job,
      attemptId,
      (data, progressReporter, signal) =>
        callback.call(handler, error, data, job.id, progressReporter, signal),
      (callbackError) =>
        this.logger.error(
          kind === "onError"
            ? "Job handler error callback failed"
            : "Job handler terminal error callback failed",
          { jobId: job.id, error: callbackError },
        ),
    );
  }

  /**
   * Run a handler callback on the job's parsed data under the callback
   * deadline. Data that no longer parses skips it; a failure is logged.
   */
  private async runCallback(
    label: string,
    handler: JobHandler,
    job: JobInfo,
    attemptId: string,
    invoke: (
      data: unknown,
      progressReporter: ProgressReporter,
      signal: AbortSignal,
    ) => Promise<void>,
    logFailure: (error: unknown) => void,
  ): Promise<void> {
    try {
      const parsedData = handler.validateAndParse(JSON.parse(job.data));
      if (parsedData === null) return;
      const progressReporter = this.progressMonitor.createProgressReporter(
        job.id,
        attemptId,
      );
      const controller = new AbortController();
      await this.executeWithDeadline(
        `${job.type}:${label}`,
        this.config.errorCallbackTimeoutMs,
        controller,
        () => invoke(parsedData, progressReporter, controller.signal),
      );
    } catch (error) {
      logFailure(error);
    }
  }
}

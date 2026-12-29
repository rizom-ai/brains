import type { Logger } from "@brains/utils/logger";
import {
  CallbackProgressReporter,
  type ProgressReporter,
} from "@brains/utils/progress";
import { z } from "@brains/utils/zod";
import type {
  IJobProgressMonitor,
  ProgressNotification,
} from "@brains/utils/progress";
import { broadcastChannel, type IMessageBus } from "@brains/messaging-service";
import type { IBatchJobManager, IJobQueueService, JobInfo } from "./types";
import { JobContextSchema, type JobContext } from "./schema/types";
import type { BatchJobStatus } from "./batch-schemas";
import type { BatchEndCursor } from "./batch-store";
import { jobProgressChannel, type JobProgressEvent } from "./schemas";

const jobResultRecordSchema = z.preprocess(
  (value) => {
    if (typeof value !== "string") return value;
    return JSON.parse(value);
  },
  z.record(z.string(), z.unknown()),
);

export type { JobProgressEvent } from "./schemas";
export type JobProgressMonitorMode =
  "combined" | "durable-reader" | "durable-writer";

const UPDATE_POLL_MS = 250;
const INTERRUPTED_POLL_MS = 1_000;

/** Emits local progress events or reads worker updates from the durable queue. */
export class JobProgressMonitor implements IJobProgressMonitor {
  private jobQueueService: IJobQueueService;
  private messageBus: IMessageBus;
  private batchJobManager: IBatchJobManager;
  private logger: Logger;
  private readonly mode: JobProgressMonitorMode;
  private pollTimer: ReturnType<typeof setInterval> | undefined;
  private pollCursor = { updatedAt: 0, jobId: "" };
  private activePoll: Promise<void> | undefined;
  private interruptedTimer: ReturnType<typeof setInterval> | undefined;
  private interruptedCursor: BatchEndCursor = { endedAt: 0, batchId: "" };
  private interruptedPoll: Promise<void> | undefined;
  private stopPromise: Promise<void> | undefined;
  private stopped = false;
  public static createFresh(
    jobQueueService: IJobQueueService,
    messageBus: IMessageBus,
    batchJobManager: IBatchJobManager,
    logger: Logger,
    mode: JobProgressMonitorMode = "combined",
  ): JobProgressMonitor {
    return new JobProgressMonitor(
      jobQueueService,
      messageBus,
      batchJobManager,
      logger,
      mode,
    );
  }

  private constructor(
    jobQueueService: IJobQueueService,
    messageBus: IMessageBus,
    batchJobManager: IBatchJobManager,
    logger: Logger,
    mode: JobProgressMonitorMode,
  ) {
    this.jobQueueService = jobQueueService;
    this.messageBus = messageBus;
    this.batchJobManager = batchJobManager;
    this.logger = logger;
    this.mode = mode;
  }

  public start(): void {
    if (this.stopped)
      throw new Error("Cannot start a stopped job progress monitor");
    if (this.publishesEvents && !this.interruptedTimer) {
      this.interruptedCursor = { endedAt: Date.now(), batchId: "" };
      this.interruptedTimer = setInterval(() => {
        this.interruptedPoll ??= this.pollInterruptedBatches().finally(() => {
          this.interruptedPoll = undefined;
        });
      }, INTERRUPTED_POLL_MS);
      this.interruptedTimer.unref();
    }
    if (this.mode === "durable-reader" && !this.pollTimer) {
      this.pollCursor = { updatedAt: Date.now(), jobId: "" };
      this.pollTimer = setInterval(() => {
        void this.pollDurableUpdates();
      }, UPDATE_POLL_MS);
      this.pollTimer.unref();
      this.logger.debug("Job progress monitor ready (durable polling mode)");
      return;
    }
    this.logger.debug("Job progress monitor ready (event-driven mode)");
  }

  /** Terminally close polling admission and drain the page already admitted. */
  public stop(): Promise<void> {
    this.stopPromise ??= this.stopMonitor();
    return this.stopPromise;
  }

  private async stopMonitor(): Promise<void> {
    this.stopped = true;
    if (this.pollTimer) clearInterval(this.pollTimer);
    this.pollTimer = undefined;
    if (this.interruptedTimer) clearInterval(this.interruptedTimer);
    this.interruptedTimer = undefined;
    await Promise.all([this.activePoll, this.interruptedPoll]);
    this.logger.debug("Job progress monitor stopped");
  }

  /** Flush one bounded durable update page; concurrent callers join its drain. */
  public pollDurableUpdates(): Promise<void> {
    if (this.stopped || !this.publishesEvents) return Promise.resolve();
    if (this.activePoll) return this.activePoll;
    // Attach ownership before invoking an injected queue, which may re-enter
    // stop() synchronously while beginning its read.
    const operation = Promise.resolve().then(() => this.pollPage());
    this.activePoll = operation;
    const clear = (): void => {
      this.activePoll = undefined;
    };
    void operation.then(clear, clear);
    return operation;
  }

  /**
   * Publish the end of each batch its producer broke off after the last of
   * its jobs had finished: no job settles it, so no job's update reports it.
   */
  private async pollInterruptedBatches(): Promise<void> {
    try {
      const interrupted = await this.batchJobManager.getInterruptedBatches(
        this.interruptedCursor,
      );
      const last = interrupted.at(-1);
      if (!last) return;
      this.interruptedCursor = last.cursor;
      await this.publishBatches(interrupted.map(({ batch }) => batch));
    } catch (error) {
      this.logger.error("Failed to poll interrupted batches", { error });
    }
  }

  private async pollPage(): Promise<void> {
    try {
      const updates = await this.jobQueueService.getRuntimeUpdates(
        this.pollCursor,
        100,
      );
      // Resolve membership before advancing the cursor. A transient read
      // failure must not drop the page containing a terminal batch event.
      // A silent job may also satisfy a visible batch through deduplication.
      const ids = updates.flatMap(({ job }) =>
        job.status === "completed" || job.status === "failed" ? [job.id] : [],
      );
      const batches = ids.length
        ? await this.batchJobManager.getBatchProgress(ids)
        : [];
      for (const update of updates) {
        this.pollCursor = update.cursor;
        if (update.job.status === "processing" && update.job.progress) {
          await this.publishJobProgress(update.job, update.job.progress);
        } else if (
          update.job.status === "completed" ||
          update.job.status === "failed"
        ) {
          await this.emitJobStatusEvent(
            update.job.id,
            update.job.status,
            update.job,
          );
        }
      }
      await this.publishBatches(batches);
    } catch (error) {
      this.logger.error("Failed to poll durable job progress", { error });
    }
  }

  /**
   * Create a ProgressReporter for a specific job
   */
  public createProgressReporter(
    jobId: string,
    attemptId?: string,
  ): ProgressReporter {
    const reporter = CallbackProgressReporter.from(async (notification) => {
      await this.emitJobProgress(jobId, notification, attemptId);
    });

    if (!reporter) {
      // This should never happen since we always provide a callback
      throw new Error("Failed to create ProgressReporter");
    }

    return reporter;
  }

  /**
   * Emit batch progress event
   */
  public async emitBatchProgress(
    batchId: string,
    status: BatchJobStatus,
    metadata: JobContext,
  ): Promise<void> {
    try {
      const batchDetails: JobProgressEvent["batchDetails"] = {
        totalOperations: status.totalOperations,
        completedOperations: status.completedOperations,
        failedOperations: status.failedOperations,
        currentOperation: status.currentOperation ?? "Processing batch...",
        errors: status.errors,
      };

      const event: JobProgressEvent = {
        id: batchId,
        type: "batch",
        status: status.status,
        metadata,
        batchDetails,
      };

      // Calculate overall batch progress
      if (status.totalOperations > 0) {
        event.progress = {
          current: status.completedOperations,
          total: status.totalOperations,
          percentage: Math.round(
            (status.completedOperations / status.totalOperations) * 100,
          ),
        };
      }

      await broadcastChannel(
        this.messageBus,
        jobProgressChannel,
        event,
        "job-progress-monitor",
      );

      this.logger.debug("Emitted batch progress update", {
        batchId,
        status: status.status,
        progress: `${status.completedOperations}/${status.totalOperations}`,
      });
    } catch (error) {
      this.logger.error("Error emitting batch progress update", {
        batchId,
        error,
      });
    }
  }

  private isBatchChild(jobId: string, rootJobId: string | undefined): boolean {
    return !!rootJobId && rootJobId !== jobId;
  }

  /** A durable-writer only records progress; its reader publishes events. */
  private get publishesEvents(): boolean {
    return this.mode !== "durable-writer";
  }

  private async broadcastEvent(event: JobProgressEvent): Promise<void> {
    await broadcastChannel(
      this.messageBus,
      jobProgressChannel,
      event,
      "job-progress-monitor",
    );
  }

  private async emitJobProgress(
    jobId: string,
    progress: ProgressNotification,
    attemptId?: string,
  ): Promise<void> {
    try {
      if (
        attemptId &&
        !(await this.jobQueueService.recordAttemptProgress(
          jobId,
          attemptId,
          progress,
        ))
      ) {
        this.logger.debug("Discarding progress from obsolete job attempt", {
          jobId,
          attemptId,
        });
        return;
      }

      if (!this.publishesEvents) return;

      const job = await this.jobQueueService.getStatus(jobId);
      if (!job) {
        this.logger.warn("Job not found for progress update", { jobId });
        return;
      }
      await this.publishJobProgress(job, progress);
    } catch (error) {
      this.logger.error("Error emitting job progress", { jobId, error });
    }
  }

  private async publishJobProgress(
    job: JobInfo,
    progress: ProgressNotification,
  ): Promise<void> {
    if (job.metadata.silent) return;
    if (this.isBatchChild(job.id, job.metadata.rootJobId)) return;

    const total = progress.total ?? 0;
    const event: JobProgressEvent = {
      id: job.id,
      type: "job",
      status: "processing",
      metadata: job.metadata,
      message: progress.message,
    };
    if (total > 0) {
      event.progress = {
        current: progress.progress,
        total,
        percentage: Math.round((progress.progress / total) * 100),
      };
    }
    await this.broadcastEvent(event);
  }

  public async emitJobCompletion(jobId: string): Promise<void> {
    await this.emitJobStatusEvent(jobId, "completed");
  }

  public async emitJobFailure(jobId: string): Promise<void> {
    await this.emitJobStatusEvent(jobId, "failed");
  }

  private async emitJobStatusEvent(
    jobId: string,
    status: "completed" | "failed",
    snapshot?: JobInfo,
  ): Promise<void> {
    if (!this.publishesEvents) return;
    try {
      const job = snapshot ?? (await this.jobQueueService.getStatus(jobId));
      if (!job) {
        this.logger.warn(`Cannot emit ${status} for unknown job`, { jobId });
        return;
      }

      if (job.metadata.silent) {
        return;
      }

      if (this.isBatchChild(jobId, job.metadata.rootJobId)) {
        this.logger.debug(
          `Skipping individual job ${status} for batch operation`,
          { jobId, rootJobId: job.metadata.rootJobId },
        );
        return;
      }

      const event: JobProgressEvent = {
        id: jobId,
        type: "job",
        status,
        message: this.extractStatusMessage(job, status),
        metadata: job.metadata,
        jobDetails: {
          jobType: job.type,
          priority: job.priority,
          retryCount: job.retryCount,
        },
      };

      await this.broadcastEvent(event);
      this.logger.debug(`Emitted job ${status} event`, { jobId });
    } catch (error) {
      this.logger.error(`Error emitting job ${status} event`, {
        jobId,
        error,
      });
    }
  }

  private extractStatusMessage(
    job: JobInfo,
    status: "completed" | "failed",
  ): string | undefined {
    if (status === "failed") {
      return job.lastError ?? undefined;
    }

    if (!job.result) {
      return undefined;
    }

    try {
      const result = jobResultRecordSchema.parse(job.result);
      const message = result["message"];
      if (message) {
        return String(message);
      }
      const routesBuilt = result["routesBuilt"];
      if (routesBuilt !== undefined) {
        return `${routesBuilt} routes built`;
      }
    } catch {
      // Ignore parsing errors
    }

    return undefined;
  }

  private async publishBatches(batches: BatchJobStatus[]): Promise<void> {
    for (const batch of batches) {
      if (batch.metadata && !batch.metadata.silent) {
        await this.emitBatchProgress(batch.batchId, batch, batch.metadata);
      }
    }
  }

  /**
   * Get monitoring statistics
   */
  public getStats(): {
    isRunning: boolean;
  } {
    return {
      isRunning:
        !this.stopped &&
        (this.mode !== "durable-reader" || this.pollTimer !== undefined),
    };
  }

  /**
   * Handle job status changes - emits individual job events and batch progress if applicable
   * This is the main entry point for job completion/failure notifications
   */
  public async handleJobStatusChange(
    jobId: string,
    status: "completed" | "failed",
    metadata?: Record<string, unknown>,
  ): Promise<void> {
    if (!this.publishesEvents) return;
    const parsedMetadata = metadata
      ? JobContextSchema.safeParse(metadata)
      : undefined;
    const jobMetadata = parsedMetadata?.success
      ? parsedMetadata.data
      : undefined;

    try {
      if (
        !jobMetadata?.silent &&
        !this.isBatchChild(jobId, jobMetadata?.rootJobId)
      ) {
        await this.emitJobStatusEvent(jobId, status);
      }
      // Each batch owns its visibility and routing, regardless of which
      // caller first enqueued the shared job.
      await this.publishBatches(
        await this.batchJobManager.getBatchProgress([jobId]),
      );
    } catch (error) {
      this.logger.error("Failed to handle job status change", {
        jobId,
        status,
        error,
      });
    }
  }
}

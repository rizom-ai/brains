import type { JobQueue } from "./schema/job-queue";
import type { JobContextInput } from "./schema/types";
import { createId } from "@brains/utils/id";
import { ConsoleLogger, type Logger } from "@brains/utils/logger";
import { DEFAULT_WORKER_SESSION_TIMEOUT_MS } from "./types";
import type {
  IJobQueueService,
  JobClaimOptions,
  JobLane,
  SlottedType,
  JobExecutionRegistration,
  JobHandler,
  JobHandlerRegistrationMode,
  JobInfo,
  JobQueueDiagnostics,
  JobQueueIdleOptions,
  JobQueueEnqueueRequest,
  JobQueueServiceConfig,
  JobQueueStats,
  JobRuntimeUpdate,
  JobRuntimeUpdateCursor,
  JobValidator,
} from "./types";
import { JOB_STATUS } from "./schemas";
import { peerContentRead } from "@brains/operation-context";
import { applySqlitePragmas, reserveSqliteCondition } from "@brains/db";
import { createJobQueueDatabase } from "./db";
import type { Client } from "@libsql/client";
import { HandlerRegistry } from "./handler-registry";
import { BatchStore } from "./batch-store";
import {
  JobQueueRepository,
  type RetireUnownedActiveJobRequest,
} from "./job-queue-repository";
import type { AtomicJobData } from "./job-queue-writes";
import { getErrorMessage } from "@brains/utils/error";
import {
  OperationProvenanceSchema,
  type OperationProvenance,
} from "@brains/contracts";
import { OperationContext } from "@brains/operation-context";
import type { ProgressNotification } from "@brains/utils/progress";
import { BrainVersionSchema, type BrainVersion } from "./brain-version";

export interface ProjectionJobAdmissionReservation {
  commit(): void;
  rollback(): void;
}

export interface ProjectionJobAdmission {
  reserveJobAdmission(
    provenance: OperationProvenance,
  ): Promise<ProjectionJobAdmissionReservation>;
}

export interface JobQueueServiceRuntimeOptions {
  operationContext?: OperationContext | undefined;
  projectionAdmission?: ProjectionJobAdmission | undefined;
  handlerRegistrationMode?: JobHandlerRegistrationMode | undefined;
  /** The brain's own slots for a job type, over the type's declared ones. */
  slots?: Readonly<Record<string, number>> | undefined;
}

/**
 * Service for managing the generic job queue
 * Refactored to use separate classes for specific responsibilities
 */
export class JobQueueService implements IJobQueueService {
  private client: Client;
  private logger: Logger;

  private handlerRegistry: HandlerRegistry;
  private repository: JobQueueRepository;
  public readonly batchStore: BatchStore;
  private walInitialization: Promise<void> | null = null;
  private walInitializationSettled = false;
  private readonly closing = new AbortController();
  private inFlightRenewals = 0;
  private clientClosed = false;
  private inFlightEnqueues = 0;
  private readonly databaseUrl: string;
  private readonly operationContext: OperationContext;
  private readonly projectionAdmission: ProjectionJobAdmission | undefined;
  private readonly directWorkerSlotId = `direct:${createId()}`;
  private readonly directWorkerSessionId = createId();
  private readonly directLeaseDurationMs: number;
  private directSessionStart: Promise<void> | null = null;
  private readonly brainVersion: BrainVersion | undefined;

  public get closeSignal(): AbortSignal {
    return this.closing.signal;
  }

  /**
   * Close the underlying database connection.
   */
  public close(): void {
    this.closing.abort();
    this.closeClientWhenReady();
  }

  public static createFresh(
    config: JobQueueServiceConfig,
    logger?: Logger,
    runtimeOptions?: JobQueueServiceRuntimeOptions,
  ): JobQueueService {
    return new JobQueueService(
      config,
      logger ?? ConsoleLogger.getInstance(),
      runtimeOptions,
    );
  }

  private constructor(
    config: JobQueueServiceConfig,
    logger: Logger,
    runtimeOptions?: JobQueueServiceRuntimeOptions,
  ) {
    this.brainVersion =
      config.brainVersion === undefined
        ? undefined
        : BrainVersionSchema.parse(config.brainVersion);
    const { db, client, url } = createJobQueueDatabase(config);
    this.client = client;
    this.databaseUrl = url;
    this.logger = logger.child("JobQueueService");
    this.operationContext =
      runtimeOptions?.operationContext ?? OperationContext.createFresh();
    this.projectionAdmission = runtimeOptions?.projectionAdmission;

    this.handlerRegistry = new HandlerRegistry(
      this.logger,
      runtimeOptions?.handlerRegistrationMode ?? "combined",
      runtimeOptions?.slots,
    );
    this.repository = new JobQueueRepository(db, client, url, this.logger);
    this.batchStore = new BatchStore(
      client,
      this.repository.write.bind(this.repository),
    );
    this.directLeaseDurationMs = config.claimTimeoutMs ?? 300_000;
  }

  /** Settle non-fatal database readiness work before the shell becomes ready. */
  public initialize(): Promise<void> {
    if (this.closeSignal.aborted) return Promise.resolve();
    this.walInitialization ??= this.initializeWALMode();
    return this.walInitialization;
  }

  private async initializeWALMode(): Promise<void> {
    try {
      await applySqlitePragmas(this.client, this.databaseUrl);
    } catch (error) {
      this.logger.warn("Failed to enable WAL mode (non-fatal)", error);
    } finally {
      this.walInitializationSettled = true;
      this.closeClientWhenReady();
    }
  }

  private closeClientWhenReady(): void {
    if (
      !this.closeSignal.aborted ||
      this.inFlightRenewals > 0 ||
      this.inFlightEnqueues > 0 ||
      (this.walInitialization !== null && !this.walInitializationSettled)
    ) {
      return;
    }
    this.closeClient();
  }

  private closeClient(): void {
    if (this.clientClosed) return;
    this.clientClosed = true;
    this.client.close();
  }

  /**
   * Register a job handler for a specific type
   */
  public registerHandler(
    type: string,
    handler: JobHandler,
    pluginId?: string,
  ): void {
    this.handlerRegistry.registerHandler(type, handler, pluginId);
  }

  /**
   * Unregister a job handler
   */
  public unregisterHandler(type: string): void {
    this.handlerRegistry.unregisterHandler(type);
  }

  /**
   * Unregister all handlers for a plugin
   */
  public unregisterPluginHandlers(pluginId: string): void {
    this.handlerRegistry.unregisterPluginHandlers(pluginId);
  }

  /**
   * Get all registered job types
   */
  public getRegisteredTypes(): string[] {
    return this.handlerRegistry.getRegisteredTypes();
  }

  public getSlottedTypes(): SlottedType[] {
    return this.handlerRegistry.getSlottedTypes();
  }

  /**
   * Get a handler for a specific job type
   */
  public getHandler(type: string): JobHandler | undefined {
    return this.handlerRegistry.getHandler(type);
  }

  public getValidator(type: string): JobValidator | undefined {
    return this.handlerRegistry.getValidator(type);
  }

  public finalizeHandlerRegistrations(): readonly JobExecutionRegistration[] {
    return this.handlerRegistry.finalizeRegistrations();
  }

  public getExecutionRegistrations():
    readonly JobExecutionRegistration[] | undefined {
    return this.handlerRegistry.getExecutionRegistrations();
  }

  /**
   * Enqueue a job for processing
   */
  public async enqueue(request: JobQueueEnqueueRequest): Promise<string> {
    if (this.closeSignal.aborted) {
      throw new Error("Cannot enqueue a job after the queue service is closed");
    }

    this.inFlightEnqueues++;
    try {
      return await this.enqueueValidated(request);
    } finally {
      this.inFlightEnqueues--;
      this.closeClientWhenReady();
    }
  }

  private async enqueueValidated(
    request: JobQueueEnqueueRequest,
  ): Promise<string> {
    const { type, data, options } = request;
    const validator = this.handlerRegistry.getValidator(type);
    if (!validator) {
      throw new Error(`No job type declared: ${type}`);
    }

    const parsedData = validator.validateAndParse(data);
    if (parsedData === null) {
      throw new Error(`Invalid job data for type: ${type}`);
    }

    const now = Date.now();
    const id = createId();
    const rootJobId =
      options?.rootJobId ??
      (options?.detached
        ? id
        : this.operationContext.current()?.provenance.rootJobId) ??
      id;
    const provenance = this.createJobProvenance(id, rootJobId, options);
    const metadataInput: JobContextInput = options?.metadata ?? {
      operationType: "data_processing",
    };
    const { provenance: _providedProvenance, ...providedMetadata } =
      metadataInput;
    const fromBrains = peerContentRead();

    const jobData: AtomicJobData = {
      id,
      type,
      data: JSON.stringify(parsedData),
      status: JOB_STATUS.PENDING,
      priority: options?.priority ?? 0,
      maxRetries: options?.maxRetries ?? 3,
      retryCount: 0,
      source: options?.source ?? null,
      metadata: {
        ...providedMetadata,
        ...(options?.deduplicationKey && {
          deduplicationKey: options.deduplicationKey,
        }),
        rootJobId,
        provenance,
        ...(fromBrains.length > 0 && { fromBrains }),
      },
      createdAt: now,
      scheduledFor: options?.delayMs ? now + options.delayMs : now,
      result: null,
      lastError: null,
      startedAt: null,
      completedAt: null,
      brainVersion: this.brainVersion,
    };

    let admissionReservation: ProjectionJobAdmissionReservation | undefined;
    const rollbackAdmissionReservation = (): void => {
      admissionReservation?.rollback();
      admissionReservation = undefined;
    };

    try {
      const decision = await this.repository.enqueueAtomic({
        jobData,
        batchSlot: request.batchSlot,
        strategy: options?.deduplication,
        deduplicationKey: options?.deduplicationKey,
        beforeInsert: async () => {
          admissionReservation =
            await this.projectionAdmission?.reserveJobAdmission(provenance);
        },
        onInsertRollback: rollbackAdmissionReservation,
      });
      admissionReservation?.commit();
      admissionReservation = undefined;

      if (decision.kind === "skipped") {
        this.logger.debug("Skipping duplicate job", {
          type,
          existingJobId: decision.jobId,
        });
      } else if (decision.kind === "coalesced") {
        this.logger.debug("Coalescing with existing job", {
          type,
          existingJobId: decision.jobId,
        });
      } else {
        if (decision.kind === "replaced") {
          this.logger.debug("Replacing duplicate job", {
            type,
            oldJobId: decision.replacedJobId,
          });
        }
        this.logger.debug("Job enqueued", {
          id: decision.jobId,
          type,
          priority: jobData.priority,
          rootJobId: jobData.metadata.rootJobId,
        });
      }

      return decision.jobId;
    } catch (error) {
      rollbackAdmissionReservation();
      this.logger.error("Failed to enqueue job", {
        type,
        error: getErrorMessage(error),
      });
      throw error;
    }
  }

  private createJobProvenance(
    jobId: string,
    rootJobId: string,
    options: JobQueueEnqueueRequest["options"],
  ): OperationProvenance {
    const current = this.operationContext.current();
    const inheritedCandidate =
      options?.metadata.provenance ?? current?.provenance;
    const inherited =
      inheritedCandidate?.rootJobId === rootJobId
        ? inheritedCandidate
        : undefined;
    const currentOperationId =
      current?.provenance.rootJobId === rootJobId
        ? current.operationId
        : undefined;
    const projection = options?.projection;
    const projectionLineage = projection
      ? [...(inherited?.projectionLineage ?? []), projection.id]
      : [...(inherited?.projectionLineage ?? [])];
    const projectionId = projection?.id ?? inherited?.projectionId;

    return OperationProvenanceSchema.parse({
      rootJobId,
      causationId: currentOperationId ?? inherited?.causationId ?? jobId,
      ...(projectionId ? { projectionId } : {}),
      projectionLineage,
      ...(projection?.sourceEntity
        ? { sourceEntity: projection.sourceEntity }
        : inherited?.sourceEntity
          ? { sourceEntity: inherited.sourceEntity }
          : {}),
      derivationDepth: projectionLineage.length,
    });
  }

  /**
   * Dequeue the next executable job. Workers provide explicit ownership;
   * direct administrative callers receive one service-local fallback session.
   * Jobs without a local execution handler remain pending.
   */
  public async dequeue(
    claim?: JobClaimOptions,
    lane?: JobLane,
  ): Promise<JobQueue | null> {
    const slotted = new Set(
      this.handlerRegistry.getSlottedTypes().map(({ type }) => type),
    );
    const executableTypes = this.handlerRegistry
      .getRegisteredTypes()
      .filter((type) =>
        lane ? lane.types.includes(type) : !slotted.has(type),
      );
    if (executableTypes.length === 0) return null;

    const { onTerminalReclaim, ...ownership } =
      claim ?? (await this.getDirectClaimOptions());
    const now = Date.now();
    const job = await this.repository.claimNextReady({
      ...ownership,
      workerSlotId: this.sessionSlotId(
        ownership.workerSlotId,
        ownership.workerSessionId,
      ),
      brainVersion: this.brainVersion,
      now,
      attemptId: createId(),
      executableTypes,
      exclusiveTypes: this.handlerRegistry.getExclusiveTypes(),
    });
    if (!job) return null;
    if (job.status === JOB_STATUS.FAILED) {
      this.logger.warn("Expired attempt failed terminally on reclaim", {
        id: job.id,
        type: job.type,
        retryCount: job.retryCount,
      });
      await onTerminalReclaim?.(job);
      return null;
    }

    this.logger.debug("Job dequeued", {
      id: job.id,
      type: job.type,
      priority: job.priority,
      retryCount: job.retryCount,
      attemptId: job.attemptId,
      workerSlotId: job.workerSlotId,
      workerSessionId: job.workerSessionId,
    });

    return job;
  }

  public async startWorkerSession(
    workerSlotId: string,
    workerSessionId: string,
    workerSessionTimeoutMs: number = DEFAULT_WORKER_SESSION_TIMEOUT_MS,
  ): Promise<void> {
    await this.repository.startWorkerSession(
      this.sessionSlotId(workerSlotId, workerSessionId),
      workerSessionId,
      Date.now(),
      workerSessionTimeoutMs,
      this.brainVersion,
      this.versionedSlotId(workerSlotId),
    );
  }

  public heartbeatWorkerSession(
    workerSlotId: string,
    workerSessionId: string,
    workerSessionTimeoutMs: number = DEFAULT_WORKER_SESSION_TIMEOUT_MS,
  ): Promise<boolean> {
    return this.repository.heartbeatWorkerSession(
      this.sessionSlotId(workerSlotId, workerSessionId),
      workerSessionId,
      Date.now(),
      workerSessionTimeoutMs,
    );
  }

  public endWorkerSession(
    workerSlotId: string,
    workerSessionId: string,
  ): Promise<boolean> {
    return this.repository.endWorkerSession(
      this.sessionSlotId(workerSlotId, workerSessionId),
      workerSessionId,
    );
  }

  /**
   * The stable worker a slot name runs as on this brain version.
   */
  private versionedSlotId(workerSlotId: string): string {
    return this.brainVersion
      ? `${workerSlotId}@${this.brainVersion}`
      : workerSlotId;
  }

  /**
   * Every worker session holds its own slot, `<slot>@<version>#<session>`. A
   * deploy overlaps two containers on one slot name, of two versions or the
   * same one; a shared slot would let the newer worker's session supersede the
   * older one and take its in-flight jobs away instead of letting them finish.
   */
  private sessionSlotId(workerSlotId: string, workerSessionId: string): string {
    return `${this.versionedSlotId(workerSlotId)}#${workerSessionId}`;
  }

  public async renewAttemptLease(
    jobId: string,
    attemptId: string,
    leaseDurationMs: number,
  ): Promise<boolean> {
    if (this.closeSignal.aborted) return false;
    this.inFlightRenewals++;
    try {
      return await this.repository.renewAttemptLease(
        jobId,
        attemptId,
        Date.now(),
        leaseDurationMs,
      );
    } finally {
      this.inFlightRenewals--;
      this.closeClientWhenReady();
    }
  }

  public recordAttemptProgress(
    jobId: string,
    attemptId: string,
    progress: ProgressNotification,
  ): Promise<boolean> {
    return this.repository.recordAttemptProgress(jobId, attemptId, progress);
  }

  /** Mark a job as completed. */
  public complete(
    jobId: string,
    result: unknown,
    attemptId?: string,
  ): Promise<boolean> {
    return this.repository.complete(jobId, result, attemptId);
  }

  /** Update job data (for progress tracking). */
  public update(
    jobId: string,
    data: unknown,
    attemptId?: string,
  ): Promise<boolean> {
    return this.repository.update(jobId, data, attemptId);
  }

  /** Mark a job as failed. */
  public fail(
    jobId: string,
    error: Error,
    attemptId?: string,
  ): Promise<boolean> {
    return this.repository.fail(jobId, error, attemptId);
  }

  public flagForReconciliation(
    jobId: string,
    attemptId: string,
    error: Error,
  ): Promise<boolean> {
    return this.repository.flagForReconciliation(jobId, attemptId, error);
  }

  public listForReconciliation(): AsyncIterable<
    Pick<JobInfo, "id" | "type" | "completedAt">
  > {
    return this.repository.listForReconciliation();
  }

  /** Return an interrupted attempt's job to the queue, its retries intact. */
  public release(jobId: string, attemptId: string): Promise<boolean> {
    return this.repository.release(jobId, attemptId);
  }

  /** Operator-only recovery for an exact retired job with no attempt owner. */
  public retireUnownedActiveJob(
    request: RetireUnownedActiveJobRequest,
  ): Promise<JobInfo | null> {
    return this.repository.retireUnownedActiveJob(request);
  }

  private async getDirectClaimOptions(): Promise<JobClaimOptions> {
    this.directSessionStart ??= this.repository.startWorkerSession(
      this.sessionSlotId(this.directWorkerSlotId, this.directWorkerSessionId),
      this.directWorkerSessionId,
      Date.now(),
      this.directLeaseDurationMs,
      this.brainVersion,
    );
    await this.directSessionStart;
    return {
      workerSlotId: this.directWorkerSlotId,
      workerSessionId: this.directWorkerSessionId,
      leaseDurationMs: this.directLeaseDurationMs,
    };
  }

  /**
   * Get job status by ID
   */
  public async getStatus(jobId: string): Promise<JobInfo | null> {
    return this.repository.getStatus(jobId);
  }

  public async getJobsByRootJobId(rootJobId: string): Promise<JobInfo[]> {
    return this.repository.getJobsByRootJobId(rootJobId);
  }

  public async getStatusByEntityId(entityId: string): Promise<JobInfo | null> {
    return this.repository.getStatusByEntityId(entityId);
  }

  /**
   * Get job queue statistics
   */
  public async getStats(): Promise<JobQueueStats> {
    return this.repository.getStats();
  }

  public getDiagnostics(now?: number): Promise<JobQueueDiagnostics> {
    return this.repository.getDiagnostics(now, {
      types: this.handlerRegistry.getDeclaredTypes(),
      brainVersion: this.brainVersion,
    });
  }

  /**
   * Resolve once no claimable work is pending or processing and none has arrived for
   * `quietMs`. Completing a job can enqueue the next one, so a momentarily
   * empty queue is not a finished queue; the quiet window is what separates
   * the two. The durable rows are the source of truth because other processes
   * enqueue too, so this samples rather than listens.
   */
  public async waitForIdle(options: JobQueueIdleOptions = {}): Promise<void> {
    const quietMs = options.quietMs ?? 250;
    const pollIntervalMs = options.pollIntervalMs ?? 25;
    const deadline = Date.now() + (options.timeoutMs ?? 30_000);

    const settle = async (quietSince: number | null): Promise<void> => {
      options.signal?.throwIfAborted();
      const { totals, unclaimablePending } = await this.getDiagnostics();
      // A job this brain never claims is not work it can settle.
      const pending = totals.pending - unclaimablePending;
      const empty = pending === 0 && totals.processing === 0;
      const since = empty ? (quietSince ?? Date.now()) : null;
      if (since !== null && Date.now() - since >= quietMs) return;
      if (Date.now() >= deadline) {
        throw new Error(
          `Timed out waiting for the job queue to settle: ${pending} pending, ${totals.processing} processing`,
        );
      }
      await Bun.sleep(pollIntervalMs);
      return settle(since);
    };

    return settle(null);
  }

  public getRuntimeUpdates(
    cursor: JobRuntimeUpdateCursor,
    limit: number = 1_000,
  ): Promise<JobRuntimeUpdate[]> {
    return this.repository.getRuntimeUpdates(cursor, limit);
  }

  /**
   * Delete completed jobs older than `olderThanMs` and failed jobs older than
   * `failedOlderThanMs`, except failed jobs a handler reads as lasting state.
   */
  public async cleanup(
    olderThanMs: number,
    failedOlderThanMs: number = olderThanMs,
  ): Promise<number> {
    const deletedCount = await this.repository.cleanup(
      olderThanMs,
      failedOlderThanMs,
      this.handlerRegistry.getFailureRetainingTypes(),
    );

    if (deletedCount > 0) {
      this.logger.info("Cleaned up old jobs", {
        deletedCount,
        olderThanMs,
        failedOlderThanMs,
      });
    }

    return deletedCount;
  }

  /**
   * Get active jobs (pending or processing)
   */
  public async getActiveJobs(types?: string[]): Promise<JobInfo[]> {
    return this.repository.getActiveJobs(types);
  }

  public reserveUnusedArtifact(id: string): Promise<(() => void) | null> {
    return reserveSqliteCondition(
      this.client,
      this.databaseUrl,
      async () => !(await this.repository.activeJobMentions(id)),
    );
  }

  /**
   * Get recent jobs of any status, newest first
   */
  public async getRecentJobs(
    types?: string[],
    limit?: number,
  ): Promise<JobInfo[]> {
    return this.repository.getRecentJobs(types, limit);
  }

  /**
   * Get failed jobs
   */
  public async getFailedJobs(types?: string[]): Promise<JobInfo[]> {
    return this.repository.getFailedJobs(types);
  }
}

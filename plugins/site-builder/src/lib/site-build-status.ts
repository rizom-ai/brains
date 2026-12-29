import {
  SerializedStatusStore,
  type JobInfo,
  type ClassRuntimeState,
  type ServiceClassJobs,
} from "@brains/sdk/internal/service-runtime";
import { z } from "@brains/utils/zod";
import { siteBuildMachine, type SiteBuildState } from "./site-build-machine";

export const siteBuildEnvironmentSchema: z.ZodEnum<{
  preview: "preview";
  production: "production";
}> = z.enum(["preview", "production"]);

export type SiteBuildEnvironment = z.output<typeof siteBuildEnvironmentSchema>;

export const activeSiteBuildSchema: z.ZodObject<{
  jobId: z.ZodOptional<z.ZodString>;
  state: z.ZodEnum<{
    debouncing: "debouncing";
    queued: "queued";
    building: "building";
  }>;
  requestedAt: z.ZodString;
  startedAt: z.ZodOptional<z.ZodString>;
}> = z.object({
  jobId: z.string().optional(),
  state: z.enum(["debouncing", "queued", "building"]),
  requestedAt: z.string().datetime(),
  startedAt: z.string().datetime().optional(),
});

export type ActiveSiteBuild = z.output<typeof activeSiteBuildSchema>;
export type ActiveSiteBuildState = ActiveSiteBuild["state"];

const siteBuildSuccessSchema: z.ZodObject<{
  jobId: z.ZodString;
  completedAt: z.ZodString;
  routesBuilt: z.ZodNumber;
  warnings: z.ZodArray<z.ZodString>;
}> = z.object({
  jobId: z.string(),
  completedAt: z.string().datetime(),
  routesBuilt: z.number().int().nonnegative(),
  warnings: z.array(z.string()),
});

export type SiteBuildSuccess = z.output<typeof siteBuildSuccessSchema>;

const siteBuildFailureSchema: z.ZodObject<{
  jobId: z.ZodString;
  completedAt: z.ZodString;
  message: z.ZodString;
}> = z.object({
  jobId: z.string(),
  completedAt: z.string().datetime(),
  message: z.string(),
});

export type SiteBuildFailure = z.output<typeof siteBuildFailureSchema>;

const siteBuildCancellationSchema: z.ZodObject<{
  jobId: z.ZodString;
  completedAt: z.ZodString;
  message: z.ZodString;
}> = z.object({
  jobId: z.string(),
  completedAt: z.string().datetime(),
  message: z.string(),
});

export type SiteBuildCancellation = z.output<
  typeof siteBuildCancellationSchema
>;

type EnvironmentStatusSchema = z.ZodObject<{
  active: z.ZodOptional<typeof activeSiteBuildSchema>;
  lastSuccess: z.ZodOptional<typeof siteBuildSuccessSchema>;
  lastFailure: z.ZodOptional<typeof siteBuildFailureSchema>;
  lastCancellation: z.ZodOptional<typeof siteBuildCancellationSchema>;
}>;

const environmentStatusSchema: EnvironmentStatusSchema = z.object({
  active: activeSiteBuildSchema.optional(),
  lastSuccess: siteBuildSuccessSchema.optional(),
  lastFailure: siteBuildFailureSchema.optional(),
  lastCancellation: siteBuildCancellationSchema.optional(),
});

/** One environment's build history, as stored: the environment is the key. */
type StoredEnvironmentStatus = z.output<typeof environmentStatusSchema>;

export const siteBuildEnvironmentStatusSchema: z.ZodObject<
  EnvironmentStatusSchema["shape"] & {
    environment: typeof siteBuildEnvironmentSchema;
  }
> = z.object({
  ...environmentStatusSchema.shape,
  environment: siteBuildEnvironmentSchema,
});

export type SiteBuildEnvironmentStatus = z.output<
  typeof siteBuildEnvironmentStatusSchema
>;

export const recentSiteBuildSchema: z.ZodObject<{
  jobId: z.ZodString;
  environment: typeof siteBuildEnvironmentSchema;
  outcome: z.ZodEnum<{
    succeeded: "succeeded";
    failed: "failed";
    cancelled: "cancelled";
    skipped: "skipped";
  }>;
  completedAt: z.ZodString;
  routesBuilt: z.ZodOptional<z.ZodNumber>;
  warnings: z.ZodOptional<z.ZodArray<z.ZodString>>;
  message: z.ZodOptional<z.ZodString>;
}> = z.object({
  jobId: z.string(),
  environment: siteBuildEnvironmentSchema,
  outcome: z.enum(["succeeded", "failed", "cancelled", "skipped"]),
  completedAt: z.string().datetime(),
  routesBuilt: z.number().int().nonnegative().optional(),
  warnings: z.array(z.string()).optional(),
  message: z.string().optional(),
});

export type RecentSiteBuild = z.output<typeof recentSiteBuildSchema>;

const storedSiteBuildStatusSchema: z.ZodObject<{
  preview: EnvironmentStatusSchema;
  production: EnvironmentStatusSchema;
  recentBuilds: z.ZodArray<typeof recentSiteBuildSchema>;
}> = z.object({
  preview: environmentStatusSchema,
  production: environmentStatusSchema,
  recentBuilds: z.array(recentSiteBuildSchema).max(5),
});

type StoredSiteBuildStatus = z.output<typeof storedSiteBuildStatusSchema>;

export interface SiteBuildStatusSnapshot {
  environments: SiteBuildEnvironmentStatus[];
  recentBuilds: RecentSiteBuild[];
}

const terminalJobResultSchema = z.object({
  success: z.boolean(),
  cancelled: z.boolean().optional(),
  skipped: z.boolean().optional(),
  routesBuilt: z.number().int().nonnegative(),
  warnings: z.array(z.string()).optional(),
  errors: z.array(z.string()).optional(),
});

const EMPTY_STATUS: StoredSiteBuildStatus = {
  preview: {},
  production: {},
  recentBuilds: [],
};

const STATUS_KEY = "current";
const STATUS_NAMESPACE = "site-builder.build-status";
const SITE_BUILD_JOB_TYPES = ["site-builder:site-build"];
const RECENT_JOB_SCAN_LIMIT = 10;

const jobEnvironmentSchema = z.object({
  environment: z.enum(["preview", "production"]),
});

type SiteBuildStep = keyof typeof siteBuildMachine.steps;

/** Where a job's build is. Another job's says nothing about it. */
function buildState(
  status: StoredEnvironmentStatus,
  jobId: string,
): SiteBuildState {
  const active = status.active;
  // One without a job yet is the request this job was made for.
  return active && (active.jobId === undefined || active.jobId === jobId)
    ? active.state
    : "idle";
}

/** Move a job's build a step on, unless it is already past it. */
function moveBuild(
  status: StoredEnvironmentStatus,
  jobId: string,
  step: Exclude<SiteBuildStep, "request" | "withdraw">,
  times: { requestedAt?: string; startedAt?: string } = {},
): void {
  const state = siteBuildMachine.next(buildState(status, jobId), step);
  if (state === undefined) return;
  if (state === "idle") {
    delete status.active;
    return;
  }
  status.active = {
    requestedAt:
      status.active?.requestedAt ??
      times.requestedAt ??
      times.startedAt ??
      new Date().toISOString(),
    ...(times.startedAt ? { startedAt: times.startedAt } : {}),
    jobId,
    state,
  };
}

/** When the queue says the job started, or what was recorded of it. */
function startedTimes(
  job: JobInfo,
  recorded?: ActiveSiteBuild,
): { startedAt?: string } {
  const startedAt = job.startedAt
    ? new Date(job.startedAt).toISOString()
    : recorded?.startedAt;
  return startedAt ? { startedAt } : {};
}

/** Drop a request that has no job yet. */
function withdrawRequest(status: StoredEnvironmentStatus): void {
  if (siteBuildMachine.can(status.active?.state ?? "idle", "withdraw"))
    delete status.active;
}

/**
 * Persists a bounded, browser-safe projection of site-build jobs.
 * The job queue remains the execution authority; this service adds site-domain meaning.
 */
export class SiteBuildStatusService {
  private readonly store: SerializedStatusStore<StoredSiteBuildStatus>;
  private readonly jobs: Pick<ServiceClassJobs, "getStatus" | "getRecentJobs">;

  constructor(
    runtimeState: ClassRuntimeState,
    jobs: Pick<ServiceClassJobs, "getStatus" | "getRecentJobs">,
  ) {
    this.store = new SerializedStatusStore({
      runtimeState,
      namespace: STATUS_NAMESPACE,
      key: STATUS_KEY,
      schema: storedSiteBuildStatusSchema,
      createEmpty: (): StoredSiteBuildStatus => structuredClone(EMPTY_STATUS),
    });
    this.jobs = jobs;
  }

  async initialize(): Promise<void> {
    // Reconciling against the job queue is a read-modify-write like any other,
    // so it runs inside the queue rather than racing mutations alongside it.
    await this.store.mutate((state) => this.reconcile(state, true));
  }

  private async reconcile(
    state: StoredSiteBuildStatus,
    clearStaleDebounce: boolean = false,
  ): Promise<void> {
    const environments: SiteBuildEnvironment[] = ["preview", "production"];
    for (const environment of environments) {
      const current = state[environment];
      const active = current.active;
      if (!active) continue;
      if (!active.jobId) {
        // A debounced request without a job only survives inside the process
        // that owns its timer; after a restart nothing can ever queue it.
        if (clearStaleDebounce) withdrawRequest(current);
        continue;
      }

      const job = await this.jobs.getStatus(active.jobId);
      if (!job) {
        // The queue no longer knows this job; keeping the entry would freeze
        // the UI on a phantom build until the next restart.
        moveBuild(current, active.jobId, "end");
        continue;
      }

      if (job.status === "pending") {
        moveBuild(current, job.id, "requeue");
        continue;
      }
      if (job.status === "processing") {
        moveBuild(current, job.id, "start", startedTimes(job, active));
        continue;
      }

      this.applyTerminalJob(state, environment, job);
    }

    await this.reconcileFromQueue(state);
  }

  /**
   * Backstop for lost lifecycle writes: even when no active entry was ever
   * recorded, fold the queue's newest site-build job per environment into the
   * projection — restoring in-flight builds and applying unseen terminal ones.
   */
  private async reconcileFromQueue(
    state: StoredSiteBuildStatus,
  ): Promise<void> {
    const recent = await this.jobs.getRecentJobs(
      SITE_BUILD_JOB_TYPES,
      RECENT_JOB_SCAN_LIMIT,
    );
    const environments: SiteBuildEnvironment[] = ["preview", "production"];
    for (const environment of environments) {
      const latest = recent.find(
        (job) => this.jobEnvironment(job) === environment,
      );
      if (!latest) continue;

      if (latest.status === "pending" || latest.status === "processing") {
        if (state[environment].active) continue;
        moveBuild(
          state[environment],
          latest.id,
          latest.status === "processing" ? "start" : "queue",
          {
            requestedAt: new Date(latest.createdAt).toISOString(),
            ...startedTimes(latest),
          },
        );
        continue;
      }

      if (state.recentBuilds.some((entry) => entry.jobId === latest.id)) {
        continue;
      }
      const completedAt =
        latest.completedAt ?? latest.startedAt ?? latest.createdAt;
      if (this.hasNewerRecordedOutcome(state[environment], completedAt)) {
        continue;
      }
      this.applyTerminalJob(state, environment, latest);
    }
  }

  private jobEnvironment(job: JobInfo): SiteBuildEnvironment | undefined {
    const fromResult = jobEnvironmentSchema.safeParse(job.result);
    if (fromResult.success) return fromResult.data.environment;
    try {
      const fromData = jobEnvironmentSchema.safeParse(JSON.parse(job.data));
      return fromData.success ? fromData.data.environment : undefined;
    } catch {
      return undefined;
    }
  }

  private hasNewerRecordedOutcome(
    status: StoredEnvironmentStatus,
    completedAt: number,
  ): boolean {
    return [
      status.lastSuccess,
      status.lastFailure,
      status.lastCancellation,
    ].some(
      (outcome) =>
        outcome !== undefined && Date.parse(outcome.completedAt) >= completedAt,
    );
  }

  private applyTerminalJob(
    state: StoredSiteBuildStatus,
    environment: SiteBuildEnvironment,
    job: JobInfo,
  ): void {
    const completedAt = new Date(
      job.completedAt ?? job.startedAt ?? job.createdAt,
    ).toISOString();
    if (job.status === "failed") {
      this.applyFailure(
        state,
        environment,
        job.id,
        completedAt,
        job.lastError ?? "Site build failed",
      );
      return;
    }

    const result = terminalJobResultSchema.safeParse(job.result);
    if (result.success && result.data.cancelled) {
      this.applyCancellation(
        state,
        environment,
        job.id,
        completedAt,
        result.data.errors?.join("; ") ?? "Site build cancelled",
      );
    } else if (result.success && result.data.success && result.data.skipped) {
      this.applySkipped(
        state,
        environment,
        job.id,
        completedAt,
        result.data.routesBuilt,
      );
    } else if (result.success && result.data.success) {
      this.applySuccess(
        state,
        environment,
        job.id,
        completedAt,
        result.data.routesBuilt,
        result.data.warnings ?? [],
      );
    } else {
      const message = result.success
        ? (result.data.errors?.join("; ") ?? "Site build failed")
        : "Site build completed without a readable result";
      this.applyFailure(state, environment, job.id, completedAt, message);
    }
  }

  markRequested(
    environment: SiteBuildEnvironment,
    requestedAt: string = new Date().toISOString(),
  ): Promise<void> {
    return this.mutate((state: StoredSiteBuildStatus) => {
      const status = state[environment];
      const from = status.active?.state ?? "idle";
      if (siteBuildMachine.can(from, "request"))
        status.active = { state: "debouncing", requestedAt };
    });
  }

  markQueued(environment: SiteBuildEnvironment, jobId: string): Promise<void> {
    return this.mutate((state: StoredSiteBuildStatus) => {
      moveBuild(state[environment], jobId, "queue");
    });
  }

  markBuilding(
    environment: SiteBuildEnvironment,
    jobId: string,
    startedAt: string = new Date().toISOString(),
  ): Promise<void> {
    return this.mutate((state: StoredSiteBuildStatus) => {
      moveBuild(state[environment], jobId, "start", { startedAt });
    });
  }

  markSuccess(
    environment: SiteBuildEnvironment,
    jobId: string,
    routesBuilt: number,
    warnings: string[],
    completedAt: string = new Date().toISOString(),
  ): Promise<void> {
    return this.mutate((state: StoredSiteBuildStatus) => {
      this.applySuccess(
        state,
        environment,
        jobId,
        completedAt,
        routesBuilt,
        warnings,
      );
    });
  }

  markSkipped(
    environment: SiteBuildEnvironment,
    jobId: string,
    routesBuilt: number,
    completedAt: string = new Date().toISOString(),
  ): Promise<void> {
    return this.mutate((state: StoredSiteBuildStatus) => {
      this.applySkipped(state, environment, jobId, completedAt, routesBuilt);
    });
  }

  markCancelled(
    environment: SiteBuildEnvironment,
    jobId: string,
    message: string,
    completedAt: string = new Date().toISOString(),
  ): Promise<void> {
    return this.mutate((state: StoredSiteBuildStatus) => {
      this.applyCancellation(state, environment, jobId, completedAt, message);
    });
  }

  markFailure(
    environment: SiteBuildEnvironment,
    jobId: string,
    message: string,
    completedAt: string = new Date().toISOString(),
  ): Promise<void> {
    return this.mutate((state: StoredSiteBuildStatus) => {
      this.applyFailure(state, environment, jobId, completedAt, message);
    });
  }

  /** Whether the environment's last recorded build failed: no success since. */
  async hasUnresolvedFailure(
    environment: SiteBuildEnvironment,
  ): Promise<boolean> {
    const state = await this.store.snapshot();
    return state[environment].lastFailure !== undefined;
  }

  /** The build asked for will not be made, as it could not be queued. */
  withdrawRequest(environment: SiteBuildEnvironment): Promise<void> {
    return this.mutate((state: StoredSiteBuildStatus) => {
      withdrawRequest(state[environment]);
    });
  }

  async getSnapshot(): Promise<SiteBuildStatusSnapshot> {
    await this.store.mutate((state) => this.reconcile(state));
    const state = await this.store.snapshot();
    return {
      environments: [
        { environment: "preview", ...state.preview },
        { environment: "production", ...state.production },
      ],
      recentBuilds: state.recentBuilds,
    };
  }

  private mutate(
    mutation: (state: StoredSiteBuildStatus) => void,
  ): Promise<void> {
    return this.store.mutate(mutation);
  }

  private applySuccess(
    state: StoredSiteBuildStatus,
    environment: SiteBuildEnvironment,
    jobId: string,
    completedAt: string,
    routesBuilt: number,
    warnings: string[],
  ): void {
    const success: SiteBuildSuccess = {
      jobId,
      completedAt,
      routesBuilt,
      warnings,
    };
    state[environment].lastSuccess = success;
    delete state[environment].lastFailure;
    delete state[environment].lastCancellation;
    moveBuild(state[environment], jobId, "end");
    this.prependRecent(state, {
      jobId,
      environment,
      outcome: "succeeded",
      completedAt,
      routesBuilt,
      warnings,
    });
  }

  private applySkipped(
    state: StoredSiteBuildStatus,
    environment: SiteBuildEnvironment,
    jobId: string,
    completedAt: string,
    routesBuilt: number,
  ): void {
    moveBuild(state[environment], jobId, "end");
    this.prependRecent(state, {
      jobId,
      environment,
      outcome: "skipped",
      completedAt,
      routesBuilt,
      message: "Site inputs were unchanged; no render was published",
    });
  }

  private applyFailure(
    state: StoredSiteBuildStatus,
    environment: SiteBuildEnvironment,
    jobId: string,
    completedAt: string,
    message: string,
  ): void {
    const failure: SiteBuildFailure = { jobId, completedAt, message };
    state[environment].lastFailure = failure;
    delete state[environment].lastCancellation;
    moveBuild(state[environment], jobId, "end");
    this.prependRecent(state, {
      jobId,
      environment,
      outcome: "failed",
      completedAt,
      message,
    });
  }

  private applyCancellation(
    state: StoredSiteBuildStatus,
    environment: SiteBuildEnvironment,
    jobId: string,
    completedAt: string,
    message: string,
  ): void {
    // A failure before it stands: nothing was rendered since.
    state[environment].lastCancellation = { jobId, completedAt, message };
    moveBuild(state[environment], jobId, "end");
    this.prependRecent(state, {
      jobId,
      environment,
      outcome: "cancelled",
      completedAt,
      message,
    });
  }

  private prependRecent(
    state: StoredSiteBuildStatus,
    build: RecentSiteBuild,
  ): void {
    state.recentBuilds = [
      build,
      ...state.recentBuilds.filter((entry) => entry.jobId !== build.jobId),
    ].slice(0, 5);
  }
}

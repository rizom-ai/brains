import type { DirectorySyncCore } from "./sync-context";
import {
  SerializedStatusStore,
  type RuntimeHealthCheck,
  type ClassRuntimeState,
  type ClassRuntimeStateStore,
} from "@brains/sdk/internal/service-runtime";
import { createId } from "@brains/utils/id";
import type { Logger } from "@brains/utils/logger";
import { z } from "@brains/utils/zod";
import { isAbsolute, relative } from "path";
import { isPresent } from "./content-links";
import type { ExportResult, ImportResult } from "../types";
import { DEFAULT_GIT_TIMEOUT_MS } from "./git-options";
import {
  directorySyncRunMachine,
  directorySyncRunOutcomeSchema,
  directorySyncRunStateSchema,
  type DirectorySyncRunOutcome,
  type DirectorySyncRunState,
} from "./directory-sync-run-machine";
import {
  failingPullHealth,
  isFailingSyncKind,
  noteFailedSync,
  syncFailuresSchema,
  type FailingSyncKind,
} from "./sync-failures";
import {
  directorySyncIssueSchema,
  isImportIssue,
  isLookedAt,
  MAX_ISSUE_PATH_LENGTH,
  sanitizeMessage,
  standingKind,
  type DirectorySyncIssue,
  type DirectorySyncIssueKind,
} from "./sync-issues";

const runSourceSchema: z.ZodEnum<{
  manual: "manual";
  periodic: "periodic";
  watcher: "watcher";
  save: "save";
  startup: "startup";
}> = z.enum(["manual", "periodic", "watcher", "save", "startup"]);
export type DirectorySyncRunSource = z.output<typeof runSourceSchema>;

type RunMetricsSchema = z.ZodObject<{
  imported: z.ZodNumber;
  skipped: z.ZodNumber;
  failed: z.ZodNumber;
  quarantined: z.ZodNumber;
  exported: z.ZodNumber;
}>;
const runMetricsSchema: RunMetricsSchema = z.object({
  imported: z.number().int().nonnegative(),
  skipped: z.number().int().nonnegative(),
  failed: z.number().int().nonnegative(),
  quarantined: z.number().int().nonnegative(),
  exported: z.number().int().nonnegative(),
});
export type DirectorySyncRunMetrics = z.output<typeof runMetricsSchema>;

type ActiveRunSchema = z.ZodObject<
  RunMetricsSchema["shape"] & {
    id: z.ZodString;
    source: typeof runSourceSchema;
    state: typeof directorySyncRunStateSchema;
    startedAt: z.ZodString;
    lastProgressAt: z.ZodString;
    jobId: z.ZodOptional<z.ZodString>;
    batchId: z.ZodOptional<z.ZodString>;
  }
>;
/** Runs recorded before lastProgressAt existed read as progressing at their start. */
export const activeDirectorySyncRunSchema: z.ZodPreprocess<ActiveRunSchema> =
  z.preprocess(
    (input) => {
      if (
        typeof input !== "object" ||
        input === null ||
        "lastProgressAt" in input ||
        !("startedAt" in input) ||
        typeof input.startedAt !== "string"
      ) {
        return input;
      }
      return { ...input, lastProgressAt: input.startedAt };
    },
    z.object({
      id: z.string().min(1),
      source: runSourceSchema,
      state: directorySyncRunStateSchema,
      startedAt: z.string().datetime(),
      lastProgressAt: z.string().datetime(),
      jobId: z.string().min(1).optional(),
      batchId: z.string().min(1).optional(),
      ...runMetricsSchema.shape,
    }),
  );
export type ActiveDirectorySyncRun = z.output<
  typeof activeDirectorySyncRunSchema
>;

export const recentDirectorySyncRunSchema: z.ZodObject<
  RunMetricsSchema["shape"] & {
    id: z.ZodString;
    source: typeof runSourceSchema;
    outcome: typeof directorySyncRunOutcomeSchema;
    startedAt: z.ZodString;
    completedAt: z.ZodString;
    summary: z.ZodString;
  }
> = z.object({
  id: z.string().min(1),
  source: runSourceSchema,
  outcome: directorySyncRunOutcomeSchema,
  startedAt: z.string().datetime(),
  completedAt: z.string().datetime(),
  summary: z.string().min(1).max(240),
  ...runMetricsSchema.shape,
});
export type RecentDirectorySyncRun = z.output<
  typeof recentDirectorySyncRunSchema
>;

const storedStatusSchema: z.ZodObject<{
  activeRun: z.ZodOptional<typeof activeDirectorySyncRunSchema>;
  recentRuns: z.ZodArray<typeof recentDirectorySyncRunSchema>;
  lastStartupRun: z.ZodOptional<typeof recentDirectorySyncRunSchema>;
  issues: z.ZodArray<typeof directorySyncIssueSchema>;
  failures: z.ZodDefault<typeof syncFailuresSchema>;
}> = z.object({
  activeRun: activeDirectorySyncRunSchema.optional(),
  recentRuns: z.array(recentDirectorySyncRunSchema).max(5),
  // Kept apart from the five recent runs, which periodic syncs push it out of.
  lastStartupRun: recentDirectorySyncRunSchema.optional(),
  issues: z.array(directorySyncIssueSchema),
  // Kept apart from the issues, of which only the most recent are kept.
  failures: syncFailuresSchema.default(() => ({})),
});
export type DirectorySyncOperationSnapshot = z.output<
  typeof storedStatusSchema
>;

const syncRequestResultSchema = z.object({
  gitPulled: z.literal(true),
  batchQueued: z.boolean(),
  batchId: z.string().optional(),
  importOperations: z.number().int().nonnegative().optional(),
  totalFiles: z.number().int().nonnegative().optional(),
});

const EMPTY_METRICS: DirectorySyncRunMetrics = {
  imported: 0,
  skipped: 0,
  failed: 0,
  quarantined: 0,
  exported: 0,
};
const EMPTY_STATUS: DirectorySyncOperationSnapshot = {
  recentRuns: [],
  issues: [],
  failures: {},
};
const progressSchema = z.object({
  lastProgressAt: z.string().datetime(),
});

const STATUS_NAMESPACE = "directory-sync.operation-status";
const STATUS_KEY = "current";
const PROGRESS_NAMESPACE = "directory-sync.operation-progress";
const DEFAULT_PROGRESS_PERSISTENCE_INTERVAL_MS = 1_000;
const DEFAULT_STALE_GRACE_MS = 30_000;

/** The import job a result is from. */
export interface ImportJob {
  /** The files it was given; none when it was given every file. */
  paths: string[] | undefined;
  /** The batch it is part of; none for a watched change's own job. */
  batchId: string | undefined;
}

export interface DirectorySyncOperationStatusOptions {
  now?: (() => number) | undefined;
  inactivityTimeoutMs?: number | undefined;
  staleGraceMs?: number | undefined;
  progressPersistenceIntervalMs?: number | undefined;
  /** The extension a type's files take in the form the store writes. */
  fileExtension?: ((entityType: string) => string) | undefined;
}

/**
 * Bounded, browser-safe operational history for directory-sync.
 * Jobs and batches remain execution authority; this service gives them sync-domain meaning.
 */
export class DirectorySyncOperationStatusService {
  private readonly store: SerializedStatusStore<DirectorySyncOperationSnapshot>;
  private readonly progressStore: ClassRuntimeStateStore<
    z.infer<typeof progressSchema>
  >;
  private readonly fileExtension: (entityType: string) => string;
  private readonly jobs: Pick<
    DirectorySyncCore["jobs"],
    "getStatus" | "getBatchStatus"
  >;
  private readonly logger: Logger;
  private readonly now: () => number;
  private readonly inactivityTimeoutMs: number;
  private readonly staleGraceMs: number;
  private readonly progressPersistenceIntervalMs: number;
  private readonly lastProgressPersistence = new Map<string, number>();
  private syncPath: string;

  constructor(
    runtimeState: ClassRuntimeState,
    jobs: DirectorySyncCore["jobs"],
    logger: Logger,
    syncPath: string,
    options: DirectorySyncOperationStatusOptions = {},
  ) {
    this.store = new SerializedStatusStore({
      runtimeState,
      namespace: STATUS_NAMESPACE,
      key: STATUS_KEY,
      schema: storedStatusSchema,
      createEmpty: (): DirectorySyncOperationSnapshot =>
        structuredClone(EMPTY_STATUS),
    });
    this.progressStore = runtimeState.scoped({
      namespace: PROGRESS_NAMESPACE,
      schema: progressSchema,
    });
    this.jobs = jobs;
    this.logger = logger;
    this.syncPath = syncPath;
    this.now = options.now ?? Date.now;
    this.fileExtension = options.fileExtension ?? ((): string => ".md");
    this.inactivityTimeoutMs =
      options.inactivityTimeoutMs ?? DEFAULT_GIT_TIMEOUT_MS;
    this.staleGraceMs = options.staleGraceMs ?? DEFAULT_STALE_GRACE_MS;
    this.progressPersistenceIntervalMs =
      options.progressPersistenceIntervalMs ??
      DEFAULT_PROGRESS_PERSISTENCE_INTERVAL_MS;
  }

  setSyncPath(syncPath: string): void {
    this.syncPath = syncPath;
  }

  /**
   * Only the serving process owns sync reconciliation. A worker can see
   * durable batch status too, but must not settle another process's run.
   */
  async initialize(options?: {
    executionOnly?: boolean;
  }): Promise<ActiveDirectorySyncRun | undefined> {
    if (options?.executionOnly) return undefined;
    const status = await this.store.snapshot();
    if (
      status.activeRun &&
      !status.activeRun.jobId &&
      !status.activeRun.batchId
    ) {
      if (status.activeRun.state === "pulling") {
        return this.withEffectiveProgress(status.activeRun);
      }
      await this.clearRun(status.activeRun.id);
      return undefined;
    }
    await this.reconcile();
    return undefined;
  }

  /**
   * Start a run, unless one is active still. One whose job or batch ended
   * without anybody reading the status since is settled here, and makes way.
   */
  async startRun(
    source: DirectorySyncRunSource,
    state: DirectorySyncRunState,
  ): Promise<string | undefined> {
    await this.reconcile();
    const id = createId();
    const now = this.now();
    return this.mutate((status) => {
      if (status.activeRun) return undefined;
      const timestamp = new Date(now).toISOString();
      status.activeRun = {
        id,
        source,
        state,
        startedAt: timestamp,
        lastProgressAt: timestamp,
        ...EMPTY_METRICS,
      };
      this.lastProgressPersistence.set(id, now);
      return id;
    });
  }

  /** The run's pull is over, and its files are being looked at. */
  markScanning(runId: string): Promise<void> {
    return this.enterPhase(runId, "scan");
  }

  /**
   * Move the run on, while it is still the active one and its phase allows
   * the step; one that does not is left as it is.
   */
  private enterPhase(
    runId: string,
    step: "pull" | "scan" | "import",
    change: (active: ActiveDirectorySyncRun) => void = (): void => {},
  ): Promise<void> {
    const now = this.now();
    return this.mutate((status) => {
      const active = status.activeRun;
      if (active?.id !== runId) return;
      const state = directorySyncRunStateSchema.safeParse(
        directorySyncRunMachine.next(active.state, step),
      );
      if (!state.success) return;
      if (state.data !== "pulling") this.leavePulling(status, active);
      change(active);
      active.state = state.data;
      active.lastProgressAt = new Date(now).toISOString();
      this.lastProgressPersistence.set(runId, now);
    });
  }

  async markProgress(runId: string): Promise<void> {
    const now = this.now();
    const lastPersisted = this.lastProgressPersistence.get(runId);
    if (
      lastPersisted !== undefined &&
      now - lastPersisted < this.progressPersistenceIntervalMs
    ) {
      return;
    }
    this.lastProgressPersistence.set(runId, now);
    await this.progressStore.set(runId, {
      lastProgressAt: new Date(now).toISOString(),
    });
  }

  createProgressObserver(runId: string): () => void {
    return (): void => {
      void this.markProgress(runId).catch((error: unknown) => {
        this.logger.debug("Unable to persist directory Git progress", {
          error,
        });
      });
    };
  }

  attachJob(runId: string, jobId: string): Promise<void> {
    return this.enterPhase(runId, "pull", (active) => {
      active.jobId = jobId;
    });
  }

  attachBatch(runId: string, batchId: string): Promise<void> {
    return this.enterPhase(runId, "import", (active) => {
      delete active.jobId;
      active.batchId = batchId;
    });
  }

  /**
   * Record what an import job did. It counts towards the run it is part of,
   * and settles the standing issues of its own files: those it reports
   * again stand, and the others imported. Another job's files keep theirs,
   * unless the file is gone and will never import.
   */
  async addImportResult(result: ImportResult, job?: ImportJob): Promise<void> {
    const now = this.now();
    const covered =
      job?.paths && new Set(job.paths.map((path) => this.safePath(path)));
    const gone = covered ? await this.missingIssueFiles() : new Set<string>();
    return this.mutate((status) => {
      if (status.activeRun && isPartOf(status.activeRun, job)) {
        status.activeRun.imported += result.imported;
        status.activeRun.skipped += result.skipped;
        status.activeRun.failed += result.failed;
        status.activeRun.quarantined += result.quarantined;
        status.activeRun.lastProgressAt = new Date(now).toISOString();
        this.lastProgressPersistence.set(status.activeRun.id, now);
      }

      const issueInputs: Array<{
        kind: DirectorySyncIssueKind;
        path?: string;
        message: string;
      }> = [
        ...(result.issues ?? []).map((issue) => ({
          kind: "import" as const,
          path: this.safePath(issue.path),
          message: issue.message,
        })),
        ...result.errors.map((error) => ({
          kind: "import" as const,
          path: this.safePath(error.path),
          message: error.error,
        })),
        ...result.quarantinedFiles.map((path) => ({
          kind: "quarantined" as const,
          path: this.safePath(path),
          message: "File was quarantined because it could not be imported",
        })),
      ];

      status.issues = status.issues.filter(
        (issue) =>
          !isImportIssue(issue) ||
          (covered &&
            (issue.path === undefined ||
              (!isLookedAt(issue, covered, status.activeRun?.startedAt) &&
                !gone.has(issue.path)))),
      );
      for (const issue of issueInputs) this.prependIssue(status, issue);
    });
  }

  /** The files import issues stand for that are not there any more. */
  private async missingIssueFiles(): Promise<Set<string>> {
    const { issues } = await this.store.snapshot();
    const paths = issues
      .filter(isImportIssue)
      .flatMap(({ path }) => (path === undefined ? [] : [path]));
    const present = await Promise.all(
      paths.map(async (path) => {
        // One held aside carries its file's name with a suffix.
        return (
          (await isPresent(this.syncPath, path)) ||
          isPresent(this.syncPath, `${path}.invalid`)
        );
      }),
    );
    return new Set(paths.filter((_, index) => !present[index]));
  }

  /**
   * An export of these entity types, or of all of them, looked at every file
   * it covers: those it could not write are problems, and the others none.
   */
  addExportResult(
    result: ExportResult,
    entityTypes?: readonly string[],
  ): Promise<void> {
    const now = this.now();
    return this.mutate((status) => {
      if (status.activeRun) {
        status.activeRun.exported += result.exported;
        status.activeRun.failed += result.failed;
        status.activeRun.lastProgressAt = new Date(now).toISOString();
        this.lastProgressPersistence.set(status.activeRun.id, now);
      }
      status.issues = status.issues.filter(({ kind, path }) => {
        if (kind !== "export") return true;
        if (path === undefined) return result.errors.length > 0;
        return (
          entityTypes !== undefined &&
          !entityTypes.some((type) => path.startsWith(`${type}/`))
        );
      });
      for (const error of result.errors) {
        this.prependIssue(status, {
          kind: "export",
          path: this.exportPath(error),
          message: error.error,
        });
      }
    });
  }

  recordIssue(input: {
    kind: DirectorySyncIssueKind;
    path?: string | undefined;
    message: string;
  }): Promise<void> {
    return this.mutate((status) =>
      this.prependIssue(status, { ...input, kind: standingKind(input) }),
    );
  }

  /** A pull failed while another run was active: it stands on its own. */
  recordFailedPull(message: string): Promise<void> {
    return this.mutate((status) =>
      this.failSync(status, { kind: "git", message }),
    );
  }

  clearIssues(kinds: DirectorySyncIssueKind[]): Promise<void> {
    return this.mutate((status) => {
      status.issues = status.issues.filter(
        (issue) => !kinds.includes(issue.kind),
      );
      for (const kind of kinds.filter(isFailingSyncKind))
        delete status.failures[kind];
    });
  }

  /** An entity's file is written, or gone with it: neither is a problem. */
  clearEntityIssues(entity: {
    entityType: string;
    entityId: string;
  }): Promise<void> {
    const settled = [
      placementIssueId(entity),
      `export:${this.exportPath(entity)}`,
    ];
    return this.mutate((status) => {
      status.issues = status.issues.filter(({ id }) => !settled.includes(id));
    });
  }

  /**
   * Entities whose files could not be changed: each a problem until it is, in
   * place of an earlier refusal of its name or place, which no longer holds.
   */
  recordExportFailures(
    failures: Array<{ entityType: string; entityId: string; message: string }>,
  ): Promise<void> {
    const refusals = failures.map(placementIssueId);
    return this.mutate((status) => {
      status.issues = status.issues.filter(({ id }) => !refusals.includes(id));
      for (const failure of failures) {
        this.prependIssue(status, {
          kind: "export",
          path: this.exportPath(failure),
          message: failure.message,
        });
      }
    });
  }

  /**
   * Every change waiting to be exported is, but for those with a problem of
   * their own. A file an earlier export could not write was not among them
   * unless it was written now. Only a push reached the repository, and it is
   * refused while the repository is ahead.
   */
  exportsDrained(pushed: boolean): Promise<void> {
    return this.mutate((status) => {
      status.issues = status.issues.filter(
        ({ kind, path }) => kind !== "export" || path !== undefined,
      );
      if (pushed) this.settleSyncs(status, "git");
    });
  }

  private exportPath(entity: { entityType: string; entityId: string }): string {
    return this.safePath(
      `${entity.entityType}/${entity.entityId}${this.fileExtension(entity.entityType)}`,
    );
  }

  completeRun(runId: string, summary: string): Promise<void> {
    return this.finishRun(runId, summary);
  }

  async clearRun(runId: string): Promise<void> {
    await this.mutate((status) => {
      const active = status.activeRun;
      if (active?.id !== runId) return;
      if (directorySyncRunMachine.can(active.state, "clear"))
        delete status.activeRun;
    });
    await this.clearProgress(runId);
  }

  async failRun(
    runId: string,
    message: string,
    kind: DirectorySyncIssueKind = "git",
  ): Promise<void> {
    await this.mutate((status) => {
      const active = status.activeRun;
      if (active?.id !== runId) return;
      this.endRun(status, active, "fail", sanitizeMessage(message));
      this.failSync(status, { kind, message });
    });
    await this.clearProgress(runId);
  }

  async finishInterruptedPull(
    runId: string,
    recovery: { recovered: boolean; message: string },
  ): Promise<void> {
    await this.mutate((status) => {
      const active = status.activeRun;
      if (active?.id !== runId || active.state !== "pulling") return;
      const issue = { kind: "git", message: recovery.message } as const;
      this.endRun(
        status,
        active,
        recovery.recovered ? "attend" : "fail",
        sanitizeMessage(issue.message),
      );
      if (recovery.recovered) this.prependIssue(status, issue);
      else this.failSync(status, issue);
    });
    await this.clearProgress(runId);
  }

  recordTerminal(
    source: DirectorySyncRunSource,
    outcome: DirectorySyncRunOutcome,
    summary: string,
    metrics: Partial<DirectorySyncRunMetrics> = {},
  ): Promise<void> {
    return this.mutate((status) => {
      const now = new Date(this.now()).toISOString();
      this.prependRecent(
        status,
        {
          id: createId(),
          source,
          startedAt: now,
          ...EMPTY_METRICS,
          ...metrics,
        },
        outcome,
        summary,
      );
    });
  }

  async reconcile(): Promise<void> {
    const status = await this.store.snapshot();
    const active = status.activeRun;
    if (!active) return;

    try {
      if (active.jobId) {
        const job = await this.jobs.getStatus(active.jobId);
        if (!job) {
          await this.failRun(
            active.id,
            "The active sync job could not be found after restart",
            "source",
          );
          return;
        }
        if (job.status === "pending" || job.status === "processing") {
          return;
        }
        if (job.status === "failed") {
          await this.failRun(
            active.id,
            job.lastError ?? "Git-backed sync failed",
          );
          return;
        }

        const result = syncRequestResultSchema.safeParse(
          parseStoredJobResult(job.result),
        );
        if (!result.success) {
          await this.failRun(
            active.id,
            "Sync job completed without a readable result",
            "source",
          );
          return;
        }
        if (result.data.batchQueued && result.data.batchId) {
          await this.attachBatch(active.id, result.data.batchId);
          return await this.reconcile();
        }
        await this.completeRun(active.id, "Remote checked; no files to import");
        return;
      }

      if (active.batchId) {
        const batch = await this.jobs.getBatchStatus(active.batchId);
        if (!batch) {
          await this.failRun(
            active.id,
            "The active sync batch could not be recovered after restart",
            "source",
          );
          return;
        }
        if (batch.status === "pending" || batch.status === "processing") {
          return;
        }
        if (batch.status === "failed") {
          await this.failRun(
            active.id,
            batch.errors.join("; ") || "Directory import batch failed",
            "import",
          );
          return;
        }
        await this.completeRun(
          active.id,
          `${batch.completedOperations} sync operations completed`,
        );
      }
    } catch (error) {
      this.logger.debug("Unable to reconcile directory sync operation", {
        error,
      });
    }
  }

  /**
   * Why the configured repository is not connected, while a refusal stands:
   * recorded by the start that refused it, or by the sync that did.
   */
  async connectionRefusal(): Promise<string | undefined> {
    const status = await this.store.snapshot();
    return status.issues.find((issue) => issue.kind === "connection")?.message;
  }

  async getSnapshot(): Promise<DirectorySyncOperationSnapshot> {
    await this.reconcile();
    const status = await this.store.snapshot();
    if (status.activeRun) {
      status.activeRun = await this.withEffectiveProgress(status.activeRun);
    }
    return status;
  }

  async getOperationalHealth(): Promise<Omit<RuntimeHealthCheck, "name">> {
    const status = await this.store.snapshot();
    const moving = failingPullHealth(status.failures) ?? healthyGitProgress();
    if (status.activeRun?.state !== "pulling") return moving;

    const active = await this.withEffectiveProgress(status.activeRun);
    if (active.jobId) {
      const job = await this.jobs.getStatus(active.jobId);
      if (job?.status !== "processing") return moving;
    }
    const inactivityMs = Math.max(
      0,
      this.now() - Date.parse(active.lastProgressAt),
    );
    const staleAfterMs = this.inactivityTimeoutMs + this.staleGraceMs;
    if (inactivityMs <= staleAfterMs) return moving;

    return {
      status: "degraded",
      message: `Directory Git pull has made no progress for ${inactivityMs}ms`,
      details: {
        runId: active.id,
        source: active.source,
        state: active.state,
        lastProgressAt: active.lastProgressAt,
        inactivityMs,
        staleAfterMs,
      },
    };
  }

  private async finishRun(runId: string, summary: string): Promise<void> {
    await this.mutate((status) => {
      const active = status.activeRun;
      if (active?.id !== runId) return;
      this.leavePulling(status, active);
      const clean = active.failed === 0 && active.quarantined === 0;
      this.endRun(status, active, clean ? "succeed" : "attend", summary);
      if (!clean) return;
      this.settleSyncs(status, "source");
      // A pull of its own settled the repository's trouble. Without one, as
      // on a brain that lost its repository, a whole sync settles what it
      // found; a watched change tells nothing of the repository.
      if (active.source !== "watcher")
        this.settleSyncs(status, "git", active.startedAt);
      status.issues = status.issues.filter(
        (issue) =>
          // An import that stopped names no file: every file of a batch
          // imported since is what tells that it is over.
          !(
            active.batchId !== undefined &&
            isImportIssue(issue) &&
            issue.path === undefined
          ),
      );
    });
    await this.clearProgress(runId);
  }

  /** The active run is over: it joins the recent ones with its outcome. */
  private endRun(
    status: DirectorySyncOperationSnapshot,
    active: ActiveDirectorySyncRun,
    step: "succeed" | "attend" | "fail",
    summary: string,
  ): void {
    const outcome = directorySyncRunOutcomeSchema.parse(
      directorySyncRunMachine.take(active.state, step),
    );
    this.prependRecent(status, active, outcome, summary);
    delete status.activeRun;
  }

  private mutate<T>(
    mutation: (status: DirectorySyncOperationSnapshot) => T,
  ): Promise<T> {
    return this.store.mutate(mutation);
  }

  private prependRecent(
    status: DirectorySyncOperationSnapshot,
    active: Omit<ActiveDirectorySyncRun, "state" | "lastProgressAt">,
    outcome: DirectorySyncRunOutcome,
    summary: string,
  ): void {
    const recent: RecentDirectorySyncRun = {
      id: active.id,
      source: active.source,
      outcome,
      startedAt: active.startedAt,
      completedAt: new Date(this.now()).toISOString(),
      summary: sanitizeMessage(summary, 240),
      imported: active.imported,
      skipped: active.skipped,
      failed: active.failed,
      quarantined: active.quarantined,
      exported: active.exported,
    };
    status.recentRuns = [
      recent,
      ...status.recentRuns.filter((run) => run.id !== recent.id),
    ].slice(0, 5);
    if (recent.source === "startup") status.lastStartupRun = recent;
  }

  /** A sync failed: its reason joins the issues, and its time the failures. */
  private failSync(
    status: DirectorySyncOperationSnapshot,
    input: { kind: DirectorySyncIssueKind; message: string },
  ): void {
    const kind = standingKind(input);
    this.prependIssue(status, { kind, message: input.message });
    if (isFailingSyncKind(kind))
      noteFailedSync(status.failures, kind, new Date(this.now()).toISOString());
  }

  /** A sync of this kind worked, so the ones that failed up to then are over. */
  private settleSyncs(
    status: DirectorySyncOperationSnapshot,
    kind: FailingSyncKind,
    until?: string,
  ): void {
    const over = (at: string): boolean => until === undefined || at <= until;
    status.issues = status.issues.filter(
      (issue) => issue.kind !== kind || !over(issue.occurredAt),
    );
    const failing = status.failures[kind];
    if (failing && over(failing.latest)) delete status.failures[kind];
  }

  /**
   * A Git run leaving its pull without failing reached the repository and
   * connected it, so neither a refusal a sync recorded nor an earlier failure
   * stands. Only Git runs pull, and a refused start runs without Git, so its
   * refusal stays.
   */
  private leavePulling(
    status: DirectorySyncOperationSnapshot,
    active: ActiveDirectorySyncRun,
  ): void {
    if (active.state !== "pulling") return;
    this.settleSyncs(status, "git");
    status.issues = status.issues.filter(
      (issue) => issue.kind !== "connection",
    );
  }

  private prependIssue(
    status: DirectorySyncOperationSnapshot,
    input: {
      kind: DirectorySyncIssueKind;
      path?: string | undefined;
      message: string;
    },
  ): void {
    // Placement keys are opaque <type>/<id> identities, not filesystem paths.
    const safePath = input.path
      ? input.kind === "placement"
        ? input.path
        : this.safePath(input.path)
      : undefined;
    const issue: DirectorySyncIssue = {
      id: `${input.kind}:${safePath ?? sanitizeMessage(input.message, 80)}`,
      kind: input.kind,
      // The id tells two issues apart; the path is for reading.
      ...(safePath ? { path: safePath.slice(0, MAX_ISSUE_PATH_LENGTH) } : {}),
      message: sanitizeMessage(input.message),
      occurredAt: new Date(this.now()).toISOString(),
    };
    const issues = [
      issue,
      ...status.issues.filter((candidate) => candidate.id !== issue.id),
    ];
    // Recent operational diagnostics stay bounded; standing placement issues
    // remain until their entity exports or its deletion is processed, and a
    // refused connection until a start connects.
    let recent = 0;
    status.issues = issues.filter(
      (candidate) =>
        candidate.kind === "placement" ||
        candidate.kind === "connection" ||
        recent++ < 8,
    );
  }

  private async withEffectiveProgress(
    active: ActiveDirectorySyncRun,
  ): Promise<ActiveDirectorySyncRun> {
    const progress = await this.progressStore.get(active.id);
    if (
      !progress ||
      Date.parse(progress.lastProgressAt) <= Date.parse(active.lastProgressAt)
    ) {
      return active;
    }
    return { ...active, lastProgressAt: progress.lastProgressAt };
  }

  private async clearProgress(runId: string): Promise<void> {
    this.lastProgressPersistence.delete(runId);
    await this.progressStore.delete(runId);
  }

  private safePath(path: string): string {
    if (!isAbsolute(path)) return normalizeRelativePath(path);
    const candidate = relative(this.syncPath, path);
    if (candidate.startsWith("..") || isAbsolute(candidate))
      return "content file";
    return normalizeRelativePath(candidate);
  }
}

/** Whether a job's work is the run's own; one not said whose counts as such. */
function isPartOf(
  active: ActiveDirectorySyncRun,
  job: ImportJob | undefined,
): boolean {
  if (!job) return true;
  if (job.batchId === undefined) return active.source === "watcher";
  // A job can end before its batch is on the run's record.
  return active.batchId === undefined || active.batchId === job.batchId;
}

/** The id of the issue an entity's refused export leaves. */
function placementIssueId(entity: {
  entityType: string;
  entityId: string;
}): string {
  return `placement:${entity.entityType}/${entity.entityId}`;
}

function healthyGitProgress(): Omit<RuntimeHealthCheck, "name"> {
  return { status: "healthy", message: "No stale directory Git pull" };
}

function parseStoredJobResult(result: unknown): unknown {
  if (typeof result !== "string") return result;
  try {
    const parsed: unknown = JSON.parse(result);
    return parsed;
  } catch {
    return result;
  }
}

function normalizeRelativePath(path: string): string {
  const normalized = path.replaceAll("\\", "/").replace(/^\.\//, "");
  return normalized.slice(0, MAX_ISSUE_PATH_LENGTH) || "content file";
}

import type { DirectorySyncContext } from "./sync-context";
import { getErrorMessage } from "@brains/utils/error";
import {
  initialSyncCompletedChannel,
  type InitialSyncOutcome,
} from "@brains/sdk/internal/service-runtime";
import { jobProgressChannel } from "@brains/sdk/internal/interface-runtime";
import type { Logger } from "@brains/utils/logger";
import type {
  BatchResult,
  DirectorySyncConfig,
  IDirectorySync,
  IGitSync,
} from "../types";
import type { GitReconciliationService } from "./git-reconciliation";
import type { DirectorySyncOperationStatusService } from "./directory-sync-operation-status";
import { copySeedContentIfNeeded } from "./seed-content";
import { validateSeedContentEntityTypes } from "./file-discovery";

export interface InitialSyncRecovery {
  onGitProgress(): void;
  onGitRecoverySucceeded(): Promise<void>;
  onGitRecoveryFailed(error: unknown): Promise<void>;
}

export interface InitialSyncOptions {
  context: DirectorySyncContext;
  getDirectorySync: () => IDirectorySync;
  config: DirectorySyncConfig;
  logger: Logger;
  gitSync?: IGitSync | undefined;
  reconciliation?:
    | Pick<GitReconciliationService, "pullAndQueue" | "requireFullScan">
    | undefined;
  recovery?: InitialSyncRecovery | undefined;
  operationStatus?:
    | Pick<
        DirectorySyncOperationStatusService,
        "startRun" | "attachBatch" | "completeRun" | "failRun" | "getSnapshot"
      >
    | undefined;
}

const INITIAL_SYNC_SOURCE = "initial-sync";

/**
 * Wire up initial-sync orchestration. On pluginsRegistered the startup
 * content is queued as an import batch for the worker — never imported on the
 * boot path — and the answer says whether that import is pending. Once every
 * followed batch settles, SYSTEM_CHANNELS.initialSyncCompleted is broadcast.
 * Stop observing at shutdown, leaving unfinished jobs for the next boot.
 */
export function setupInitialSync(
  options: InitialSyncOptions,
): () => Promise<void> {
  const { context, config, logger, gitSync } = options;
  const controller = new AbortController();
  let completion: Promise<void> | undefined;
  let initialSyncStarted = false;

  const queueInitialSync = async (): Promise<void> => {
    if (initialSyncStarted) return;
    initialSyncStarted = true;

    let startup: StartupBatches;
    try {
      await prepareSeedContent();
      startup = await queueStartupBatches(options);
    } catch (error) {
      logger.error("Initial sync failed", error);
      await requireRescan(options);
      await options.recovery?.onGitRecoveryFailed(error);
      // The shell creates no defaults after this: content the sync never
      // imported may still be on disk.
      await context.runtime.messaging.broadcast(initialSyncCompletedChannel, {
        success: false,
        error: getErrorMessage(error),
      });
      return;
    }

    const { batchIds, runId } = startup;
    if (batchIds.length === 0) {
      await context.runtime.messaging.broadcast(initialSyncCompletedChannel, {
        success: true,
      });
      return;
    }

    logger.info("Initial sync queued for the worker", { batchIds });
    completion = followBatches(
      startupBatchWatch(context),
      batchIds,
      BATCH_POLL_MS,
      controller.signal,
    )
      .then(async (outcome) => {
        if (!outcome) return;
        await settleStartupRun(options, runId, outcome);
        await context.runtime.messaging.broadcast(
          initialSyncCompletedChannel,
          outcome,
        );
      })
      .catch((error: unknown) => {
        logger.error("Unable to report initial sync completion", error);
      });
  };

  /** Seed content is copied in before the import reads it. */
  const prepareSeedContent = async (): Promise<void> => {
    if (config.seedContent) {
      const syncPath = config.syncPath ?? context.dataDir;
      await copySeedContentIfNeeded(
        syncPath,
        logger,
        config.seedContentPath,
        gitSync,
      );
      if (config.strictSeedEntityTypes) {
        await validateSeedContentEntityTypes(syncPath, context.entityService);
      }
    }
  };

  context.runtime.initialSync(async () => {
    logger.debug("Plugins registered, queueing initial sync");
    await queueInitialSync();
  });
  return async () => {
    controller.abort();
    await completion;
  };
}

/**
 * Queue the startup import and return every batch it has to wait for: a batch
 * an earlier boot left unfinished, and the one queued now. Every file is
 * queued — unchanged ones are skipped on import — so startup still repairs an
 * entity database that lost content, as the inline sync did. Git pulls first.
 */
interface StartupBatches {
  batchIds: string[];
  /** The startup run this boot recorded, if operation status tracks one. */
  runId: string | undefined;
}

async function queueStartupBatches(
  options: InitialSyncOptions,
): Promise<StartupBatches> {
  const {
    context,
    getDirectorySync,
    gitSync,
    reconciliation,
    recovery,
    operationStatus,
  } = options;
  const directorySync = getDirectorySync();
  const unfinished = (await operationStatus?.getSnapshot())?.activeRun?.batchId;
  const runId = await operationStatus?.startRun(
    "startup",
    gitSync ? "pulling" : "scanning",
  );

  let batch: BatchResult | null;
  try {
    if (gitSync && reconciliation) {
      recovery?.onGitProgress();
      const reconciled = await reconciliation.pullAndQueue({
        gitSync,
        directorySync,
        context,
        source: INITIAL_SYNC_SOURCE,
        full: true,
        ...(recovery ? { onGitProgress: recovery.onGitProgress } : {}),
      });
      batch = reconciled.batch;
    } else {
      await directorySync.settleMovedFiles();
      batch = await directorySync.queueSyncBatch(context, INITIAL_SYNC_SOURCE);
    }
  } catch (error) {
    if (runId) {
      await operationStatus?.failRun(
        runId,
        getErrorMessage(error, "Initial sync failed"),
        gitSync ? "git" : "source",
      );
    }
    throw error;
  }
  await recovery?.onGitRecoverySucceeded();

  if (runId) {
    if (batch) await operationStatus?.attachBatch(runId, batch.batchId);
    else await operationStatus?.completeRun(runId, "No files to import");
  }
  return {
    batchIds: [unfinished, batch?.batchId].filter(
      (batchId): batchId is string => batchId !== undefined,
    ),
    runId: batch ? runId : undefined,
  };
}

/**
 * Record the startup import's outcome where it is known. Left to lazy
 * reconciliation the run stayed active, and the next boot, which cannot see
 * this process's batch, recorded it as failed. A failed import also makes
 * the next sync rescan everything, since the checkpoint already moved on.
 */
async function settleStartupRun(
  options: InitialSyncOptions,
  runId: string | undefined,
  outcome: InitialSyncOutcome,
): Promise<void> {
  if (outcome.success) {
    if (runId) {
      await options.operationStatus?.completeRun(
        runId,
        "Startup import completed",
      );
    }
    return;
  }
  options.logger.error("Initial sync import failed", { error: outcome.error });
  await requireRescan(options);
  if (runId)
    await options.operationStatus?.failRun(runId, outcome.error, "import");
}

/** How often the shared job queue is asked about a batch not yet settled. */
const BATCH_POLL_MS = 5_000;

/** Where a startup import's batches are followed. */
export interface StartupBatchWatch {
  /** Batch progress from the worker paired with this process. */
  onBatchEvent(
    listener: (event: {
      id: string;
      status: string;
      errors?: string[];
    }) => void,
  ): () => void;
  /** A batch as the job queue, which every process shares, records it. */
  getBatchStatus(
    batchId: string,
  ): ReturnType<DirectorySyncContext["jobs"]["getBatchStatus"]>;
}

/**
 * Resolve once every batch has settled. The paired worker's progress settles
 * a batch at once; the shared queue is asked too, at the start and then every
 * `pollMs` until all have settled, since in a rolling deploy the previous
 * container's worker may run the batch and tell only its own web process.
 */
export function followBatches(
  watch: StartupBatchWatch,
  batchIds: string[],
  pollMs: number = BATCH_POLL_MS,
  signal?: AbortSignal,
): Promise<InitialSyncOutcome | undefined> {
  return new Promise((resolve) => {
    if (signal?.aborted) return resolve(undefined);
    const remaining = new Set(batchIds);
    const errors: string[] = [];
    let poll: ReturnType<typeof setTimeout> | undefined;
    let querying = false;
    const stop = (): void => {
      remaining.clear();
      unsubscribe();
      clearTimeout(poll);
      // Join an admitted database read, but never wait for another worker.
      if (!querying) resolve(undefined);
    };
    const settle = (batchId: string, batchErrors: string[] | null): void => {
      if (!remaining.delete(batchId)) return;
      if (batchErrors) {
        errors.push(
          ...(batchErrors.length > 0
            ? batchErrors
            : [`Initial sync batch ${batchId} failed`]),
        );
      }
      if (remaining.size > 0) return;
      signal?.removeEventListener("abort", stop);
      unsubscribe();
      clearTimeout(poll);
      resolve(
        errors.length === 0
          ? { success: true }
          : { success: false, error: errors.join("; ") },
      );
    };

    const unsubscribe = watch.onBatchEvent((event) => {
      if (event.status === "completed") settle(event.id, null);
      if (event.status === "failed") settle(event.id, event.errors ?? []);
    });

    const ask = async (batchId: string): Promise<void> => {
      try {
        const status = await watch.getBatchStatus(batchId);
        if (!status) {
          settle(batchId, [`Initial sync batch ${batchId} was not found`]);
        } else if (status.status === "completed") {
          settle(batchId, null);
        } else if (status.status === "failed") {
          settle(batchId, status.errors);
        }
      } catch (error) {
        settle(batchId, [getErrorMessage(error)]);
      }
    };
    const askAll = async (): Promise<void> => {
      querying = true;
      await Promise.all([...remaining].map(ask));
      querying = false;
      if (signal?.aborted) return resolve(undefined);
      if (remaining.size > 0) poll = setTimeout(() => void askAll(), pollMs);
    };
    signal?.addEventListener("abort", stop, { once: true });
    void askAll();
  });
}

/** The batches of this process's startup import, followed through its runtime. */
function startupBatchWatch(context: DirectorySyncContext): StartupBatchWatch {
  return {
    onBatchEvent: (listener) =>
      context.runtime.listen(jobProgressChannel, ({ payload: event }) => {
        if (event.type !== "batch") return;
        listener({
          id: event.id,
          status: event.status,
          ...(event.batchDetails?.errors
            ? { errors: event.batchDetails.errors }
            : {}),
        });
      }),
    getBatchStatus: (batchId) => context.jobs.getBatchStatus(batchId),
  };
}

/**
 * Startup's full scan did not import everything it covers, while the
 * checkpoint may already have moved past those files. Without this, the next
 * incremental sync never lists them again.
 */
async function requireRescan(options: InitialSyncOptions): Promise<void> {
  try {
    await options.reconciliation?.requireFullScan();
  } catch (error) {
    options.logger.error("Unable to require a full rescan", error);
  }
}

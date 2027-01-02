import type { DirectorySyncCore } from "./sync-context";
import type { Logger } from "@brains/utils/logger";
import type { IGitSync, IDirectorySync } from "../types";
import type { DirectorySyncRuntime } from "./directory-sync-runtime";
import type { DirectorySyncOperationStatusService } from "./directory-sync-operation-status";
import type { GitReconciliationService } from "./git-reconciliation";
import { getErrorMessage } from "@brains/utils/error";

/**
 * Periodic pull → queue imports cycle.
 *
 * Uses queueSyncBatch (non-blocking) instead of sync() (blocking). The runtime
 * owns the fixed-cadence schedule, prevents overlapping cycles, and drains an
 * active cycle during shutdown. The pull pushes the commits it makes itself;
 * what an import changes is for auto-commit.
 */
export interface PeriodicGitSyncOptions {
  gitSync: IGitSync;
  directorySync: IDirectorySync;
  context: DirectorySyncCore;
  intervalMinutes: number;
  logger: Logger;
  runtime: DirectorySyncRuntime;
  reconciliation: Pick<GitReconciliationService, "pullAndQueue"> &
    Partial<Pick<GitReconciliationService, "purgeDeletedHistory">>;
  /**
   * How long a deleted file of a purged type stays in history before a
   * purge takes it, and every other deleted one with it. Unset, none runs.
   */
  historyPurgeDelayHours?: number | undefined;
  now?: (() => number) | undefined;
  operationStatus?: DirectorySyncOperationStatusService | undefined;
}

/** What a cycle that queued no import did, in words. */
function periodicSummary(remote: boolean, files: number): string {
  const checked = remote ? "Remote" : "Content folder";
  return files === 0
    ? `${checked} checked; no changes found`
    : `${checked} changes required no imports`;
}

/** Answers how to end the schedule, when it is replaced by another. */
export function setupPeriodicGitSync(
  options: PeriodicGitSyncOptions,
): () => void {
  const {
    gitSync,
    directorySync,
    context: pluginContext,
    intervalMinutes,
    logger,
    runtime,
    reconciliation,
    operationStatus,
    historyPurgeDelayHours,
    now = Date.now,
  } = options;
  if (intervalMinutes <= 0) return (): void => {};

  // After the pull, so the branch holds everything the remote does: the
  // rewrite is pushed only over a remote head it already contains.
  const purge = async (signal: AbortSignal): Promise<void> => {
    if (!reconciliation.purgeDeletedHistory) return;
    if (historyPurgeDelayHours === undefined) return;
    try {
      const purged = await reconciliation.purgeDeletedHistory({
        gitSync,
        context: pluginContext,
        deletedBefore: now() - historyPurgeDelayHours * 3_600_000,
      });
      if (purged.length > 0) {
        logger.info("Purged deleted files from history", {
          files: purged.length,
        });
      }
    } catch (error) {
      if (signal.aborted) return;
      // Tried again next cycle; syncing goes on meanwhile.
      logger.error("Purging deleted files from history failed", { error });
    }
  };

  const intervalMs = intervalMinutes * 60 * 1000;
  const cycle = async (signal: AbortSignal): Promise<void> => {
    const runId = await operationStatus?.startRun("periodic", "pulling");
    try {
      const onGitProgress = runId
        ? operationStatus?.createProgressObserver(runId)
        : undefined;
      const reconciled = await reconciliation.pullAndQueue({
        gitSync,
        directorySync,
        context: pluginContext,
        source: "periodic-sync",
        signal,
        ...(onGitProgress ? { onGitProgress } : {}),
      });
      if (runId) await operationStatus?.markScanning(runId);
      const { files, batch: result } = reconciled;

      if (files.length > 0) {
        logger.info("Periodic sync: pulled changes", {
          filesChanged: files.length,
        });
      }

      if (result) {
        logger.debug("Periodic sync: queued imports", {
          importOperations: result.importOperationsCount,
          totalFiles: result.totalFiles,
        });
        if (runId) await operationStatus?.attachBatch(runId, result.batchId);
      } else if (runId) {
        await operationStatus?.completeRun(
          runId,
          periodicSummary(gitSync.hasRemote(), files.length),
        );
      }
      await purge(signal);
    } catch (error) {
      if (signal.aborted) {
        if (runId) await operationStatus?.clearRun(runId);
      } else {
        logger.error("Periodic git sync failed", { error });
        const message = getErrorMessage(error, "Periodic Git sync failed");
        if (runId) await operationStatus?.failRun(runId, message);
        // Another run is still importing.
        else await operationStatus?.recordFailedPull(message);
      }
    }
  };

  const stop = runtime.schedulePeriodic(intervalMs, cycle);
  logger.info("Started periodic git sync", { intervalMinutes });
  return stop;
}

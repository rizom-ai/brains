import type { IDirectorySync, IFileOperations, IGitSync } from "../types";

/** Stable Promise facade that resolves the active directory generation per call. */
export function createDirectorySyncFacade(
  getActive: () => IDirectorySync,
): IDirectorySync {
  return {
    initialize: () => getActive().initialize(),
    initializeDirectory: () => getActive().initializeDirectory(),
    setJobQueueCallback: (callback) =>
      getActive().setJobQueueCallback(callback),
    sync: () => getActive().sync(),
    processEntityExport: (entity) => getActive().processEntityExport(entity),
    recordPullConflicts: (conflicts) =>
      getActive().recordPullConflicts(conflicts),
    deleteForRemovedFile: (entityType, id) =>
      getActive().deleteForRemovedFile(entityType, id),
    exportEntities: (entityTypes) => getActive().exportEntities(entityTypes),
    importEntitiesWithProgress: (
      paths,
      reporter,
      batchSize,
      projectionBatch,
      plan,
    ) =>
      getActive().importEntitiesWithProgress(
        paths,
        reporter,
        batchSize,
        projectionBatch,
        plan,
      ),
    exportEntitiesWithProgress: (entityTypes, reporter, batchSize) =>
      getActive().exportEntitiesWithProgress(entityTypes, reporter, batchSize),
    importEntities: (paths, projectionBatch) =>
      getActive().importEntities(paths, projectionBatch),
    removeOrphanedEntities: (projectionBatch) =>
      getActive().removeOrphanedEntities(projectionBatch),
    get fileOps(): IFileOperations {
      return getActive().fileOps;
    },
    get shouldDeleteOnFileRemoval(): boolean {
      return getActive().shouldDeleteOnFileRemoval;
    },
    getAllMarkdownFiles: () => getActive().getAllMarkdownFiles(),
    ensureDirectoryStructure: () => getActive().ensureDirectoryStructure(),
    getStatus: () => getActive().getStatus(),
    queueSyncBatch: (context, source, metadata, paths, deletedPaths) =>
      getActive().queueSyncBatch(
        context,
        source,
        metadata,
        paths,
        deletedPaths,
      ),
    startWatching: () => getActive().startWatching(),
    stopWatching: () => getActive().stopWatching(),
    ignorePulledWatchPaths: (paths, matchesHead) =>
      getActive().ignorePulledWatchPaths(paths, matchesHead),
    withoutStoredEchoes: (paths) => getActive().withoutStoredEchoes(paths),
    settleRenames: (renames) => getActive().settleRenames(renames),
    settleMovedFiles: () => getActive().settleMovedFiles(),
    recordPendingPullDeletes: (paths, batchId) =>
      getActive().recordPendingPullDeletes(paths, batchId),
    pendingDelete: (entityType, entityId) =>
      getActive().pendingDelete(entityType, entityId),
    completePendingDelete: (entityType, entityId, filePath) =>
      getActive().completePendingDelete(entityType, entityId, filePath),
    setWatchCallback: (callback) => getActive().setWatchCallback(callback),
  };
}

/** Stable Promise facade that resolves the active Git generation per call. */
export function createGitSyncFacade(getActive: () => IGitSync): IGitSync {
  return {
    initialize: () => getActive().initialize(),
    hasRemote: () => getActive().hasRemote(),
    getStatus: () => getActive().getStatus(),
    hasLocalChanges: () => getActive().hasLocalChanges(),
    commit: (message) => getActive().commit(message),
    commitAndPush: () => getActive().commitAndPush(),
    push: (signal) => getActive().push(signal),
    pull: (signal, onProgress) => getActive().pull(signal, onProgress),
    acknowledgePullConflicts: (ids) =>
      getActive().acknowledgePullConflicts(ids),
    getReconciliationDelta: (checkpoint) =>
      getActive().getReconciliationDelta(checkpoint),
    purgeDeletedHistory: (request) => getActive().purgeDeletedHistory(request),
    cleanup: () => getActive().cleanup(),
    log: (filePath, limit) => getActive().log(filePath, limit),
    show: (sha, filePath) => getActive().show(sha, filePath),
  };
}

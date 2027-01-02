import type { DirectorySyncCore } from "../lib/sync-context";
import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import type { ProgressReporter } from "@brains/utils/progress";
import type { BatchMetadata } from "./batch";
import type { MatchesHead } from "../lib/file-watcher";
import type { PendingDelete } from "../lib/pending-delete-registry";
import type {
  CleanupResult,
  DirectorySyncStatus,
  ExportResult,
  GitConnectRefusal,
  GitLogEntry,
  GitReconciliationCheckpoint,
  GitReconciliationDelta,
  HistoryPurgeResult,
  GitSyncStatus,
  ImportResult,
  PullConflict,
  FileRename,
  PullResult,
  RawEntity,
} from "./results";
import type {
  DirectoryImportPlan,
  DirectoryProjectionBatchRef,
  JobRequest,
} from "./jobs";

/**
 * Interface for file operations used by handlers
 * Allows mocking in tests without depending on the concrete FileOperations class
 */
export interface IFileOperations {
  readEntity(filePath: string): Promise<RawEntity>;
  parseEntityFromPath(filePath: string): { entityType: string; id: string };
  /** Whether a file is at a path; a link there, or on the way, counts as one. */
  fileExists(filePath: string): Promise<boolean>;
  /** Stop where a symbolic link is at a path or on the way to it. */
  refuseLinks(filePath: string): Promise<void>;
  /** Every file an entity can be written to, in preference order. */
  getEntityDeletePaths(entityType: string, entityId: string): string[];
  /** Whether a file is an entity's, a YAML file only under a YAML type's folder. */
  isEntityFile(filePath: string): boolean;
  /** Every file of an entry in the folder, images and documents included. */
  getAllSyncFiles(): Promise<string[]>;
  /** A text entity's file as its stored document. */
  readStoredText(filePath: string): Promise<string>;
}

/**
 * Interface for DirectorySync — all public methods.
 * Consumers accept this instead of the class, enabling clean test mocks.
 */
export interface IDirectorySync {
  initialize(): Promise<void>;
  initializeDirectory(): Promise<void>;
  setJobQueueCallback(
    callback: (job: JobRequest) => Promise<string | undefined>,
  ): void;
  sync(): Promise<{
    export: ExportResult;
    import: ImportResult;
    duration: number;
  }>;
  processEntityExport(entity: BaseEntity): Promise<{
    success: boolean;
    deleted?: boolean;
    error?: string;
  }>;
  exportEntities(entityTypes?: string[]): Promise<ExportResult>;
  importEntitiesWithProgress(
    paths: string[] | undefined,
    reporter: ProgressReporter,
    batchSize: number,
    projectionBatch?: DirectoryProjectionBatchRef,
    plan?: DirectoryImportPlan,
  ): Promise<ImportResult>;
  exportEntitiesWithProgress(
    entityTypes: string[] | undefined,
    reporter: ProgressReporter,
    batchSize: number,
  ): Promise<ExportResult>;
  importEntities(
    paths?: string[],
    projectionBatch?: DirectoryProjectionBatchRef,
  ): Promise<ImportResult>;
  removeOrphanedEntities(
    projectionBatch?: DirectoryProjectionBatchRef,
  ): Promise<CleanupResult>;
  readonly fileOps: IFileOperations;
  readonly shouldDeleteOnFileRemoval: boolean;
  getAllMarkdownFiles(): Promise<string[]>;
  ensureDirectoryStructure(): Promise<void>;
  getStatus(): Promise<DirectorySyncStatus>;
  queueSyncBatch(
    pluginContext: DirectorySyncCore,
    source: string,
    metadata?: BatchMetadata,
    paths?: string[],
    deletedPaths?: string[],
  ): Promise<{
    batchId: string;
    operationCount: number;
    exportOperationsCount: number;
    importOperationsCount: number;
    totalFiles: number;
  } | null>;
  startWatching(): Promise<void>;
  stopWatching(): Promise<void>;
  /** Ignore the watcher's echoes of a pull while each path matches HEAD. */
  ignorePulledWatchPaths(paths: string[], matchesHead: MatchesHead): void;
  /** The paths whose files are not already their stored entity's export. */
  withoutStoredEchoes(paths: string[]): Promise<string[]>;
  /**
   * Rename the entity of each renamed file with it. Answers the renames that
   * were made; any other stays a removed file and a new one.
   */
  settleRenames(renames: FileRename[]): Promise<FileRename[]>;
  /** Rename the entities of files the directory now holds under another name. */
  settleMovedFiles(): Promise<void>;
  /** Hold back exports of what a pull removed until the batch queued as `batchId` deletes it. */
  recordPendingPullDeletes(paths: string[], batchId: string): Promise<void>;
  /** The remote deletion a pull recorded for this entity, while its delete job has not finished. */
  pendingDelete(
    entityType: string,
    entityId: string,
  ): Promise<PendingDelete | undefined>;
  /** Delete the entity of a removed file unless it changed since they agreed. */
  deleteForRemovedFile(
    entityType: string,
    id: string,
  ): Promise<"deleted" | "kept" | "missing">;
  /**
   * Keep the remote texts a pull did not take as conflicts. Answers the ids
   * that need no further keeping: recorded, or belonging to no entity.
   */
  recordPullConflicts(conflicts: PullConflict[]): Promise<string[]>;
  completePendingDelete(
    entityType: string,
    entityId: string,
    filePath: string,
  ): Promise<void>;
  setWatchCallback(callback: (event: string, path: string) => void): void;
}

/**
 * Interface for GitSync — all public methods.
 * Consumers accept this instead of the class, enabling clean test mocks.
 */
export interface IGitSync {
  /**
   * Prepare the checkout. Answers a refusal, having changed nothing, when
   * the content directory and the repository both hold content and no
   * choice between them is configured, or when the repository has branches
   * and not the configured one.
   */
  initialize(): Promise<GitConnectRefusal | undefined>;
  hasRemote(): boolean;
  getStatus(): Promise<GitSyncStatus>;
  hasLocalChanges(): Promise<boolean>;
  commit(message?: string): Promise<void>;
  /**
   * Commit, push, and report the checkpoint of the resulting HEAD as one
   * owned operation. Split into steps, another owner's pull can land between
   * the push and the capture, advancing the checkpoint past changes that were
   * never enqueued.
   */
  commitAndPush(): Promise<{
    pushed: boolean;
    checkpoint: GitReconciliationCheckpoint | null;
  }>;
  push(signal?: AbortSignal): Promise<void>;
  pull(signal?: AbortSignal, onProgress?: () => void): Promise<PullResult>;
  /** Drop remote texts a pull handed back, once they are recorded. */
  acknowledgePullConflicts(ids: string[]): Promise<void>;
  getReconciliationDelta(
    checkpoint?: GitReconciliationCheckpoint,
  ): Promise<GitReconciliationDelta>;
  /**
   * Take every file deleted under these folders out of the branch's whole
   * history, here and on the remote, once one was deleted by
   * `deletedBefore` (ms since the epoch). The checkpoint, when given, is
   * answered as it reads on the rewritten history.
   */
  purgeDeletedHistory(
    request: HistoryPurgeRequest,
  ): Promise<HistoryPurgeResult>;
  cleanup(): Promise<void>;

  /** Get commit history for a specific file path (relative to data dir) */
  log(filePath: string, limit?: number): Promise<GitLogEntry[]>;
  /** Get file content at a specific commit */
  show(sha: string, filePath: string): Promise<string>;
}

/** Which deleted files to take out of history, and from when. */
export interface HistoryPurgeRequest {
  /** Folders of the checkout, each ending in `/`. */
  directories: string[];
  /** Nothing is rewritten until one of their files was deleted by then. */
  deletedBefore: number;
  checkpoint?: GitReconciliationCheckpoint | undefined;
}

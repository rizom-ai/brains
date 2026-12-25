import type { Logger } from "@brains/utils/logger";
import type { ImportResult, JobRequest } from "../types";
import { EventHandler, type SettleWatchedRenames } from "./event-handler";
import type { FileOperations } from "./file-operations";
import { FileWatcher } from "./file-watcher";

export interface DirectoryWatcherOptions {
  logger: Logger;
  syncPath: string;
  watchInterval: number;
  importEntities: (paths?: string[]) => Promise<ImportResult>;
  jobQueueCallback?:
    ((job: JobRequest) => Promise<string | undefined>) | undefined;
  fileOperations: FileOperations;
  deleteOnFileRemoval: boolean;
  settleRenames: SettleWatchedRenames;
}

export async function startDirectoryWatcherIfNeeded(
  fileWatcher: FileWatcher | undefined,
  options: DirectoryWatcherOptions,
): Promise<FileWatcher | undefined> {
  if (fileWatcher?.isWatching()) {
    options.logger.debug("Already watching directory");
    return fileWatcher;
  }

  return startDirectoryWatcher(options);
}

export async function stopDirectoryWatcher(
  fileWatcher: FileWatcher | undefined,
): Promise<void> {
  await fileWatcher?.stop();
}

export function setDirectoryWatchCallback(
  fileWatcher: FileWatcher | undefined,
  callback: (event: string, path: string) => void,
): void {
  if (fileWatcher) {
    fileWatcher.setCallback(callback);
  }
}

async function startDirectoryWatcher(
  options: DirectoryWatcherOptions,
): Promise<FileWatcher> {
  const {
    logger,
    syncPath,
    watchInterval,
    importEntities,
    jobQueueCallback,
    fileOperations,
    deleteOnFileRemoval,
    settleRenames,
  } = options;

  const eventHandler = new EventHandler(
    logger,
    importEntities,
    jobQueueCallback,
    fileOperations,
    deleteOnFileRemoval,
    settleRenames,
  );

  const fileWatcher = new FileWatcher({
    syncPath,
    watchInterval,
    logger,
    onFileChanges: async (
      changes: ReadonlyMap<string, string>,
    ): Promise<void> => {
      await eventHandler.handleFileChanges(changes);
    },
  });

  await fileWatcher.start();
  return fileWatcher;
}

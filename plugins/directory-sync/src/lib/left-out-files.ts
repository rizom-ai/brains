import type { GitSyncStatus, IDirectorySync } from "../types";

/**
 * The files of entries that an ignore rule keeps out of every commit. They
 * are in no copy of the repository, and nothing else says so: to Git there is
 * nothing to commit.
 */
export async function leftOutFiles(
  directorySync: Pick<IDirectorySync, "fileOps">,
  { ignored = [] }: Pick<GitSyncStatus, "ignored">,
): Promise<string[]> {
  if (ignored.length === 0) return [];
  const named = new Set(ignored);
  const folders = ignored.filter((path) => path.endsWith("/"));
  const files = await directorySync.fileOps.getAllSyncFiles();
  return files
    .filter(
      (file) =>
        named.has(file) || folders.some((folder) => file.startsWith(folder)),
    )
    .sort();
}

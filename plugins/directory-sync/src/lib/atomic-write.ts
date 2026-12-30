import { link, mkdir, unlink } from "node:fs/promises";
import { basename, dirname } from "node:path";
import { ATOMIC_WRITE_SUFFIX } from "@brains/utils/atomic-write";
import { isErrnoException } from "@brains/utils/predicates";

/**
 * Replacing a file in one step, as sync relies on it: the leading dot keeps
 * the watcher and discovery away from the temporary file, and the checkout's
 * Git exclude keeps it out of commits.
 */
export {
  atomicWriteTempPath,
  writeFileAtomic,
} from "@brains/utils/atomic-write";

/** Git exclude pattern for in-flight writes at any depth of the checkout. */
export const ATOMIC_WRITE_EXCLUDE_PATTERN: string = `.*${ATOMIC_WRITE_SUFFIX}`;

export function isAtomicWriteTemp(path: string): boolean {
  const name = basename(path);
  return name.startsWith(".") && name.endsWith(ATOMIC_WRITE_SUFFIX);
}

/**
 * Move a file to a path that holds none, in one step. The link either takes
 * the free path or fails, so a file already there is never replaced; readers
 * see the file at its old path, its new one, or both. False when the target
 * already holds a file.
 */
export async function moveFileWithoutReplacing(
  source: string,
  target: string,
): Promise<boolean> {
  await mkdir(dirname(target), { recursive: true });
  try {
    await link(source, target);
  } catch (error) {
    if (isErrnoException(error) && error.code === "EEXIST") return false;
    throw error;
  }
  await unlink(source);
  return true;
}

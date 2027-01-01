import { randomUUID } from "node:crypto";
import { rename, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

/** Suffix of the temporary file a replace writes before renaming it into place. */
export const ATOMIC_WRITE_SUFFIX = ".brains-write";

/**
 * A dotfile beside the target, so the rename never crosses filesystems. Its
 * name leaves the target's out: a name the disk takes would be too long for
 * it with anything added.
 */
export function atomicWriteTempPath(target: string): string {
  return join(dirname(target), `.${randomUUID()}${ATOMIC_WRITE_SUFFIX}`);
}

/**
 * Replace a file in one step. Whoever reads it meanwhile, or after a write
 * that was cut short, sees the previous bytes or the new ones, never a
 * truncated file.
 */
export async function writeFileAtomic(
  target: string,
  data: string | Uint8Array,
): Promise<void> {
  const temp = atomicWriteTempPath(target);
  try {
    await writeFile(temp, data);
    await rename(temp, target);
  } catch (error) {
    await rm(temp, { force: true });
    throw error;
  }
}

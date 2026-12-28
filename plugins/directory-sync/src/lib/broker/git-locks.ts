import { readdir, rm } from "node:fs/promises";
import { join } from "node:path";

/**
 * Remove the lock files a killed Git process left in a checkout. Git never
 * does: with one there, every later commit fails. Only for a checkout whose
 * previous owner is known to be gone and to have died inside an operation.
 */
export async function removeAbandonedLocks(
  checkoutPath: string,
): Promise<void> {
  const gitDir = join(checkoutPath, ".git");
  // The index, HEAD, config and packed references, then each branch's own.
  const names = await Promise.all([
    readdir(gitDir).catch(() => []),
    readdir(join(gitDir, "refs"), { recursive: true }).then(
      (refs) => refs.map((name) => join("refs", name)),
      () => [],
    ),
  ]);
  await Promise.all(
    names
      .flat()
      .filter((name) => name.endsWith(".lock"))
      .map((name) => rm(join(gitDir, name), { force: true })),
  );
}

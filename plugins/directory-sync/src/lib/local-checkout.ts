import { readFile } from "node:fs/promises";
import { join } from "node:path";

/**
 * Present in `.git` while the checkout has not reached the repository that
 * is configured: the first connection could not, or none is configured and
 * the brain keeps local history. Until a sync reaches a repository, what it
 * holds is unknown, and meeting it is still a first connection.
 */
export const AWAITING_REPOSITORY = "brains-awaiting-repository";

/**
 * The branch a checkout is on, or `fallback` when it has none yet. Read from
 * the file rather than asked of Git: the broker and every app role resolve
 * the same branch with it, and the roles run no Git.
 */
export async function checkoutBranch(
  checkoutPath: string,
  fallback: string,
): Promise<string> {
  const head = await readFile(join(checkoutPath, ".git", "HEAD"), "utf8").catch(
    () => "",
  );
  const branch = /^ref: refs\/heads\/(.+)$/.exec(head.trim())?.[1];
  // Git's placeholder in a repository whose HEAD is not in this file.
  return branch === undefined || branch === ".invalid" ? fallback : branch;
}

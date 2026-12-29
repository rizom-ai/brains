import { readFile, lstat } from "node:fs/promises";
import { join } from "node:path";
import type { SimpleGit } from "simple-git";
import { ATOMIC_WRITE_EXCLUDE_PATTERN } from "../atomic-write";

/** Whether the checkout has a commit yet. */
export async function hasCommits(git: SimpleGit): Promise<boolean> {
  return git.raw(["rev-parse", "--verify", "--quiet", "HEAD^{commit}"]).then(
    (head) => head.trim().length > 0,
    () => false,
  );
}

/**
 * Before a brain without a remote commits to a checkout that is there
 * already: it must be the brain's own, and on a branch. Whoever made another
 * repository in the content directory did not ask for the brain's commits.
 */
export async function prepareLocalHistory(
  git: SimpleGit,
  dataDir: string,
): Promise<void> {
  const gitDir = join(dataDir, ".git");
  const ownDirectory = (await lstat(gitDir)).isDirectory();
  if (ownDirectory && !(await hasCommits(git))) return;
  // Every start of a brain's checkout writes this rule.
  const excluded = await readFile(
    join(gitDir, "info", "exclude"),
    "utf8",
  ).catch(() => "");
  if (
    !ownDirectory ||
    !excluded.split("\n").includes(ATOMIC_WRITE_EXCLUDE_PATTERN)
  ) {
    throw new Error(
      "The content directory holds a Git repository this brain did not make, so the brain keeps no history in it and leaves it as it is. To keep history, move its .git out of the content directory, or connect a repository in plugins.directory-sync.git, then restart.",
    );
  }
  const branch = await git
    .raw(["symbolic-ref", "--short", "--quiet", "HEAD"])
    .catch(() => "");
  if (!branch.trim()) {
    throw new Error(
      "The content directory's Git checkout is on no branch, so the brain keeps no history. Check a branch out there, then restart.",
    );
  }
}

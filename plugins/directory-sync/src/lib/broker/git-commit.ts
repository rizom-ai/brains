import type { SimpleGit } from "simple-git";
import { getErrorMessage } from "@brains/utils/error";
import type { Logger } from "@brains/utils/logger";
import { GitStallError, runGitCommandWithStallTimeout } from "./git-stall";
import type { GitNetwork } from "./git-stall";
import { spoolPullConflict } from "./pull-conflict-spool";

/** Stage and commit all changes. */
export async function commitGitChanges(
  git: SimpleGit,
  logger: Logger,
  message?: string,
): Promise<void> {
  const finalMessage = message ?? `Auto-sync: ${new Date().toISOString()}`;

  await settleLeftoverConflicts(git, logger);
  await git.add(["-A"]);

  try {
    const result = await git.commit(finalMessage);
    // A clean tree yields a result with no commit hash — don't claim a
    // commit happened when it didn't.
    if (result.commit) {
      logger.info("Committed changes", {
        message: finalMessage,
        commit: result.commit,
      });
    } else {
      logger.debug("Nothing to commit", { message: finalMessage });
    }
  } catch (error) {
    // "nothing to commit" is not an error
    if (!getErrorMessage(error).includes("nothing to commit")) {
      throw error;
    }
  }
}

export async function pushGitChanges(
  logger: Logger,
  branch: string,
  net: GitNetwork,
  signal?: AbortSignal,
): Promise<void> {
  signal?.throwIfAborted();
  logger.debug("Pushing to origin", { branch });
  // The network push runs on a throwaway, stall-guarded instance so an
  // unresponsive remote can't hang the caller and wedge the git lock.
  try {
    await runGitCommandWithStallTimeout(
      net,
      ["push", "origin", branch, "--set-upstream"],
      signal,
    );
  } catch (error) {
    // Cancellation and stalls are terminal. The fallback exists only for the
    // "no upstream configured" case.
    if (signal?.aborted) throw signal.reason;
    if (net.authorize || error instanceof GitStallError) {
      throw error;
    }
    await runGitCommandWithStallTimeout(
      net,
      ["push", "origin", branch],
      signal,
    );
  }
  signal?.throwIfAborted();
  logger.info("Pushed changes to remote");
}

/** Whether the index holds this side of a conflicted file. */
const hasSide = (git: SimpleGit, side: 2 | 3, file: string): Promise<boolean> =>
  git.raw(["cat-file", "-e", `:${side}:${file}`]).then(
    () => true,
    () => false,
  );

/**
 * Settle the files git left unmerged; git's index, never a file's text, says
 * what is in conflict. Text both sides changed keeps the brain's side, and
 * the remote's text is spooled to become a conflict. A file the remote
 * deleted and the brain changed stays. A file the brain deleted and the
 * remote changed comes back. A binary file takes the remote's side, as it
 * always did: it has no text to keep.
 */
export async function settleUnmergedFiles(
  git: SimpleGit,
  baseDir: string,
  files: string[],
): Promise<void> {
  const mergeHead = await git.revparse(["MERGE_HEAD"]).then(
    (head) => head.trim(),
    () => undefined,
  );
  for (const file of files) {
    const ours = await hasSide(git, 2, file);
    const theirs = await hasSide(git, 3, file);
    if (ours && theirs && file.endsWith(".md")) {
      await spoolPullConflict(baseDir, {
        path: file,
        text: await git.show([`:3:${file}`]),
        remoteCommit: mergeHead ?? (await git.revparse([`:3:${file}`])).trim(),
      });
      await git.raw(["checkout", "--ours", "--", file]);
    } else if (ours && !theirs) {
      await git.raw(["checkout", "--ours", "--", file]);
    } else if (theirs) {
      await git.raw(["checkout", "--theirs", "--", file]);
    } else {
      await git.raw(["rm", "--force", "--", file]);
    }
  }
}

/** Settle what an interrupted merge left unmerged before staging over it. */
async function settleLeftoverConflicts(
  git: SimpleGit,
  logger: Logger,
): Promise<void> {
  const { conflicted } = await git.status();
  if (conflicted.length === 0) return;

  logger.warn("Settling files an earlier merge left unmerged", {
    files: conflicted,
  });
  const baseDir = (await git.revparse(["--show-toplevel"])).trim();
  await settleUnmergedFiles(git, baseDir, conflicted);
}

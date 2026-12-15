import type { SimpleGit } from "simple-git";
import { getErrorMessage } from "@brains/utils/error";
import type { Logger } from "@brains/utils/logger";
import { GitStallError, runGitCommandWithStallTimeout } from "./git-stall";
import type { GitNetwork } from "./git-stall";

/** Stage and commit all changes. */
export async function commitGitChanges(
  git: SimpleGit,
  logger: Logger,
  message?: string,
): Promise<void> {
  const finalMessage = message ?? `Auto-sync: ${new Date().toISOString()}`;

  await resolveLocalConflicts(git, logger);
  await git.add(["-A"]);
  await assertNoConflictMarkers(git);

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

async function resolveLocalConflicts(
  git: SimpleGit,
  logger: Logger,
): Promise<void> {
  const status = await git.status();
  if (status.conflicted.length === 0) {
    return;
  }

  logger.warn("Resolving conflicts with local version", {
    files: status.conflicted,
  });
  for (const file of status.conflicted) {
    await git.raw(["checkout", "--ours", file]);
  }
}

async function assertNoConflictMarkers(git: SimpleGit): Promise<void> {
  const diff = await git.diff(["--cached", "--name-only"]);
  for (const file of diff.split("\n").filter((f) => f.trim())) {
    try {
      const content = await git.show([`:${file}`]);
      if (containsConflictBlock(content)) {
        throw new Error(
          `Conflict markers found in ${file}. Manual intervention required.`,
        );
      }
    } catch (error) {
      if (error?.toString().includes("Conflict markers found")) throw error;
      // Can't read file (deleted, binary) — skip check
    }
  }
}

function containsConflictBlock(content: string): boolean {
  let state: "outside" | "local" | "remote" = "outside";

  for (const line of content.split(/\r?\n/)) {
    if (/^<{7,}(?: .*)?$/.test(line)) {
      state = "local";
      continue;
    }
    if (state === "local" && /^={7,}$/.test(line)) {
      state = "remote";
      continue;
    }
    if (state === "remote" && /^>{7,}(?: .*)?$/.test(line)) {
      return true;
    }
  }

  return false;
}

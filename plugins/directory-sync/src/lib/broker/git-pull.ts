import type { SimpleGit } from "simple-git";
import { getErrorMessage } from "@brains/utils/error";
import type { Logger } from "@brains/utils/logger";
import type { FileRename, PullResult } from "../../types";
import {
  commitGitChanges,
  pushGitChanges,
  settleUnmergedFiles,
} from "./git-commit";
import { reconcileRemoteDeletedFiles } from "../git-remote-deletion-reconciliation";
import { GitStallError, runGitCommandWithStallTimeout } from "./git-stall";
import type { GitNetwork } from "./git-stall";
import { listPullConflicts } from "./pull-conflict-spool";
import {
  GitConnectRefusedError,
  meetRepository,
  sharesHistory,
} from "./git-first-contact";
import { awaitsRepository, repositoryReached } from "../checkout-state";
import { GIT_NOT_CONNECTED_YET } from "../git-connect-refusal";
import { OwnerGitError } from "../owner-git-policy";
import type { WhenBothHaveContent } from "../../types/config";

/** A repository connected in Studio whose branch was replaced. */
const OTHER_HISTORY =
  "The repository's branch was replaced with another history, so nothing was merged, sent or changed. Put the earlier branch back on GitHub to go on.";

interface ChangedPaths {
  files: string[];
  deletedFiles: string[];
}

/**
 * Pull changes from remote. Returns the list of changed file paths.
 * Does NOT trigger imports — the caller decides what to do with the files.
 *
 * A checkout that has never reached its repository meets it here first:
 * see `meetRepository`, which `whenBothHaveContent` steers.
 */
export async function pullGitChanges(
  git: SimpleGit,
  logger: Logger,
  branch: string,
  net: GitNetwork,
  signal?: AbortSignal,
  whenBothHaveContent: WhenBothHaveContent = "refuse",
): Promise<PullResult> {
  signal?.throwIfAborted();
  logger.debug("Pulling from origin", { branch });

  const status = await git.status();
  if (!status.isClean()) {
    logger.warn("Committing local changes before pull");
    await commitGitChanges(
      git,
      logger,
      "Pre-pull commit: preserving local changes",
    );
  }

  const headBefore = await git.revparse(["HEAD"]);
  const remoteHeadBefore = await tryResolveRemoteHead(git, branch);

  try {
    // The network fetch runs on a throwaway, stall-guarded instance so an
    // unresponsive remote can't hang the caller and wedge the git lock.
    await runGitCommandWithStallTimeout(
      net,
      ["fetch", "origin", branch],
      signal,
    );
    signal?.throwIfAborted();
    if (
      (await awaitsRepository(net.baseDir)) &&
      (await meetRepository({
        git,
        logger,
        branch,
        net,
        whenBothHaveContent,
        signal,
      })) === "settled"
    ) {
      const result = await getPullChanges(
        git,
        headBefore,
        remoteHeadBefore,
        branch,
      );
      return await withUnacknowledgedConflicts(result, net.baseDir);
    }
    if (net.authorize && !(await sharesHistory(git, branch))) {
      const seen = `refs/remotes/origin/${branch}`;
      await git.raw(
        remoteHeadBefore
          ? ["update-ref", seen, remoteHeadBefore]
          : ["update-ref", "-d", seen],
      );
      throw new OwnerGitError(OTHER_HISTORY);
    }
    await mergeRemote(git, branch);
    // A merge that stops on conflicts reports them on stdout and may not
    // fail the command, so the index is asked.
    const unmerged = (await git.status()).conflicted;
    if (unmerged.length > 0) {
      await resolveMergeConflicts(
        git,
        logger,
        net.baseDir,
        "merge stopped on conflicts",
        unmerged,
      );
    }

    const result = await getPullChanges(
      git,
      headBefore,
      remoteHeadBefore,
      branch,
    );
    await reconcileRemoteDeletedFiles({
      git,
      logger,
      syncPath: net.baseDir,
      deletedFiles: result.deletedFiles ?? [],
    });
    signal?.throwIfAborted();
    return await withUnacknowledgedConflicts(result, net.baseDir);
  } catch (pullError) {
    return handlePullError(
      { git, logger, branch, net, headBefore, remoteHeadBefore, signal },
      pullError,
    );
  }
}

/**
 * A pull without a remote: what the directory holds is committed, and the
 * remote texts of an earlier merge still wait to be recorded.
 */
export async function commitWithoutPull(
  git: SimpleGit,
  logger: Logger,
  baseDir: string,
): Promise<PullResult> {
  await commitGitChanges(git, logger);
  return withUnacknowledgedConflicts({ files: [] }, baseDir);
}

/** What a pull attempt knew before it failed. */
interface PullAttempt {
  git: SimpleGit;
  logger: Logger;
  branch: string;
  net: GitNetwork;
  headBefore: string;
  remoteHeadBefore: string | undefined;
  signal?: AbortSignal | undefined;
}

async function handlePullError(
  attempt: PullAttempt,
  pullError: unknown,
): Promise<PullResult> {
  const { git, logger, branch, net, headBefore, remoteHeadBefore, signal } =
    attempt;
  if (signal?.aborted) throw signal.reason;
  if (
    pullError instanceof GitStallError ||
    pullError instanceof OwnerGitError ||
    pullError instanceof GitConnectRefusedError
  ) {
    throw pullError;
  }

  const msg = getErrorMessage(pullError);
  const mergeStatus = await git.status();

  if (msg.includes("CONFLICT") || mergeStatus.conflicted.length > 0) {
    await resolveMergeConflicts(
      git,
      logger,
      net.baseDir,
      msg,
      mergeStatus.conflicted,
    );
    const result = await getPullChanges(
      git,
      headBefore,
      remoteHeadBefore,
      branch,
    );
    await reconcileRemoteDeletedFiles({
      git,
      logger,
      syncPath: net.baseDir,
      deletedFiles: result.deletedFiles ?? [],
    });
    return withUnacknowledgedConflicts(result, net.baseDir);
  }

  const awaiting = await awaitsRepository(net.baseDir);
  if (msg.includes("couldn't find remote ref")) {
    // Reached, and it has no history to meet: the brain's becomes its first.
    if (awaiting) await repositoryReached(net.baseDir);
    return bootstrapRemoteBranch(git, logger, branch, net, signal);
  }

  throw new Error(
    awaiting ? `${GIT_NOT_CONNECTED_YET} ${msg}` : `Failed to pull: ${msg}`,
  );
}

async function getPullChanges(
  git: SimpleGit,
  headBefore: string,
  remoteHeadBefore: string | undefined,
  branch: string,
): Promise<PullResult> {
  const headAfter = await git.revparse(["HEAD"]);
  const localChanges =
    headBefore === headAfter
      ? { files: [], deletedFiles: [] }
      : await getChangedPaths(git, headBefore, headAfter);

  const remoteHeadAfter = await tryResolveRemoteHead(git, branch);
  const remoteChanges =
    remoteHeadBefore && remoteHeadAfter && remoteHeadBefore !== remoteHeadAfter
      ? await getChangedPaths(git, remoteHeadBefore, remoteHeadAfter)
      : undefined;

  const renames =
    headBefore === headAfter
      ? []
      : await getRenamedPaths(git, headBefore, headAfter);

  return {
    files: [
      ...new Set([...localChanges.files, ...(remoteChanges?.files ?? [])]),
    ],
    deletedFiles: await withoutKeptFiles(
      git,
      remoteChanges?.deletedFiles ?? localChanges.deletedFiles,
    ),
    ...(renames.length > 0 && { renames }),
  };
}

/**
 * The deletions the checkout took. A file the remote deleted and the brain
 * changed stays in the merge, and is no deletion.
 */
export async function withoutKeptFiles(
  git: SimpleGit,
  deletedFiles: string[],
): Promise<string[]> {
  const kept = await Promise.all(
    deletedFiles.map((file) =>
      git.raw(["cat-file", "-e", `HEAD:${file}`]).then(
        () => true,
        () => false,
      ),
    ),
  );
  return deletedFiles.filter((_, index) => !kept[index]);
}

/**
 * Merge what was fetched. Histories that share a version merge as git
 * merges them, and what it cannot merge is left for the caller. Histories
 * that share none have no version both sides started from: the remote wins,
 * as it always did. A checkout that never reached its repository does not
 * get here with content on both sides; `meetRepository` decides first.
 */
async function mergeRemote(git: SimpleGit, branch: string): Promise<void> {
  const remoteRef = `refs/remotes/origin/${branch}`;
  const related = await sharesHistory(git, branch);
  await git.raw(
    related
      ? ["merge", "--no-edit", remoteRef]
      : [
          "merge",
          "--no-edit",
          "--allow-unrelated-histories",
          "--strategy=recursive",
          "-Xtheirs",
          remoteRef,
        ],
  );
}

/** The pull's result with every remote text still waiting to be recorded. */
async function withUnacknowledgedConflicts(
  result: PullResult,
  baseDir: string,
): Promise<PullResult> {
  const conflicts = await listPullConflicts(baseDir);
  return conflicts.length === 0 ? result : { ...result, conflicts };
}

/**
 * The files that hold the same under another name between two commits. One
 * that was edited too is left out: git would pair it by resemblance, which
 * also pairs a deleted file with an unrelated new one from the same
 * template. Asked for apart from the changed paths, which list a rename as a
 * removed file and a new one, as imports and remote deletions need them.
 */
export async function getRenamedPaths(
  git: SimpleGit,
  from: string,
  to: string,
): Promise<FileRename[]> {
  const diff = await git.raw([
    "diff",
    "--name-status",
    "-z",
    "--find-renames=100%",
    "--no-rename-empty",
    "--diff-filter=R",
    from,
    to,
  ]);
  // A score, the old name and the new name, for each.
  const fields = diff.split("\0");
  return fields.flatMap((field, index) => {
    const [before, after] = [fields[index + 1], fields[index + 2]];
    return index % 3 === 0 && field.startsWith("R") && before && after
      ? [{ from: before, to: after }]
      : [];
  });
}

/** How a raw diff line tells of a symbolic link that is removed. */
const REMOVED_LINK = /^:120000 000000 /;

/**
 * The paths that differ between two commits. A removed symbolic link is left
 * out: links are never followed, so no file went with it.
 */
export async function getChangedPaths(
  git: SimpleGit,
  from: string,
  to: string,
): Promise<ChangedPaths> {
  // Without `-z`, git quotes and escapes a name with an accent or a quote.
  const diff = await git.raw(["diff", "--raw", "-z", "--no-renames", from, to]);
  // The modes, the objects and a status, then a name, for each.
  const fields = diff.split("\0");
  const changed = fields.flatMap((entry, index) => {
    const path = fields[index + 1];
    return index % 2 === 0 && entry && path && !REMOVED_LINK.test(entry)
      ? [{ status: entry.split(" ").at(-1) ?? "", path }]
      : [];
  });
  return {
    files: changed.map(({ path }) => path),
    deletedFiles: changed
      .filter(({ status }) => status.startsWith("D"))
      .map(({ path }) => path),
  };
}

export async function tryResolveRemoteHead(
  git: SimpleGit,
  branch: string,
): Promise<string | undefined> {
  try {
    return await git.revparse([`refs/remotes/origin/${branch}`]);
  } catch {
    return undefined;
  }
}

/**
 * Settle the files git could not merge, by the rule every commit follows,
 * and conclude the merge.
 */
async function resolveMergeConflicts(
  git: SimpleGit,
  logger: Logger,
  baseDir: string,
  msg: string,
  conflictedFiles: string[],
): Promise<void> {
  logger.warn("Resolving merge conflict", { error: msg });
  await settleUnmergedFiles(git, baseDir, conflictedFiles);
  await git.add(["-A"]);
  await git.commit("Auto-resolve merge conflict (the brain's version kept)");
}

async function bootstrapRemoteBranch(
  git: SimpleGit,
  logger: Logger,
  branch: string,
  net: GitNetwork,
  signal?: AbortSignal,
): Promise<PullResult> {
  // Remote is empty (no branches) — bootstrap it by committing any
  // pending local changes and pushing to create the remote branch.
  // Without this the initial brain-data content would sit locally
  // forever, never reaching the remote.
  logger.info("Remote branch doesn't exist yet, bootstrapping via push");
  try {
    await commitGitChanges(git, logger, "Bootstrap remote branch");
  } catch (commitError) {
    // "nothing to commit" is fine — we still need to push the
    // existing local history to create the remote branch.
    const studiog = getErrorMessage(commitError);
    if (!studiog.includes("nothing to commit")) {
      throw commitError;
    }
  }
  signal?.throwIfAborted();
  await pushGitChanges(logger, branch, net, signal);
  return { files: [], deletedFiles: [] };
}

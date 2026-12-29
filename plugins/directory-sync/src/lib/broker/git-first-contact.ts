import type { SimpleGit } from "simple-git";
import { readFile, rm, writeFile } from "fs/promises";
import { join } from "path";
import type { Logger } from "@brains/utils/logger";
import { pathExists } from "../fs-utils";
import { AWAITING_REPOSITORY } from "../local-checkout";
import { GIT_CONNECT_REFUSED_AT_SYNC } from "../git-connect-refusal";
import type { WhenBothHaveContent } from "../../types/config";
import { pushGitChanges } from "./git-commit";
import { runGitCommandWithStallTimeout } from "./git-stall";
import type { GitNetwork } from "./git-stall";

/**
 * The marker's text once local history was rewritten without a repository.
 * A repository that shares its older commits still holds what was purged,
 * and a merge would bring it back, so the two count as unrelated.
 */
const HISTORY_REWRITTEN = "rewritten";

/** The commit that keeps the brain's content over the repository's. */
export const KEEP_BRAIN_COMMIT =
  "Keep the brain's content over the repository's";

/** A first connection refused on reaching the repository; nothing merged. */
export class GitConnectRefusedError extends Error {
  constructor() {
    super(GIT_CONNECT_REFUSED_AT_SYNC);
    this.name = "GitConnectRefusedError";
  }
}

const markerPath = (dataDir: string): string =>
  join(dataDir, ".git", AWAITING_REPOSITORY);

export function awaitsRepository(dataDir: string): Promise<boolean> {
  return pathExists(markerPath(dataDir));
}

export async function markAwaitingRepository(dataDir: string): Promise<void> {
  await writeFile(markerPath(dataDir), "");
}

export async function markHistoryRewritten(dataDir: string): Promise<void> {
  await writeFile(markerPath(dataDir), HISTORY_REWRITTEN);
}

function historyRewritten(dataDir: string): Promise<boolean> {
  return readFile(markerPath(dataDir), "utf8").then(
    (text) => text.trim() === HISTORY_REWRITTEN,
    () => false,
  );
}

export async function repositoryReached(dataDir: string): Promise<void> {
  await rm(markerPath(dataDir), { force: true });
}

/** Whether HEAD and the fetched remote branch share a commit. */
export async function sharesHistory(
  git: SimpleGit,
  branch: string,
): Promise<boolean> {
  return git.raw(["merge-base", "HEAD", `refs/remotes/origin/${branch}`]).then(
    (base) => base.trim().length > 0,
    () => false,
  );
}

/**
 * Whether the fetched remote branch and the checkout both hold content with
 * no history in common. Any file the checkout holds counts, committed or
 * not, except the placeholder an empty first commit was given.
 */
export async function bothHaveContent(
  git: SimpleGit,
  branch: string,
  dataDir: string,
): Promise<boolean> {
  if (
    (await sharesHistory(git, branch)) &&
    !(await historyRewritten(dataDir))
  ) {
    return false;
  }
  const files = await git.raw([
    "ls-files",
    "-z",
    "--cached",
    "--others",
    "--exclude-standard",
  ]);
  return files.split("\0").some((path) => path !== "" && path !== ".gitkeep");
}

/**
 * At a start, for a checkout that has never reached its repository: whether
 * it is reached now with content of its own while the brain has some, and
 * the first connection is refused, as it is for a directory that is not a
 * checkout yet. Unreached, or with a choice configured, the first sync that
 * reaches it decides.
 */
export async function refusesOnReaching(options: {
  git: SimpleGit;
  logger: Logger;
  branch: string;
  net: GitNetwork;
  whenBothHaveContent: WhenBothHaveContent;
  signal?: AbortSignal | undefined;
}): Promise<boolean> {
  const { git, logger, branch, net, signal } = options;
  if (options.whenBothHaveContent !== "refuse") return false;
  try {
    await runGitCommandWithStallTimeout(
      net,
      ["fetch", "--no-tags", "origin", branch],
      signal,
    );
  } catch (error) {
    if (signal?.aborted) throw signal.reason;
    logger.warn("Repository still not reached; not connected yet", { error });
    return false;
  }
  if (!(await bothHaveContent(git, branch, net.baseDir))) return false;
  await git.raw(["update-ref", "-d", `refs/remotes/origin/${branch}`]);
  return true;
}

/**
 * The remote branch is fetched and this checkout has never reached it
 * before. When both hold content, the configured choice applies before
 * any merge; `refuse` leaves both as they are. Otherwise the sync goes on
 * as an established connection's does.
 *
 * Answers `settled` when the choice built the branch, so nothing is left to
 * merge, and `merge` when the ordinary merge follows.
 */
export async function meetRepository(options: {
  git: SimpleGit;
  logger: Logger;
  branch: string;
  net: GitNetwork;
  whenBothHaveContent: WhenBothHaveContent;
  signal?: AbortSignal | undefined;
}): Promise<"settled" | "merge"> {
  const { git, logger, branch, net, signal } = options;
  const remoteRef = `refs/remotes/origin/${branch}`;
  if (!(await bothHaveContent(git, branch, net.baseDir))) {
    await repositoryReached(net.baseDir);
    return "merge";
  }
  switch (options.whenBothHaveContent) {
    case "refuse":
      // Not connected: the next sync and the next start decide again, and
      // until then nothing compares the brain with a history it never took.
      await git.raw(["update-ref", "-d", remoteRef]);
      throw new GitConnectRefusedError();
    case "keep-brain":
      logger.info("Keeping the brain's content over the repository's");
      // Both histories stay; the brain's files are the merge's content.
      await git.raw([
        "merge",
        "--no-edit",
        "--allow-unrelated-histories",
        "-s",
        "ours",
        "-m",
        KEEP_BRAIN_COMMIT,
        remoteRef,
      ]);
      await repositoryReached(net.baseDir);
      try {
        await pushGitChanges(logger, branch, net, signal);
      } catch (error) {
        if (signal?.aborted) throw signal.reason;
        // The merge is what keeps the brain's content; the next
        // commit-and-push makes the push again.
        logger.warn("Pushing the brain's content to the repository failed", {
          error,
        });
      }
      return "settled";
    case "keep-repository":
      logger.info("The repository's content replaces the brain's");
      await git.raw(["checkout", "-f", "-B", branch, "--track", remoteRef]);
      await git.raw(["clean", "-fd"]);
      await repositoryReached(net.baseDir);
      return "settled";
  }
}

import { readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { simpleGit, type SimpleGit } from "simple-git";
import { getErrorMessage } from "@brains/utils/error";
import type { Logger } from "@brains/utils/logger";
import type { NotSyncing } from "../../types/results";
import { enterCheckoutState, HISTORY_REWRITTEN } from "../checkout-state";
import {
  bindingName,
  bindingText,
  OwnerGitError,
  type OwnerGitTarget,
} from "../owner-git-policy";
import { commitGitChanges, pushGitChanges } from "./git-commit";
import { MANAGED_GIT_CONFIG_ARGS } from "./git-credentials";
import { isAncestor } from "./git-reconciliation-state";
import { attachRemote } from "./git-repository";
import { runGitCommandWithStallTimeout, type GitNetwork } from "./git-stall";
import { aheadOf } from "./owner-pull";

/** The commit the repository in brain.yaml was on when the brain left it. */
const FORMER_HEAD = "rizom-owner-git.former";

const formerHead = (dataDir: string): string =>
  join(dataDir, ".git", FORMER_HEAD);

/** The repository the owner moves the brain to, until it is there. */
export interface RepositoryMove {
  target: OwnerGitTarget;
  remoteUrl: string;
  /** Why the move waits. */
  held?: NotSyncing;
  /** Before each transfer to it; `empty` while it has to be. */
  authorize(empty: boolean): Promise<Record<string, string>>;
  /** What the move needed can be forgotten. */
  settled(): Promise<void>;
}

export interface MoveOptions {
  git: SimpleGit;
  logger: Logger;
  move: RepositoryMove;
  /** The branch the brain is on now. */
  branch: string;
  /** For the current repository; absent when it was disconnected before. */
  current: GitNetwork | undefined;
  /** Whether the current one is the repository in brain.yaml. */
  leavesDeployment: boolean;
  net: Omit<GitNetwork, "authorize">;
  signal?: AbortSignal | undefined;
}

/**
 * Give the new repository everything, and only then let go of the current
 * one, which has just been synced and gets what it lacks first. The switch is
 * one marker in the checkout: before it the brain is with the current
 * repository, after it with the new one, and a start finishes the rest.
 */
export async function moveRepository(options: MoveOptions): Promise<void> {
  const { git, logger, move, branch, current, net, signal } = options;
  await commitGitChanges(git, logger);
  if (current && (await aheadOf(git, branch)))
    await pushGitChanges(logger, branch, current, signal);
  const head = (await git.revparse(["HEAD"])).trim();
  await sendTo(options, head);
  signal?.throwIfAborted();
  if (options.leavesDeployment)
    await writeFile(formerHead(net.baseDir), `${head}\n`);
  await enterCheckoutState(net.baseDir, "move", bindingText(move.target));
  logger.info("Moving to the repository chosen in Studio");
}

/** Push to the new repository, and read back that it holds this commit. */
async function sendTo(
  { move, net, git, signal }: MoveOptions,
  head: string,
): Promise<void> {
  const ref = `refs/heads/${move.target.branch}`;
  const run = (empty: boolean, args: string[]): Promise<string> =>
    runGitCommandWithStallTimeout(
      { ...net, authorize: () => move.authorize(empty) },
      args,
      signal,
    );
  /** The commit it is on; none while it has no such branch. */
  const held = async (): Promise<string | undefined> => {
    try {
      await run(false, ["fetch", "--no-tags", move.remoteUrl, ref]);
    } catch (error) {
      if (getErrorMessage(error).includes("couldn't find remote ref"))
        return undefined;
      throw error;
    }
    return (await git.revparse(["FETCH_HEAD"])).trim();
  };
  const found = await held();
  if (found === head) return;
  // An earlier try can have sent it part of this history, and nothing else.
  if (found && !(await isAncestor(git, found, head)))
    throw new OwnerGitError(
      "The new repository holds content this brain did not put there, so nothing was sent to it. Choose an empty one.",
    );
  await run(!found, ["push", move.remoteUrl, `${head}:${ref}`]);
  if ((await held()) !== head)
    throw new OwnerGitError("The new repository does not hold everything yet.");
}

/**
 * Whether the history here still has this commit. A Git that fails is an
 * error, never a no: that would refuse the way back for good.
 */
async function stillHolds(git: SimpleGit, commit: string): Promise<boolean> {
  // Both answer a no without a message, which comes back as nothing.
  const kept = await git.raw([
    "rev-parse",
    "--verify",
    "--quiet",
    `${commit}^{commit}`,
  ]);
  if (!kept.trim()) return false;
  return (await git.raw(["merge-base", commit, "HEAD"])).trim() === commit;
}

/**
 * Disconnected in Studio: the repository in brain.yaml counts again. The next
 * sync meets it as at a first connection, and merges, since it shares this
 * history. Once deleted entries were purged from the history here, it still
 * holds them and a merge would bring them back, so then it is refused.
 */
export async function returnToDeployment(options: {
  dataDir: string;
  remoteUrl: string;
  branch: string;
  logger: Logger;
}): Promise<void> {
  const { dataDir, remoteUrl, branch, logger } = options;
  const git = simpleGit(dataDir, {
    config: MANAGED_GIT_CONFIG_ARGS,
    unsafe: { allowUnsafeHooksPath: true },
  });
  const former = await readFile(formerHead(dataDir), "utf8").then(
    (text) => text.trim(),
    () => undefined,
  );
  const purged = former !== undefined && !(await stillHolds(git, former));
  await enterCheckoutState(dataDir, "release", purged ? HISTORY_REWRITTEN : "");
  const seen = await git.raw([
    "for-each-ref",
    "--format=%(refname)",
    "refs/remotes/origin",
  ]);
  for (const ref of seen.split("\n").filter(Boolean))
    await git.raw(["update-ref", "--no-deref", "-d", ref]);
  await attachRemote(git, remoteUrl, branch);
  await rm(join(dataDir, ".git", bindingName), { force: true });
  await rm(formerHead(dataDir), { force: true });
  logger.info("Back to the repository in brain.yaml", { purged });
}

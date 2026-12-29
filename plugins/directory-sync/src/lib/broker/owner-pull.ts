import type { SimpleGit } from "simple-git";
import { getErrorMessage } from "@brains/utils/error";
import type { Logger } from "@brains/utils/logger";
import type { PullResult } from "../../types";
import {
  bindAttachedCheckout,
  checkoutState,
  enterCheckoutState,
  historyRewritten,
  markerText,
  repositoryReached,
} from "../checkout-state";
import {
  bindingName,
  checkoutTarget,
  OwnerGitError,
  type OwnerGitTarget,
} from "../owner-git-policy";
import { commitGitChanges, pushGitChanges } from "./git-commit";
import { sharesHistory } from "./git-first-contact";
import { commitWithoutPull, pullGitChanges } from "./git-pull";
import { attachRemote, BranchTakenError } from "./git-repository";
import { runGitCommandWithStallTimeout, type GitNetwork } from "./git-stall";

export interface OwnerPullOptions {
  git: SimpleGit;
  logger: Logger;
  remoteUrl: string;
  target: OwnerGitTarget;
  reached: boolean;
  net: GitNetwork;
  signal?: AbortSignal | undefined;
}

/**
 * Sync with the repository connected in Studio: bring in what it has, and
 * push what it lacks, which finishes a push that failed or was cut short.
 */
export async function syncOwnerRepository(
  options: OwnerPullOptions,
): Promise<PullResult> {
  const { git, logger, target, net, signal } = options;
  if (!options.reached && (await reachRepository(options)) === "pushed")
    return commitWithoutPull(git, logger, net.baseDir);
  const pulled = await pullGitChanges(git, logger, target.branch, net, signal);
  if (await aheadOf(git, target.branch))
    await pushGitChanges(logger, target.branch, net, signal);
  return pulled;
}

/** Whether the branch has commits its repository did not have when last seen. */
export async function aheadOf(
  git: SimpleGit,
  branch: string,
): Promise<boolean> {
  const commits = await git.raw([
    "rev-list",
    "--max-count=1",
    `refs/remotes/origin/${branch}..HEAD`,
  ]);
  return commits.trim().length > 0;
}

/**
 * Give an empty repository the history this brain kept so far. The checkout
 * stays marked as attaching until the repository holds that history, so a
 * brain that stops at any point finds out from the repository whether it
 * does, and nothing counts as connected before.
 */
async function reachRepository({
  git,
  logger,
  remoteUrl,
  target,
  net,
  signal,
}: OwnerPullOptions): Promise<"pushed" | "found"> {
  const { baseDir } = net;
  const { branch } = target;
  await commitGitChanges(git, logger);
  await attach(git, baseDir, remoteUrl, target);
  const found = await runGitCommandWithStallTimeout(
    net,
    ["fetch", "--no-tags", "origin", branch],
    signal,
  ).then(
    () => true,
    (error: unknown) => {
      if (getErrorMessage(error).includes("couldn't find remote ref"))
        return false;
      throw error;
    },
  );
  if (
    found &&
    (!(await sharesHistory(git, branch)) || (await historyRewritten(baseDir)))
  ) {
    await git.raw(["update-ref", "-d", `refs/remotes/origin/${branch}`]);
    throw new OwnerGitError(
      "The repository holds content this brain did not put there, so nothing was merged, sent or changed. Disconnect, then connect an empty repository.",
    );
  }
  if (!found) await pushGitChanges(logger, branch, net, signal);
  if ((await checkoutState(baseDir)) === "attaching")
    await bindAttachedCheckout(baseDir, bindingName);
  else await repositoryReached(baseDir);
  logger.info("Connected to the repository chosen in Studio");
  return found ? "found" : "pushed";
}

/** Point the checkout at the repository, on its branch. Transfers nothing. */
async function attach(
  git: SimpleGit,
  dataDir: string,
  remoteUrl: string,
  { repo, repositoryId, branch }: OwnerGitTarget,
): Promise<void> {
  if (!(await checkoutTarget(dataDir))) {
    const text = JSON.stringify({ repo, repositoryId, branch });
    // What another repository was seen to hold says nothing about this one.
    if ((await markerText(dataDir, "attaching")) !== text) {
      const seen = await git.raw([
        "for-each-ref",
        "--format=%(refname)",
        "refs/remotes/origin",
      ]);
      for (const ref of seen.split("\n").filter(Boolean))
        await git.raw(["update-ref", "--no-deref", "-d", ref]);
    }
    await enterCheckoutState(dataDir, "attach", text);
  }
  await attachRemote(git, remoteUrl, branch).catch((error: unknown) => {
    if (!(error instanceof BranchTakenError)) throw error;
    throw new OwnerGitError(
      `The content directory already has a branch "${branch}" with other commits. Disconnect, then connect with another branch name.`,
    );
  });
}

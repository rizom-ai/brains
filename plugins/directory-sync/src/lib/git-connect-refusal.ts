import type { GitConnectRefusal } from "../types/results";

/**
 * What an operator reads when a first connection was refused: in the startup
 * log, in sync status, in operational health and in Studio's Sync page.
 * It names what happened and every way forward, and fits a recorded issue.
 */
export const GIT_CONNECT_REFUSED =
  "Git sync is off: the content directory and the repository both hold content, so nothing was checked out or deleted. Choose in plugins.directory-sync.git.whenBothHaveContent: keep-brain (the brain's content becomes the repository's) or keep-repository (the repository's content replaces the brain's), or connect an empty repository. Then restart.";

/** How many of a repository's branches are named, and how long a name may be. */
const NAMED_BRANCHES = 3;
const NAMED_BRANCH_LENGTH = 30;

const shortened = (name: string): string =>
  name.length > NAMED_BRANCH_LENGTH
    ? `${name.slice(0, NAMED_BRANCH_LENGTH)}…`
    : name;

/** What an operator reads, in the same places, when a start was refused. */
export function refusalMessage(
  refusal: GitConnectRefusal,
  branch: string = "main",
): string {
  if (refusal.refused === "both-have-content") return GIT_CONNECT_REFUSED;
  const { branches } = refusal;
  const others = branches.length - NAMED_BRANCHES;
  const named = branches.slice(0, NAMED_BRANCHES).map(shortened).join(", ");
  return `Git sync is off: the repository has no branch "${shortened(branch)}". It has: ${named}${others > 0 ? ` and ${others} more` : ""}. Nothing was checked out or changed. Set plugins.directory-sync.git.branch to the branch that holds the content, or make the missing one in the repository. Then restart.`;
}

/**
 * The same refusal, made by a sync on a running brain that reached the
 * repository for the first time. Git sync stays on and refuses at every sync,
 * so it says that, not that Git is off: in the failed sync's standing issue,
 * operational health, sync status and Studio's Sync page.
 */
export const GIT_CONNECT_REFUSED_AT_SYNC =
  "Git sync is on but not connected to this repository: a sync reached it, and it and the content directory both hold content, so nothing was merged, pushed or deleted. Every sync refuses again until you choose in plugins.directory-sync.git.whenBothHaveContent: keep-brain or keep-repository, or connect an empty repository. Then restart.";

/**
 * What an operator reads while the first connection has not reached the
 * repository: in sync status, in Studio's Sync page and in a failed
 * sync's issue. The Git error that kept it unreachable follows it.
 */
export const GIT_NOT_CONNECTED_YET =
  "Git sync is not connected yet: the repository could not be reached, at the first connection or since. The brain keeps working on its own content and tries again at every sync. Check the network, the repository's address and token, or create the repository. If it holds content when reached, plugins.directory-sync.git.whenBothHaveContent decides what is kept.";

/** Why a checkout that runs Git is not connected: refused, or not reached. */
export function notConnectedReason(refused: boolean): string {
  return refused ? GIT_CONNECT_REFUSED_AT_SYNC : GIT_NOT_CONNECTED_YET;
}

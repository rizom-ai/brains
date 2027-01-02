import { simpleGit, type SimpleGit } from "simple-git";
import { mkdir, readdir, readFile, writeFile } from "fs/promises";
import { join } from "path";
import type { Logger } from "@brains/utils/logger";
import type { GitConnectRefusal } from "../../types/results";
import type { WhenBothHaveContent } from "../../types/config";
import { MANAGED_GIT_CONFIG_ARGS } from "./git-credentials";
import { runGitCommandWithStallTimeout } from "./git-stall";
import { isAncestor } from "./git-reconciliation-state";
import { prepareLocalHistory } from "./git-local-history";
import { refusesOnReaching } from "./git-first-contact";
import {
  awaitsRepository,
  checkoutState,
  clearStagedCheckout,
  enterCheckoutState,
  markerText,
  repositoryReached,
} from "../checkout-state";

/** The building marker's text while the brain's content is being kept. */
const KEEPING_BRAIN = "keep-brain";

/**
 * How a checkout came to be: `adopted` is the remote's history under the
 * brain's own files, which are still to be committed over it. Until they
 * are, the checkout counts as unfinished.
 */
export type PreparedRepository =
  { git: SimpleGit; adopted: boolean } | GitConnectRefusal;

/** Every local Git process here runs under the managed rules. */
function managedGit(dataDir: string): SimpleGit {
  return simpleGit(dataDir, {
    config: MANAGED_GIT_CONFIG_ARGS,
    unsafe: { allowUnsafeHooksPath: true },
  });
}

export interface PrepareGitRepositoryOptions {
  logger: Logger;
  /** The checkout belongs to a repository connected in Studio. */
  attached?: boolean | undefined;
  dataDir: string;
  remoteUrl: string;
  /** Supplied to each Git child; never written to the checkout. */
  credentialEnv: Record<string, string>;
  branch: string;
  timeoutMs: number;
  /** See `git.whenBothHaveContent`; refuses when absent. */
  whenBothHaveContent?: WhenBothHaveContent | undefined;
  onProgress?: (() => void) | undefined;
  signal?: AbortSignal | undefined;
}

export async function prepareGitRepository(
  options: PrepareGitRepositoryOptions,
): Promise<PreparedRepository> {
  const {
    logger,
    dataDir,
    remoteUrl,
    credentialEnv,
    branch,
    timeoutMs,
    onProgress,
    signal,
  } = options;

  await mkdir(dataDir, { recursive: true });
  await clearStagedCheckout(dataDir);

  if (!remoteUrl) {
    const git = managedGit(dataDir);
    const state = await checkoutState(dataDir);
    if (state !== "absent") await prepareLocalHistory(git, dataDir);
    // A checkout a removed repository left half built is not to be finished:
    // finishing replaces what the directory holds. One left half attached
    // keeps its marker, by which it can be attached again, and one that
    // belongs to a repository connected in Studio goes on with it later.
    if (state !== "attaching" && !options.attached)
      await enterCheckoutState(dataDir, "wait");
    await completeGitDir(dataDir, branch);
    return { git, adopted: false };
  }

  let adopted = false;
  // A fresh directory is built; so is a checkout whose bootstrap a crash
  // interrupted, which still carries its marker.
  const found = await checkoutState(dataDir);
  const checkedOut = found !== "absent" && found !== "building";
  if (found === "attaching" || found === "awaiting")
    await completeGitDir(dataDir, branch);
  if (!checkedOut) {
    const built = await prepareRepositoryFromRemote({
      logger,
      dataDir,
      remoteUrl,
      credentialEnv,
      branch,
      timeoutMs,
      whenBothHaveContent: options.whenBothHaveContent ?? "refuse",
      ...(onProgress ? { onProgress } : {}),
      ...(signal ? { signal } : {}),
    });
    if (typeof built === "object") return built;
    adopted = built === "adopted";
  }

  const git = managedGit(dataDir);

  await repairInvalidPlaceholderHead({ logger, dataDir, branch });

  const awaiting = checkedOut && (await awaitsRepository(dataDir));
  if (awaiting) await carryHistoryTo(git, branch);
  await configureRemote(git, remoteUrl);
  await ensureUpstream(git, branch);
  // Configured first: the remote may be reachable now because its URL or
  // token was corrected.
  if (
    awaiting &&
    (await refusesOnReaching({
      git,
      logger,
      branch,
      net: {
        baseDir: dataDir,
        timeoutMs,
        credentialEnv,
        ...(onProgress ? { onProgress } : {}),
      },
      whenBothHaveContent: options.whenBothHaveContent ?? "refuse",
      signal,
    }))
  ) {
    return { refused: "both-have-content" };
  }

  return { git, adopted };
}

/**
 * Point local history at a repository connected in Studio. Only its own
 * branch name, address and upstream change: never the files, unlike the
 * forced checkout and clean a repository from brain.yaml may use.
 */
export async function attachRemote(
  git: SimpleGit,
  remoteUrl: string,
  branch: string,
): Promise<void> {
  await carryHistoryTo(git, branch);
  await configureRemote(git, remoteUrl);
  await ensureUpstream(git, branch);
}

/** The checkout already has the branch, with commits that are not its history. */
export class BranchTakenError extends Error {}

/**
 * History kept without a repository goes on on the branch now configured.
 * Checking that branch out instead would leave the local commits behind on
 * the old one, and their files with them.
 */
async function carryHistoryTo(git: SimpleGit, branch: string): Promise<void> {
  const answer = (args: string[]): Promise<string> =>
    git.raw(args).then(
      (text) => text.trim(),
      () => "",
    );
  const current = await answer(["symbolic-ref", "--short", "--quiet", "HEAD"]);
  const head = await answer(["rev-parse", "--verify", "--quiet", "HEAD"]);
  if (!current || !head || current === branch) return;
  const ref = `refs/heads/${branch}`;
  const existing = await answer(["rev-parse", "--verify", "--quiet", ref]);
  if (existing && !(await isAncestor(git, existing, head))) {
    throw new BranchTakenError(
      `The brain's local history is on branch "${current}", and the configured branch "${branch}" holds other commits in the same checkout. Nothing was changed. Set plugins.directory-sync.git.branch to "${current}", or rename the local branch "${branch}", then restart.`,
    );
  }
  await git.raw(["update-ref", ref, head]);
  await git.raw(["symbolic-ref", "HEAD", ref]);
  // The history moved: a purge of deleted entries only rewrites this branch.
  await git.raw(["update-ref", "-d", `refs/heads/${current}`, head]);
}

/**
 * Whether a directory that is not a checkout yet holds anything a forced
 * checkout and clean would remove. Any file counts, whatever its name: the
 * brain's entries, seed content and files nothing recognizes are all gone
 * the same way. Empty folders are not content.
 */
async function holdsFiles(dataDir: string): Promise<boolean> {
  const entries = await readdir(dataDir, {
    recursive: true,
    withFileTypes: true,
  });
  return entries.some((entry) => !entry.isDirectory());
}

async function prepareRepositoryFromRemote(options: {
  logger: Logger;
  dataDir: string;
  remoteUrl: string;
  credentialEnv: Record<string, string>;
  branch: string;
  timeoutMs: number;
  whenBothHaveContent: WhenBothHaveContent;
  onProgress?: (() => void) | undefined;
  signal?: AbortSignal | undefined;
}): Promise<"built" | "adopted" | GitConnectRefusal> {
  const {
    logger,
    dataDir,
    remoteUrl,
    credentialEnv,
    branch,
    timeoutMs,
    onProgress,
    signal,
  } = options;

  const initLocally = async (reason: string): Promise<"built"> => {
    logger.info(reason, { gitUrl: remoteUrl });
    await gitInit(dataDir, branch);
    return "built";
  };

  let branches: string[];
  try {
    const refs = await runGitCommandWithStallTimeout(
      {
        baseDir: dataDir,
        timeoutMs,
        credentialEnv,
        ...(onProgress ? { onProgress } : {}),
      },
      ["ls-remote", "--heads", remoteUrl],
      signal,
    );
    branches = [...refs.matchAll(/\trefs\/heads\/(.+)$/gm)].flatMap(
      ([, name]) => (name ? [name] : []),
    );
  } catch {
    if (signal?.aborted) throw signal.reason;
    const decided = await markerText(dataDir, "building");
    if (
      decided !== undefined &&
      (await hasFetched(managedGit(dataDir), remoteUrl, branch))
    ) {
      logger.warn(
        "Repository could not be reached; finishing its checkout from what was fetched",
        { gitUrl: remoteUrl },
      );
      return finishCheckout(dataDir, branch, decided === KEEPING_BRAIN);
    }
    // Unreached is not empty: until a sync reaches it, meeting it is
    // still a first connection.
    logger.warn(
      "Repository could not be reached; not connected yet, initializing locally",
      { gitUrl: remoteUrl },
    );
    // The brain writes content from here on, so a checkout that was to
    // replace what the directory holds is not to be finished any more. One
    // that keeps the brain's content is, once the repository is reached.
    if (decided !== KEEPING_BRAIN) await enterCheckoutState(dataDir, "wait");
    await gitInit(dataDir, branch);
    // What it fetched is another repository's: nothing goes on from there.
    if (decided !== undefined)
      await managedGit(dataDir).raw([
        "update-ref",
        "-d",
        `refs/remotes/origin/${branch}`,
      ]);
    return "built";
  }

  if (branches.length === 0) {
    return initLocally("Remote is empty, initializing locally");
  }
  // Its content is on a branch nobody named. Starting one of the brain's own
  // beside it would leave that content out without a word.
  if (!branches.includes(branch))
    return { refused: "branch-missing", branches };

  // The remote has content. A checkout an earlier start left unfinished is
  // finished as it was decided then. Otherwise the directory is not a
  // checkout yet, and if it holds content too, only the owner can say which
  // side stays: replacing it here deleted every file, and the startup cleanup
  // then deleted every entity whose file was gone.
  const unfinished = await markerText(dataDir, "building");
  const bothHaveContent =
    unfinished === undefined && (await holdsFiles(dataDir));
  if (bothHaveContent && options.whenBothHaveContent === "refuse") {
    return { refused: "both-have-content" };
  }
  const keepBrain =
    unfinished === KEEPING_BRAIN ||
    (bothHaveContent && options.whenBothHaveContent === "keep-brain");

  // Built in place: a deployed data directory is a mount point, which can
  // be written into but never removed or renamed onto. Git's own state makes
  // this resumable — until the checkout below names a commit, the next start
  // builds it again.
  logger.info(
    keepBrain
      ? "Connecting repository under the brain's content"
      : "Checking out repository",
    { gitUrl: remoteUrl },
  );
  await enterCheckoutState(dataDir, "build", keepBrain ? KEEPING_BRAIN : "");
  await gitInit(dataDir, branch);
  await configureRemote(managedGit(dataDir), remoteUrl);
  try {
    await runGitCommandWithStallTimeout(
      {
        baseDir: dataDir,
        timeoutMs,
        credentialEnv,
        ...(onProgress ? { onProgress } : {}),
      },
      ["fetch", "--no-tags", "origin", branch],
      signal,
    );
  } catch (error) {
    if (signal?.aborted) throw signal.reason;
    logger.error("Fetching the repository failed", {
      gitUrl: remoteUrl,
      error,
    });
    throw error;
  }
  return finishCheckout(dataDir, branch, keepBrain);
}

/** Whether a checkout left unfinished fetched all of this repository. */
async function hasFetched(
  git: SimpleGit,
  remoteUrl: string,
  branch: string,
): Promise<boolean> {
  try {
    const url = await git.raw(["config", "--get", "remote.origin.url"]);
    if (url.trim() !== remoteUrl) return false;
    // Git writes it when everything it names has arrived.
    await git.raw(["rev-parse", "--verify", `refs/remotes/origin/${branch}`]);
    return true;
  } catch {
    return false;
  }
}

/** Build the checkout from what was fetched; the network is not needed. */
async function finishCheckout(
  dataDir: string,
  branch: string,
  keepBrain: boolean,
): Promise<"built" | "adopted"> {
  const git = managedGit(dataDir);
  if (keepBrain) {
    // The branch takes the remote's history and the files stay as they are:
    // the commit that follows records the brain's content over it, so the
    // repository's earlier content remains in its history.
    await git.raw([
      "update-ref",
      `refs/heads/${branch}`,
      `refs/remotes/origin/${branch}`,
    ]);
    // An index left empty would make the next checkout of the branch an
    // initial one, which writes the repository's files into the directory.
    await git.raw(["read-tree", "HEAD"]);
    return "adopted";
  }
  // The remote's content replaces whatever the directory held before it was
  // a checkout: an empty directory, or content the owner chose to give up.
  await git.raw([
    "checkout",
    "-f",
    "-B",
    branch,
    "--track",
    `origin/${branch}`,
  ]);
  await git.raw(["clean", "-fd"]);
  await repositoryReached(dataDir);
  return "built";
}

/**
 * The branch tracks origin, as a clone would set it up: pulls and the
 * pre-deploy backup both resolve `@{upstream}`. A checkout built without
 * one gets it here on its next start.
 */
async function ensureUpstream(git: SimpleGit, branch: string): Promise<void> {
  const merge = await git
    .raw(["config", "--get", `branch.${branch}.merge`])
    .catch(() => "");
  if (merge.trim()) return;
  await git.raw(["config", `branch.${branch}.remote`, "origin"]);
  await git.raw(["config", `branch.${branch}.merge`, `refs/heads/${branch}`]);
}

async function gitInit(dataDir: string, branch: string): Promise<void> {
  await managedGit(dataDir).raw(["init", `--initial-branch=${branch}`]);
}

/** A checkout whose start stopped before Git had made it gets made now. */
async function completeGitDir(dataDir: string, branch: string): Promise<void> {
  const made = await Promise.all(
    ["HEAD", "config"].map((name) =>
      Bun.file(join(dataDir, ".git", name)).exists(),
    ),
  );
  if (made.includes(false)) await gitInit(dataDir, branch);
}

async function repairInvalidPlaceholderHead(options: {
  logger: Logger;
  dataDir: string;
  branch: string;
}): Promise<void> {
  const { logger, dataDir, branch } = options;
  const headPath = join(dataDir, ".git", "HEAD");
  const headContents = (await readFile(headPath, "utf8")).trim();

  if (headContents !== "ref: refs/heads/.invalid") {
    return;
  }

  logger.warn("Repairing invalid git HEAD", {
    dataDir,
    branch,
    head: headContents,
  });
  await writeFile(headPath, `ref: refs/heads/${branch}\n`);
}

/**
 * The remote is stored credential-free.
 *
 * It used to be stored authenticated, which put the token in `.git/config` —
 * inside the very checkout that then gets cloned, backed up, and synced.
 */
async function configureRemote(
  git: SimpleGit,
  remoteUrl: string,
): Promise<void> {
  const remotes = await git.getRemotes(true);
  const origin = remotes.find((r) => r.name === "origin");
  if (origin) {
    await git.remote(["set-url", "origin", remoteUrl]);
  } else {
    await git.addRemote("origin", remoteUrl);
  }
}

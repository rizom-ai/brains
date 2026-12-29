import { simpleGit } from "simple-git";
import { getErrorMessage } from "@brains/utils/error";
import type { Logger } from "@brains/utils/logger";
import type { NotSyncing } from "../../types/results";
import { awaitsRepository } from "../checkout-state";
import { getGitRemoteFingerprint } from "../git-options";
import {
  repositoryUrl,
  verifyOwnerGit,
  type GitHubHost,
} from "../github-repository";
import { checkoutBranch } from "../local-checkout";
import {
  checkoutTarget,
  leftDeployment,
  OwnerGitError,
  ownerGitObjection,
  sameTarget,
  type OwnerGitAccount,
  type OwnerGitFormer,
  type OwnerGitLapse,
  type OwnerGitPolicy,
  type OwnerGitState,
  type OwnerGitTarget,
  type SavedOwnerGit,
} from "../owner-git-policy";
import { returnToDeployment } from "./owner-move";
import {
  buildGitCredentialEnv,
  MANAGED_GIT_CONFIG_ARGS,
} from "./git-credentials";
import { GitStallError, type GitNetwork } from "./git-stall";

/** The repository connected in Studio, as one operation finds it. */
export interface OwnerRemote {
  /** The branch the checkout is on. */
  branch: string;
  /** Empty while nothing is connected. */
  remoteUrl: string;
  /** The repository the checkout's history is with, transferring or not. */
  remoteFingerprint: string;
  /** Why nothing may be transferred now, though something is connected. */
  held?: NotSyncing;
  /** Only there while transfers are allowed. */
  open?: {
    target: OwnerGitTarget;
    /** Whether the repository holds this checkout's history. */
    reached: boolean;
    authorize: NonNullable<GitNetwork["authorize"]>;
  };
}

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

/** What one operation works with. */
export interface RepositoryInUse {
  /** From Studio; absent while the one in brain.yaml counts. */
  owner?: OwnerRemote;
  move?: RepositoryMove;
}

export interface OwnerRemoteOptions {
  dataDir: string;
  /** The branch of a checkout that is on none yet, or from brain.yaml. */
  branch: string;
  /** The address of the repository in brain.yaml, when it names one. */
  deployed: string | undefined;
  /** The operator's list, when there is one. */
  policy: OwnerGitPolicy | undefined;
  state: OwnerGitState;
  github: GitHubHost;
  logger: Logger;
}

/** What the saved connection allows at this moment. */
type Standing =
  | { kind: "none" }
  | { kind: "held"; account?: OwnerGitAccount; why: NotSyncing }
  | { kind: "open"; account: OwnerGitAccount; saved: SavedOwnerGit };

const lapses: Record<OwnerGitLapse, string> = {
  admin:
    "The person who approved this repository is no longer an active Admin.",
  repository: "The operator no longer approves this repository.",
  operator:
    "This brain belongs to a team or an organization, so its operator has to approve a list of repositories.",
  owner:
    "The person who approved this repository is no longer the person this brain belongs to.",
  unrecorded: "It was connected before the brain kept who approved it.",
};

const attention = (reason: string): NotSyncing => ({
  state: "attention",
  reason,
});

/**
 * Resolve the connection anew for every operation, so one made, changed or
 * stopped in Studio holds from the next operation on. The broker reads it,
 * never a socket client, and only from the sealed setting: nothing in the
 * checkout can name a destination.
 */
export function repositoryInUse(
  options: OwnerRemoteOptions,
): () => Promise<RepositoryInUse> {
  const { dataDir, deployed, github, logger } = options;
  let logged: string | undefined;
  /** A connection that can't be used is in the log once, not per operation. */
  const report = (why: NotSyncing | undefined): void => {
    const reason = why?.state === "attention" ? why.reason : undefined;
    if (reason && reason !== logged)
      logger.warn("Not syncing with the repository connected in Studio", {
        reason,
      });
    logged = reason;
  };
  const moveTo = (standing: Standing): RepositoryMove | undefined => {
    if (standing.kind === "none" || !standing.account) return undefined;
    const target = targetOf(standing.account);
    return {
      target,
      remoteUrl: repositoryUrl(github, target.repo),
      ...(standing.kind === "held" && { held: standing.why }),
      authorize: (empty) =>
        permit(options, target, async (ask) => {
          // The address is named to Git itself, so no rule may rewrite it.
          const rules = ["config", "--get-regexp", "^url\\."];
          if (await ask(rules).catch(() => "")) throw changedByHand();
          return empty;
        }),
      settled: () => settle(options, target),
    };
  };
  return async (): Promise<RepositoryInUse> => {
    const standing = await readStanding(options);
    const account = standing.kind === "none" ? undefined : standing.account;
    if (deployed) {
      const left = account?.moved === true || (await leftDeployment(dataDir));
      if (left && standing.kind === "none")
        await returnToDeployment({
          dataDir,
          remoteUrl: deployed,
          branch: options.branch,
          logger,
        });
      if (!left || standing.kind === "none") {
        const move = moveTo(standing);
        report(move?.held);
        return move ? { move } : {};
      }
    }
    const bound = await checkoutTarget(dataDir).catch(() => undefined);
    const from = account?.from;
    const move =
      account && from && bound && sameTarget(bound, from)
        ? moveTo(standing)
        : undefined;
    const owner = await ownerRemote(standing, bound, move && from);
    if (
      standing.kind === "open" &&
      bound &&
      sameTarget(bound, standing.account) &&
      (from || (deployed && !account?.moved))
    )
      await settle(options, targetOf(standing.account));
    return move ? { owner, move } : { owner };
  };
  /** What Studio connected, or while the brain moves, what it leaves. */
  async function ownerRemote(
    standing: Standing,
    bound: OwnerGitTarget | null | undefined,
    leaving: OwnerGitFormer | undefined,
  ): Promise<OwnerRemote> {
    const base = {
      branch: await checkoutBranch(dataDir, options.branch),
      remoteFingerprint: getGitRemoteFingerprint(
        bound ? repositoryUrl(github, bound.repo) : "",
      ),
    };
    if (standing.kind === "none") {
      report(undefined);
      return { ...base, remoteUrl: "" };
    }
    if (standing.kind === "held") {
      report(standing.why);
      return {
        ...base,
        remoteUrl: standing.account
          ? repositoryUrl(github, (leaving ?? standing.account).repo)
          : "",
        held: standing.why,
      };
    }
    // Disconnected before the move: nothing is synced with it any more.
    if (leaving && !leaving.token) return { ...base, remoteUrl: "" };
    const target = targetOf(leaving ?? standing.account);
    const remoteUrl = repositoryUrl(github, target.repo);
    if (bound === undefined || (bound && !sameTarget(bound, target))) {
      const why = attention(
        "Paused. The content directory belongs to another Git repository. Ask the operator to check it.",
      );
      report(why);
      return { ...base, remoteUrl, held: why };
    }
    report(undefined);
    return {
      ...base,
      remoteUrl,
      open: {
        target,
        reached: bound !== null && !(await awaitsRepository(dataDir)),
        authorize: (transfer) => authorize(options, target, transfer),
      },
    };
  }
}

const targetOf = ({
  repo,
  branch,
  repositoryId,
}: OwnerGitTarget): OwnerGitTarget => ({ repo, branch, repositoryId });

/** The token for this repository: the one connected, or the one left. */
function tokenFor(
  account: OwnerGitAccount,
  target: OwnerGitTarget,
): string | undefined {
  if (sameTarget(account, target)) return account.token;
  const { from } = account;
  return from && sameTarget(from, target) ? from.token : undefined;
}

/** Forget the former token, and note that this repository counts now. */
async function settle(
  { state, logger }: OwnerRemoteOptions,
  target: OwnerGitTarget,
): Promise<void> {
  try {
    const saved = await state.read();
    if (saved && sameTarget(saved.config, target)) await state.settled(saved);
  } catch {
    // The checkout says so already, and the next operation notes it.
    logger.warn("Could not note that the brain moved");
  }
}

/**
 * The connection as it stands, and whether its approver may still approve it.
 * When not, it stays paused until somebody approves it again, also when the
 * role or the list is restored.
 */
async function readStanding({
  policy,
  state,
  logger,
}: OwnerRemoteOptions): Promise<Standing> {
  const saved = await state.read().catch(() => undefined);
  if (saved === undefined) {
    return {
      kind: "held",
      why: attention(
        "Paused. The saved GitHub connection could not be read. The brain tries again at the next sync. If this stays, ask the operator to check the brain's encryption key.",
      ),
    };
  }
  if (!saved) return { kind: "none" };
  const { config: account, paused } = saved;
  const { repo, from, approval } = account;
  const lapsed = (why: OwnerGitLapse): Standing => ({
    kind: "held",
    account,
    why: attention(
      `Paused, approval required. ${lapses[why]} Someone who may connect it can approve it again with Resume.`,
    ),
  });
  if (approval && "lapsed" in approval) return lapsed(approval.lapsed);
  if (paused) {
    return {
      kind: "held",
      account,
      why: { state: "paused", reason: "Paused in Studio." },
    };
  }
  const person = approval
    ? await state.person(approval.by).catch(() => undefined)
    : undefined;
  if (approval && !person) {
    return {
      kind: "held",
      account,
      why: attention(
        "Paused. The brain could not check who approved this connection. It tries again at the next sync.",
      ),
    };
  }
  const why = person
    ? (ownerGitObjection(policy, person, repo) ??
      (from?.token && ownerGitObjection(policy, person, from.repo)))
    : "unrecorded";
  if (!why) return { kind: "open", account, saved };
  await state.lapse(saved, why).catch(() => {
    // Nothing is transferred now, and the next check notes it.
    logger.warn("Could not pause the connection that needs approval");
  });
  return lapsed(why);
}

const changedByHand = (): OwnerGitError =>
  new OwnerGitError(
    "The Git settings in the content directory were changed by hand. Ask the operator to check them.",
  );

/**
 * Right before each fetch and push: the connection, the checkout and the
 * repository are still the approved ones.
 */
function authorize(
  options: OwnerRemoteOptions,
  target: OwnerGitTarget,
  transfer: "fetch" | "push",
): Promise<Record<string, string>> {
  const url = repositoryUrl(options.github, target.repo);
  return permit(options, target, async (ask) => {
    // Both effective addresses, including pushurl and insteadOf rules.
    const addresses = [
      await ask(["remote", "get-url", "--all", "origin"]),
      await ask(["remote", "get-url", "--push", "--all", "origin"]),
    ];
    if (
      addresses.some((address) => address !== url) ||
      (await ask(["symbolic-ref", "HEAD"])) !== `refs/heads/${target.branch}`
    )
      throw changedByHand();
    const known = await ask([
      "for-each-ref",
      "--format=%(refname)",
      `refs/remotes/origin/${target.branch}`,
    ]);
    // The brain only ever starts a repository, it never adds to somebody's.
    return transfer === "push" && !known;
  });
}

/**
 * The environment of one transfer, once the connection and the repository
 * on GitHub are still the approved ones. `inspect` checks the checkout, and
 * says whether the repository still has to be empty.
 */
async function permit(
  options: OwnerRemoteOptions,
  target: OwnerGitTarget,
  inspect: (ask: (args: string[]) => Promise<string>) => Promise<boolean>,
): Promise<Record<string, string>> {
  const { dataDir, github } = options;
  const current = async (): Promise<string> => {
    const standing = await readStanding(options);
    if (standing.kind === "held") throw new OwnerGitError(standing.why.reason);
    const token =
      standing.kind === "open" && tokenFor(standing.account, target);
    if (!token)
      throw new OwnerGitError("The connection was changed or removed.");
    return token;
  };
  const token = await current();
  const git = simpleGit(dataDir, {
    config: MANAGED_GIT_CONFIG_ARGS,
    unsafe: { allowUnsafeHooksPath: true },
  });
  const empty = await inspect(async (args) => (await git.raw(args)).trim());
  const id = await verifyOwnerGit(github, target.repo, token, empty);
  if (id !== target.repositoryId)
    throw new OwnerGitError(
      "Another repository now has this name on GitHub, so nothing was sent to it.",
    );
  // A stop, or a new token, wins over a check that began before it.
  if ((await current()) !== token)
    throw new OwnerGitError(
      "The token was changed during the sync. The next sync uses the new one.",
    );
  const env = buildGitCredentialEnv(repositoryUrl(github, target.repo), token);
  const n = Number(env["GIT_CONFIG_COUNT"]);
  return {
    ...env,
    GIT_ALLOW_PROTOCOL: github.protocol,
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_CONFIG_COUNT: String(n + 1),
    [`GIT_CONFIG_KEY_${n}`]: "http.followRedirects",
    [`GIT_CONFIG_VALUE_${n}`]: "false",
  };
}

/** Why a transfer failed, for the owner. Git's own words stay in the log. */
export function transferFailure(error: unknown): string {
  if (error instanceof OwnerGitError) return error.message;
  if (error instanceof GitStallError)
    return "GitHub stopped answering during the sync.";
  return /\[(?:remote )?rejected\]|denied|error: 40[13]/.test(
    getErrorMessage(error),
  )
    ? "GitHub refused the push. Check that the token can read and write the repository's contents, and that its rules let the brain push to this branch."
    : "The sync with GitHub failed.";
}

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
  OwnerGitError,
  ownerGitObjection,
  sameTarget,
  type OwnerGitAccount,
  type OwnerGitLapse,
  type OwnerGitPolicy,
  type OwnerGitState,
  type OwnerGitTarget,
} from "../owner-git-policy";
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

export interface OwnerRemoteOptions {
  dataDir: string;
  /** The branch of a checkout that is on none yet. */
  branch: string;
  /** The operator's list, when there is one. */
  policy: OwnerGitPolicy | undefined;
  state: OwnerGitState;
  github: GitHubHost;
  logger: Logger;
}

/** What the saved connection allows at this moment. */
type Standing =
  | { kind: "none" }
  | { kind: "held"; repo?: string; why: NotSyncing }
  | { kind: "open"; account: OwnerGitAccount };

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
export function ownerRemote(
  options: OwnerRemoteOptions,
): () => Promise<OwnerRemote> {
  const { dataDir, github, logger } = options;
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
  return async (): Promise<OwnerRemote> => {
    const bound = await checkoutTarget(dataDir).catch(() => undefined);
    const base = {
      branch: await checkoutBranch(dataDir, options.branch),
      remoteFingerprint: getGitRemoteFingerprint(
        bound ? repositoryUrl(github, bound.repo) : "",
      ),
    };
    const standing = await readStanding(options);
    if (standing.kind === "none") {
      report(undefined);
      return { ...base, remoteUrl: "" };
    }
    if (standing.kind === "held") {
      report(standing.why);
      return {
        ...base,
        remoteUrl: standing.repo ? repositoryUrl(github, standing.repo) : "",
        held: standing.why,
      };
    }
    const { repo, branch, repositoryId } = standing.account;
    const target = { repo, branch, repositoryId };
    const remoteUrl = repositoryUrl(github, repo);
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
  };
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
  const { repo, approval } = account;
  const lapsed = (why: OwnerGitLapse): Standing => ({
    kind: "held",
    repo,
    why: attention(
      `Paused, approval required. ${lapses[why]} Someone who may connect it can approve it again with Resume.`,
    ),
  });
  if (approval && "lapsed" in approval) return lapsed(approval.lapsed);
  if (paused) {
    return {
      kind: "held",
      repo,
      why: { state: "paused", reason: "Paused in Studio." },
    };
  }
  const person = approval
    ? await state.person(approval.by).catch(() => undefined)
    : undefined;
  if (approval && !person) {
    return {
      kind: "held",
      repo,
      why: attention(
        "Paused. The brain could not check who approved this connection. It tries again at the next sync.",
      ),
    };
  }
  const why = person ? ownerGitObjection(policy, person, repo) : "unrecorded";
  if (!why) return { kind: "open", account };
  await state.lapse(saved, why).catch(() => {
    // Nothing is transferred now, and the next check notes it.
    logger.warn("Could not pause the connection that needs approval");
  });
  return lapsed(why);
}

/**
 * Right before each fetch and push: the connection, the checkout and the
 * repository are still the approved ones.
 */
async function authorize(
  options: OwnerRemoteOptions,
  target: OwnerGitTarget,
  transfer: "fetch" | "push",
): Promise<Record<string, string>> {
  const { dataDir, github } = options;
  const url = repositoryUrl(github, target.repo);
  const current = async (): Promise<OwnerGitAccount> => {
    const standing = await readStanding(options);
    if (standing.kind === "held") throw new OwnerGitError(standing.why.reason);
    if (standing.kind === "none" || !sameTarget(standing.account, target))
      throw new OwnerGitError("The connection was changed or removed.");
    return standing.account;
  };
  const account = await current();
  const git = simpleGit(dataDir, {
    config: MANAGED_GIT_CONFIG_ARGS,
    unsafe: { allowUnsafeHooksPath: true },
  });
  const ask = async (args: string[]): Promise<string> =>
    (await git.raw(args)).trim();
  // Both effective addresses, including pushurl and insteadOf rules.
  const addresses = [
    await ask(["remote", "get-url", "--all", "origin"]),
    await ask(["remote", "get-url", "--push", "--all", "origin"]),
  ];
  if (
    addresses.some((address) => address !== url) ||
    (await ask(["symbolic-ref", "HEAD"])) !== `refs/heads/${target.branch}`
  )
    throw new OwnerGitError(
      "The Git settings in the content directory were changed by hand. Ask the operator to check them.",
    );
  const known = await ask([
    "for-each-ref",
    "--format=%(refname)",
    `refs/remotes/origin/${target.branch}`,
  ]);
  // The brain only ever starts a repository, it never adds to somebody's.
  const id = await verifyOwnerGit(
    github,
    target.repo,
    account.token,
    transfer === "push" && !known,
  );
  if (id !== target.repositoryId)
    throw new OwnerGitError(
      "Another repository now has this name on GitHub, so nothing was sent to it.",
    );
  // A stop, or a new token, wins over a check that began before it.
  if ((await current()).token !== account.token)
    throw new OwnerGitError(
      "The token was changed during the sync. The next sync uses the new one.",
    );
  const env = buildGitCredentialEnv(url, account.token);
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

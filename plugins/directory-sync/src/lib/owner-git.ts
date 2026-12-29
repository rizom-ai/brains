import {
  ConnectionRefusedError,
  OwnerConnection,
  type AuthBackend,
  type ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import type { AuthPrincipal } from "@brains/contracts";
import type {
  ConnectionDetails,
  ConnectionStatus,
} from "@brains/contracts/owner-connection";
import type { DirectorySyncConfig } from "../types/config";
import { GITHUB, verifyOwnerGit, type GitHubHost } from "./github-repository";
import {
  repositoryPolicy,
  checkoutTarget,
  leftDeployment,
  type OwnerGitAccount,
  ownerGitAccount,
  OwnerGitError,
  ownerGitInput,
  ownerGitObjection,
  type OwnerGitObjection,
  type OwnerGitPerson,
  type OwnerGitPolicy,
  type OwnerGitTarget,
  sameTarget,
} from "./owner-git-policy";

/** What directory sync does with the repository connected in Studio. */
export interface OwnerGitSync {
  /** Something was connected, changed or stopped, or was at this start. */
  followOwner(account: OwnerGitAccount | null): Promise<void>;
  /** How syncing with it stands. */
  ownerStatus(): Promise<ConnectionStatus | undefined>;
  /** Why this brain can't connect a repository as it runs now. */
  cannotConnect(): string | undefined;
}

/** Whether Studio may connect a repository: the operator did not close it. */
export function connectsInStudio({ ownerGit }: DirectorySyncConfig): boolean {
  return ownerGit !== false;
}

/** Whether brain.yaml names a repository, which the brain can move from. */
export function isDeployed({ git }: DirectorySyncConfig): boolean {
  return git?.repo !== undefined || git?.gitUrl !== undefined;
}

/** What Studio says about the connection of a brain with or without one. */
function wording(config: DirectorySyncConfig): {
  description: string;
  guidance: string;
  afterChange: string;
} {
  const readers =
    "Everyone who can read the repository sees restricted content, earlier versions and deleted entries. Everyone who can write to it can change or delete content here.";
  if (!isDeployed(config))
    return {
      description:
        "Keep your content in a private GitHub repository too, synced in both directions.",
      guidance: `Start with an empty private repository. It receives all content and the history this brain already keeps. ${readers}`,
      afterChange:
        "No restart is needed. Both copies and their history stay when you pause or disconnect.",
    };
  const current = config.git?.repo ?? "the repository its operator set up";
  return {
    description:
      "Move your content to a private GitHub repository of your own, synced in both directions.",
    guidance: `This brain syncs with ${current} now. Enter an empty private repository to move to. It receives all content and its history, and only then the brain leaves the current one, which stays as it is. ${readers}`,
    afterChange: `No restart is needed. Pausing keeps changes on this server. Disconnecting goes back to ${current}, and sends what changed since.`,
  };
}

async function standingOf(
  actor: AuthPrincipal,
  auth: AuthBackend | undefined,
): Promise<OwnerGitPerson> {
  return {
    admin: actor.status === "active" && actor.permissionLevel === "admin",
    owner: actor.isAnchor,
    personal:
      actor.isAnchor || (await auth?.getBrainAnchor())?.kind === "person",
  };
}

/** Why somebody may not connect a repository, or approve the one there is. */
const refusals: Record<OwnerGitObjection, string> = {
  admin: "Only an active Admin can do this.",
  repository:
    "The operator no longer approves this repository. Ask them to approve it, or disconnect it.",
  operator:
    "This brain belongs to a team or an organization. Its operator can approve a list of repositories to connect.",
  owner:
    "Only the person this brain belongs to can connect a repository to it.",
};

type Input = ReturnType<typeof ownerGitInput.parse>;

/**
 * The GitHub connection in Studio. It checks and stores the repository; the
 * Git broker reads what is stored and does the transfers.
 */
export function ownerGit(
  runtime: Pick<
    ServiceRuntime,
    "ownerSetting" | "auth" | "gitBroker" | "dataDir"
  >,
  config: DirectorySyncConfig,
  sync: OwnerGitSync,
  github: GitHubHost = GITHUB,
): OwnerConnection<OwnerGitAccount, Input> | undefined {
  if (!connectsInStudio(config)) return undefined;
  const policy = repositoryPolicy(config);
  const words = wording(config);
  const dir = runtime.gitBroker.checkout ?? config.syncPath ?? runtime.dataDir;
  return new OwnerConnection(runtime, {
    delegated: true,
    surface: {
      kind: "connection",
      id: "git",
      title: "GitHub",
      group: "Content",
      limit: 1,
      ...words,
      replace: {
        label: "Move to another repository",
        hint: "Enter an empty private repository and a token for it. It receives all content and its history, and only then the brain leaves the current one, which stays as it is. Only this branch moves, not issues or settings on GitHub.",
      },
      fields: [
        {
          key: "repo",
          label: "Repository (owner/name)",
          kind: "text",
          fixed: true,
          hint: policy
            ? `Approved: ${policy.repositories.join(", ")}`
            : "A private repository that you can write to.",
        },
        {
          key: "branch",
          label: "Branch",
          kind: "text",
          fixed: true,
          hint: "For example, main.",
        },
        {
          key: "interval",
          label: "Check for changes every (minutes)",
          kind: "text",
          hint: "From 1 to 1440. Your own edits are sent sooner.",
        },
        {
          key: "token",
          label: "GitHub access token",
          kind: "secret",
          hint: "Use a fine-grained token for this repository only, with Contents read and write.",
        },
        {
          key: "confirm",
          kind: "toggle",
          label: "Send everything, also restricted content",
          hint: "I know that everyone who can read this repository sees restricted content, earlier versions and deleted entries.",
        },
      ],
    },
    schema: ownerGitAccount,
    input: ownerGitInput,
    prerequisite: () => sync.cannotConnect(),
    refuses: async (actor, account): Promise<string | undefined> => {
      const person = await standingOf(actor, runtime.auth());
      const why = ownerGitObjection(policy, person, account?.repo);
      return why && refusals[why];
    },
    approved: (account, { userId }): OwnerGitAccount => ({
      ...account,
      approval: { by: userId },
    }),
    status: () => sync.ownerStatus(),
    listener: {
      apply: (account) => sync.followOwner(account),
      running: () => true,
    },
    prepare: (input, saved) =>
      prepare({
        input,
        saved,
        policy,
        dir,
        github,
        sync,
        deployed: isDeployed(config),
      }).catch((error: unknown) => {
        throw error instanceof OwnerGitError
          ? new ConnectionRefusedError(error.message)
          : error;
      }),
    describe: ({ repo, branch, interval }): ConnectionDetails => ({
      identity: `${repo} · ${branch}`,
      values: { repo, branch, interval: String(interval) },
    }),
  });
}

/** Check a repository on GitHub, and what is stored about it. */
async function prepare({
  input,
  saved,
  policy,
  dir,
  github,
  sync,
  deployed,
}: {
  input: Input;
  saved: OwnerGitAccount | null;
  policy: OwnerGitPolicy | undefined;
  dir: string;
  github: GitHubHost;
  sync: OwnerGitSync;
  /** Whether brain.yaml names a repository too. */
  deployed: boolean;
}): Promise<OwnerGitAccount> {
  const { repo, branch } = input;
  const impossible = sync.cannotConnect();
  if (impossible) throw new OwnerGitError(impossible);
  if (policy && !policy.repositories.includes(repo))
    throw new OwnerGitError(
      `The operator approved another repository: ${policy.repositories.join(", ")}.`,
    );
  // The repository the history is with: none while it is only here, on its
  // way to its first one, or with the one in brain.yaml.
  const left =
    !deployed || saved?.moved === true || (await leftDeployment(dir));
  const bound = left ? await checkoutTarget(dir) : null;
  const named = (at: OwnerGitTarget | null | undefined): boolean =>
    at?.repo === repo && at.branch === branch;
  if (bound?.repo === repo && !named(bound))
    throw new OwnerGitError(
      `This brain syncs with ${bound.repo} already, on the branch ${bound.branch}. Enter another repository to move to.`,
    );
  const known = [bound, saved].find(named);
  const token = input.token ?? tokenOf(saved, named);
  if (!token)
    throw new OwnerGitError("Enter a GitHub access token for this repository.");
  const repositoryId = await verifyOwnerGit(github, repo, token, !known);
  const account = { repo, branch, repositoryId };
  if (known && !sameTarget(account, known))
    throw new OwnerGitError(
      "Another repository now has this name on GitHub. Nothing was changed.",
    );
  const leaving = bound && !named(bound) ? bound : undefined;
  return {
    ...account,
    token,
    interval: Number(input.interval),
    ...(leaving && {
      from: {
        ...leaving,
        token: tokenOf(saved, (at) => sameTarget(at, leaving)),
      },
    }),
    ...(saved?.moved && { moved: saved.moved }),
  };
}

/** The saved token for a repository: the one connected, or the one left. */
function tokenOf(
  saved: OwnerGitAccount | null,
  is: (at: OwnerGitTarget) => boolean,
): string | undefined {
  return [saved, saved?.from].find((at) => at && is(at))?.token;
}

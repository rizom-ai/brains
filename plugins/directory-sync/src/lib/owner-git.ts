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
  checkoutTarget,
  type OwnerGitAccount,
  ownerGitAccount,
  OwnerGitError,
  ownerGitInput,
  ownerGitObjection,
  type OwnerGitObjection,
  type OwnerGitPerson,
  type OwnerGitPolicy,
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

/** Whether Studio may connect a repository: brain.yaml names none itself. */
export function connectsInStudio({ git }: DirectorySyncConfig): boolean {
  return git?.repo === undefined && git?.gitUrl === undefined;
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
  const policy = config.ownerGit;
  const dir = runtime.gitBroker.checkout ?? config.syncPath ?? runtime.dataDir;
  return new OwnerConnection(runtime, {
    delegated: true,
    surface: {
      kind: "connection",
      id: "git",
      title: "GitHub",
      group: "Content",
      limit: 1,
      description:
        "Keep your content in a private GitHub repository too, synced in both directions.",
      guidance:
        "Start with an empty private repository. It receives all content and the history this brain already keeps. Everyone who can read the repository sees restricted content, earlier versions and deleted entries. Everyone who can write to it can change or delete content here.",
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
          hint: "For example, main. The repository and branch can't be changed once connected.",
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
      afterChange:
        "No restart is needed. Both copies and their history stay when you pause or disconnect.",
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
      prepare({ input, saved, policy, dir, github, sync }).catch(
        (error: unknown) => {
          throw error instanceof OwnerGitError
            ? new ConnectionRefusedError(error.message)
            : error;
        },
      ),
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
}: {
  input: Input;
  saved: OwnerGitAccount | null;
  policy: OwnerGitPolicy | undefined;
  dir: string;
  github: GitHubHost;
  sync: OwnerGitSync;
}): Promise<OwnerGitAccount> {
  const { repo, branch } = input;
  const impossible = sync.cannotConnect();
  if (impossible) throw new OwnerGitError(impossible);
  if (policy && !policy.repositories.includes(repo))
    throw new OwnerGitError(
      `The operator approved another repository: ${policy.repositories.join(", ")}.`,
    );
  const token = input.token ?? saved?.token;
  if (!token) throw new OwnerGitError("Enter a GitHub access token.");
  // Where the history went already, or is on its way to.
  const known = (await checkoutTarget(dir)) ?? saved;
  if (known && (known.repo !== repo || known.branch !== branch))
    throw new OwnerGitError(
      `This brain's history belongs to ${known.repo}, on the branch ${known.branch}. It can't move to another repository.`,
    );
  const repositoryId = await verifyOwnerGit(github, repo, token, !known);
  const account = {
    repo,
    branch,
    repositoryId,
    token,
    interval: Number(input.interval),
  };
  if (known && !sameTarget(account, known))
    throw new OwnerGitError(
      "Another repository now has this name on GitHub. Nothing was changed.",
    );
  return account;
}

import {
  OwnerConnection,
  type ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import type { WebRouteDefinition } from "@brains/sdk/internal/interface-runtime";
import type { ConnectionDetails } from "@brains/contracts/owner-connection";
import type { DirectorySyncConfig } from "../types/config";
import { directorySyncGitConfigSchema } from "../types/config";
import {
  checkoutTarget,
  type OwnerGitAccount,
  ownerGitAccount,
  ownerGitInput,
  sameTarget,
  verifyOwnerGit,
} from "./owner-git-policy";

/** Studio stages a target. Only a serving role at startup may attach local
 * content; a replacement worker must not activate a newly saved connection. */
export async function ownerGit(
  runtime: Pick<
    ServiceRuntime,
    "ownerSetting" | "auth" | "executionOnly" | "gitBroker" | "dataDir"
  >,
  config: DirectorySyncConfig,
): Promise<{ config: DirectorySyncConfig; routes: WebRouteDefinition[] }> {
  const policy = config.ownerGit;
  if (!policy || config.git) return { config, routes: [] };
  const dir = runtime.gitBroker.checkout ?? config.syncPath ?? runtime.dataDir;
  // Never adopt an operator checkout or a corrupt binding. Keep Studio
  // available so an admin can disconnect instead of being locked out.
  const bound = await checkoutTarget(dir).catch(() => "unavailable" as const);
  const connection = new OwnerConnection(runtime, {
    delegated: true,
    surface: {
      kind: "connection",
      id: "git",
      title: "GitHub",
      group: "Content",
      limit: 1,
      description:
        "Sync your content directory with a private Git repository in both directions.",
      guidance:
        "Start with an empty private repository. Back up this Brain first. The repository receives the history this Brain already keeps, with earlier versions and deleted entries. Repository readers can see files and history, including restricted notes. Writers can change or delete content here. Keep the repository private and limit access to trusted collaborators.",
      fields: [
        {
          key: "repo",
          label: "Repository (owner/name)",
          kind: "text",
          fixed: true,
          hint: `Approved: ${policy.repositories.join(", ")}`,
        },
        {
          key: "branch",
          label: "Branch",
          kind: "text",
          fixed: true,
          hint: "For example, main. The repository and branch are locked once attached.",
        },
        {
          key: "interval",
          label: "Check for remote changes every (minutes)",
          kind: "text",
          hint: "1–1440. Use 2 for the usual interval. Local edits can be pushed sooner.",
        },
        {
          key: "token",
          label: "GitHub access token",
          kind: "secret",
          hint: "Use a fine-grained token scoped to this repository, with Contents read and write.",
        },
        {
          key: "confirm",
          kind: "toggle",
          label: "Sync all files, including restricted content",
          hint: "I trust the repository collaborators and have a separate recovery backup.",
        },
      ],
      afterChange:
        "Restart the Brain to apply setup or interval changes, then check Content sync. Pause and disconnect block new transfers but leave both copies and their history intact.",
    },
    schema: ownerGitAccount,
    input: ownerGitInput,
    blocked: (account): string | undefined => {
      if (!policy.repositories.includes(account.repo))
        return "This repository is no longer approved.";
      if (bound === "unavailable" || (bound && !sameTarget(account, bound)))
        return "The local checkout does not match this repository. Ask the operator to check the content directory.";
      return undefined;
    },
    async prepare(input, saved): Promise<OwnerGitAccount> {
      const { repo, branch } = input;
      const token = input.token ?? saved?.token;
      if (
        !policy.repositories.includes(repo) ||
        !token ||
        (saved && (saved.repo !== repo || saved.branch !== branch))
      )
        throw new Error("Unapproved target");
      const existing = await checkoutTarget(dir);
      if (existing && (existing.repo !== repo || existing.branch !== branch))
        throw new Error("Existing checkout");
      const repositoryId = await verifyOwnerGit(repo, token, !existing);
      const account = {
        repo,
        branch,
        repositoryId,
        token,
        interval: Number(input.interval),
      };
      if (
        (saved && !sameTarget(account, saved)) ||
        (existing && !sameTarget(account, existing))
      )
        throw new Error("Repository identity changed");
      return account;
    },
    describe: ({ repo, branch, interval }): ConnectionDetails => ({
      identity: `${repo} · ${branch}`,
      values: { repo, branch, interval: String(interval) },
    }),
  });
  const routes = runtime.executionOnly ? [] : connection.routes();
  const active = runtime.gitBroker.socket ? await connection.active() : null;
  if (!active) return { config, routes };
  if (!bound && runtime.executionOnly) return { config, routes };
  const git = directorySyncGitConfigSchema.parse({
    repo: active.repo,
    branch: active.branch,
    bootstrapFromSeed: false,
  });
  return { config: { ...config, git, syncInterval: active.interval }, routes };
}

import { dirname } from "path";
import { canonicalCheckoutPath } from "./checkout-identity";
import type { CheckoutExecutorOptions } from "./checkout-executor";
import type { Logger } from "@brains/utils/logger";
import {
  directorySyncConfigSchema,
  directorySyncGitConfigSchema,
} from "../../types/config";
import {
  DEFAULT_GIT_TIMEOUT_MS,
  getGitRemoteFingerprint,
  resolveGitCredential,
  resolveGitRemoteUrl,
} from "../git-options";
import { BrokerStartupError, GitBrokerServer } from "./server";
import { repositoryPolicy, type OwnerGitState } from "../owner-git-policy";
import { GITHUB, type GitHubHost } from "../github-repository";
import { repositoryInUse } from "./owner-remote";
import { checkoutBranch } from "../local-checkout";
import { gitBrokerSocketPath, resolveCheckoutPath } from "./paths";

export { resolveCheckoutPath };

/**
 * What the broker child process runs.
 *
 * It reads the same `brain.yaml` its app roles read and owns the one checkout
 * that configuration names. Resolving the checkout here rather than accepting
 * it from a client is what keeps a token out of the protocol: the remote URL,
 * its credentials, and the branch never leave this process.
 */

export interface GitBrokerHostOptions {
  /** Handed down by the supervisor; every role connects to this path. */
  socketPath: string;
  /**
   * Instance-owned runtime directory holding the journal. Defaults to the
   * socket's directory, which is right whenever the socket fits inside it;
   * a supervisor that had to place the socket elsewhere must say so.
   */
  runtimeDir?: string | undefined;
  /** Instance root. Relative configuration paths resolve against it. */
  cwd: string;
  /** The Brain's data dir, with the shell default already applied. */
  dataDir: string;
  /** `plugins.directory-sync` from `brain.yaml`, unvalidated. */
  pluginConfig: unknown;
  /** What Studio connected; absent where nothing can be connected. */
  ownerGit?: OwnerGitState | undefined;
  /** Another place for GitHub, for a test. */
  github?: GitHubHost | undefined;
  logger: Logger;
}

export async function startGitBrokerHost(
  options: GitBrokerHostOptions,
): Promise<GitBrokerServer> {
  const config = directorySyncConfigSchema.parse(options.pluginConfig ?? {});
  const git = config.git;
  const configured = {
    logger: options.logger,
    dataDir: options.dataDir,
    ...(git?.repo === undefined ? {} : { repo: git.repo }),
    ...(git?.gitUrl === undefined ? {} : { gitUrl: git.gitUrl }),
    ...(git?.authToken === undefined ? {} : { authToken: git.authToken }),
  };
  const remoteUrl = git ? resolveGitRemoteUrl(configured) : "";
  // Wherever it was configured, the credential travels per process.
  const authToken = git ? resolveGitCredential(configured) : undefined;

  const checkoutPath = await canonicalCheckoutPath(
    resolveCheckoutPath({
      cwd: options.cwd,
      dataDir: options.dataDir,
      syncPath: config.syncPath,
    }),
  );
  const logger = options.logger.child("GitBroker");
  const local = git ?? directorySyncGitConfigSchema.parse({});
  // Without a remote the checkout keeps local history, on the branch it is
  // on, until Studio connects one. With one, Studio can move the brain.
  const branch = remoteUrl
    ? local.branch
    : await checkoutBranch(checkoutPath, local.branch);
  // Where the operator closed it, nothing counts as connected in Studio.
  const ownerGit: OwnerGitState | undefined =
    config.ownerGit === false && options.ownerGit
      ? { ...options.ownerGit, read: async () => null }
      : options.ownerGit;
  const checkout: CheckoutExecutorOptions = {
    logger,
    dataDir: checkoutPath,
    timeoutMs: DEFAULT_GIT_TIMEOUT_MS,
    ...(ownerGit
      ? {
          repositoryInUse: repositoryInUse({
            dataDir: checkoutPath,
            branch: local.branch,
            deployed: remoteUrl === "" ? undefined : remoteUrl,
            policy: repositoryPolicy(config),
            state: ownerGit,
            github: options.github ?? GITHUB,
            logger,
          }),
        }
      : {}),
    branch,
    remoteUrl,
    ...(authToken === undefined ? {} : { authToken }),
    remoteFingerprint: getGitRemoteFingerprint(remoteUrl),
    authorName: local.authorName,
    authorEmail: local.authorEmail,
    whenBothHaveContent: local.whenBothHaveContent,
  };

  // The broker binds the address its runtime dir derives. A handed socket
  // that does not match would leave the owner and its clients on different
  // addresses, which is two owners; refuse rather than bind the wrong one.
  const runtimeDir = options.runtimeDir ?? dirname(options.socketPath);
  const derivedSocketPath = gitBrokerSocketPath(runtimeDir);
  if (derivedSocketPath !== options.socketPath) {
    throw new BrokerStartupError(
      `Git broker runtime dir ${runtimeDir} derives socket ${derivedSocketPath}, not the supervisor-assigned ${options.socketPath}`,
    );
  }

  return GitBrokerServer.start({
    runtimeDir,
    resolveCheckout: (path): CheckoutExecutorOptions | undefined =>
      path === checkoutPath ? checkout : undefined,
  });
}

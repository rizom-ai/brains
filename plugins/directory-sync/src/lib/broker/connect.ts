import type { Logger } from "@brains/utils/logger";
import { getGitRemoteFingerprint } from "../git-options";
import type { BrokerConnection } from "./client";
import { connectBroker } from "./load-client";
import { BrokerGitSync } from "./git-sync-client";

/**
 * How an app role reaches its checkout's owner.
 *
 * There is deliberately no in-process alternative here. A Brain with Git
 * configured is started by a supervisor that runs the broker first, so an
 * absent socket means the runtime is misassembled — not that this process
 * should execute Git itself. Falling back would put a second owner on the
 * checkout, which is the failure this whole design exists to remove.
 */

import { GIT_BROKER_SOCKET_ENV } from "./env";

export { GIT_BROKER_CHECKOUT_ENV, GIT_BROKER_SOCKET_ENV } from "./env";

export interface ConnectGitSyncOptions {
  /** From `context.gitBrokerSocket`; absent when this Brain has no owner. */
  socketPath: string | undefined;
  checkoutPath: string;
  branch: string;
  /** Credential-free; the broker resolves any authenticated form itself. */
  remoteUrl: string;
  logger: Logger;
  /** See `BrokerGitSyncOptions.ownerConnected`. */
  ownerConnected?: (() => boolean) | undefined;
  /** See `BrokerGitSyncOptions.onPulled`. */
  onPulled?: (() => Promise<void>) | undefined;
  /** See `BrokerGitSyncOptions.onOwnerReplaced`. */
  onOwnerReplaced?: ((brokerId: string) => void) | undefined;
  /** See `BrokerGitSyncOptions.onOwnerUnavailable`. */
  onOwnerUnavailable?: (() => void) | undefined;
}

export async function connectGitSync(
  options: ConnectGitSyncOptions,
): Promise<BrokerGitSync> {
  const { socketPath } = options;
  if (!socketPath) {
    throw new Error(
      `Git sync is configured but ${GIT_BROKER_SOCKET_ENV} is unset: this role has no checkout owner to work through`,
    );
  }

  const gitSync = new BrokerGitSync({
    // Re-opened rather than held: a proven-safe broker replacement leaves this
    // role running, and it has to be able to find the new owner.
    connect: (): Promise<BrokerConnection> => connectBroker(socketPath),
    checkoutPath: options.checkoutPath,
    branch: options.branch,
    remoteFingerprint: getGitRemoteFingerprint(options.remoteUrl),
    remoteUrl: options.remoteUrl,
    ownerConnected: options.ownerConnected,
    onPulled: options.onPulled,
    ...(options.onOwnerReplaced
      ? { onOwnerReplaced: options.onOwnerReplaced }
      : {}),
    ...(options.onOwnerUnavailable
      ? { onOwnerUnavailable: options.onOwnerUnavailable }
      : {}),
  });

  // Eagerly, so a misassembled runtime fails at startup rather than at the
  // first commit. Registration is where identity is checked: a broker that
  // owns a different path, branch, or remote refuses here.
  await gitSync.attach();
  options.logger.debug("Connected to the Git broker", { socketPath });
  return gitSync;
}

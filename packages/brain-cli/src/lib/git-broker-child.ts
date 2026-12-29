import {
  GIT_BROKER_SOCKET_ENV,
  gitBrokerRuntimeDir,
  startGitBrokerHost,
  type GitBrokerHostOptions,
} from "@brains/directory-sync/broker-runtime";
import { ConsoleLogger } from "@brains/utils/logger";
import { getErrorMessage } from "@brains/utils/error";
import { interpolateEnv } from "@brains/utils/string-utils";
import { z } from "@brains/utils/zod";
import type { CommandResult } from "./command-result";
import { BRAIN_DEFAULT_DATA_DIR, namesGitRemote } from "./git-broker-spec";

/**
 * The `--child=git-broker` role.
 *
 * It boots no Brain: no shell, no plugins, no traffic. It owns the checkout so
 * web and worker never run Git themselves, and it outlives them on shutdown so
 * a role finishing a request never finds the socket gone.
 */

interface BrokerChildProcess {
  env: NodeJS.ProcessEnv;
  send?: ((message: unknown) => void) | undefined;
  on(event: "SIGINT" | "SIGTERM", listener: () => void): unknown;
}

/** Structural on purpose: the child only ever stops what it started. */
interface RunningBroker {
  stop(): Promise<void>;
}

export interface GitBrokerChildConfig {
  plugins?:
    { "directory-sync"?: unknown; "auth-service"?: unknown } | undefined;
}

/** Where the brain keeps its people, when not in the usual place. */
const authConfig = z.object({ storageDir: z.string().optional() });

export interface GitBrokerChildDependencies {
  processImpl?: BrokerChildProcess;
  startHost?: (options: GitBrokerHostOptions) => Promise<RunningBroker>;
}

function gitBlockOf(pluginConfig: unknown): unknown {
  return typeof pluginConfig === "object" &&
    pluginConfig !== null &&
    "git" in pluginConfig
    ? pluginConfig.git
    : undefined;
}

function listsRepositories(pluginConfig: unknown): boolean {
  return (
    typeof pluginConfig === "object" &&
    pluginConfig !== null &&
    "ownerGit" in pluginConfig
  );
}

export async function runGitBrokerChild(
  cwd: string,
  config: GitBrokerChildConfig,
  dependencies: GitBrokerChildDependencies = {},
): Promise<CommandResult> {
  const processImpl = dependencies.processImpl ?? process;
  const startHost = dependencies.startHost ?? startGitBrokerHost;
  const socketPath = processImpl.env[GIT_BROKER_SOCKET_ENV];
  if (!socketPath) {
    return {
      success: false,
      message: `${GIT_BROKER_SOCKET_ENV} is unset; the Git broker is started by the Brain supervisor, not directly`,
      exitCode: 1,
    };
  }

  // Failing to start is terminal for the runtime — the supervisor boots no
  // Git-capable role without a ready owner, and there is no fallback owner to
  // use instead — so it exits without ever reporting ready.
  const pluginConfig = interpolateEnv(
    config.plugins?.["directory-sync"] ?? {},
    processImpl.env,
  );
  // Local history is for a Brain that names no remote. One that names it
  // through a variable nobody set asked for that remote.
  if (
    namesGitRemote(gitBlockOf(config.plugins?.["directory-sync"])) &&
    !namesGitRemote(gitBlockOf(pluginConfig))
  ) {
    return {
      success: false,
      message:
        "Git broker failed to start: plugins.directory-sync.git names a remote through an environment variable that is not set",
      exitCode: 1,
    };
  }
  // Studio connects one where brain.yaml names none.
  const inStudio = !namesGitRemote(gitBlockOf(pluginConfig));
  // A list that is not there would leave the choice to the owner.
  if (
    inStudio &&
    listsRepositories(config.plugins?.["directory-sync"]) &&
    !listsRepositories(pluginConfig)
  ) {
    return {
      success: false,
      message:
        "Git broker failed to start: plugins.directory-sync.ownerGit is set through an environment variable that is not set",
      exitCode: 1,
    };
  }
  const started = await startHost({
    socketPath,
    // Named explicitly: a deep instance path puts the socket outside this
    // directory, so it cannot be recovered from the socket's location.
    runtimeDir: gitBrokerRuntimeDir(cwd),
    cwd,
    dataDir: BRAIN_DEFAULT_DATA_DIR,
    pluginConfig,
    ...(inStudio
      ? {
          ownerGit: (await import("./git-owner-setting")).gitOwnerState(
            cwd,
            processImpl.env,
            authConfig.parse(
              interpolateEnv(
                config.plugins?.["auth-service"] ?? {},
                processImpl.env,
              ),
            ).storageDir,
          ),
        }
      : {}),
    logger: ConsoleLogger.getInstance(),
  }).then(
    (broker) => ({ broker, error: undefined }),
    (error: unknown) => ({ broker: undefined, error }),
  );
  if (!started.broker) {
    return {
      success: false,
      message: `Git broker failed to start: ${getErrorMessage(started.error)}`,
      exitCode: 1,
    };
  }

  // Ready is the only thing the owner reports. Its supervisor watches for
  // it to exit, not for it to speak.
  processImpl.send?.({ type: "broker-ready" });

  await new Promise<void>((resolve) => {
    processImpl.on("SIGTERM", resolve);
    processImpl.on("SIGINT", resolve);
  });

  await started.broker.stop();
  return { success: true };
}

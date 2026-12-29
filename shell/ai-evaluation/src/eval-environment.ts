import { execSync } from "child_process";
import { randomUUID } from "crypto";
import { copyFileSync, cpSync, existsSync, mkdirSync, rmSync } from "fs";
import { resolve as resolvePath } from "path";
import { readString } from "@brains/utils/record-fields";
import { isPlainRecord } from "@brains/utils/predicates";
import { type AppConfig, App } from "@brains/app";

import type { EvalHandlerRegistry } from "./eval-handler-registry";
import { readSeedPeers } from "./fake-a2a-peers";
import { serveEvalNetwork } from "./eval-network";

export interface PrepareEvalEnvironmentOptions {
  brainModelPath?: string | undefined;
  config?: AppConfig | undefined;
  cloneData?: boolean;
  suffix?: string;
  /** The remote brain under evaluation, when the eval runs against one. */
  remoteUrl?: string | undefined;
}

export interface BootEvalAppOptions {
  evalDbBase: string;
  config: AppConfig;
  evalHandlerRegistry: EvalHandlerRegistry;
  model?: string;
}

/**
 * Prepare temp dirs, clone data, copy eval content, create git repo.
 * Returns the evalDbBase path prefix.
 */
export function prepareEvalEnvironment(
  options: PrepareEvalEnvironmentOptions = {},
): string {
  const { brainModelPath, config, cloneData = false, suffix } = options;
  // The random part keeps eval processes started in the same millisecond
  // apart: they would otherwise share databases and reset each other's git
  // remote.
  const evalDbBase = `/tmp/brain-eval-${Date.now()}-${randomUUID().slice(0, 8)}${suffix ? `-${suffix}` : ""}`;

  if (cloneData) {
    cloneEvaluationData(evalDbBase);
  }

  copyEvaluationContent(evalDbBase, brainModelPath, config);
  createEvalGitRemote(evalDbBase);
  // Before any brain boots: the seed agents are peers on .example hosts and
  // every other external service is answered or refused, never reached.
  serveSeedPeers(options);

  return evalDbBase;
}

/**
 * Serve the eval network for this run's brain: the seed agents of the eval
 * content it imports as peers, every external service answered as a
 * provider or refused (eval-network.ts).
 */
export function serveSeedPeers(options: {
  brainModelPath?: string | undefined;
  config?: SeedContentConfig | undefined;
  remoteUrl?: string | undefined;
}): void {
  const contentDir = resolveEvaluationContentDirectory(options);
  serveEvalNetwork({
    peers: contentDir ? readSeedPeers(contentDir) : [],
    remoteUrl: options.remoteUrl,
  });
}

/**
 * Boot an App with optional AI model override.
 * Provider keys come from process.env (OPENAI_API_KEY, ANTHROPIC_API_KEY, …).
 */
export async function bootEvalApp(options: BootEvalAppOptions): Promise<App> {
  const { evalDbBase, config, evalHandlerRegistry, model } = options;
  const evalConfig = {
    ...config,
    // Even an empty account-settings store needs a sealer. Give an isolated
    // evaluation its own key when the operator didn't supply one.
    encryptionKey: config.encryptionKey ?? randomUUID(),
    database: undefined,
    ...(model && { ai: { ...config.ai, model } }),
    shellConfig: {
      ...config.shellConfig,
      database: { url: `file:${evalDbBase}.db` },
      jobQueueDatabase: { url: `file:${evalDbBase}-jobs.db` },
      conversationDatabase: { url: `file:${evalDbBase}-conv.db` },
      embeddingDatabase: { url: `file:${evalDbBase}-embeddings.db` },
      runtimeStateDatabase: { url: `file:${evalDbBase}-runtime-state.db` },
      evalHandlerRegistry,
      dataDir: `${evalDbBase}-data`,
    },
  };
  const app = App.create(evalConfig);
  try {
    await app.initialize();
    return app;
  } catch (error) {
    try {
      await app.stop();
    } catch (shutdownError) {
      console.error(
        "Failed to stop eval app after boot failure:",
        shutdownError,
      );
    }
    throw error;
  }
}

function cloneEvaluationData(evalDbBase: string): void {
  const sourceDataDir = resolvePath(process.cwd(), "data");
  const sourceBrainData = resolvePath(process.cwd(), "brain-data");

  if (existsSync(`${sourceDataDir}/brain.db`)) {
    copyFileSync(`${sourceDataDir}/brain.db`, `${evalDbBase}.db`);
  }

  if (existsSync(`${sourceDataDir}/embeddings.db`)) {
    copyFileSync(
      `${sourceDataDir}/embeddings.db`,
      `${evalDbBase}-embeddings.db`,
    );
  }

  if (existsSync(sourceBrainData)) {
    mkdirSync(`${evalDbBase}-data`, { recursive: true });
    cpSync(sourceBrainData, `${evalDbBase}-data`, { recursive: true });
  }
}

function copyEvaluationContent(
  evalDbBase: string,
  brainModelPath: string | undefined,
  config: AppConfig | undefined,
): void {
  const evalDataDir = `${evalDbBase}-data`;
  const contentDir = resolveEvaluationContentDirectory({
    brainModelPath,
    config,
  });
  if (!contentDir) return;

  mkdirSync(evalDataDir, { recursive: true });
  cpSync(contentDir, evalDataDir, { recursive: true });

  const evalDb = resolvePath(contentDir, "brain.db");
  if (existsSync(evalDb)) {
    copyFileSync(evalDb, `${evalDbBase}.db`);
  }

  const evalEmbeddingDb = resolvePath(contentDir, "embeddings.db");
  if (existsSync(evalEmbeddingDb)) {
    copyFileSync(evalEmbeddingDb, `${evalDbBase}-embeddings.db`);
  }
}

/**
 * The part of the app config this reads: the plugin list, to find the
 * directory-sync entry and its seed content path.
 *
 * AppConfig is far wider, and asking for all of it meant a test could not pass
 * a two-field literal without asserting it was one.
 */
export interface SeedContentConfig {
  plugins?: readonly { id: string; config?: unknown }[] | undefined;
}

export function resolveEvaluationContentDirectory(options: {
  brainModelPath?: string | undefined;
  config?: SeedContentConfig | undefined;
}): string | undefined {
  const { brainModelPath, config } = options;
  const configuredSeedContentPath = getConfiguredSeedContentPath(config);
  const configuredDirs = configuredSeedContentPath
    ? [
        resolvePath(process.cwd(), configuredSeedContentPath),
        ...(brainModelPath
          ? [resolvePath(brainModelPath, configuredSeedContentPath)]
          : []),
      ]
    : [];
  const candidateDirs = [
    ...configuredDirs,
    resolvePath(process.cwd(), "eval-content"),
    ...(brainModelPath ? [resolvePath(brainModelPath, "eval-content")] : []),
    resolvePath(process.cwd(), "seed-content"),
  ];

  return candidateDirs.find((directory) => existsSync(directory));
}

function getConfiguredSeedContentPath(
  config: SeedContentConfig | undefined,
): string | undefined {
  const directorySync = config?.plugins?.find(
    (plugin) => plugin.id === "directory-sync",
  );
  return isPlainRecord(directorySync?.config)
    ? readString(directorySync.config, "seedContentPath")
    : undefined;
}

function createEvalGitRemote(evalDbBase: string): void {
  const gitRemotePath = `${evalDbBase}-git-remote`;
  if (existsSync(gitRemotePath)) {
    rmSync(gitRemotePath, { recursive: true, force: true });
  }

  mkdirSync(gitRemotePath, { recursive: true });
  execSync("git init --bare", { cwd: gitRemotePath, stdio: "ignore" });

  // Set env so brain.eval.yaml can interpolate ${EVAL_GIT_REMOTE}
  process.env["EVAL_GIT_REMOTE"] = gitRemotePath;
}

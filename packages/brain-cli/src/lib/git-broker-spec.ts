import { existsSync } from "node:fs";
import { dirname, join, relative, resolve } from "path";
import { z } from "@brains/utils/zod";
import {
  gitBrokerRuntimeDir,
  fitsUnixSocket,
  gitBrokerSocketPath,
  resolveCheckoutPath,
} from "@brains/directory-sync/broker-paths";
import {
  resolveBrainPackageName,
  resolveBundleMembers,
  resolveHostDefaults,
} from "@brains/app/instance-overrides";
import { canonicalBundles } from "../model/canonical-bundles";
import type { GitBrokerSpec } from "./process-supervisor";
import type { BrainYamlConfig } from "./brain-yaml";

/**
 * Whether this Brain has a checkout to own, and where its owner listens.
 *
 * The supervisor decides this before booting anything, because a Brain with
 * a checkout must not start a Git-capable role until the broker is ready. A
 * Brain with directory sync has one whether or not it has a remote: without
 * one, the broker keeps the content's local history.
 */

/**
 * The shell's own default, pinned in `test/git-broker-spec.test.ts`. The
 * broker child and the app roles resolve the checkout in separate processes,
 * so this assumption is shared rather than guessed twice.
 */
export const BRAIN_DEFAULT_DATA_DIR = "./brain-data";

/** Prefer the broker-only bundle/source beside a Brain entrypoint. */
export function resolveGitBrokerEntrypointPath(
  brainEntrypointPath: string,
): string | undefined {
  const directory = dirname(brainEntrypointPath);
  for (const filename of ["git-broker.js", "git-broker-entrypoint.ts"]) {
    const candidate = join(directory, filename);
    if (existsSync(candidate)) return candidate;
  }
  return undefined;
}

/**
 * Only what this decision needs. Non-strict on purpose: the rest of the
 * plugin's configuration is the plugin's business, and the broker child parses
 * it in full with the plugin's own schema.
 */
const brokerRelevantConfigSchema = z.object({
  syncPath: z.string().optional(),
  ownerGit: z.unknown().optional(),
  git: z
    .object({
      repo: z.string().optional(),
      gitUrl: z.string().optional(),
    })
    .optional(),
});

/** Only a full supervised start activates a Studio selection. In particular,
 * don't leave a broker recovery journal before a repository exists. */
export async function supervisedGitBrokerSpec(
  cwd: string,
  config: BrainYamlConfig,
  env: NodeJS.ProcessEnv = process.env,
): Promise<GitBrokerSpec | undefined> {
  const plugin = brokerRelevantConfigSchema.parse(
    config.plugins?.["directory-sync"] ?? {},
  );
  if (plugin.git || !plugin.ownerGit) return resolveGitBrokerSpec(cwd, config);
  const spec = brokerPaths(cwd, plugin.syncPath);
  const { hasActiveGit } = await import("./git-owner-setting");
  return (await hasActiveGit(cwd, env, spec.checkoutPath, plugin.ownerGit))
    ? spec
    : undefined;
}

export function resolveGitBrokerSpec(
  cwd: string,
  config: BrainYamlConfig,
): GitBrokerSpec | undefined {
  const pluginConfig = brokerRelevantConfigSchema.parse(
    config.plugins?.["directory-sync"] ?? {},
  );
  if (namesGitRemote(pluginConfig.git)) {
    return brokerPaths(cwd, pluginConfig.syncPath);
  }
  // Studio attaches its connection to a directory without a checkout, so
  // none is started there before it connects.
  if (pluginConfig.ownerGit !== undefined || !runsDirectorySync(config)) {
    return undefined;
  }
  // Without a remote nothing asks for a checkout here, so a brain whose
  // directory cannot be one, or whose owner has no address to listen on,
  // keeps its files as they are, without history.
  const local = checkoutPaths(cwd, pluginConfig.syncPath);
  return containsRuntime(cwd, local) || !fitsUnixSocket(local.socketPath)
    ? undefined
    : local;
}

/** Whether a `git` block names a remote, resolved or not. */
export function namesGitRemote(git: unknown): boolean {
  const named = z
    .object({ repo: z.unknown(), gitUrl: z.unknown() })
    .partial()
    .safeParse(git);
  return (
    named.success &&
    (named.data.repo !== undefined || named.data.gitUrl !== undefined)
  );
}

/**
 * Whether this Brain mirrors its content to files. The canonical bundles say
 * so; another definition is not loaded here, so its configuration does.
 */
function runsDirectorySync(config: BrainYamlConfig): boolean {
  if (
    !config.bundles ||
    resolveBrainPackageName(config.brain) !== "@rizom/brain/model"
  ) {
    return config.plugins?.["directory-sync"] !== undefined;
  }
  const { activeBundles } = resolveHostDefaults(
    { bundles: canonicalBundles },
    config,
  );
  return resolveBundleMembers(activeBundles, {
    catalogIds: ["directory-sync"],
    mode: config.mode,
    add: config.add,
    remove: config.remove,
  }).activeMembers.includes("directory-sync");
}

function checkoutPaths(
  cwd: string,
  syncPath: string | undefined,
): GitBrokerSpec {
  return {
    socketPath: gitBrokerSocketPath(gitBrokerRuntimeDir(cwd)),
    checkoutPath: resolveCheckoutPath({
      cwd,
      dataDir: BRAIN_DEFAULT_DATA_DIR,
      ...(syncPath === undefined ? {} : { syncPath }),
    }),
  };
}

/**
 * A socket inside the checkout is a file Git can stage, and a clone or reset
 * could remove the ownership boundary itself.
 */
function containsRuntime(cwd: string, spec: GitBrokerSpec): boolean {
  return !relative(
    resolve(spec.checkoutPath),
    gitBrokerRuntimeDir(cwd),
  ).startsWith("..");
}

function brokerPaths(cwd: string, syncPath: string | undefined): GitBrokerSpec {
  const spec = checkoutPaths(cwd, syncPath);
  if (containsRuntime(cwd, spec)) {
    throw new Error(
      `Git sync checkout ${spec.checkoutPath} would contain the Brain runtime directory; configure a syncPath outside the instance root`,
    );
  }
  return spec;
}

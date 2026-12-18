import { existsSync, mkdirSync } from "fs";
import { join, resolve } from "path";
import { execSync } from "child_process";
import {
  createCommandRegistry,
  defineCommand,
  getBooleanFlag,
  getStringFlag,
  renderCommandFlagSections,
  renderCommandList,
  renderFlagList,
  renderUsage,
  resolveSubcommand,
  type CliFlags,
  type CommandDefinition,
  type FlagDefinition,
  type FlagDefinitions,
  type ParsedCliArgs,
} from "@brains/deploy-support/cli-kit";
import { runtimeSignalProcess, spawnBunRunner } from "./lib/spawn-bun-runner";
import pkg from "../package.json" with { type: "json" };
// Each command's module is loaded when it runs, never by the dispatcher: a
// process runs one command, and most of them load the brain's module graph.
import type { ScaffoldOptions } from "./commands/init";
import { sourceRunner } from "./lib/runner-type";
import { holdMessage, onRecoveryHold } from "./lib/recovery-hold";
import { operateRemote } from "./commands/operate-remote";
import { runEval } from "./commands/eval";
import { pin } from "./commands/pin";
import { resolveRemoteUrl, resolveToken } from "./lib/remote-config";
import { runVault } from "./commands/vault";
import { defaultCredentialsFile } from "./lib/vault-credentials";
import { jsonVaultIo, linesOf } from "./lib/vault-json";
import { openInBrowser } from "./lib/vault-connect";
import { abortableFetch } from "@brains/vault-sync/folder";
import { runSecretsPush } from "./commands/secrets-push";
import { runSshKeyBootstrap } from "./commands/ssh-key-bootstrap";
import type { CommandResult } from "./lib/command-result";
import {
  KEY_PROVIDER_IDS,
  keyEnvVar,
  PROVIDERS,
  type KeyProviderId,
} from "@brains/ai-service/providers";
import { CANONICAL_CHAT_MODEL } from "./model/canonical-model";

export type { CommandResult } from "./lib/command-result";

type BrainCommand = CommandDefinition<string, CommandResult>;

const pushToFlag: FlagDefinition = {
  type: "string",
  placeholder: "<target>",
  description: "Push target (`gh`, `github`, `bw`, or `bitwarden`)",
};

const authRecoveryFlags: FlagDefinitions = {
  "storage-dir": {
    type: "string",
    placeholder: "<dir>",
    description:
      "Auth storage directory for recovery commands (default: ./data/auth)",
  },
  yes: {
    type: "boolean",
    description: "Confirm destructive local recovery commands",
  },
};

const startupCheckFlag: FlagDefinition = {
  type: "boolean",
  description:
    "Boot through plugin ready hooks, then exit without daemons/jobs",
};

const initCommand: BrainCommand = defineCommand({
  name: "init",
  usage: "<dir>",
  description: "Scaffold a new brain instance",
  flags: {
    recipe: {
      type: "string",
      placeholder: "<name>",
      description:
        "Scaffold recipe: headless, personal, professional, team (default: personal)",
    },
    domain: {
      type: "string",
      placeholder: "<domain>",
      description: "Production domain (required to deploy; omit for local use)",
    },
    "content-repo": {
      type: "string",
      placeholder: "<repo>",
      description: "Content repo (e.g. github:user/brain-data)",
    },
    backend: {
      type: "string",
      placeholder: "<name>",
      description:
        "Secret backend (default: none — env vars resolved by varlock)",
    },
    ...providerKeyFlagDefinitions(),
    model: {
      type: "string",
      placeholder: "<model>",
      description: `Chat model written to brain.yaml (default: ${CANONICAL_CHAT_MODEL})`,
    },
    "image-model": {
      type: "string",
      placeholder: "<model>",
      description: "Image model written to brain.yaml (default: gpt-image-2)",
    },
    deploy: {
      type: "boolean",
      description: "Include Kamal deploy files (config/deploy.yml, CI, hooks)",
    },
    regen: {
      type: "boolean",
      description:
        "Regenerate deploy scaffolding from current scaffold sources",
    },
    "no-interactive": {
      type: "boolean",
      description: "Skip interactive prompts (use flag values as-is)",
    },
  },
  run: async ({ args, flags }, cwd): Promise<CommandResult> => {
    const target = args[0];
    if (!target) {
      return {
        success: false,
        message:
          "Usage: brain init <directory> [--recipe personal] [--backend none] [--deploy] [--regen]",
      };
    }

    const model = getStringFlag(flags, "model");
    const imageModel = getStringFlag(flags, "image-model");
    const apiKeys = Object.fromEntries(
      KEY_PROVIDER_IDS.flatMap((provider) => {
        const key = getStringFlag(flags, providerKeyFlag(provider));
        return key ? [[keyEnvVar(provider), key]] : [];
      }),
    );
    const dir = resolve(cwd, target);

    // Build the initial options from flags. These act as defaults / pre-filled
    // values when prompting, and as the complete config when running
    // non-interactively.
    const { BRAIN_RECIPE_NAMES, isBrainRecipeName } =
      await import("./lib/brain-recipes");
    const rawRecipe = getStringFlag(flags, "recipe") ?? "personal";
    if (!isBrainRecipeName(rawRecipe)) {
      return {
        success: false,
        message: `Unknown recipe "${rawRecipe}". Available: ${BRAIN_RECIPE_NAMES.join(", ")}`,
      };
    }

    const initialOptions: ScaffoldOptions = {
      recipe: rawRecipe,
      domain: getStringFlag(flags, "domain"),
      contentRepo: getStringFlag(flags, "content-repo"),
      backend: getStringFlag(flags, "backend"),
      deploy: getBooleanFlag(flags, "deploy"),
      regen: getBooleanFlag(flags, "regen"),
      apiKeys: Object.keys(apiKeys).length > 0 ? apiKeys : undefined,
      model,
      imageModel,
    };

    // Prompt for missing values when running interactively. Tests and CI
    // pass --no-interactive (or run in a non-TTY environment) to skip prompts.
    const { promptInitOptions, isInteractive } =
      await import("./lib/init-prompts");
    const interactive =
      !getBooleanFlag(flags, "no-interactive") && isInteractive();

    const finalOptions = interactive
      ? await promptInitOptions(initialOptions, dir)
      : initialOptions;

    // The keys, from flags or from the questions, must cover the models the
    // brain runs, or init would write a brain that cannot start.
    if (finalOptions.apiKeys) {
      const { checkModelKeys } = await import("./lib/preflight");
      const keyCheck = checkModelKeys(finalOptions.apiKeys, {
        model: finalOptions.model ?? CANONICAL_CHAT_MODEL,
        imageModel: finalOptions.imageModel,
      });
      for (const warning of keyCheck.warnings) console.warn(warning);
      if (!keyCheck.ok) {
        return { success: false, message: keyCheck.message ?? "" };
      }
    }

    mkdirSync(dir, { recursive: true });
    const { scaffold } = await import("./commands/init");
    scaffold(dir, finalOptions);

    return {
      success: true,
      message: `Brain instance ready in ${dir}`,
    };
  },
});

const packageApi: BrainCommand = defineCommand({
  name: "package:api",
  usage: "[symbol, entry point or phrase]",
  description: "Search the bundled authoring API reference offline",
  run: async ({ args }) =>
    (await import("./commands/package-api")).packageApi(args),
});

const packageCreate: BrainCommand = defineCommand({
  name: "package:create",
  usage: "<service|entity|interface|site> <name>",
  description:
    "Create a standalone TypeScript package with a test. Sites require a scoped name such as @example/my-site.",
  run: async ({ args }, cwd) =>
    (await import("./commands/package-create")).createPackage(args, cwd),
});

const startCommand: BrainCommand = defineCommand({
  name: "start",
  description: "Start the brain (all daemons)",
  flags: { "startup-check": startupCheckFlag },
  run: async ({ flags }, dir): Promise<CommandResult> =>
    (await import("./commands/start")).start(dir, {
      chat: false,
      ...(getBooleanFlag(flags, "startup-check")
        ? { mode: "startup-check" }
        : {}),
    }),
});

const chatCommand: BrainCommand = defineCommand({
  name: "chat",
  description: "Start with interactive chat REPL",
  flags: { "startup-check": startupCheckFlag },
  run: async ({ flags }, dir): Promise<CommandResult> =>
    (await import("./commands/start")).start(dir, {
      chat: true,
      ...(getBooleanFlag(flags, "startup-check")
        ? { mode: "startup-check" }
        : {}),
    }),
});

const evalCommand: BrainCommand = defineCommand({
  name: "eval",
  description: "Run AI evaluations (pass-through to brain-eval)",
  run: (_invocation, dir): Promise<CommandResult> =>
    runEval(dir, process.argv.slice(2)),
});

const pinCommand: BrainCommand = defineCommand({
  name: "pin",
  description: "Pin @rizom/brain version (creates package.json, installs)",
  run: (_invocation, dir): CommandResult => pin(dir),
});

const diagnosticsCommand: BrainCommand = defineCommand({
  name: "diagnostics",
  usage: "<search|usage>",
  description: "Run deployment diagnostics via the brain runner",
  run: async ({ args }, dir): Promise<CommandResult> =>
    (await import("./commands/diagnostics")).diagnostics(dir, args[0] ?? ""),
});

const certBootstrap: BrainCommand = defineCommand({
  name: "cert:bootstrap",
  description: "Issue Cloudflare Origin CA cert for brain.yaml domain",
  flags: { "push-to": pushToFlag },
  run: async ({ flags }, dir): Promise<CommandResult> =>
    (await import("./commands/cert-bootstrap")).runCertBootstrap(dir, {
      pushTo: getStringFlag(flags, "push-to"),
    }),
});

const secretsPush: BrainCommand = defineCommand({
  name: "secrets:push",
  description: "Push env-backed local secrets to GitHub or Bitwarden",
  flags: {
    "push-to": pushToFlag,
    all: {
      type: "boolean",
      description: "Include extra keys from the local .env file",
    },
    only: {
      type: "string",
      placeholder: "<keys>",
      description:
        "Comma-separated allowlist (e.g. OPENAI_API_KEY,HCLOUD_TOKEN)",
    },
    "dry-run": {
      type: "boolean",
      description: "Show what would be pushed without writing anything",
    },
  },
  run: ({ flags }, dir): Promise<CommandResult> =>
    runSecretsPush(dir, {
      pushTo: getStringFlag(flags, "push-to"),
      all: getBooleanFlag(flags, "all"),
      only: getStringFlag(flags, "only"),
      dryRun: getBooleanFlag(flags, "dry-run"),
    }),
});

const sshKeyBootstrap: BrainCommand = defineCommand({
  name: "ssh-key:bootstrap",
  description: "Bootstrap a Hetzner deploy SSH key and optional GitHub secret",
  flags: { "push-to": pushToFlag },
  run: ({ flags }, dir): Promise<CommandResult> =>
    runSshKeyBootstrap(dir, {
      pushTo: getStringFlag(flags, "push-to"),
    }),
});

const authResetPasskeys: BrainCommand = defineCommand({
  name: "auth:reset-passkeys",
  usage: "--yes",
  description: "Clear local auth passkeys and active OAuth state",
  flags: authRecoveryFlags,
  run: async ({ flags }, dir): Promise<CommandResult> =>
    (await import("./commands/auth-reset-passkeys")).resetAuthPasskeys(dir, {
      storageDir: getStringFlag(flags, "storage-dir"),
      yes: getBooleanFlag(flags, "yes"),
    }),
});

const authReinitializeAccess: BrainCommand = defineCommand({
  name: "auth:reinitialize-access",
  usage: "--yes",
  description: "Reapply exact access from brain.yaml",
  flags: authRecoveryFlags,
  run: async ({ flags }, dir): Promise<CommandResult> =>
    (
      await import("./commands/auth-reinitialize-access")
    ).reinitializeAuthAccess(dir, {
      storageDir: getStringFlag(flags, "storage-dir"),
      yes: getBooleanFlag(flags, "yes"),
    }),
});

const configMigrate: BrainCommand = defineCommand({
  name: "config:migrate",
  description: "Preview a reviewed bundle-contract migration (no writes)",
  flags: {
    recipe: {
      type: "string",
      placeholder: "<name>",
      description:
        "Required target for unversioned canonical YAML: headless, personal, professional, team",
    },
  },
  run: async ({ flags }, dir): Promise<CommandResult> => {
    const { BRAIN_RECIPE_NAMES, isBrainRecipeName } =
      await import("./lib/brain-recipes");
    const rawRecipe = getStringFlag(flags, "recipe");
    if (rawRecipe !== undefined && !isBrainRecipeName(rawRecipe)) {
      return {
        success: false,
        message: `Unknown recipe "${rawRecipe}". Available: ${BRAIN_RECIPE_NAMES.join(", ")}`,
      };
    }
    const { runConfigMigrationPreview } =
      await import("./commands/config-migrate");
    return runConfigMigrationPreview(dir, rawRecipe);
  },
});

/** Shared by the offline asset commands, which all check database leases. */
const STALE_HEARTBEAT_FLAG = {
  type: "boolean",
  description:
    "Continue past leases a crash left (a fresh lease still refuses)",
} as const;

const recoveryFlags = {
  domain: {
    type: "string",
    placeholder: "<domain>",
    description: "Expected instance domain from brain.yaml",
  },
  store: {
    type: "string",
    placeholder: "<dir>",
    description: "Existing encrypted snapshot store outside the instance",
  },
} satisfies FlagDefinitions;

const backupCommand: BrainCommand = defineCommand({
  name: "backup",
  description:
    "Capture a stopped standard local instance for an offline recovery drill",
  flags: {
    ...recoveryFlags,
    stopped: {
      type: "boolean",
      description: "Confirm all writers and automatic restarts are stopped",
    },
  },
  run: async ({ args, flags }, cwd) =>
    (await import("./commands/backup")).runRecovery("backup", cwd, args, flags),
});

const restoreCommand: BrainCommand = defineCommand({
  name: "restore",
  usage: "<snapshot-id>",
  description: "Restore a local recovery point without starting a brain",
  flags: {
    ...recoveryFlags,
    to: {
      type: "string",
      placeholder: "<dir>",
      description: "New isolated destination directory",
    },
  },
  run: async ({ args, flags }, cwd) =>
    (await import("./commands/backup")).runRecovery(
      "restore",
      cwd,
      args,
      flags,
    ),
});

const reviewExports: BrainCommand = defineCommand({
  name: "recovery:exports",
  description:
    "Compare pending exports with restored files and local Git without syncing",
  run: async ({ args }, dir) =>
    (await import("./commands/backup")).reviewExports(dir, args),
});

const approveRecovery: BrainCommand = defineCommand({
  name: "recovery:approve",
  usage: "<snapshot-id> --domain <domain> --reconciled",
  description:
    "Release the restored instance's startup hold without starting it",
  flags: {
    domain: recoveryFlags["domain"],
    "reviewed-exports": {
      type: "string",
      placeholder: "<fingerprint>",
      description:
        "Confirm the current pending exports reviewed with brain recovery exports",
    },
    reconciled: {
      type: "boolean",
      description:
        "Confirm the original is isolated and access, deletions, pending deliveries and Git changes are reconciled",
    },
  },
  run: async ({ args, flags }, dir) =>
    (await import("./commands/backup")).approveRestore(dir, args, flags),
});

const assetsMigrate: BrainCommand = defineCommand({
  name: "assets:migrate",
  usage:
    "[--dry-run] [--database <path>] [--manifest <path>] [--ignore-stale-heartbeat]",
  description:
    "Move inline images and PDFs into durable assets (offline, app stopped)",
  flags: {
    "ignore-stale-heartbeat": STALE_HEARTBEAT_FLAG,
    database: {
      type: "string",
      placeholder: "<path>",
      description: "Entity database file (default: <data dir>/brain.db)",
    },
    "dry-run": {
      type: "boolean",
      description:
        "Decode every inline image and PDF and report without writing",
    },
    manifest: {
      type: "string",
      placeholder: "<path>",
      description:
        "Run record to append to (default: binary-asset-migration.json beside the database)",
    },
  },
  run: async ({ flags }, dir): Promise<CommandResult> => {
    const { runAssetsMigrate } = await import("./commands/assets-migrate");
    return runAssetsMigrate(dir, {
      database: getStringFlag(flags, "database"),
      dryRun: getBooleanFlag(flags, "dry-run"),
      manifest: getStringFlag(flags, "manifest"),
      ignoreStaleHeartbeat: getBooleanFlag(flags, "ignore-stale-heartbeat"),
    });
  },
});

const assetsVerify: BrainCommand = defineCommand({
  name: "assets:verify",
  usage: "[--database <path>] [--brain-data <dir>] [--ignore-stale-heartbeat]",
  description:
    "Check migrated images and PDFs resolve to intact assets (offline, app stopped)",
  flags: {
    "ignore-stale-heartbeat": STALE_HEARTBEAT_FLAG,
    database: {
      type: "string",
      placeholder: "<path>",
      description: "Entity database file (default: <data dir>/brain.db)",
    },
    "brain-data": {
      type: "string",
      placeholder: "<dir>",
      description:
        "Synced content directory whose image and PDF files to compare",
    },
  },
  run: async ({ flags }, dir): Promise<CommandResult> => {
    const { runAssetsVerify } = await import("./commands/assets-verify");
    return runAssetsVerify(dir, {
      database: getStringFlag(flags, "database"),
      brainData: getStringFlag(flags, "brain-data"),
      ignoreStaleHeartbeat: getBooleanFlag(flags, "ignore-stale-heartbeat"),
    });
  },
});

const assetsReconcile: BrainCommand = defineCommand({
  name: "assets:reconcile",
  usage:
    "[--from <dir>] [--dry-run] [--database <path>] [--ignore-stale-heartbeat]",
  description:
    "Restore image and PDF rows and assets from brain-data (offline, app stopped)",
  flags: {
    "ignore-stale-heartbeat": STALE_HEARTBEAT_FLAG,
    database: {
      type: "string",
      placeholder: "<path>",
      description: "Entity database file (default: <data dir>/brain.db)",
    },
    from: {
      type: "string",
      placeholder: "<dir>",
      description: "Synced content directory (default: brain-data)",
    },
    "dry-run": {
      type: "boolean",
      description: "Report what would be restored without writing",
    },
  },
  run: async ({ flags }, dir): Promise<CommandResult> => {
    const { runAssetsReconcile } = await import("./commands/assets-reconcile");
    return runAssetsReconcile(dir, {
      database: getStringFlag(flags, "database"),
      from: getStringFlag(flags, "from"),
      dryRun: getBooleanFlag(flags, "dry-run"),
      ignoreStaleHeartbeat: getBooleanFlag(flags, "ignore-stale-heartbeat"),
    });
  },
});

const toolCommand: BrainCommand = defineCommand({
  name: "tool",
  usage: "<name> [input-json] [--yes]",
  description: "Invoke a tool directly (for debugging)",
  flags: {
    yes: {
      type: "boolean",
      description: "Approve a tool-generated confirmation in the same process",
    },
    permission: {
      type: "string",
      placeholder: "<level>",
      description: "Invocation permission: public, trusted, or admin",
    },
  },
  run: async ({ args, flags }, dir): Promise<CommandResult> => {
    const toolName = args[0];
    const inputJson = args[1];

    if (!toolName) {
      return {
        success: false,
        message: 'Usage: brain tool <toolName> [\'{"key": "value"}\'] [--yes]',
      };
    }

    let toolInput: unknown = {};
    if (inputJson) {
      try {
        toolInput = JSON.parse(inputJson);
      } catch {
        return { success: false, message: "Tool input must be valid JSON." };
      }
    }

    const confirmRequested = getBooleanFlag(flags, "yes") ?? false;
    const requestedPermission = getStringFlag(flags, "permission");

    const runner = sourceRunner(dir);
    if (runner) {
      if (confirmRequested || requestedPermission !== undefined) {
        return {
          success: false,
          message:
            "--yes and --permission are only supported in the bundled runtime; this project uses an external runner.",
        };
      }
      const runnerArgs = ["run", runner.path, "--tool", toolName];
      if (inputJson) runnerArgs.push("--tool-input", inputJson);
      return spawnBunRunner({
        cwd: dir,
        args: runnerArgs,
        failureMessage: (code) => `Tool failed with exit code ${code}`,
      });
    }

    const { UserPermissionLevelSchema } = await import("@brains/templates");
    const permission =
      requestedPermission === undefined
        ? undefined
        : UserPermissionLevelSchema.safeParse(requestedPermission);
    if (permission && !permission.success) {
      return {
        success: false,
        message: `Unknown tool permission "${requestedPermission}".`,
      };
    }

    const { operateRawTool } = await import("./commands/operate");
    return operateRawTool(dir, toolName, toolInput, {
      confirm: confirmRequested,
      ...(permission ? { permission: permission.data } : {}),
    });
  },
});

const vaultCommand: BrainCommand = defineCommand({
  name: "vault",
  usage: "<folder>",
  description: "Keep a folder of files in step with a brain",
  flags: {
    address: {
      type: "string",
      placeholder: "<brain>",
      description: "The brain the folder syncs with, the first time",
    },
    once: { type: "boolean", description: "Sync once, then exit" },
    json: {
      type: "boolean",
      description: "Talk to an editor: JSON lines on standard input and output",
    },
    connect: {
      type: "boolean",
      description:
        "Get an app password by confirming in the brain, in the browser",
    },
    yes: {
      type: "boolean",
      description: "Say yes to the first sync's plan",
    },
  },
  run: async ({ args, flags }, cwd): Promise<CommandResult> => {
    const folder = args[0];
    if (!folder) {
      return {
        success: false,
        message:
          "Usage: brain vault <folder> [--address <brain>] [--once] [--yes] [--connect] [--json]",
      };
    }
    const address = getStringFlag(flags, "address");
    const json = getBooleanFlag(flags, "json") === true;
    // The first Ctrl+C or stop from the system ends the run cleanly, its
    // requests included; a second one ends the process at once.
    const stop = new AbortController();
    const stopNow = (): void => {
      runtimeSignalProcess.removeListener("SIGINT", stopNow);
      runtimeSignalProcess.removeListener("SIGTERM", stopNow);
      stop.abort();
    };
    runtimeSignalProcess.on("SIGINT", stopNow);
    runtimeSignalProcess.on("SIGTERM", stopNow);
    const result = await runVault(
      resolve(cwd, folder),
      {
        once: getBooleanFlag(flags, "once") === true,
        yes: getBooleanFlag(flags, "yes") === true,
        connect: getBooleanFlag(flags, "connect") === true,
        ...(address ? { address } : {}),
      },
      {
        fetch: abortableFetch(stop.signal),
        io: json
          ? jsonVaultIo(
              linesOf(process.stdin),
              (line) => process.stdout.write(`${line}\n`),
              stopNow,
            )
          : (await import("./lib/vault-terminal")).terminalVaultIo(),
        env: process.env,
        credentialsFile: defaultCredentialsFile(process.env),
        openUrl: openInBrowser,
        signal: stop.signal,
      },
    );
    runtimeSignalProcess.removeListener("SIGINT", stopNow);
    runtimeSignalProcess.removeListener("SIGTERM", stopNow);
    if (json) {
      process.stdout.write(
        `${JSON.stringify({
          type: "done",
          exitCode: result.success ? 0 : (result.exitCode ?? 1),
          ...(result.message ? { message: result.message } : {}),
        })}\n`,
      );
      // Read no more: the editor's end of the pipe may stay open.
      process.stdin.destroy();
    }
    return result;
  },
});

const helpCommand: BrainCommand = defineCommand({
  name: "help",
  usage: "[command]",
  description: "Show all commands or help for one command",
  run: ({ args }, dir) => runHelp(dir, args),
});

const versionCommand: BrainCommand = defineCommand({
  name: "version",
  description: "Show version",
  run: (): CommandResult => {
    console.log(`brain v${pkg.version}`);
    return { success: true };
  },
});

export const globalFlags: FlagDefinitions = {
  help: { type: "boolean", short: "h", description: "Show help" },
  version: { type: "boolean", short: "v", description: "Show version" },
  remote: {
    type: "string",
    placeholder: "<url>",
    description: "Query a deployed brain via MCP HTTP",
  },
  token: {
    type: "string",
    placeholder: "<token>",
    description: "Auth token (or set BRAIN_REMOTE_TOKEN)",
  },
};

export const commands: readonly CommandDefinition<string, CommandResult>[] = [
  initCommand,
  packageCreate,
  packageApi,
  startCommand,
  chatCommand,
  evalCommand,
  pinCommand,
  diagnosticsCommand,
  certBootstrap,
  secretsPush,
  sshKeyBootstrap,
  authResetPasskeys,
  authReinitializeAccess,
  configMigrate,
  backupCommand,
  restoreCommand,
  reviewExports,
  approveRecovery,
  assetsMigrate,
  assetsVerify,
  assetsReconcile,
  toolCommand,
  vaultCommand,
  helpCommand,
  versionCommand,
];

const registry = createCommandRegistry(commands);

/** Commands whose flags belong to the program they hand their argv to. */
const passThroughCommands: ReadonlySet<string> = new Set([evalCommand.name]);

/**
 * Flags a command accepts without showing them: the supervisor starts its
 * children as `start --child=<role>` (see `parseBrainChildRole`).
 */
const internalFlags: Readonly<Record<string, readonly string[]>> = {
  [startCommand.name]: ["child"],
};

/** The flags `brain <command>` accepts, by long name. */
export interface CommandFlagScope {
  /** The command as registered, e.g. `cert:bootstrap` for `cert bootstrap`. */
  name: string;
  /**
   * A built-in command. A brain command also takes a flag for each input
   * field of its tool, checked once the tool is found.
   */
  builtIn: boolean;
  /** The global flags and the command's own, as its help shows them. */
  flags: readonly string[];
  /** Flags accepted but never shown or suggested. */
  internal: readonly string[];
}

/**
 * Which flags `brain <command> [args]` accepts, derived from the command
 * definitions. A brain command (not built in) accepts the global flags and
 * its tool's input fields.
 * Undefined for a command that passes its flags on unchecked.
 */
export function commandFlagScope(
  command: string,
  args: string[],
): CommandFlagScope | undefined {
  const { name } = resolveSubcommand(registry, command, args);
  if (passThroughCommands.has(name)) return undefined;
  const builtIn = registry.get(name);
  return {
    name,
    builtIn: builtIn !== undefined,
    flags: [...Object.keys(globalFlags), ...Object.keys(builtIn?.flags ?? {})],
    internal: internalFlags[name] ?? [],
  };
}

/**
 * Execute a parsed CLI command.
 *
 * Both `brain cert bootstrap` and `brain cert:bootstrap` reach the same
 * handler — `resolveSubcommand` collapses the space form onto the colon-form
 * registry name. Commands that aren't registered fall through to the brain's
 * dynamic tool registry (local boot, or remote via `--remote`).
 */
export async function runCommand(
  parsed: ParsedCliArgs,
  dir: string,
): Promise<CommandResult> {
  const resolved = resolveSubcommand(registry, parsed.command, parsed.args);
  const command = registry.get(resolved.name);
  const remote = getStringFlag(parsed.flags, "remote");
  // Default deny: dynamic tools and even command discovery can boot a brain.
  if (
    onRecoveryHold(dir) &&
    (remote ||
      !command ||
      ![
        reviewExports,
        approveRecovery,
        helpCommand,
        versionCommand,
        assetsVerify,
      ].includes(command))
  ) {
    return { success: false, message: holdMessage };
  }
  if (command && !(remote && parsed.command === "help")) {
    // Built-in commands run in this process. Ignoring --remote would boot a
    // second brain against the same data as the one the user meant to reach.
    if (remote) {
      return {
        success: false,
        message: `\`brain ${resolved.name}\` runs in this process and does not support --remote. Remote mode calls the brain's own commands, e.g. \`brain status --remote ${remote}\`.`,
      };
    }
    return command.run({ args: resolved.args, flags: parsed.flags }, dir);
  }

  // Remote mode — query deployed brain via MCP HTTP
  if (remote) {
    const url = resolveRemoteUrl(remote);
    const token = resolveToken(getStringFlag(parsed.flags, "token"));
    return operateRemote(
      url,
      parsed.command,
      parsed.args,
      toolFlags(parsed.flags),
      token,
    );
  }

  // Local mode — boot brain, invoke tool
  const { operate } = await import("./commands/operate");
  return operate(dir, parsed.command, parsed.args, toolFlags(parsed.flags));
}

/**
 * The flags a brain command hands its tool: all but the CLI's own global
 * ones, which steer the CLI and name no input field.
 */
function toolFlags(flags: CliFlags): CliFlags {
  return Object.fromEntries(
    Object.entries(flags).filter(([name]) => !(name in globalFlags)),
  );
}

function providerKeyFlag(provider: KeyProviderId): string {
  return `${provider}-api-key`;
}

/** One `--<provider>-api-key` init flag per key provider. */
function providerKeyFlagDefinitions(): FlagDefinitions {
  return Object.fromEntries(
    KEY_PROVIDER_IDS.map((provider) => [
      providerKeyFlag(provider),
      {
        type: "string",
        placeholder: "<key>",
        description: `${PROVIDERS[provider].label} key written to .env as ${keyEnvVar(provider)} (skips the prompt)`,
      },
    ]),
  );
}

async function runHelp(dir: string, args: string[]): Promise<CommandResult> {
  const [name, ...rest] = args;
  if (name && name !== "help") {
    const command = registry.get(resolveSubcommand(registry, name, rest).name);
    if (command) {
      const flags = command.flags ?? {};
      const lines = [
        renderUsage("brain", {
          ...command,
          name: command.name.replaceAll(":", " "),
        }),
        command.description,
      ];
      if (Object.keys(flags).length)
        lines.push("", "Options:", ...renderFlagList(flags));
      return { success: true, message: lines.join("\n") };
    }
    const group = commands.filter((command) =>
      command.name.startsWith(`${name}:`),
    );
    if (group.length)
      return { success: true, message: renderCommandList(group).join("\n") };
    return {
      success: true,
      message: [
        `Usage: brain ${name} [--field value ...]`,
        "Brain command inputs depend on the installed tools. Run brain help in your brain directory to list them.",
        ...renderFlagList(globalFlags),
      ].join("\n"),
    };
  }
  const lines = [
    "brain — CLI for managing brain instances",
    "",
    "Usage: brain <command> [options]",
    "",
    "Commands:",
    ...renderCommandList(commands),
  ];

  // If brain.yaml exists, discover CLI-enabled tools
  const hasBrainYaml = existsSync(join(dir, "brain.yaml"));

  if (onRecoveryHold(dir)) {
    lines.push("", holdMessage);
  } else if (hasBrainYaml) {
    const runner = sourceRunner(dir);
    if (runner) {
      try {
        const output = execSync(`bun run ${runner.path} --list-cli-commands`, {
          cwd: dir,
          stdio: ["ignore", "pipe", "ignore"],
          env: process.env,
        }).toString();

        if (output.trim()) {
          lines.push("", "Brain commands:");
          for (const line of output.trim().split("\n")) {
            lines.push(`  ${line}`);
          }
        }
      } catch {
        // The brain did not start. Say so, rather than printing a command
        // list that quietly omits every brain command — the branch below
        // already explains the other reason they can be absent.
        lines.push(
          "",
          "Brain commands: unavailable (the brain in this directory did not start).",
        );
      }
    }
  } else {
    lines.push(
      "",
      "Run from a directory with brain.yaml to see available brain commands.",
    );
  }

  lines.push("", "Options:", ...renderFlagList(globalFlags));
  lines.push(...renderCommandFlagSections(commands));

  console.log(lines.join("\n"));
  return { success: true };
}

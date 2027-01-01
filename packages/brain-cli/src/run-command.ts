import { existsSync } from "fs";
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
import type { BrainCommand } from "./brain-command";
import { initCommand } from "./init-command";
import {
  approveRecovery,
  assetsMigrate,
  assetsReconcile,
  assetsVerify,
  authNewSetupLink,
  authReinitializeAccess,
  authResetPasskeys,
  backupCommand,
  backupDownload,
  backupList,
  backupUpload,
  restoreCommand,
  reviewExports,
} from "./recovery-commands";
import { sourceRunner } from "./lib/runner-type";
import { holdMessage, onRecoveryHold } from "./lib/recovery-hold";
import {
  operateRemote,
  type RemoteToolClientFactory,
} from "./commands/operate-remote";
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

export type { CommandResult } from "./lib/command-result";

const pushToFlag: FlagDefinition = {
  type: "string",
  placeholder: "<target>",
  description: "Push target (`gh`, `github`, `bw`, or `bitwarden`)",
};

const startupCheckFlag: FlagDefinition = {
  type: "boolean",
  description:
    "Boot through plugin ready hooks, then exit without daemons/jobs",
};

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
  usage: "<search|usage|reconciliation>",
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
  authNewSetupLink,
  authResetPasskeys,
  authReinitializeAccess,
  configMigrate,
  backupCommand,
  backupUpload,
  backupDownload,
  backupList,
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

/**
 * The built-in command a name stands for. With `--remote`, `chat` is the
 * remote brain's own command: only the interactive terminal chat is built in.
 */
function builtInCommand(
  name: string,
  remote: boolean,
): BrainCommand | undefined {
  return remote && name === chatCommand.name ? undefined : registry.get(name);
}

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
  remote: boolean = false,
): CommandFlagScope | undefined {
  const { name } = resolveSubcommand(registry, command, args);
  if (passThroughCommands.has(name)) return undefined;
  const builtIn = builtInCommand(name, remote);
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
  createRemoteClient?: RemoteToolClientFactory,
): Promise<CommandResult> {
  const resolved = resolveSubcommand(registry, parsed.command, parsed.args);
  const remote = getStringFlag(parsed.flags, "remote");
  const command = builtInCommand(resolved.name, remote !== undefined);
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
        message: `\`brain ${resolved.name}\` runs in this process and does not support --remote. Run \`brain --remote ${remote} help\` for the commands that brain offers.`,
      };
    }
    return command.run({ args: resolved.args, flags: parsed.flags }, dir);
  }

  // Remote mode — query deployed brain via MCP HTTP
  if (remote) {
    const flags = toolFlags(parsed.flags);
    const chat = parsed.command === chatCommand.name;
    if (chat && !parsed.args.length && !Object.hasOwn(flags, "message")) {
      return {
        success: false,
        message: `The interactive \`brain chat\` runs a brain in this terminal and does not support --remote. Send a remote brain one message instead: \`brain --remote ${remote} chat "<message>"\`.`,
      };
    }
    return operateRemote(
      resolveRemoteUrl(remote),
      parsed.command,
      // An unquoted message is still one message, not the tool's next fields.
      chat && parsed.args.length ? [parsed.args.join(" ")] : parsed.args,
      flags,
      resolveToken(getStringFlag(parsed.flags, "token")),
      createRemoteClient,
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

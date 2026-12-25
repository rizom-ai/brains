import { existsSync } from "fs";
import { join } from "path";
import type { BootMode } from "@brains/core";
import type { CommandResult } from "../lib/command-result";
import { parseBrainYaml, type BrainYamlConfig } from "../lib/brain-yaml";
import {
  hasCanonicalDefinition,
  loadDefinitionForBoot,
} from "../lib/definition-registry";
import { sourceRunner } from "../lib/runner-type";
import { formatBootError } from "../lib/boot-errors";
import { getErrorMessage, InvalidSettingsError } from "@brains/utils/error";
import { ConsoleLogger } from "@brains/utils/logger";
import { spawnBunRunner } from "../lib/spawn-bun-runner";
import {
  parseBrainChildRole,
  superviseRuntimeChildren,
  type BrainStartChildRole,
  type ProcessSupervisorDependencies,
} from "../lib/process-supervisor";
import {
  MIGRATION_PREFLIGHT_EXIT_CODE,
  runMigrationsChild,
} from "../lib/migrate-child";
import {
  resolveGitBrokerEntrypointPath,
  supervisedGitBrokerSpec,
} from "../lib/git-broker-spec";
import { resolveMatrixDevicesSpec } from "../lib/matrix-devices-spec";
import { withGitBrokerSidecar } from "../lib/git-broker-sidecar";
import type { GitBrokerChildDependencies } from "../lib/git-broker-child";
import { servesMcpOverStdio } from "../lib/stdio-protocol";

type StartDependencies = ProcessSupervisorDependencies &
  GitBrokerChildDependencies;

export {
  findMonorepoRoot,
  findRunner,
  resolveRunnerType,
  sourceRunner,
} from "../lib/runner-type";

export async function start(
  cwd: string,
  flags: { chat: boolean; mode?: BootMode },
  dependencies: StartDependencies = {},
): Promise<CommandResult> {
  let childRole: BrainStartChildRole | undefined;
  try {
    childRole = parseBrainChildRole(dependencies.argv ?? process.argv.slice(2));
  } catch (error) {
    return {
      success: false,
      message: getErrorMessage(error),
    };
  }
  // A supervised child shares the supervisor's stdout with its siblings, so
  // every line it writes names it, from its first. The process the operator
  // started (the supervisor, or a combined runtime) stays unlabeled.
  if (childRole) ConsoleLogger.setProcessRole(childRole);

  if (!existsSync(join(cwd, "brain.yaml"))) {
    return {
      success: false,
      message: `No brain.yaml found in ${cwd}. Run 'brain init <dir>' first.`,
    };
  }
  let config: BrainYamlConfig;
  try {
    config = parseBrainYaml(cwd);
  } catch (error) {
    // The parser's message carries the line and column of a syntax error.
    return {
      success: false,
      message: `${getErrorMessage(error)}\n\nFile: ${join(cwd, "brain.yaml")}`,
    };
  }
  // Decided here, before anything is spawned or booted, from the one file the
  // supervisor and each of its children read: they all keep their logs off a
  // stdout that carries the MCP protocol.
  const stdioProtocol = servesMcpOverStdio(config);
  if (stdioProtocol) ConsoleLogger.reserveStdout();

  // The broker child must be recognized before monorepo runner selection;
  // otherwise a development sidecar recursively starts another sidecar.
  if (childRole === "git-broker") {
    // Loaded only by the broker child: its RPC stack stays out of every
    // other process.
    const { runGitBrokerChild } = await import("../lib/git-broker-child");
    return runGitBrokerChild(cwd, config, dependencies);
  }

  const runner = sourceRunner(cwd);

  if (runner) {
    const args = ["run", runner.path];
    if (stdioProtocol && !flags.chat && flags.mode === undefined) {
      args.push("--mcp-stdio");
    }
    if (flags.chat) args.push("--cli");
    if (flags.mode === "startup-check") args.push("--startup-check");

    // Development boots a real Brain against a real checkout, so it needs
    // a real owner. Without one a Git-configured Brain simply fails to
    // register the plugin.
    return withGitBrokerSidecar(
      cwd,
      config,
      () =>
        spawnBunRunner({
          cwd,
          args,
          failureMessage: (code) => `Brain exited with code ${code}`,
          ...dependencies,
        }),
      dependencies,
    );
  }

  if (hasCanonicalDefinition()) {
    // In-process boot — the package bundles the canonical definition. Explicitly
    // scoped external definitions remain dynamically authorable.
    // A migrate child stopped by a check before it migrates says so with its
    // exit status: the supervisor must not report a failed migration.
    const preflightStatus =
      childRole === "migrate"
        ? { exitCode: MIGRATION_PREFLIGHT_EXIT_CODE }
        : {};
    let migrating = false;
    try {
      if (flags.mode === undefined && !flags.chat && childRole === undefined) {
        // The supervisor loads no definition: it migrates in a child that
        // exits, then watches web and worker, holding none of the brain's
        // module graph for as long as it runs.
        const entrypointPath = dependencies.entrypointPath ?? process.argv[1];
        if (!entrypointPath) {
          return {
            success: false,
            message:
              "Cannot supervise Brain without a bundled entrypoint path.",
          };
        }
        const migration = await runMigrationsChild({
          cwd,
          entrypointPath,
          stdioProtocol,
          ...dependencies,
        });
        if (migration.kind === "failed") {
          return { success: false, message: migration.message };
        }
        if (migration.kind === "stopped") return { success: true };
        const gitBroker = await supervisedGitBrokerSpec(cwd, config);
        const gitBrokerEntrypoint =
          resolveGitBrokerEntrypointPath(entrypointPath);
        return await superviseRuntimeChildren(cwd, entrypointPath, {
          stdioProtocol,
          matrixDevices: resolveMatrixDevicesSpec(
            cwd,
            config,
            entrypointPath,
            process.env,
          ),
          ...dependencies,
          ...(gitBroker
            ? {
                gitBroker: {
                  ...gitBroker,
                  ...(gitBrokerEntrypoint
                    ? { entrypointPath: gitBrokerEntrypoint }
                    : {}),
                },
              }
            : {}),
        });
      }

      const { definition, model } = await loadDefinitionForBoot(config);

      if (flags.mode !== "startup-check") {
        // The providers' key tables load every AI SDK: only a process that
        // boots the brain reads them.
        const { checkModelKeys } = await import("../lib/preflight");
        const keyCheck = checkModelKeys(process.env, {
          model,
          embeddingModel: config.embeddingModel,
          answerModel: config.answerModel,
          visionModel: config.visionModel,
          imageModel: config.imageModel,
          embeddingEnabled: config.embedding?.enabled,
          modelRuntimeUrl:
            config.modelRuntime?.url ?? process.env["MODEL_RUNTIME_URL"],
        });
        const logger = ConsoleLogger.getInstance();
        for (const warning of keyCheck.warnings) logger.warn(warning);
        if (!keyCheck.ok) {
          return {
            success: false,
            message: keyCheck.message ?? "The brain's models cannot run.",
            ...preflightStatus,
          };
        }
      }
      const { bootBrain } = await import("../lib/boot");

      if (childRole === "migrate") {
        migrating = true;
        await bootBrain(cwd, definition, {
          chat: false,
          operation: "migrate",
        });
        return { success: true };
      }

      const bootInPlace = async (): Promise<void> => {
        const bootedBrain = await bootBrain(cwd, definition, {
          ...flags,
          ...(childRole && {
            childRole,
            migrationsCompleted: true,
          }),
          // The web child hosts the stdio transport: a client that closes
          // stdin has ended the session the brain was started for.
          ...(stdioProtocol && childRole === "web" && { stopOnStdinEnd: true }),
        });
        if (flags.mode === "startup-check") {
          await bootedBrain?.stop?.();
        }
      };

      if (childRole) {
        // Supervised app roles already received the owner's socket from their
        // parent. Starting a sidecar here would create a second broker inside
        // each web/worker child and collide with the owner that started them.
        await bootInPlace();
      } else {
        // Chat and startup-check boot in place rather than under the full
        // supervisor, so they own one separate broker child for their run.
        await withGitBrokerSidecar(cwd, config, bootInPlace, dependencies);
      }
      return { success: true };
    } catch (error) {
      return {
        success: false,
        message: formatBootError(error, cwd),
        // The settings are read before anything is migrated.
        ...(migrating && !(error instanceof InvalidSettingsError)
          ? {}
          : preflightStatus),
      };
    }
  }

  return {
    success: false,
    message:
      "Could not find brain runner. Install @rizom/brain globally or run from the monorepo.",
  };
}

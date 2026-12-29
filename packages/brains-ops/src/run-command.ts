import packageJson from "../package.json";

import { getErrorMessage } from "@brains/utils/error";
import {
  createCommandRegistry,
  defineCommand,
  getBooleanFlag,
  getStringFlag,
  renderHelp,
  type CommandDefinition,
  type FlagDefinitions,
  type ParsedCliArgs,
} from "@brains/deploy-support/cli-kit";
import { describeKeptScaffold, initPilotRepo } from "./init";
import { loadPilotRegistry } from "./load-registry";
import { resolveImageBuilds } from "./images";
import { lockRuntimeImage } from "./runtime-image-lock";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runFleetBump, type FleetBumpDependencies } from "./fleet-bump";
import { runStressCommand } from "./stress-command";
import { runSubprocess } from "@brains/deploy-support/run-subprocess";
import { exactVersionSchema } from "./schema";
import { createObservedStatusResolver } from "./observed-status";
import {
  CLI_NAME,
  dryRunFlag,
  usageFailure,
  type CommandDependencies,
  type CommandResult,
  type OpsCommand,
} from "./ops-command";
import { reconcileAll } from "./reconcile-all";
import { dryRunReconcileAll } from "./reconcile-dry-run";
import { reconcileCohort } from "./reconcile-cohort";
import { writeUsersTable } from "./render-users-table";
import { type RunCommand as OpsRunCommand } from "@brains/deploy-support/run-subprocess";
import {
  ageKeyBootstrap,
  certBootstrap,
  secretsEncrypt,
  secretsEnsureKeys,
  secretsPush,
  sshKeyBootstrap,
} from "./secret-commands";
import {
  directorySyncStress,
  directorySyncStressAccess,
  directorySyncStressCleanup,
  healthWatchdogSmoke,
  healthWatchdogSmokeCleanup,
} from "./smoke-commands";
import {
  offboardPruneBackups,
  onboard,
  userAdd,
  userOffboard,
  userProvision,
  verifyUser,
} from "./user-commands";

const init: OpsCommand = defineCommand({
  name: "init",
  usage: "<repo>",
  description: "Create a pilot repo skeleton",
  run: async ({ args }): Promise<CommandResult> => {
    const repo = args[0];
    if (!repo) {
      return usageFailure(init);
    }

    const result = await initPilotRepo(repo);
    return {
      success: true,
      message: [`Initialized ${repo}`, ...describeKeptScaffold(result)].join(
        "\n",
      ),
    };
  },
});

const upgrade: OpsCommand = defineCommand({
  name: "upgrade",
  usage: "<repo>",
  description: "Bump @rizom/ops and refresh the generated scaffold",
  flags: {
    to: {
      type: "string",
      placeholder: "<version>",
      description: "Explicit @rizom/ops version (`latest` by default)",
    },
  },
  run: async ({ args, flags }): Promise<CommandResult> => {
    const repo = args[0];
    if (!repo) {
      return usageFailure(upgrade);
    }

    const version = getStringFlag(flags, "to");
    const { upgradePilotRepo } = await import("./upgrade");
    const { from, to } = await upgradePilotRepo(repo, {
      ...(version && version !== "latest" ? { version } : {}),
    });
    return {
      success: true,
      message:
        from === to
          ? `Already at @rizom/ops@${to}; scaffold refreshed`
          : `Upgraded @rizom/ops ${from} -> ${to}; scaffold refreshed`,
    };
  },
});

const imagesLock: OpsCommand = defineCommand({
  name: "images:lock",
  usage: "<repo> [--brain-version <version>] [--site-packages <pins>]",
  description:
    "Create immutable runtime dependency locks for operator review (no build or deploy)",
  flags: {
    "brain-version": {
      type: "string",
      placeholder: "<version>",
      description: "Lock one exact Brain version instead of the declared fleet",
    },
    "site-packages": {
      type: "string",
      placeholder: "<pins>",
      description: "Exact site/theme pins for an explicit Brain version",
    },
  },
  run: async ({ args, flags }, dependencies): Promise<CommandResult> => {
    const repo = args[0];
    const brainVersionInput = getStringFlag(flags, "brain-version");
    const sitePackagesInput = getStringFlag(flags, "site-packages");
    if (!repo || (sitePackagesInput !== undefined && !brainVersionInput))
      return usageFailure(imagesLock);
    if (brainVersionInput !== undefined)
      exactVersionSchema.parse(brainVersionInput);
    const lines = await lockDeclaredImages(
      repo,
      dependencies.imageLockRunCommand,
      brainVersionInput,
      sitePackagesInput,
    );
    return {
      success: true,
      message: [
        "Review and commit runtime dependency locks before building:",
        ...lines,
      ].join("\n"),
    };
  },
});

/** Locks the images the fleet declares (or one explicit version). */
async function lockDeclaredImages(
  repo: string,
  run: OpsRunCommand | undefined,
  brainVersionInput?: string,
  sitePackagesInput?: string,
): Promise<string[]> {
  const { users } = await loadPilotRegistry(repo);
  // Planning only: no registry probing, image publication, or fleet access.
  const images = await resolveImageBuilds({
    users,
    brainVersionInput,
    sitePackagesInput,
    imageExists: async () => false,
    verifyImage: async () => {
      throw new Error("Lock generation must not inspect images");
    },
  });
  const lines: string[] = [];
  for (const image of images) {
    const result = await lockRuntimeImage(repo, image, run);
    lines.push(`${result}: ${image.tag}`);
  }
  return lines;
}

const bump: OpsCommand = defineCommand({
  name: "bump",
  usage:
    "<repo> <cohort|handle> (--brain <version> | --site <version>) [--contains <sha>] [--brains <dir>]",
  description:
    "Propose a cohort Brain or user site pin and runtime locks in a PR; never merge or deploy",
  flags: {
    brain: {
      type: "string",
      placeholder: "<version>",
      description: "Brain release for a cohort",
    },
    site: {
      type: "string",
      placeholder: "<version>",
      description: "Site release for a user",
    },
    contains: {
      type: "string",
      placeholder: "<sha>",
      description: "Refuse unless the release contains this brains commit",
    },
    brains: {
      type: "string",
      placeholder: "<dir>",
      description: "brains checkout for --contains (default: ../brains)",
    },
  },
  run: async ({ args, flags }, dependencies): Promise<CommandResult> => {
    const [repo, target] = args;
    if (!repo || !target) return usageFailure(bump);
    const brain = getStringFlag(flags, "brain");
    const site = getStringFlag(flags, "site");
    const contains = getStringFlag(flags, "contains");
    const brains = getStringFlag(flags, "brains");
    const deps: FleetBumpDependencies = {
      exec: runStressCommand,
      lockImages: (root, env) =>
        lockDeclaredImages(root, (command, commandArgs, options) =>
          (dependencies.imageLockRunCommand ?? runSubprocess)(
            command,
            commandArgs,
            { ...options, env: { ...options?.env, ...env } },
          ),
        ),
      makeTempDir: (prefix) => mkdtemp(join(tmpdir(), prefix)),
      log: (line) => console.info(line),
      ...dependencies.fleetBump,
    };
    return runFleetBump(
      {
        repo,
        target,
        ...(brain ? { brain } : {}),
        ...(site ? { site } : {}),
        ...(contains ? { contains } : {}),
        ...(brains ? { brains } : {}),
      },
      deps,
    );
  },
});

const crossoverStage: OpsCommand = defineCommand({
  name: "crossover:stage",
  usage: "<source-repo> <output-dir> <bundle-review.yaml> [site-pins.yaml]",
  description: "Stage a reviewed capability-bundle crossover copy",
  run: async ({ args }): Promise<CommandResult> => {
    const source = args[0];
    const output = args[1];
    const bundleReviewPath = args[2];
    const sitePinsPath = args[3];
    if (!source || !output || !bundleReviewPath) {
      return usageFailure(crossoverStage);
    }

    const {
      loadCapabilityBundleReview,
      loadReviewedSitePins,
      stageLegacyCrossover,
    } = await import("./stage-legacy-crossover");
    const bundleReview = await loadCapabilityBundleReview(bundleReviewPath);
    const sitePins = sitePinsPath
      ? await loadReviewedSitePins(sitePinsPath)
      : undefined;
    const staged = await stageLegacyCrossover(source, output, {
      bundleReview,
      sitePins,
    });
    return {
      success: true,
      message: `Staged ${staged.changedFiles.length} reviewed crossover files in ${staged.outputDir}`,
    };
  },
});

const migrateProviderKeys: OpsCommand = defineCommand({
  name: "migrate:provider-keys",
  usage: "<repo>",
  description:
    "Move a pilot repo from the legacy AI_API_KEY to the OpenAI key its brains read",
  run: async ({ args }): Promise<CommandResult> => {
    const repo = args[0];
    if (!repo) {
      return usageFailure(migrateProviderKeys);
    }

    const { migratePilotRepoProviderKeys } =
      await import("./provider-key-migration");
    const changed = await migratePilotRepoProviderKeys(repo, process.env);
    return {
      success: true,
      message:
        changed.length === 0
          ? `${repo} already uses the OpenAI key`
          : `Migrated ${changed.length} files: ${changed.join(", ")}. Then run brains-ops init ${repo} to refresh the deploy scripts.`,
    };
  },
});

const render: OpsCommand = defineCommand({
  name: "render",
  usage: "<repo>",
  description: "Render the observed users table to views/users.md",
  run: async ({ args }, dependencies): Promise<CommandResult> => {
    const repo = args[0];
    if (!repo) {
      return usageFailure(render);
    }

    const resolveStatus =
      dependencies.resolveStatus ??
      createObservedStatusResolver({
        ...(dependencies.fetchImpl
          ? { fetchImpl: dependencies.fetchImpl }
          : {}),
        ...(dependencies.lookupHost
          ? { lookupHost: dependencies.lookupHost }
          : {}),
      });

    await writeUsersTable(repo, { resolveStatus });
    return {
      success: true,
      message: `Rendered ${repo}/views/users.md`,
    };
  },
});

const retireLegacyProjectionJobCommand: OpsCommand = defineCommand({
  name: "recover:retire-legacy-projection-job",
  usage:
    "<database> <job-id> --type <legacy-type> (--dry-run | --confirm retire:<job-id>)",
  description: "Retire one exact unowned pre-scheduler projection job",
  flags: {
    type: {
      type: "string",
      placeholder: "<legacy-type>",
      description: "Exact retired projection job type",
    },
    confirm: {
      type: "string",
      placeholder: "retire:<job-id>",
      description: "Exact job retirement confirmation",
    },
    "dry-run": dryRunFlag,
  },
  run: async ({ args, flags }, dependencies): Promise<CommandResult> => {
    const databasePath = args[0];
    const jobId = args[1];
    const rawJobType = getStringFlag(flags, "type");
    const confirmation = getStringFlag(flags, "confirm");
    const dryRun = getBooleanFlag(flags, "dry-run") ?? false;
    if (
      !databasePath ||
      !jobId ||
      !rawJobType ||
      dryRun === (confirmation !== undefined)
    ) {
      return usageFailure(retireLegacyProjectionJobCommand);
    }

    const { legacyProjectionJobTypeSchema } =
      await import("./legacy-projection-job-recovery");
    const parsedType = legacyProjectionJobTypeSchema.safeParse(rawJobType);
    if (!parsedType.success) {
      return {
        success: false,
        message: `Unsupported legacy projection job type: ${rawJobType}`,
      };
    }

    const runner =
      dependencies.legacyProjectionJobRecoveryRunner ??
      (await import("./legacy-projection-job-recovery"))
        .retireLegacyProjectionJob;
    try {
      const result = await runner({
        databasePath,
        jobId,
        jobType: parsedType.data,
        ...(confirmation ? { confirmation } : {}),
        dryRun,
      });
      return {
        success: true,
        message: result.retired
          ? `Retired unowned legacy projection job ${result.job.id} (${result.job.type})`
          : `Dry run: legacy projection job ${result.job.id} (${result.job.type}) is unowned and retirable`,
      };
    } catch (error) {
      return {
        success: false,
        message: `Legacy projection job recovery failed: ${getErrorMessage(error)}`,
      };
    }
  },
});

const reconcileCohortCommand: OpsCommand = defineCommand({
  name: "reconcile-cohort",
  usage: "<repo> <cohort>",
  description: "Reconcile all users in a cohort",
  run: async ({ args }, dependencies): Promise<CommandResult> => {
    const repo = args[0];
    const cohort = args[1];
    if (!repo || !cohort) {
      return usageFailure(reconcileCohortCommand);
    }

    await reconcileCohort(repo, cohort, dependencies.runner, {
      ...(dependencies.env ? { env: dependencies.env } : {}),
    });
    return {
      success: true,
      message: `Reconciled cohort ${cohort}`,
    };
  },
});

function renderChangedFiles(
  heading: string,
  files: readonly string[],
): string[] {
  return [
    heading,
    ...(files.length === 0 ? ["- (none)"] : files.map((file) => `- ${file}`)),
  ];
}

const reconcileAllCommand: OpsCommand = defineCommand({
  name: "reconcile-all",
  usage: "<repo> [--dry-run]",
  description: "Reconcile every cohort",
  flags: { "dry-run": dryRunFlag },
  run: async ({ args, flags }, dependencies): Promise<CommandResult> => {
    const repo = args[0];
    if (!repo) {
      return usageFailure(reconcileAllCommand);
    }

    if (getBooleanFlag(flags, "dry-run")) {
      const result = await dryRunReconcileAll(repo);
      const firstPass = result.firstPassChangedFiles.length;
      const secondPass = result.secondPassChangedFiles.length;
      return {
        success: secondPass === 0,
        message: [
          `Dry-run reconcile found ${firstPass} first-pass changed file(s); second pass ${secondPass === 0 ? "converged with zero drift" : `still changed ${secondPass} file(s)`}`,
          ...renderChangedFiles(
            "First-pass changed files:",
            result.firstPassChangedFiles,
          ),
          ...renderChangedFiles(
            "Second-pass changed files:",
            result.secondPassChangedFiles,
          ),
        ].join("\n"),
      };
    }

    await reconcileAll(repo, dependencies.runner, {
      ...(dependencies.env ? { env: dependencies.env } : {}),
    });
    return {
      success: true,
      message: "Reconciled all cohorts",
    };
  },
});

const help: OpsCommand = defineCommand({
  name: "help",
  description: "Show this help message",
  run: (): CommandResult => ({
    success: true,
    message: renderHelp({
      cliName: CLI_NAME,
      intro: "brains-ops — operator CLI for private brain fleet repos",
      commands,
      globalFlags,
    }),
  }),
});

const version: OpsCommand = defineCommand({
  name: "version",
  description: "Show version",
  run: (): CommandResult => ({
    success: true,
    message: `brains-ops ${packageJson.version}`,
  }),
});

export const globalFlags: FlagDefinitions = {
  help: { type: "boolean", short: "h", description: "Show help" },
  version: { type: "boolean", short: "v", description: "Show version" },
};

export const commands: readonly CommandDefinition<
  CommandDependencies,
  CommandResult
>[] = [
  init,
  upgrade,
  imagesLock,
  bump,
  crossoverStage,
  migrateProviderKeys,
  render,
  userAdd,
  userProvision,
  userOffboard,
  offboardPruneBackups,
  onboard,
  ageKeyBootstrap,
  sshKeyBootstrap,
  certBootstrap,
  secretsPush,
  secretsEncrypt,
  secretsEnsureKeys,
  retireLegacyProjectionJobCommand,
  directorySyncStress,
  directorySyncStressAccess,
  directorySyncStressCleanup,
  healthWatchdogSmoke,
  healthWatchdogSmokeCleanup,
  verifyUser,
  reconcileCohortCommand,
  reconcileAllCommand,
  help,
  version,
];

const registry = createCommandRegistry(commands);

export async function runCommand(
  parsed: ParsedCliArgs,
  dependencies: CommandDependencies = {},
): Promise<CommandResult> {
  const command = registry.get(parsed.command);
  if (!command) {
    return {
      success: false,
      message: `Unknown command: ${parsed.command}`,
    };
  }

  return command.run({ args: parsed.args, flags: parsed.flags }, dependencies);
}

import packageJson from "../package.json";

import type { FetchLike } from "@brains/utils/fetch-like";
import { getErrorMessage } from "@brains/utils/error";
import {
  createCommandRegistry,
  defineCommand,
  getBooleanFlag,
  getStringFlag,
  renderHelp,
  renderUsage,
  type CommandDefinition,
  type CommandInfo,
  type FlagDefinition,
  type FlagDefinitions,
  type ParsedCliArgs,
} from "@brains/deploy-support/cli-kit";
import { runPilotAgeKeyBootstrap } from "./age-key-bootstrap";
import { runPilotCertBootstrap } from "./cert-bootstrap";
import { initPilotRepo } from "./init";
import {
  loadPilotRegistry,
  type LoadPilotRegistryOptions,
} from "./load-registry";
import { resolveImageBuilds } from "./images";
import { lockRuntimeImage } from "./runtime-image-lock";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runFleetBump, type FleetBumpDependencies } from "./fleet-bump";
import { runStressCommand } from "./stress-command";
import { runSubprocess } from "@brains/deploy-support/run-subprocess";
import { exactVersionSchema } from "./schema";
import {
  createObservedStatusResolver,
  type LookupHost,
} from "./observed-status";
import { onboardUser } from "./onboard-user";
import { reconcileAll } from "./reconcile-all";
import { dryRunReconcileAll } from "./reconcile-dry-run";
import { reconcileCohort } from "./reconcile-cohort";
import { writeUsersTable } from "./render-users-table";
import { encryptPilotSecrets } from "./secrets-encrypt";
import { pushPilotSecrets } from "./secrets-push";
import { type RunCommand as OpsRunCommand } from "@brains/deploy-support/run-subprocess";
import { runPilotSshKeyBootstrap, type SshKeygen } from "./ssh-key-bootstrap";
import { addPilotUser } from "./user-add";
import type { PilotOffboardDriver } from "./user-offboard";
import type { OffboardBackupStore } from "./offboard-backup";
import type { UserRunner } from "./user-runner";
import { verifyPilotUser } from "./verify-user";
import type {
  cleanupDirectorySyncStress,
  runDeployedDirectorySyncStress,
  verifyDirectorySyncStressAccess,
} from "./directory-sync-stress-system";
import type {
  cleanupHealthWatchdogSmoke,
  runHealthWatchdogSmoke,
} from "./health-watchdog-smoke";
import type { retireLegacyProjectionJob } from "./legacy-projection-job-recovery";

export interface CommandResult {
  success: boolean;
  message?: string;
}

export interface CommandDependencies extends LoadPilotRegistryOptions {
  runner?: UserRunner;
  readSetupEmail?: () => Promise<string>;
  env?: NodeJS.ProcessEnv | undefined;
  logger?: ((message: string) => void) | undefined;
  fetchImpl?: FetchLike | undefined;
  lookupHost?: LookupHost | undefined;
  verificationRetryAttempts?: number | undefined;
  verificationRetryDelayMs?: number | undefined;
  sleep?: ((delayMs: number) => Promise<void>) | undefined;
  bootstrapRunCommand?: OpsRunCommand | undefined;
  imageLockRunCommand?: OpsRunCommand | undefined;
  fleetBump?: Partial<FleetBumpDependencies> | undefined;
  sshKeygen?: SshKeygen | undefined;
  directorySyncStressRunner?: typeof runDeployedDirectorySyncStress | undefined;
  directorySyncStressAccessRunner?:
    typeof verifyDirectorySyncStressAccess | undefined;
  directorySyncStressCleanupRunner?:
    typeof cleanupDirectorySyncStress | undefined;
  healthWatchdogSmokeRunner?: typeof runHealthWatchdogSmoke | undefined;
  healthWatchdogSmokeCleanupRunner?:
    typeof cleanupHealthWatchdogSmoke | undefined;
  legacyProjectionJobRecoveryRunner?:
    typeof retireLegacyProjectionJob | undefined;
  pilotOffboardDriver?: PilotOffboardDriver | undefined;
  offboardBackups?: OffboardBackupStore | undefined;
}

type OpsCommand = CommandDefinition<CommandDependencies, CommandResult>;

const CLI_NAME = "brains-ops";

const pushToFlag: FlagDefinition = {
  type: "string",
  placeholder: "<target>",
  description: "Push target (`gh` or `github`)",
};

const dryRunFlag: FlagDefinition = {
  type: "boolean",
  description: "Show what would happen without writing anything",
};

function usageFailure(command: CommandInfo): CommandResult {
  return { success: false, message: renderUsage(CLI_NAME, command) };
}

const init: OpsCommand = defineCommand({
  name: "init",
  usage: "<repo>",
  description: "Create a pilot repo skeleton",
  run: async ({ args }): Promise<CommandResult> => {
    const repo = args[0];
    if (!repo) {
      return usageFailure(init);
    }

    await initPilotRepo(repo);
    return {
      success: true,
      message: `Initialized ${repo}`,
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

const userAdd: OpsCommand = defineCommand({
  name: "user:add",
  usage:
    "<repo> <handle> --cohort <cohort> [--discord] [--anchor-id <id>] [--anchor-kind <kind> --setup-email-stdin]",
  description: "Add a user to a cohort",
  flags: {
    cohort: {
      type: "string",
      placeholder: "<cohort>",
      description: "Cohort the user joins",
    },
    "anchor-kind": {
      type: "string",
      placeholder: "<kind>",
      description:
        "New Brain ownership: person, team or organization (requires --setup-email-stdin)",
    },
    "setup-email-stdin": {
      type: "boolean",
      description:
        "Read the verified setup and notification address from standard input (requires --anchor-kind)",
    },
    discord: {
      type: "boolean",
      description: "Enable Discord for the user (browser chat is the default)",
    },
    "anchor-id": {
      type: "string",
      placeholder: "<id>",
      description:
        "Discord anchor user id stored on the user record (implies --discord)",
    },
  },
  run: async ({ args, flags }, { readSetupEmail }): Promise<CommandResult> => {
    const repo = args[0];
    const handle = args[1];
    const cohort = getStringFlag(flags, "cohort");
    if (!repo || !handle || !cohort) {
      return usageFailure(userAdd);
    }

    const anchorId = getStringFlag(flags, "anchor-id");
    const anchorKind = getStringFlag(flags, "anchor-kind");
    const hosted = "anchor-kind" in flags || "setup-email-stdin" in flags;
    if (
      hosted &&
      (!anchorKind ||
        !getBooleanFlag(flags, "setup-email-stdin") ||
        args.length !== 2)
    )
      return usageFailure(userAdd);
    if (hosted && !readSetupEmail && process.stdin.isTTY)
      return {
        success: false,
        message: "Pipe the verified address to standard input.",
      };
    const email = hosted
      ? (await (readSetupEmail ? readSetupEmail() : Bun.stdin.text())).trim()
      : "";
    await addPilotUser(repo, handle, {
      cohort,
      ...(anchorKind ? { hosted: { anchorKind, email } } : {}),
      ...(getBooleanFlag(flags, "discord") ? { discord: true } : {}),
      ...(anchorId ? { anchorId } : {}),
    });
    return {
      success: true,
      message: hosted
        ? `Staged ${handle} in ${cohort} for review (${anchorKind} ownership). No server created or email sent.`
        : `Added ${handle} to ${cohort}`,
    };
  },
});

const userProvision: OpsCommand = defineCommand({
  name: "user:provision",
  usage: "<repo> <handle>",
  description:
    "Create and pin a new pilot server in the private provisioning workflow",
  run: async ({ args }, dependencies): Promise<CommandResult> => {
    const [repo, handle] = args;
    if (!repo || !handle || args.length !== 2)
      return usageFailure(userProvision);
    const { provisionPilot } = await import("./provision-pilot");
    await provisionPilot(repo, handle, dependencies.env ?? process.env);
    return {
      success: true,
      message:
        "First-use proof complete. Publish only the new binding before deploying.",
    };
  },
});

const userOffboard: OpsCommand = defineCommand({
  name: "user:offboard",
  usage:
    "<repo> <handle>... [--apply --confirm sunset:<project>:<handle>=<server-id>,...]",
  description: "Archive content and remove pilot users, DNS, and servers",
  flags: {
    apply: {
      type: "boolean",
      description: "Apply the plan (defaults to a read-only dry run)",
    },
    confirm: {
      type: "string",
      placeholder: "<confirmation>",
      description: "Exact batch confirmation required with --apply",
    },
  },
  run: async ({ args, flags }, dependencies): Promise<CommandResult> => {
    const repo = args[0];
    const handles = args.slice(1);
    if (!repo || handles.length === 0) {
      return usageFailure(userOffboard);
    }

    const apply = getBooleanFlag(flags, "apply") ?? false;
    const confirmation = getStringFlag(flags, "confirm");
    const { offboardPilotUsers } = await import("./user-offboard");
    const result = await offboardPilotUsers(repo, {
      handles,
      dryRun: !apply,
      ...(confirmation ? { confirmation } : {}),
      ...(dependencies.env ? { env: dependencies.env } : {}),
      ...(dependencies.fetchImpl ? { fetchImpl: dependencies.fetchImpl } : {}),
      ...(dependencies.logger ? { logger: dependencies.logger } : {}),
      ...(dependencies.pilotOffboardDriver
        ? { driver: dependencies.pilotOffboardDriver }
        : {}),
      ...(dependencies.offboardBackups
        ? { backups: dependencies.offboardBackups }
        : {}),
    });
    return {
      success: true,
      message: result.dryRun
        ? `Dry run: ${result.handles.length} pilot user(s); apply with --apply --confirm ${result.confirmation}`
        : `Offboarded ${result.handles.length} pilot user(s)`,
    };
  },
});

const offboardPruneBackups: OpsCommand = defineCommand({
  name: "offboard:prune-backups",
  usage: "[--dry-run]",
  description:
    "Delete offboarded brains' final backups once their deletion day has come",
  flags: {
    "dry-run": {
      type: "boolean",
      description: "Only name the expired backups",
    },
  },
  run: async ({ flags }, dependencies): Promise<CommandResult> => {
    const dryRun = getBooleanFlag(flags, "dry-run") ?? false;
    const { createHetznerImageBackups, pruneOffboardBackups } =
      await import("./offboard-backup");
    const env = dependencies.env ?? process.env;
    const backups =
      dependencies.offboardBackups ??
      createHetznerImageBackups({
        token: hetznerToken(env),
        fetchImpl: dependencies.fetchImpl,
      });
    const expired = await pruneOffboardBackups({
      backups,
      dryRun,
      ...(dependencies.logger ? { logger: dependencies.logger } : {}),
    });
    return {
      success: true,
      message: dryRun
        ? `Dry run: ${expired.length} expired offboard backup(s) to delete`
        : `Deleted ${expired.length} expired offboard backup(s)`,
    };
  },
});

const onboard: OpsCommand = defineCommand({
  name: "onboard",
  usage: "<repo> <handle>",
  description: "Generate a user's brain.yaml and .env",
  run: async ({ args }, dependencies): Promise<CommandResult> => {
    const repo = args[0];
    const handle = args[1];
    if (!repo || !handle) {
      return usageFailure(onboard);
    }

    await onboardUser(repo, handle, dependencies.runner, {
      ...(dependencies.env ? { env: dependencies.env } : {}),
    });
    return {
      success: true,
      message: `Onboarded ${handle}`,
    };
  },
});

const ageKeyBootstrap: OpsCommand = defineCommand({
  name: "age-key:bootstrap",
  usage: "<repo>",
  description: "Generate the pilot age key and optional GitHub secret",
  flags: { "push-to": pushToFlag },
  run: async ({ args, flags }, dependencies): Promise<CommandResult> => {
    const repo = args[0];
    if (!repo) {
      return usageFailure(ageKeyBootstrap);
    }

    const pushTo = getStringFlag(flags, "push-to");
    return runPilotAgeKeyBootstrap(repo, {
      ...(dependencies.logger ? { logger: dependencies.logger } : {}),
      ...(pushTo ? { pushTo } : {}),
      ...(dependencies.bootstrapRunCommand
        ? { runCommand: dependencies.bootstrapRunCommand }
        : {}),
    });
  },
});

const sshKeyBootstrap: OpsCommand = defineCommand({
  name: "ssh-key:bootstrap",
  usage: "<repo>",
  description: "Bootstrap a deploy SSH key and optional GitHub secret",
  flags: { "push-to": pushToFlag },
  run: async ({ args, flags }, dependencies): Promise<CommandResult> => {
    const repo = args[0];
    if (!repo) {
      return usageFailure(sshKeyBootstrap);
    }

    const pushTo = getStringFlag(flags, "push-to");
    return runPilotSshKeyBootstrap(repo, {
      ...(dependencies.env ? { env: dependencies.env } : {}),
      ...(dependencies.fetchImpl ? { fetchImpl: dependencies.fetchImpl } : {}),
      ...(dependencies.logger ? { logger: dependencies.logger } : {}),
      ...(pushTo ? { pushTo } : {}),
      ...(dependencies.bootstrapRunCommand
        ? { runCommand: dependencies.bootstrapRunCommand }
        : {}),
      ...(dependencies.sshKeygen ? { sshKeygen: dependencies.sshKeygen } : {}),
    });
  },
});

const certBootstrap: OpsCommand = defineCommand({
  name: "cert:bootstrap",
  usage: "<repo>",
  description: "Issue Cloudflare Origin CA certificates for pilot users",
  flags: {
    handle: {
      type: "string",
      placeholder: "<handle>",
      description:
        "Write local files for one user only; cannot be combined with --push-to",
    },
    "push-to": pushToFlag,
  },
  run: async ({ args, flags }, dependencies): Promise<CommandResult> => {
    const repo = args[0];
    if (!repo) {
      return usageFailure(certBootstrap);
    }

    const handle = getStringFlag(flags, "handle");
    if ("handle" in flags && !handle) return usageFailure(certBootstrap);
    const pushTo = getStringFlag(flags, "push-to");
    return runPilotCertBootstrap(repo, {
      ...(dependencies.env ? { env: dependencies.env } : {}),
      ...(dependencies.fetchImpl ? { fetchImpl: dependencies.fetchImpl } : {}),
      ...(dependencies.logger ? { logger: dependencies.logger } : {}),
      ...(handle ? { handle } : {}),
      ...(pushTo ? { pushTo } : {}),
      ...(dependencies.bootstrapRunCommand
        ? { runCommand: dependencies.bootstrapRunCommand }
        : {}),
    });
  },
});

const secretsPush: OpsCommand = defineCommand({
  name: "secrets:push",
  usage: "<repo>",
  description: "Push env-backed local secrets to GitHub Secrets",
  flags: { "dry-run": dryRunFlag },
  run: async ({ args, flags }, dependencies): Promise<CommandResult> => {
    const repo = args[0];
    if (!repo) {
      return usageFailure(secretsPush);
    }

    const result = await pushPilotSecrets(repo, {
      env: dependencies.env,
      logger: dependencies.logger,
      dryRun: getBooleanFlag(flags, "dry-run"),
    });
    return {
      success: true,
      message: result.dryRun
        ? `Dry run: would push ${result.pushedKeys.length} secrets`
        : `Pushed ${result.pushedKeys.length} secrets`,
    };
  },
});

const secretsEncrypt: OpsCommand = defineCommand({
  name: "secrets:encrypt",
  usage: "<repo> <handle>",
  description: "Encrypt pilot secrets for a user with age",
  flags: { "dry-run": dryRunFlag },
  run: async ({ args, flags }, dependencies): Promise<CommandResult> => {
    const repo = args[0];
    const handle = args[1];
    if (!repo || !handle) {
      return usageFailure(secretsEncrypt);
    }

    const result = await encryptPilotSecrets(repo, handle, {
      env: dependencies.env,
      logger: dependencies.logger,
      dryRun: getBooleanFlag(flags, "dry-run"),
    });
    return {
      success: true,
      message: result.dryRun
        ? `Dry run: would encrypt ${result.encryptedKeys.length} secrets for ${handle}`
        : `Encrypted ${result.encryptedKeys.length} secrets for ${handle}`,
    };
  },
});

const secretsEnsureKeys: OpsCommand = defineCommand({
  name: "secrets:ensure-keys",
  usage: "<repo>",
  description:
    "Give every brain without one its own encryption key, in its encrypted secrets",
  run: async ({ args }, dependencies): Promise<CommandResult> => {
    const repo = args[0];
    if (!repo) {
      return usageFailure(secretsEnsureKeys);
    }

    const { ensureBrainEncryptionKeys } = await import("./secrets-ensure-keys");
    const updated = await ensureBrainEncryptionKeys(repo, {
      env: dependencies.env,
      logger: dependencies.logger,
    });
    return {
      success: true,
      message:
        updated.length > 0
          ? `Gave ${updated.length} brain(s) their encryption key: ${updated.join(", ")}`
          : "Every brain has its encryption key",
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

const directorySyncStress: OpsCommand = defineCommand({
  name: "stress:directory-sync",
  usage:
    "<repo> <handle> --profile <regression|load|stress> --confirm stress:<handle> [--artifacts-dir <path>]",
  description: "Run a smoke-only directory-sync stress profile",
  flags: {
    profile: {
      type: "string",
      placeholder: "<profile>",
      description: "Stress profile (`regression`, `load`, or `stress`)",
    },
    confirm: {
      type: "string",
      placeholder: "stress:<handle>",
      description: "Explicit smoke target confirmation",
    },
    "artifacts-dir": {
      type: "string",
      placeholder: "<path>",
      description: "Directory for JSON, Markdown, samples, and logs",
    },
  },
  run: async ({ args, flags }, dependencies): Promise<CommandResult> => {
    const repo = args[0];
    const handle = args[1];
    const profile = getStringFlag(flags, "profile");
    const confirmation = getStringFlag(flags, "confirm");
    if (
      !repo ||
      !handle ||
      !confirmation ||
      (profile !== "regression" && profile !== "load" && profile !== "stress")
    ) {
      return usageFailure(directorySyncStress);
    }

    const runner =
      dependencies.directorySyncStressRunner ??
      (await import("./directory-sync-stress-system"))
        .runDeployedDirectorySyncStress;
    const artifactsDir = getStringFlag(flags, "artifacts-dir");
    const result = await runner({
      rootDir: repo,
      handle,
      profile,
      confirmation,
      ...(artifactsDir ? { artifactsDir } : {}),
      ...(dependencies.env ? { env: dependencies.env } : {}),
      ...(dependencies.fetchImpl ? { fetchImpl: dependencies.fetchImpl } : {}),
      ...(dependencies.logger ? { logger: dependencies.logger } : {}),
    });
    return {
      success: result.report.success,
      message: `${result.report.success ? "Passed" : "Failed"} ${profile} directory-sync stress for ${handle}; artifacts: ${result.artifactsDir}`,
    };
  },
});

const directorySyncStressAccess: OpsCommand = defineCommand({
  name: "stress:directory-sync:verify-access",
  usage: "<repo> <handle> --confirm stress:<handle> [--artifacts-dir <path>]",
  description: "Verify smoke stress credentials without remote writes",
  flags: {
    confirm: {
      type: "string",
      placeholder: "stress:<handle>",
      description: "Explicit smoke target confirmation",
    },
    "artifacts-dir": {
      type: "string",
      placeholder: "<path>",
      description: "Directory for the access-check result",
    },
  },
  run: async ({ args, flags }, dependencies): Promise<CommandResult> => {
    const repo = args[0];
    const handle = args[1];
    const confirmation = getStringFlag(flags, "confirm");
    if (!repo || !handle || !confirmation) {
      return usageFailure(directorySyncStressAccess);
    }

    const runner =
      dependencies.directorySyncStressAccessRunner ??
      (await import("./directory-sync-stress-system"))
        .verifyDirectorySyncStressAccess;
    const artifactsDir = getStringFlag(flags, "artifacts-dir");
    const result = await runner({
      rootDir: repo,
      handle,
      confirmation,
      ...(artifactsDir ? { artifactsDir } : {}),
      ...(dependencies.env ? { env: dependencies.env } : {}),
    });
    return {
      success: result.success,
      message: `Verified directory-sync stress access for ${handle} at ${result.remoteHead}; artifacts: ${result.artifactsDir}`,
    };
  },
});

const directorySyncStressCleanup: OpsCommand = defineCommand({
  name: "stress:directory-sync:cleanup",
  usage: "<repo> <handle> --confirm stress:<handle> [--artifacts-dir <path>]",
  description: "Remove residual smoke directory-sync stress probes",
  flags: {
    confirm: {
      type: "string",
      placeholder: "stress:<handle>",
      description: "Explicit smoke target confirmation",
    },
    "artifacts-dir": {
      type: "string",
      placeholder: "<path>",
      description: "Directory for the cleanup result",
    },
  },
  run: async ({ args, flags }, dependencies): Promise<CommandResult> => {
    const repo = args[0];
    const handle = args[1];
    const confirmation = getStringFlag(flags, "confirm");
    if (!repo || !handle || !confirmation) {
      return usageFailure(directorySyncStressCleanup);
    }

    const runner =
      dependencies.directorySyncStressCleanupRunner ??
      (await import("./directory-sync-stress-system"))
        .cleanupDirectorySyncStress;
    const artifactsDir = getStringFlag(flags, "artifacts-dir");
    const result = await runner({
      rootDir: repo,
      handle,
      confirmation,
      ...(artifactsDir ? { artifactsDir } : {}),
      ...(dependencies.env ? { env: dependencies.env } : {}),
      ...(dependencies.logger ? { logger: dependencies.logger } : {}),
    });
    return {
      success: result.success,
      message: `${result.success ? "Cleaned" : "Failed to clean"} directory-sync stress probes for ${handle}; removed ${result.probesRemoved}, remaining ${result.probesRemaining}`,
    };
  },
});

const healthWatchdogSmokeFlags: FlagDefinitions = {
  confirm: {
    type: "string",
    placeholder: "watchdog-smoke:<handle>",
    description: "Explicit smoke target confirmation",
  },
  "run-id": {
    type: "string",
    placeholder: "<id>",
    description: "Stable workflow run identifier used for cleanup",
  },
  "artifacts-dir": {
    type: "string",
    placeholder: "<path>",
    description: "Directory for remote smoke evidence",
  },
};

const healthWatchdogSmoke: OpsCommand = defineCommand({
  name: "smoke:health-watchdog",
  usage:
    "<repo> <handle> --confirm watchdog-smoke:<handle> --run-id <id> [--artifacts-dir <path>]",
  description: "Run the smoke-fleet host watchdog isolation check",
  flags: healthWatchdogSmokeFlags,
  run: async ({ args, flags }, dependencies): Promise<CommandResult> => {
    const repo = args[0];
    const handle = args[1];
    const confirmation = getStringFlag(flags, "confirm");
    const runId = getStringFlag(flags, "run-id");
    if (!repo || !handle || !confirmation || !runId) {
      return usageFailure(healthWatchdogSmoke);
    }

    const runner =
      dependencies.healthWatchdogSmokeRunner ??
      (await import("./health-watchdog-smoke")).runHealthWatchdogSmoke;
    const artifactsDir = getStringFlag(flags, "artifacts-dir");
    const result = await runner({
      rootDir: repo,
      handle,
      confirmation,
      runId,
      ...(artifactsDir ? { artifactsDir } : {}),
      ...(dependencies.env ? { env: dependencies.env } : {}),
      ...(dependencies.fetchImpl ? { fetchImpl: dependencies.fetchImpl } : {}),
      ...(dependencies.logger ? { logger: dependencies.logger } : {}),
    });
    return {
      success: result.success,
      message: `Passed health watchdog smoke for ${handle}; artifacts: ${result.artifactsDir}`,
    };
  },
});

const healthWatchdogSmokeCleanup: OpsCommand = defineCommand({
  name: "smoke:health-watchdog:cleanup",
  usage:
    "<repo> <handle> --confirm watchdog-smoke:<handle> --run-id <id> [--artifacts-dir <path>]",
  description: "Remove residual smoke-fleet watchdog fixtures",
  flags: healthWatchdogSmokeFlags,
  run: async ({ args, flags }, dependencies): Promise<CommandResult> => {
    const repo = args[0];
    const handle = args[1];
    const confirmation = getStringFlag(flags, "confirm");
    const runId = getStringFlag(flags, "run-id");
    if (!repo || !handle || !confirmation || !runId) {
      return usageFailure(healthWatchdogSmokeCleanup);
    }

    const runner =
      dependencies.healthWatchdogSmokeCleanupRunner ??
      (await import("./health-watchdog-smoke")).cleanupHealthWatchdogSmoke;
    const artifactsDir = getStringFlag(flags, "artifacts-dir");
    const result = await runner({
      rootDir: repo,
      handle,
      confirmation,
      runId,
      ...(artifactsDir ? { artifactsDir } : {}),
      ...(dependencies.env ? { env: dependencies.env } : {}),
      ...(dependencies.fetchImpl ? { fetchImpl: dependencies.fetchImpl } : {}),
      ...(dependencies.logger ? { logger: dependencies.logger } : {}),
    });
    return {
      success: result.success,
      message: `Cleaned health watchdog smoke fixtures for ${handle}; artifacts: ${result.artifactsDir}`,
    };
  },
});

const verifyUser: OpsCommand = defineCommand({
  name: "verify-user",
  usage: "<repo> <handle>",
  description: "Probe a deployed user's endpoints",
  run: async ({ args }, dependencies): Promise<CommandResult> => {
    const repo = args[0];
    const handle = args[1];
    if (!repo || !handle) {
      return usageFailure(verifyUser);
    }

    const result = await verifyPilotUser(repo, handle, {
      ...(dependencies.fetchImpl ? { fetchImpl: dependencies.fetchImpl } : {}),
      ...(dependencies.logger ? { logger: dependencies.logger } : {}),
      ...(dependencies.verificationRetryAttempts !== undefined
        ? { operationalRetryAttempts: dependencies.verificationRetryAttempts }
        : {}),
      ...(dependencies.verificationRetryDelayMs !== undefined
        ? { operationalRetryDelayMs: dependencies.verificationRetryDelayMs }
        : {}),
      ...(dependencies.sleep ? { sleep: dependencies.sleep } : {}),
    });
    const passedSummary =
      result.checks.length > 0 ? result.checks.join(", ") : "none";
    if (result.failedChecks.length > 0) {
      const failedDetail = result.failedChecks
        .map((failure) => `  ${failure.name}: ${failure.message}`)
        .join("\n");
      return {
        success: false,
        message: `Verified ${result.handle} (${result.bundles.join(",")}) at https://${result.domain}: passed ${passedSummary}; failed:\n${failedDetail}`,
      };
    }
    return {
      success: true,
      message: `Verified ${result.handle} (${result.bundles.join(",")}) at https://${result.domain}: ${passedSummary}`,
    };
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

function hetznerToken(env: NodeJS.ProcessEnv): string {
  const token = env["HCLOUD_TOKEN"];
  if (!token)
    throw new Error("Missing required environment variable: HCLOUD_TOKEN");
  return token;
}

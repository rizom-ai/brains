import {
  defineCommand,
  getBooleanFlag,
  getStringFlag,
} from "@brains/deploy-support/cli-kit";
import { onboardUser } from "./onboard-user";
import {
  usageFailure,
  type CommandResult,
  type OpsCommand,
} from "./ops-command";
import { addPilotUser } from "./user-add";
import { verifyPilotUser } from "./verify-user";

const withoutRepository =
  "No content repository: set up its off-server backup before real use.";

export const userAdd: OpsCommand = defineCommand({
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
    const { createdUser } = await addPilotUser(repo, handle, {
      cohort,
      ...(anchorKind ? { hosted: { anchorKind, email } } : {}),
      ...(getBooleanFlag(flags, "discord") ? { discord: true } : {}),
      ...(anchorId ? { anchorId } : {}),
    });
    return {
      success: true,
      message: hosted
        ? `Staged ${handle} in ${cohort} for review (${anchorKind} ownership). No server created or email sent. ${withoutRepository}`
        : createdUser
          ? `Added ${handle} to ${cohort}. ${withoutRepository}`
          : `Added ${handle} to ${cohort}`,
    };
  },
});

export const userProvision: OpsCommand = defineCommand({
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

export const userOffboard: OpsCommand = defineCommand({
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

export const offboardPruneBackups: OpsCommand = defineCommand({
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

export const onboard: OpsCommand = defineCommand({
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

export const verifyUser: OpsCommand = defineCommand({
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

function hetznerToken(env: NodeJS.ProcessEnv): string {
  const token = env["HCLOUD_TOKEN"];
  if (!token)
    throw new Error("Missing required environment variable: HCLOUD_TOKEN");
  return token;
}

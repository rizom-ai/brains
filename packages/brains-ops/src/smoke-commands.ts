import {
  defineCommand,
  getStringFlag,
  type FlagDefinitions,
} from "@brains/deploy-support/cli-kit";
import {
  usageFailure,
  type CommandResult,
  type OpsCommand,
} from "./ops-command";

export const directorySyncStress: OpsCommand = defineCommand({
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

export const directorySyncStressAccess: OpsCommand = defineCommand({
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

export const directorySyncStressCleanup: OpsCommand = defineCommand({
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

export const healthWatchdogSmoke: OpsCommand = defineCommand({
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

export const healthWatchdogSmokeCleanup: OpsCommand = defineCommand({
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

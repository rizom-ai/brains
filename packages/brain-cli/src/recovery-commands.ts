import {
  defineCommand,
  getBooleanFlag,
  getStringFlag,
  type FlagDefinitions,
} from "@brains/deploy-support/cli-kit";
import type { BrainCommand } from "./brain-command";
import type { CommandResult } from "./lib/command-result";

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

export const authResetPasskeys: BrainCommand = defineCommand({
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

export const authNewSetupLink: BrainCommand = defineCommand({
  name: "auth:new-setup-link",
  description:
    "Get a new first setup link when the mailed one never arrived, ending that one",
  run: async (_invocation, dir): Promise<CommandResult> =>
    (await import("./commands/auth-new-setup-link")).newSetupLink(dir),
});

export const authReinitializeAccess: BrainCommand = defineCommand({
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

/** Shared by the offline commands that check database leases. */
const STALE_HEARTBEAT_FLAG = {
  type: "boolean",
  description:
    "Continue past leases a crash left (a fresh lease still refuses)",
} as const;

const recoveryFlags = {
  domain: {
    type: "string",
    placeholder: "<domain>",
    description:
      "Expected instance domain from brain.yaml (omit for a brain without one)",
  },
  store: {
    type: "string",
    placeholder: "<dir>",
    description: "Existing encrypted snapshot store outside the instance",
  },
} satisfies FlagDefinitions;

export const backupCommand: BrainCommand = defineCommand({
  name: "backup",
  description:
    "Capture a standard local instance, stopped or live on btrfs, as one encrypted recovery point",
  flags: {
    ...recoveryFlags,
    stopped: {
      type: "boolean",
      description: "Confirm all writers and automatic restarts are stopped",
    },
    live: {
      type: "boolean",
      description:
        "Back up a running brain from a snapshot; needs the instance in its own btrfs subvolume",
    },
    runtime: {
      type: "string",
      placeholder: "<dir>",
      description:
        "With --live on a deployed brain's volume: the image directory holding package.json and bun.lock",
    },
    "ignore-stale-heartbeat": STALE_HEARTBEAT_FLAG,
  },
  run: async ({ args, flags }, cwd) =>
    (await import("./commands/backup")).runRecovery("backup", cwd, args, flags),
});

export const backupUpload: BrainCommand = defineCommand({
  name: "backup:upload",
  usage: "<snapshot-id>",
  description:
    "Copy one encrypted recovery point to an S3 bucket and read it back",
  flags: { store: recoveryFlags["store"] },
  run: async ({ args, flags }, cwd) =>
    (await import("./commands/backup-remote")).runRemoteBackup(
      "upload",
      cwd,
      args,
      flags,
    ),
});

export const backupDownload: BrainCommand = defineCommand({
  name: "backup:download",
  usage: "<snapshot-id>",
  description: "Fetch one recovery point from the S3 bucket into a local store",
  flags: { store: recoveryFlags["store"] },
  run: async ({ args, flags }, cwd) =>
    (await import("./commands/backup-remote")).runRemoteBackup(
      "download",
      cwd,
      args,
      flags,
    ),
});

export const backupList: BrainCommand = defineCommand({
  name: "backup:list",
  description: "List the finished recovery points in the S3 bucket",
  run: async ({ args, flags }, cwd) =>
    (await import("./commands/backup-remote")).runRemoteBackup(
      "list",
      cwd,
      args,
      flags,
    ),
});

export const restoreCommand: BrainCommand = defineCommand({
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

export const reviewExports: BrainCommand = defineCommand({
  name: "recovery:exports",
  description:
    "Compare pending exports with restored files and local Git without syncing",
  run: async ({ args }, dir) =>
    (await import("./commands/backup")).reviewExports(dir, args),
});

export const approveRecovery: BrainCommand = defineCommand({
  name: "recovery:approve",
  usage: "<snapshot-id> [--domain <domain>] --reconciled",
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

export const assetsMigrate: BrainCommand = defineCommand({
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

export const assetsVerify: BrainCommand = defineCommand({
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

export const assetsReconcile: BrainCommand = defineCommand({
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

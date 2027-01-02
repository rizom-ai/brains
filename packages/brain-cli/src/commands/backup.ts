import {
  lstat,
  mkdtemp,
  readFile,
  readdir,
  realpath,
  rename,
  rm,
  unlink,
  writeFile,
} from "node:fs/promises";
import { basename, dirname, join, resolve, sep } from "node:path";
import { invalidateRestoredAccess } from "@brains/auth-service/restore";
import {
  getBooleanFlag,
  getStringFlag,
  type CliFlags,
} from "@brains/deploy-support/cli-kit";
import { signOutRestoredHomeserver } from "@brains/matrix-server/restore";
import { z } from "@brains/utils/zod";
import pkg from "../../package.json" with { type: "json" };
import {
  readManifest,
  recoveryKeys,
  sealSnapshot,
  unpackSnapshot,
  type RecoveryKeys,
} from "../lib/backup-archive";
import {
  holdPublicationQueue,
  reviewExportQueue,
  settleLiveCopy,
  stageOfflineBrain,
  verifyConfig,
  verifyInventory,
  type StageOptions,
} from "../lib/backup-inventory";
import { adoptDeployedLayout } from "../lib/deployed-layout";
import {
  homeserver,
  rebuildInstruction,
  RecoveryError,
  recoveryHold,
} from "../lib/backup-manifest";
import { snapshotSubvolume, type LiveSnapshotDeps } from "../lib/live-snapshot";
import { holdFile } from "../lib/recovery-hold";
import {
  defaultOfflineDatabaseDeps,
  type OfflineDatabaseDeps,
} from "../lib/offline-database";
import type { CommandResult } from "../lib/command-result";

type RecoveryDeps = OfflineDatabaseDeps & { env: NodeJS.ProcessEnv };
type CommandDeps = RecoveryDeps & LiveSnapshotDeps;

async function temporary(
  parent: string,
  run: (stage: string) => Promise<string>,
): Promise<string> {
  const stage = await mkdtemp(join(parent, ".brain-stage-"));
  try {
    return await run(stage);
  } finally {
    await rm(stage, { recursive: true, force: true });
  }
}

function requireOutside(store: string, root: string): void {
  if (store === root || store.startsWith(root + sep))
    throw new RecoveryError("Choose a backup store outside the instance.");
}

/** A checkout under constant commits froze mid-commit in 4 of 241 snapshots. */
const SNAPSHOT_ATTEMPTS = 3;

/**
 * Back up one instant of a running brain. The snapshot sits beside the
 * instance, on its filesystem but outside every path the brain uses, and goes
 * once the encrypted point is written.
 */
async function captureLive(
  root: string,
  store: string,
  domain: string | undefined,
  keys: RecoveryKeys,
  deps: CommandDeps,
  runtime: string | undefined,
): Promise<string> {
  requireOutside(store, root);
  return temporary(dirname(root), async (stage) => {
    const freeze = async (
      attempt: number,
    ): Promise<{ copy: string; capturedAt: string }> => {
      const copy = join(stage, `instance-${attempt}`);
      // Taken before the snapshot, so it never claims a later write.
      const capturedAt = new Date().toISOString();
      await deps.snapshotTree(root, copy);
      if (runtime !== undefined) await adoptDeployedLayout(copy, runtime);
      // History still broken in the last attempt fails verification below.
      if ((await settleLiveCopy(copy)) || attempt === SNAPSHOT_ATTEMPTS)
        return { copy, capturedAt };
      await rm(copy, { recursive: true, force: true });
      return freeze(attempt + 1);
    };
    const { copy, capturedAt } = await freeze(1);
    return capture(
      copy,
      store,
      domain,
      keys,
      {
        ...deps,
        // The container's data paths name its mounts, not this copy.
        env:
          runtime === undefined
            ? deps.env
            : {
                ...deps.env,
                XDG_DATA_HOME: undefined,
                MATRIX_DATA_DIR: undefined,
              },
        // Nobody else can hold a copy only this process knows.
        findHolders: async () => [],
      },
      { frozen: true },
      { capturedAt, outcome: "The brain kept running." },
    );
  });
}

async function capture(
  root: string,
  store: string,
  domain: string | undefined,
  keys: RecoveryKeys,
  deps: RecoveryDeps,
  options: StageOptions,
  live?: { capturedAt: string; outcome: string },
): Promise<string> {
  requireOutside(store, root);
  const id = crypto.randomUUID();
  // Plaintext never enters the backup store. Only a fully written point is
  // published, by renaming within the store's own filesystem.
  return temporary(root, async (stage) => {
    const capturedAt = live?.capturedAt ?? new Date().toISOString();
    const { files, directories, links, uploadsLeftOut } =
      await stageOfflineBrain(root, stage, domain, deps, options);
    const migrations = await verifyInventory(
      stage,
      domain,
      deps.env["BRAIN_ENCRYPTION_KEY"],
      files,
      directories,
    );
    return temporary(store, async (point) => {
      await sealSnapshot(
        stage,
        point,
        keys,
        {
          version: 1,
          snapshotId: id,
          domain,
          capturedAt,
          brainVersion: pkg.version,
          backupKeyHash: keys.backupKeyHash,
          brainKeyHash: keys.brainKeyHash,
          migrations,
          directories,
          // Older releases read a point that has none.
          ...(links.length > 0 ? { links } : {}),
          rebuild: rebuildInstruction,
        },
        files,
      );
      await readManifest(point, id, keys);
      await rename(point, join(store, id));
      const uploads =
        uploadsLeftOut > 0
          ? ` Uploads were not captured: ${uploadsLeftOut} file(s) in data/upload/ left out.`
          : "";
      return `Encrypted local snapshot ${id}${domain ? ` for ${domain}` : ""}.${uploads} No off-server copy was made. ${live?.outcome ?? "The brain was not restarted."}`;
    });
  });
}

async function restore(
  store: string,
  id: string,
  destination: string,
  domain: string | undefined,
  keys: RecoveryKeys,
  deps: RecoveryDeps,
): Promise<string> {
  const point = join(store, z.uuid().parse(id));
  if (!(await lstat(point)).isDirectory())
    throw new RecoveryError("Expected a local snapshot directory.");
  const manifest = await readManifest(point, id, keys);
  if (manifest.domain !== domain)
    throw new RecoveryError(
      manifest.domain === undefined
        ? "This snapshot is of a brain without a domain: omit --domain."
        : "Pass the domain this snapshot was captured for with --domain.",
    );
  if (manifest.brainVersion !== pkg.version)
    throw new RecoveryError(
      `Snapshot was captured with @rizom/brain ${manifest.brainVersion}: restore with that exact CLI version.`,
    );
  const parent = await realpath(dirname(destination));
  const target = join(parent, basename(destination));
  if (target === store || target.startsWith(store + sep))
    throw new RecoveryError("Restore outside the backup store.");
  if ((await readdir(parent)).includes(basename(target)))
    throw new RecoveryError("Restore needs a new directory.");
  return temporary(parent, async (stage) => {
    await unpackSnapshot(point, stage, keys, manifest);
    const versions = await verifyInventory(
      stage,
      domain,
      deps.env["BRAIN_ENCRYPTION_KEY"],
      manifest.files.map(({ path }) => path),
      manifest.directories,
    );
    if (
      Object.entries(versions).some(
        ([path, version]) => version !== manifest.migrations[path],
      )
    )
      throw new RecoveryError("Snapshot schema mismatch.");
    // Only the verified private copy may be changed. Never expose a directory
    // in which sessions from the snapshot can still authenticate.
    await invalidateRestoredAccess(join(stage, "data/auth"));
    if (manifest.files.some(({ path }) => path === homeserver.config))
      await signOutRestoredHomeserver(join(stage, homeserver.directory));
    await holdPublicationQueue(stage);
    const hold = recoveryHold.parse({
      snapshotId: id,
      domain,
      brainVersion: pkg.version,
    });
    await writeFile(join(stage, "data", holdFile), JSON.stringify(hold), {
      flag: "wx",
      mode: 0o600,
    });
    // Stays after approval: placing the brain on a server records it.
    await writeFile(join(stage, "recovery-point.json"), JSON.stringify(hold), {
      flag: "wx",
      mode: 0o600,
    });
    await rename(stage, target);
    return `Restored ${id} (${manifest.capturedAt}) offline on recovery hold. See brain recovery approve --help. After review, sign in again, reconnect OAuth clients and create new Drive passwords. Keep workers, traffic and Git disabled until access and pending actions are reconciled. ${manifest.rebuild}.`;
  });
}

async function readHold(cwd: string): Promise<z.output<typeof recoveryHold>> {
  const data = join(cwd, "data");
  const path = join(data, holdFile);
  if (!(await lstat(data)).isDirectory() || !(await lstat(path)).isFile())
    throw new RecoveryError("Expected a local recovery hold.");
  const held = recoveryHold.parse(JSON.parse(await readFile(path, "utf8")));
  if (held.brainVersion !== pkg.version)
    throw new RecoveryError("Use the CLI version that restored this snapshot.");
  return held;
}

export async function reviewExports(
  cwd: string,
  args: string[],
): Promise<CommandResult> {
  if (args.length)
    return { success: false, message: "Usage: brain recovery exports" };
  try {
    const held = await readHold(cwd);
    await verifyConfig(cwd, held.domain);
    const review = await reviewExportQueue(cwd, held.snapshotId);
    return {
      success: true,
      message: review.fingerprint
        ? `${review.summary}\nPreserve any conflicting edits before approval. After review add --reviewed-exports ${review.fingerprint}`
        : review.summary,
    };
  } catch (error) {
    // Git errors, private content and untrusted configuration must stay local.
    return {
      success: false,
      message:
        error instanceof RecoveryError
          ? error.message
          : "Cannot review restored exports. Check the hold, databases, content directory and Git index.",
    };
  }
}

export async function approveRestore(
  cwd: string,
  args: string[],
  flags: CliFlags,
): Promise<CommandResult> {
  const domain = getStringFlag(flags, "domain");
  if (args.length !== 1 || !getBooleanFlag(flags, "reconciled"))
    return {
      success: false,
      message:
        "Usage: brain recovery approve <snapshot-id> [--domain <domain>] --reconciled",
    };
  try {
    const held = await readHold(cwd);
    if (held.snapshotId !== args[0] || held.domain !== domain)
      throw new RecoveryError(
        "Recovery hold does not match this snapshot, domain or CLI version.",
      );
    await verifyConfig(cwd, domain);
    const review = await reviewExportQueue(cwd, held.snapshotId);
    if (review.fingerprint !== getStringFlag(flags, "reviewed-exports"))
      throw new RecoveryError(
        "Pending exports need a current review. Run brain recovery exports and preserve conflicting edits before approval.",
      );
    await unlink(join(cwd, "data", holdFile));
    return {
      success: true,
      message: "Recovery hold released. Nothing was started.",
    };
  } catch (error) {
    // Neither configuration nor damaged marker contents belong in diagnostics.
    return {
      success: false,
      message:
        error instanceof RecoveryError
          ? error.message
          : "Cannot release recovery hold. Check the restored directory and configuration.",
    };
  }
}

export async function runRecovery(
  command: "backup" | "restore",
  cwd: string,
  args: string[],
  flags: CliFlags,
  deps: CommandDeps = {
    ...defaultOfflineDatabaseDeps,
    snapshotTree: snapshotSubvolume,
    env: process.env,
  },
): Promise<CommandResult> {
  const domain = getStringFlag(flags, "domain");
  const directory = getStringFlag(flags, "store");
  const to = getStringFlag(flags, "to");
  const id = args[0];
  const live = getBooleanFlag(flags, "live");
  const runtime = getStringFlag(flags, "runtime");
  if (command === "backup" && runtime !== undefined && !live)
    return {
      success: false,
      message:
        "--runtime names the image of a deployed brain and needs --live.",
    };
  if (
    command === "backup" &&
    (live === getBooleanFlag(flags, "stopped") || args.length || !directory)
  )
    return {
      success: false,
      message:
        "Pass --stopped after stopping all writers and automatic restarts, or --live for a running brain on btrfs. Usage: brain backup --stopped|--live [--domain <domain>] --store <directory> [--ignore-stale-heartbeat]",
    };
  if (
    !directory ||
    (command === "restore" && (!to || !id || args.length !== 1))
  )
    return {
      success: false,
      message:
        "Usage: brain restore <snapshot-id> [--domain <domain>] --store <directory> --to <new-directory>",
    };
  try {
    const keys = recoveryKeys(deps.env);
    const store = await realpath(resolve(cwd, directory));
    if (command === "restore" && id && to)
      return {
        success: true,
        message: await restore(store, id, resolve(cwd, to), domain, keys, deps),
      };
    const root = await realpath(cwd);
    const message = live
      ? await captureLive(
          root,
          store,
          domain,
          keys,
          deps,
          runtime === undefined ? undefined : resolve(cwd, runtime),
        )
      : await capture(root, store, domain, keys, deps, {
          ignoreStaleHeartbeat: getBooleanFlag(flags, "ignore-stale-heartbeat"),
        });
    return { success: true, message };
  } catch (error) {
    // Parser and crypto errors may contain configuration or sealed data.
    const reason =
      error instanceof RecoveryError
        ? error.message
        : "Check the inventory, keys, snapshot integrity and available space.";
    return {
      success: false,
      message: `${live ? "Live" : "Offline"} ${command} failed. ${reason}`,
    };
  }
}

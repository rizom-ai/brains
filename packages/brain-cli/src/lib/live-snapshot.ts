import { lstat, readFile, readdir } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import { runProcess } from "@brains/utils/run-process";
import {
  RecoveryError,
  optionalFiles,
  requiredFiles,
  trees,
} from "./backup-manifest";
import { deployedTrees } from "./deployed-layout";

/** How a live backup freezes one instant of a running instance. */
export interface LiveSnapshotDeps {
  /** Make `destination` a private, writable copy of `source` as of now. */
  snapshotTree(source: string, destination: string): Promise<void>;
}

const needsSubvolume =
  "A live backup needs the instance directory to be a btrfs subvolume, a parent directory on the same filesystem and btrfs-progs installed. Otherwise stop the brain and use --stopped.";

/**
 * A btrfs snapshot is atomic: every file is as a power loss at that instant
 * would leave it. Writable from the start, because only the caller knows it
 * exists; plain recursive removal deletes it again.
 */
export async function snapshotSubvolume(
  source: string,
  destination: string,
): Promise<void> {
  const mounts = mountsBelow(
    await readFile("/proc/self/mountinfo", "utf8").catch(() => ""),
    source,
  );
  if (mounts.length > 0) throw separate(mounts);
  const result = await runProcess([
    "btrfs",
    "subvolume",
    "snapshot",
    source,
    destination,
  ]).catch(() => undefined);
  if (result?.exitCode !== 0) throw new RecoveryError(needsSubvolume);
  const nested = await emptySubvolumes(destination);
  if (nested.length > 0) throw separate(nested);
}

// A bind mount can cover one file. The snapshot would contain the file
// underneath the mount, which need not match the running instance.
const backedUp: readonly string[] = [
  ...[...requiredFiles, ...optionalFiles].filter((path) => !path.includes("/")),
  "data",
  ...trees.map((tree) => tree.split("/")[0] ?? tree),
  deployedTrees.state,
  deployedTrees.runtime,
  deployedTrees.matrix,
];
const isBackedUp = (path: string): boolean =>
  backedUp.includes(path.split(sep)[0] ?? "");

function separate(paths: string[]): RecoveryError {
  return new RecoveryError(
    `One snapshot must hold the whole instance, but ${paths.join(", ")} is a mount or subvolume of its own.`,
  );
}

/** Backup inputs below `root` that another filesystem or a bind mount covers. */
export function mountsBelow(mountinfo: string, root: string): string[] {
  if (!mountinfo.trim())
    throw new RecoveryError(`Cannot read the mount table. ${needsSubvolume}`);
  return mountinfo
    .split("\n")
    .flatMap((line) => line.split(" ")[4] ?? [])
    .map((path) =>
      path.replace(/\\([0-7]{3})/g, (_, octal: string) =>
        String.fromCharCode(parseInt(octal, 8)),
      ),
    )
    .filter((path) => path.startsWith(root + sep))
    .map((path) => relative(root, path))
    .filter(isBackedUp);
}

/** The inode btrfs gives the empty directory it leaves for a nested subvolume. */
const EMPTY_SUBVOLUME_INODE = 2;

async function emptySubvolumes(root: string): Promise<string[]> {
  const visit = async (path: string): Promise<string[]> => {
    const info = await lstat(join(root, path)).catch(() => undefined);
    if (!info?.isDirectory()) return [];
    if (info.ino === EMPTY_SUBVOLUME_INODE) return [path];
    const children = await readdir(join(root, path), { withFileTypes: true });
    return (
      await Promise.all(
        children
          .filter((child) => child.isDirectory())
          .map((child) => visit(join(path, child.name))),
      )
    ).flat();
  };
  return (await Promise.all(backedUp.map(visit))).flat();
}

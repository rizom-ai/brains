import { constants } from "node:fs";
import { mkdir, open, symlink, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { Sealer } from "@brains/plugins";
import { createSealing } from "@brains/plugins/internal/sealing";
import {
  backupManifest,
  RecoveryError,
  type BackupFile,
  type BackupManifest,
} from "./backup-manifest";

// Bound memory independently of the database size. Names in the store disclose
// neither paths nor the instance domain. A sealed block belongs to one position
// in one point; the authenticated inventory also commits to every file hash.
const blockBytes = 1024 * 1024;
const manifestLimit = 32 * blockBytes;

export interface RecoveryKeys {
  sealer: Sealer;
  backupKeyHash: string;
  brainKeyHash: string;
}

export function recoveryKeys(env: NodeJS.ProcessEnv): RecoveryKeys {
  const backup = env["BRAIN_BACKUP_KEY"];
  const brain = env["BRAIN_ENCRYPTION_KEY"];
  if (
    !backup ||
    !/^[A-Za-z0-9_-]{43}$/.test(backup) ||
    Buffer.from(backup, "base64url").toString("base64url") !== backup
  ) {
    throw new RecoveryError(
      "Set BRAIN_BACKUP_KEY to 32 random bytes encoded as base64url.",
    );
  }
  if (!brain || brain === backup)
    throw new RecoveryError("Set a separate BRAIN_ENCRYPTION_KEY.");
  const sealer = createSealing(backup).forPurpose("offline-backup:v1");
  if (!sealer) throw new Error("Missing backup key");
  return {
    sealer,
    backupKeyHash: Bun.SHA256.hash(backup, "hex"),
    brainKeyHash: Bun.SHA256.hash(brain, "hex"),
  };
}

async function readObject(path: string, limit: number): Promise<string> {
  const handle = await open(
    path,
    constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
  );
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size > limit)
      throw new Error("Invalid snapshot object");
    return await handle.readFile("utf8");
  } finally {
    await handle.close();
  }
}

async function writeObject(
  path: string,
  sealed: string,
  limit: number,
): Promise<void> {
  if (sealed.length > limit)
    throw new RecoveryError(
      "Snapshot inventory too large for offline recovery",
    );
  await writeFile(path, sealed, { flag: "wx", mode: 0o600 });
  if ((await readObject(path, limit)) !== sealed)
    throw new Error("Snapshot read-back failed");
}

export async function sealSnapshot(
  root: string,
  point: string,
  keys: RecoveryKeys,
  metadata: Omit<BackupManifest, "files">,
  paths: string[],
): Promise<void> {
  const files: BackupFile[] = [];
  const buffer = Buffer.alloc(blockBytes);
  let block = 0;
  for (const path of paths) {
    const file = await open(join(root, path), "r");
    try {
      const stat = await file.stat();
      const hash = new Bun.CryptoHasher("sha256");
      for (let offset = 0; offset < stat.size; offset += blockBytes) {
        const length = Math.min(stat.size - offset, blockBytes);
        const { bytesRead } = await file.read(buffer, 0, length, offset);
        if (bytesRead !== length) throw new Error("Short snapshot read");
        const bytes = buffer.subarray(0, bytesRead);
        hash.update(bytes);
        const sealed = keys.sealer.seal(
          bytes.toString("base64"),
          `${metadata.snapshotId}:${block}`,
        );
        await writeObject(join(point, String(block++)), sealed, 2 * blockBytes);
      }
      files.push({
        path,
        bytes: stat.size,
        sha256: hash.digest("hex"),
        executable: (stat.mode & 0o100) !== 0,
      });
    } finally {
      await file.close();
    }
  }
  const manifest = backupManifest.parse({ ...metadata, files });
  await writeObject(
    join(point, "manifest"),
    keys.sealer.seal(JSON.stringify(manifest), manifest.snapshotId),
    manifestLimit,
  );
}

/** How many sealed blocks a point has beside its manifest. */
export function blockCount(manifest: BackupManifest): number {
  return manifest.files.reduce(
    (count, { bytes }) => count + Math.ceil(bytes / blockBytes),
    0,
  );
}

/** One block as stored, once it proves to belong at this place. */
export async function readSealedBlock(
  point: string,
  id: string,
  block: number,
  keys: RecoveryKeys,
): Promise<string> {
  const sealed = await readObject(join(point, String(block)), 2 * blockBytes);
  keys.sealer.open(sealed, `${id}:${block}`);
  return sealed;
}

export async function writeSealedBlock(
  point: string,
  id: string,
  block: number,
  sealed: string,
  keys: RecoveryKeys,
): Promise<void> {
  keys.sealer.open(sealed, `${id}:${block}`);
  await writeObject(join(point, String(block)), sealed, 2 * blockBytes);
}

export const readSealedManifest = (point: string): Promise<string> =>
  readObject(join(point, "manifest"), manifestLimit);

export const writeSealedManifest = (
  point: string,
  sealed: string,
): Promise<void> => writeObject(join(point, "manifest"), sealed, manifestLimit);

export async function readManifest(
  point: string,
  id: string,
  keys: RecoveryKeys,
): Promise<BackupManifest> {
  return openManifest(await readSealedManifest(point), id, keys);
}

export function openManifest(
  sealed: string,
  id: string,
  keys: RecoveryKeys,
): BackupManifest {
  const text = keys.sealer.open(sealed, id);
  const manifest = backupManifest.parse(JSON.parse(text));
  if (
    manifest.snapshotId !== id ||
    manifest.backupKeyHash !== keys.backupKeyHash ||
    manifest.brainKeyHash !== keys.brainKeyHash
  )
    throw new RecoveryError("Snapshot identity or encryption key mismatch");
  return manifest;
}

/** Only called with a newly created, private staging directory. Never unpack
 * links or paths provided by the storage backend: those of the content are in
 * the authenticated manifest, and made last. No code runs from the copy. */
export async function unpackSnapshot(
  point: string,
  root: string,
  keys: RecoveryKeys,
  manifest: BackupManifest,
): Promise<void> {
  for (const dir of manifest.directories)
    await mkdir(join(root, dir), { recursive: true, mode: 0o700 });
  let block = 0;
  for (const entry of manifest.files) {
    const path = join(root, entry.path);
    await mkdir(dirname(path), { recursive: true, mode: 0o700 });
    const file = await open(path, "wx", entry.executable ? 0o700 : 0o600);
    try {
      const hash = new Bun.CryptoHasher("sha256");
      for (let offset = 0; offset < entry.bytes; offset += blockBytes) {
        const sealed = await readObject(
          join(point, String(block)),
          2 * blockBytes,
        );
        const bytes = Buffer.from(
          keys.sealer.open(sealed, `${manifest.snapshotId}:${block++}`),
          "base64",
        );
        if (bytes.length !== Math.min(blockBytes, entry.bytes - offset))
          throw new Error("Incomplete snapshot");
        hash.update(bytes);
        await file.writeFile(bytes);
      }
      if (hash.digest("hex") !== entry.sha256)
        throw new Error("Snapshot hash mismatch");
    } finally {
      await file.close();
    }
  }
  for (const { path, target } of manifest.links ?? [])
    await symlink(target, join(root, path));
}

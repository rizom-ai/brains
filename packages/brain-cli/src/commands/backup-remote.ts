import { mkdtemp, readdir, realpath, rename, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { getStringFlag, type CliFlags } from "@brains/deploy-support/cli-kit";
import { z } from "@brains/utils/zod";
import {
  blockCount,
  openManifest,
  readManifest,
  readSealedBlock,
  readSealedManifest,
  recoveryKeys,
  writeSealedBlock,
  writeSealedManifest,
  type RecoveryKeys,
} from "../lib/backup-archive";
import { s3Bucket, type BackupBucket } from "../lib/backup-bucket";
import { RecoveryError } from "../lib/backup-manifest";
import type { CommandResult } from "../lib/command-result";

interface RemoteDeps {
  env: NodeJS.ProcessEnv;
  bucket?: (env: NodeJS.ProcessEnv) => BackupBucket;
}

const manifests = "manifests/";
const manifestKey = (id: string): string => `${manifests}${id}`;
const blockKey = (id: string, block: number): string => `blocks/${id}/${block}`;

/** At most this many blocks, of about 2 MB each, in memory at a time. */
const PARALLEL = 8;

async function forEachBlock(
  count: number,
  run: (block: number) => Promise<void>,
  from = 0,
): Promise<void> {
  if (from >= count) return;
  const size = Math.min(PARALLEL, count - from);
  await Promise.all(Array.from({ length: size }, (_, i) => run(from + i)));
  return forEachBlock(count, run, from + size);
}

/**
 * Store one object and read it back. What an interrupted upload left is
 * compared, not replaced: a locked bucket refuses that, and so should we.
 */
async function store(
  bucket: BackupBucket,
  key: string,
  body: string,
): Promise<void> {
  if ((await bucket.get(key)) === undefined) await bucket.put(key, body);
  if ((await bucket.get(key)) !== body)
    throw new RecoveryError("The stored copy differs from the local one.");
}

async function upload(
  bucket: BackupBucket,
  directory: string,
  id: string,
  keys: RecoveryKeys,
): Promise<string> {
  const point = join(directory, id);
  const manifest = await readManifest(point, id, keys);
  await forEachBlock(blockCount(manifest), async (block) =>
    store(
      bucket,
      blockKey(id, block),
      await readSealedBlock(point, id, block, keys),
    ),
  );
  // A point exists for a reader once its manifest does.
  await store(bucket, manifestKey(id), await readSealedManifest(point));
  return `Uploaded and read back ${id}, captured ${manifest.capturedAt}. The local copy was kept.`;
}

async function download(
  bucket: BackupBucket,
  directory: string,
  id: string,
  keys: RecoveryKeys,
): Promise<string> {
  if ((await readdir(directory)).includes(id))
    throw new RecoveryError("This store already holds that recovery point.");
  const sealed = await bucket.get(manifestKey(id));
  if (sealed === undefined)
    throw new RecoveryError(
      "The bucket has no finished recovery point by that ID.",
    );
  const manifest = openManifest(sealed, id, keys);
  const stage = await mkdtemp(join(directory, ".brain-stage-"));
  try {
    await forEachBlock(blockCount(manifest), async (block) => {
      const body = await bucket.get(blockKey(id, block));
      if (body === undefined)
        throw new RecoveryError("The recovery point is incomplete.");
      await writeSealedBlock(stage, id, block, body, keys);
    });
    await writeSealedManifest(stage, sealed);
    await rename(stage, join(directory, id));
  } finally {
    await rm(stage, { recursive: true, force: true });
  }
  return `Downloaded ${id}, captured ${manifest.capturedAt} with @rizom/brain ${manifest.brainVersion}. Restore it with brain restore and that version.`;
}

async function list(bucket: BackupBucket, keys: RecoveryKeys): Promise<string> {
  const ids = (await bucket.list(manifests)).map((key) =>
    key.slice(manifests.length),
  );
  const points = await Promise.all(
    ids.map(async (id) => {
      try {
        const sealed = await bucket.get(manifestKey(id));
        if (sealed === undefined) return undefined;
        const { capturedAt, domain } = openManifest(sealed, id, keys);
        return { capturedAt, line: `${capturedAt}  ${id}  ${domain ?? ""}` };
      } catch {
        // Another brain's point, another key or a damaged object: the reader
        // learns that it is there and cannot be used, not what broke.
        return {
          capturedAt: "",
          line: `${id}  cannot be read with these keys`,
        };
      }
    }),
  );
  const found = points
    .filter((point) => point !== undefined)
    .sort((a, b) => b.capturedAt.localeCompare(a.capturedAt));
  return found.length
    ? found.map(({ line }) => line.trimEnd()).join("\n")
    : "No recovery points in this bucket.";
}

/** The kind of failure, such as `TLSHandshakeFailed` or `AccessDenied`. */
function failureCode(error: unknown): string {
  const code = error instanceof Error && "code" in error ? error.code : "";
  return typeof code === "string" && /^\w{1,64}$/.test(code)
    ? ` (${code})`
    : "";
}

export async function runRemoteBackup(
  command: "upload" | "download" | "list",
  cwd: string,
  args: string[],
  flags: CliFlags,
  deps: RemoteDeps = { env: process.env },
): Promise<CommandResult> {
  const directory = getStringFlag(flags, "store");
  const id = z.uuid().safeParse(args[0]).data;
  if (
    command === "list"
      ? args.length > 0
      : !directory || !id || args.length !== 1
  )
    return {
      success: false,
      message:
        command === "list"
          ? "Usage: brain backup list"
          : `Usage: brain backup ${command} <snapshot-id> --store <directory>`,
    };
  try {
    const keys = recoveryKeys(deps.env);
    const bucket = (deps.bucket ?? s3Bucket)(deps.env);
    if (command === "list" || !directory || !id)
      return { success: true, message: await list(bucket, keys) };
    const local = await realpath(resolve(cwd, directory));
    const run = command === "upload" ? upload : download;
    return { success: true, message: await run(bucket, local, id, keys) };
  } catch (error) {
    // Provider and crypto errors may carry signed URLs or sealed data, so
    // only a plain code is shown.
    return {
      success: false,
      message: `Backup ${command} failed. ${error instanceof RecoveryError ? error.message : `Check the bucket settings, the network, the keys and the recovery point${failureCode(error)}.`}`,
    };
  }
}

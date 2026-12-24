import { afterEach, beforeEach, expect, test } from "bun:test";
import {
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runRemoteBackup } from "../src/commands/backup-remote";
import {
  recoveryKeys,
  readManifest,
  sealSnapshot,
  unpackSnapshot,
} from "../src/lib/backup-archive";
import type { BackupBucket } from "../src/lib/backup-bucket";
import {
  databases,
  rebuildInstruction,
  requiredFiles,
} from "../src/lib/backup-manifest";
import type { CommandResult } from "../src/lib/command-result";

const domain = "remote.example.org";
const env = {
  BRAIN_BACKUP_KEY: Buffer.alloc(32, 2).toString("base64url"),
  BRAIN_ENCRYPTION_KEY: "x".repeat(32),
};
const keys = recoveryKeys(env);
let root: string;
let store: string;
let elsewhere: string;
let objects: Map<string, string>;
let puts: string[];

/** What a bucket with a lock does: an object, once written, stays. */
const bucket = (): BackupBucket => ({
  get: async (key) => objects.get(key),
  put: async (key, body): Promise<void> => {
    if (objects.has(key)) throw new Error("AccessDenied: object is locked");
    puts.push(key);
    objects.set(key, body);
  },
  list: async (prefix) =>
    [...objects.keys()].filter((key) => key.startsWith(prefix)),
});
const run = (
  command: "upload" | "download" | "list",
  args: string[] = [],
  overrides: {
    env?: NodeJS.ProcessEnv;
    bucket?: BackupBucket;
    dir?: string;
  } = {},
): Promise<CommandResult> =>
  runRemoteBackup(
    command,
    root,
    args,
    command === "list" ? {} : { store: overrides.dir ?? store },
    { env: overrides.env ?? env, bucket: () => overrides.bucket ?? bucket() },
  );

/** One sealed point holding a file of a little over two blocks. */
async function point(capturedAt = "2026-01-02T03:04:05.000Z"): Promise<string> {
  const id = crypto.randomUUID();
  const source = join(root, `source-${id}`);
  await mkdir(join(source, "brain-data"), { recursive: true });
  await writeFile(
    join(source, "brain-data/large.bin"),
    Buffer.alloc(2 * 1024 * 1024 + 7, 5),
  );
  await writeFile(join(source, "brain-data/empty.md"), "");
  await mkdir(join(source, "data/auth"), { recursive: true });
  for (const path of requiredFiles) await writeFile(join(source, path), path);
  await mkdir(join(store, id));
  await sealSnapshot(
    source,
    join(store, id),
    keys,
    {
      version: 1,
      snapshotId: id,
      domain,
      capturedAt,
      brainVersion: "1.2.3",
      backupKeyHash: keys.backupKeyHash,
      brainKeyHash: keys.brainKeyHash,
      migrations: Object.fromEntries(
        Object.keys(databases).map((path) => [path, 1]),
      ),
      directories: ["brain-data"],
      rebuild: rebuildInstruction,
    },
    ["brain-data/large.bin", "brain-data/empty.md", ...requiredFiles],
  );
  return id;
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "brain-remote-"));
  store = join(root, "store");
  elsewhere = join(root, "elsewhere");
  await mkdir(store);
  await mkdir(elsewhere);
  objects = new Map();
  puts = [];
});
afterEach(() => rm(root, { recursive: true, force: true }));

test("brings a point back on a machine that never had it", async () => {
  const id = await point();
  const uploaded = await run("upload", [id]);
  expect(uploaded.success, uploaded.message).toBe(true);
  await rm(store, { recursive: true });
  const downloaded = await run("download", [id], { dir: elsewhere });
  expect(downloaded.success, downloaded.message).toBe(true);
  const copy = join(elsewhere, id);
  const target = join(root, "target");
  await mkdir(target);
  await unpackSnapshot(copy, target, keys, await readManifest(copy, id, keys));
  expect((await readFile(join(target, "brain-data/large.bin"))).length).toBe(
    2 * 1024 * 1024 + 7,
  );
});

test("publishes the manifest last, and names nothing about the brain", async () => {
  const id = await point();
  await run("upload", [id]);
  expect(puts.at(-1)).toBe(`manifests/${id}`);
  // Three blocks of the large file, one of each small one, the manifest.
  expect(puts.length).toBe(3 + requiredFiles.length + 1);
  expect(JSON.stringify([...objects])).not.toContain(domain);
});

test("hides an interrupted upload, and finishes it without overwriting", async () => {
  const id = await point();
  const failing = bucket();
  const broken: BackupBucket = {
    ...failing,
    put: async (key, body): Promise<void> => {
      if (key.endsWith("/2")) throw new Error("connection reset");
      return failing.put(key, body);
    },
  };
  expect((await run("upload", [id], { bucket: broken })).success).toBe(false);
  expect((await run("list")).message).not.toContain(id);
  expect((await run("download", [id], { dir: elsewhere })).success).toBe(false);
  expect(await readdir(elsewhere)).toEqual([]);
  const again = await run("upload", [id]);
  expect(again.success, again.message).toBe(true);
  expect(new Set(puts).size).toBe(puts.length);
  expect((await run("list")).message).toContain(id);
});

test("uploading a finished point again changes nothing", async () => {
  const id = await point();
  await run("upload", [id]);
  const written = puts.length;
  expect((await run("upload", [id])).success).toBe(true);
  expect(puts.length).toBe(written);
});

test("does not publish a point the bucket did not store as sent", async () => {
  const id = await point();
  const lossy: BackupBucket = {
    ...bucket(),
    put: async (key, body): Promise<void> => {
      objects.set(key, body.slice(0, -1));
    },
  };
  const result = await run("upload", [id], { bucket: lossy });
  expect(result.success).toBe(false);
  expect(result.message).toContain("differs");
  expect(objects.has(`manifests/${id}`)).toBe(false);
});

test("refuses a damaged local point before sending it", async () => {
  const id = await point();
  const path = join(store, id, "1");
  const sealed = await readFile(path, "utf8");
  await writeFile(path, sealed.slice(0, -4) + "AAAA");
  expect((await run("upload", [id])).success).toBe(false);
  expect(objects.has(`manifests/${id}`)).toBe(false);
});

test("leaves no copy behind when a downloaded block was swapped", async () => {
  const id = await point();
  await run("upload", [id]);
  objects.set(`blocks/${id}/1`, objects.get(`blocks/${id}/0`) ?? "");
  expect((await run("download", [id], { dir: elsewhere })).success).toBe(false);
  expect(await readdir(elsewhere)).toEqual([]);
});

test("lists newest first, and says when a point needs another key", async () => {
  expect((await run("list")).message).toContain("No recovery points");
  const older = await point("2026-01-01T00:00:00.000Z");
  const newer = await point("2026-02-01T00:00:00.000Z");
  await run("upload", [older]);
  await run("upload", [newer]);
  const message = (await run("list")).message ?? "";
  expect(message.indexOf(newer)).toBeGreaterThan(-1);
  expect(message.indexOf(newer)).toBeLessThan(message.indexOf(older));
  const other = await run("list", [], {
    env: {
      ...env,
      BRAIN_BACKUP_KEY: Buffer.alloc(32, 3).toString("base64url"),
    },
  });
  expect(other.message).toContain("cannot be read with these keys");
});

test("refuses an ID that is not one, and a point already here", async () => {
  expect((await run("download", ["../x"])).success).toBe(false);
  const id = await point();
  await run("upload", [id]);
  expect((await run("download", [id])).message).toContain("already");
});

test("names the missing settings, never their values", async () => {
  const id = await point();
  const result = await runRemoteBackup(
    "upload",
    root,
    [id],
    { store },
    {
      env: { ...env, BRAIN_BACKUP_S3_SECRET_ACCESS_KEY: "do-not-print" },
    },
  );
  expect(result.success).toBe(false);
  expect(result.message).toContain("BRAIN_BACKUP_S3_ENDPOINT");
  expect(result.message).not.toContain("do-not-print");
});

test("says which kind of failure stopped it, never the provider's text", async () => {
  const failing = (code: unknown): Promise<CommandResult> =>
    run("list", [], {
      bucket: {
        ...bucket(),
        list: async () => {
          throw Object.assign(
            new Error("https://signed.example/do-not-print"),
            {
              code,
            },
          );
        },
      },
    });
  const handshake = await failing("TLSHandshakeFailed");
  expect(handshake.success).toBe(false);
  expect(handshake.message).toContain("(TLSHandshakeFailed)");
  expect(handshake.message).not.toContain("do-not-print");
  const odd = await failing("https://signed.example/do-not-print");
  expect(odd.message).not.toContain("do-not-print");
  expect(odd.message).toContain("Check the bucket settings");
});

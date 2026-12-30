/**
 * The capture program the predeploy backup runs inside the current runtime:
 * `create-predeploy-backup.ts` pipes this file's source to `bun run -
 * --capture` in the container, where no sibling script exists. It must stay
 * self-contained: import nothing but Bun and Node built-ins.
 */
import { Database } from "bun:sqlite";
import { Buffer } from "node:buffer";
import { lstatSync } from "node:fs";

const getPrototypeOf: (value: object) => object | null = Object.getPrototypeOf;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }

  const prototype = getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

/**
 * The slice of `@libsql/client` this script uses.
 *
 * Declared here because the import is dynamic — the package is optional, and
 * only the libsql quick-check driver needs it.
 */
interface LibsqlModule {
  createClient(options: { url: string }): {
    execute(sql: string): Promise<{
      rows: Array<Record<string | number, unknown>>;
    }>;
    close(): void;
  };
}

type DatabaseCaptureMethod = "vacuum" | "serialize";
type QuickCheckDriver = "bun" | "libsql";

export interface PredeployDatabaseSource {
  source: string;
  name: string;
  method: DatabaseCaptureMethod;
  quickCheck: QuickCheckDriver;
  logicalVector: boolean;
  /** Verify the image assets the snapshot's entities reference. */
  assets?: boolean | undefined;
}

/** A referenced asset whose stored bytes do not verify. */
interface AssetFailure {
  digest: string;
  /** The entities referencing it, as `type/id`. */
  entities: string[];
  reason: string;
}

/** The asset inventory a snapshot holds, and what of it verified. */
interface AssetSnapshotReport {
  /** Entity rows referencing an asset. */
  references: number;
  /** Distinct referenced assets, each re-hashed from its chunks. */
  assets: number;
  totalBytes: number;
  /** Staged uploads no asset publishes; harmless, reported only. */
  orphanUploads: number;
  verified: number;
  failed: number;
  failures: AssetFailure[];
  digests: string[];
}

/** Where the capture program writes what the deploy log shows. */
export interface PredeployCaptureOutput {
  stdout(line: string): void;
  stderr(line: string): void;
}

const consoleOutput: PredeployCaptureOutput = {
  stdout: (line) => console.log(line),
  stderr: (line) => console.error(line),
};

export interface PredeployBackupMetadata {
  snapshotId: string;
  targetHandle: string;
  host: string;
  startedAt: string;
  sourceVersion: string;
  targetVersion: string;
  toolVersion: string;
  containerId: string;
  imageId: string;
  imageDigest: string;
}

export interface PredeployCaptureConfig {
  backupDir: string;
  contentRoot: string;
  databases: PredeployDatabaseSource[];
  metadata: PredeployBackupMetadata;
}

interface CommandResult {
  stdout: Uint8Array;
  stderr: Uint8Array;
}

interface DatabaseCaptureRecord extends Omit<
  PredeployDatabaseSource,
  "quickCheck"
> {
  status: "captured";
  required: true;
  startedAt: string;
  completedAt: string;
  bytes: number;
  sha256: string;
  quickCheckDriver: QuickCheckDriver;
  quickCheck: string;
  assetVerification?: Omit<AssetSnapshotReport, "digests" | "failures">;
}

interface GitCaptureRecord {
  head: string;
  tree: string;
  branch: string;
  /** Null, with the two below, for a brain that keeps history without a remote. */
  upstream: string | null;
  observedRemoteHead: string | null;
  aheadBehind: string | null;
  clean: boolean;
  stagedPatchBytes: number;
  unstagedPatchBytes: number;
  untrackedFiles: number;
  ignoredFiles: number;
  bundleVerified: true;
}

async function runCommand(
  command: string,
  args: string[],
  cwd?: string,
  env?: Record<string, string | undefined>,
): Promise<CommandResult> {
  const options = {
    ...(cwd ? { cwd } : {}),
    ...(env ? { env } : {}),
    stdout: "pipe" as const,
    stderr: "pipe" as const,
  };
  const child = Bun.spawn([command, ...args], options);
  const [exitCode, stdout, stderr] = await Promise.all([
    child.exited,
    new Response(child.stdout).bytes(),
    new Response(child.stderr).bytes(),
  ]);
  if (exitCode !== 0) {
    throw new Error(`${command} ${args[0] ?? ""} failed with exit ${exitCode}`);
  }
  return { stdout, stderr };
}

function text(bytes: Uint8Array): string {
  return new TextDecoder().decode(bytes).trim();
}

async function sha256(path: string): Promise<string> {
  const hasher = new Bun.CryptoHasher("sha256");
  for await (const chunk of Bun.file(path).stream()) {
    hasher.update(chunk);
  }
  return hasher.digest("hex");
}

function nullDelimitedCount(bytes: Uint8Array): number {
  let count = 0;
  for (const byte of bytes) {
    if (byte === 0) count += 1;
  }
  return count;
}

function bytesEqual(left: Uint8Array, right: Uint8Array): boolean {
  if (left.length !== right.length) return false;
  for (let index = 0; index < left.length; index += 1) {
    if (left[index] !== right[index]) return false;
  }
  return true;
}

function gitRemoteEnvironment():
  Record<string, string | undefined> | undefined {
  const token = process.env["GIT_SYNC_TOKEN"];
  if (!token) return undefined;
  const currentCount = Number(process.env["GIT_CONFIG_COUNT"] ?? 0);
  const index =
    Number.isSafeInteger(currentCount) && currentCount >= 0 ? currentCount : 0;
  return {
    ...process.env,
    GIT_CONFIG_COUNT: String(index + 1),
    [`GIT_CONFIG_KEY_${index}`]: "http.extraHeader",
    [`GIT_CONFIG_VALUE_${index}`]: `AUTHORIZATION: basic ${Buffer.from(`x-access-token:${token}`).toString("base64")}`,
  };
}

/** How long a snapshot read waits on a runtime that holds the database. */
const SNAPSHOT_BUSY_TIMEOUT_MS = 10_000;

/**
 * Open a database for reading a snapshot. The runtime is live while the
 * backup runs, so a reader can meet a writer's lock or a WAL recovery in
 * progress; it waits for them instead of failing the backup at once.
 */
function openSnapshotReader(path: string): Database {
  const database = new Database(path, { readonly: true });
  database.run(`PRAGMA busy_timeout = ${SNAPSHOT_BUSY_TIMEOUT_MS}`);
  return database;
}

async function quickCheck(
  path: string,
  driver: QuickCheckDriver,
): Promise<string> {
  if (driver === "bun") {
    const database = openSnapshotReader(path);
    try {
      const result: unknown = database.query("PRAGMA quick_check").get();
      const row = isPlainRecord(result) ? result : null;
      return String(row?.["quick_check"] ?? row?.["0"] ?? "");
    } finally {
      database.close(false);
    }
  }

  const moduleName = "@libsql/client";
  // Annotated rather than asserted: a dynamic import of an optional dependency
  // resolves to `any`, so naming the slice this script uses is a checked
  // assignment instead of a claim about the whole module.
  const libsql: LibsqlModule = await import(moduleName);
  const client = libsql.createClient({ url: `file:${path}` });
  try {
    const result = await client.execute("PRAGMA quick_check");
    return String(result.rows[0]?.["quick_check"] ?? result.rows[0]?.[0] ?? "");
  } finally {
    client.close();
  }
}

function vectorDigestDatabase(database: Database): {
  counts: Record<string, number>;
  sha256: string;
} {
  const hasher = new Bun.CryptoHasher("sha256");
  // A vector index keeps its entries in libSQL shadow tables. They exist only
  // while an index does: a retired index drops its own shadow table, and a
  // database that never had one has neither. The embeddings rows always count.
  const existing = new Set(
    database
      .query("SELECT name FROM sqlite_master WHERE type = 'table'")
      .all()
      .filter(isPlainRecord)
      .map((row) => String(row["name"])),
  );
  const tables = (
    [
      ["embeddings", "entity_id, entity_type"],
      ["embeddings_embedding_idx_shadow", "index_key"],
      ["libsql_vector_meta_shadow", "name"],
    ] as const
  ).filter(([table]) => table === "embeddings" || existing.has(table));
  const counts: Record<string, number> = {};
  for (const [table, order] of tables) {
    hasher.update(`table:${table}\n`);
    const selected: unknown[] = database
      .query(`SELECT * FROM ${table} ORDER BY ${order}`)
      .all();
    const rows = selected.filter(isPlainRecord);
    counts[table] = rows.length;
    for (const row of rows) {
      for (const [key, value] of Object.entries(row)) {
        hasher.update(`${key}:`);
        if (value instanceof Uint8Array) hasher.update(value);
        else hasher.update(`${typeof value}:${String(value)}`);
        hasher.update("\0");
      }
      hasher.update("\n");
    }
  }
  return { counts, sha256: hasher.digest("hex") };
}

const ASSET_REF_PREFIX = "asset://sha256/";
/** How the capture names a failed asset on stderr, for the deploy log. */
export const ASSET_FAILURE_PREFIX = "pre-deploy snapshot: asset failed: ";

/**
 * Check every asset the snapshot's entities reference: a published header
 * whose chunks run contiguously, add up to its size and hash to its digest.
 * Any failure blocks the backup. A database from before staged asset
 * storage references none.
 */
/**
 * Re-hash every asset the snapshot's entities reference. Each asset is
 * checked on its own, so one bad asset does not hide the others: the report
 * names every failure and the entities that reference it.
 */
function verifySnapshotAssets(path: string): AssetSnapshotReport {
  const database = new Database(path, { readonly: true });
  try {
    const tables = new Set(
      database
        .query("SELECT name FROM sqlite_master WHERE type = 'table'")
        .all()
        .filter(isPlainRecord)
        .map((row) => String(row["name"])),
    );
    if (!tables.has("asset_chunks")) {
      return {
        references: 0,
        assets: 0,
        totalBytes: 0,
        orphanUploads: 0,
        verified: 0,
        failed: 0,
        failures: [],
        digests: [],
      };
    }
    const referencing = new Map<string, string[]>();
    database
      .query(
        "SELECT content, entityType, id FROM entities WHERE content LIKE ? ORDER BY content, entityType, id",
      )
      .all(`${ASSET_REF_PREFIX}%`)
      .filter(isPlainRecord)
      .forEach((row) => {
        const digest = String(row["content"]).slice(ASSET_REF_PREFIX.length);
        const entity = `${String(row["entityType"])}/${String(row["id"])}`;
        referencing.set(digest, [...(referencing.get(digest) ?? []), entity]);
      });
    const header = database.query(
      "SELECT upload_id, size_bytes, chunk_count FROM assets WHERE digest = ?",
    );
    const chunks = database.query(
      "SELECT ordinal, bytes FROM asset_chunks WHERE upload_id = ? ORDER BY ordinal",
    );
    /** The asset's size when its chunks verify, else why they do not. */
    const verify = (digest: string): { size: number } | { reason: string } => {
      const row = header.get(digest);
      if (!isPlainRecord(row)) return { reason: "has no published asset" };
      const sizeBytes = Number(row["size_bytes"]);
      const chunkCount = Number(row["chunk_count"]);
      const hasher = new Bun.CryptoHasher("sha256");
      const read = { chunks: 0, bytes: 0 };
      for (const chunk of chunks.iterate(String(row["upload_id"]))) {
        if (!isPlainRecord(chunk) || Number(chunk["ordinal"]) !== read.chunks) {
          return { reason: `is missing chunk ${read.chunks}` };
        }
        const bytes = chunk["bytes"];
        if (!(bytes instanceof Uint8Array)) {
          return { reason: `chunk ${read.chunks} is not binary` };
        }
        hasher.update(bytes);
        read.chunks += 1;
        read.bytes += bytes.byteLength;
      }
      if (read.chunks !== chunkCount || read.bytes !== sizeBytes) {
        return {
          reason: `holds ${read.chunks} chunks and ${read.bytes} bytes; expected ${chunkCount} and ${sizeBytes}`,
        };
      }
      if (hasher.digest("hex") !== digest) {
        return { reason: "chunks hash to a different digest" };
      }
      return { size: sizeBytes };
    };
    const results = [...referencing].map(([digest, entities]) => ({
      digest,
      entities,
      outcome: verify(digest),
    }));
    const failures = results.flatMap(({ digest, entities, outcome }) =>
      "reason" in outcome ? [{ digest, entities, reason: outcome.reason }] : [],
    );
    const orphans = database
      .query(
        "SELECT COUNT(*) AS count FROM asset_uploads WHERE upload_id NOT IN (SELECT upload_id FROM assets)",
      )
      .get();
    return {
      references: results.reduce(
        (sum, { entities }) => sum + entities.length,
        0,
      ),
      assets: results.length,
      totalBytes: results.reduce(
        (sum, { outcome }) => sum + ("size" in outcome ? outcome.size : 0),
        0,
      ),
      orphanUploads: isPlainRecord(orphans) ? Number(orphans["count"]) : 0,
      verified: results.length - failures.length,
      failed: failures.length,
      failures,
      digests: results.map(({ digest }) => digest),
    };
  } finally {
    database.close(false);
  }
}

/** The counts and failures the deploy log shows, as the capture prints them. */
function reportAssetVerification(
  report: AssetSnapshotReport,
  output: PredeployCaptureOutput,
): void {
  output.stdout(`ASSETS_REFERENCED=${report.assets}`);
  output.stdout(`ASSETS_VERIFIED=${report.verified}`);
  output.stdout(`ASSETS_FAILED=${report.failed}`);
  report.failures.forEach(({ digest, entities, reason }) =>
    output.stderr(
      `${ASSET_FAILURE_PREFIX}${digest} (${entities.join(", ")}): ${reason}`,
    ),
  );
}

function vectorDigest(path: string): {
  counts: Record<string, number>;
  sha256: string;
} {
  const database = openSnapshotReader(path);
  try {
    return vectorDigestDatabase(database);
  } finally {
    database.close(false);
  }
}

/** Also used by offline recovery, which preserves the complete local tree instead of contacting origin. */
export async function captureDatabases(
  config: Pick<PredeployCaptureConfig, "databases" | "backupDir">,
  output: PredeployCaptureOutput,
): Promise<DatabaseCaptureRecord[]> {
  const captures: DatabaseCaptureRecord[] = [];

  for (const source of config.databases) {
    if (!(await Bun.file(source.source).exists())) {
      throw new Error(`Required database missing: ${source.source}`);
    }
    const destination = `${config.backupDir}/${source.name}`;
    if (await Bun.file(destination).exists()) {
      throw new Error(`Snapshot destination already exists: ${source.name}`);
    }

    const startedAt = new Date().toISOString();
    const database = openSnapshotReader(source.source);
    let originalVectorDigest:
      { counts: Record<string, number>; sha256: string } | undefined;
    try {
      if (source.method === "serialize") {
        if (source.logicalVector) {
          database.run("BEGIN");
          originalVectorDigest = vectorDigestDatabase(database);
        }
        const bytes = database.serialize();
        if (source.logicalVector) database.run("COMMIT");
        await Bun.write(destination, bytes);
      } else {
        const escapedDestination = destination.replaceAll("'", "''");
        database.run(`VACUUM INTO '${escapedDestination}'`);
      }
    } finally {
      database.close(false);
    }

    const check = await quickCheck(destination, source.quickCheck);
    if (check !== "ok") {
      throw new Error(`${source.name}: PRAGMA quick_check=${check}`);
    }
    if (source.logicalVector) {
      if (!originalVectorDigest) {
        throw new Error(`${source.name}: source vector digest missing`);
      }
      const snapshot = vectorDigest(destination);
      if (
        originalVectorDigest.sha256 !== snapshot.sha256 ||
        JSON.stringify(originalVectorDigest.counts) !==
          JSON.stringify(snapshot.counts)
      ) {
        throw new Error(`${source.name}: logical vector verification failed`);
      }
      await Bun.write(
        `${config.backupDir}/${source.name}.logical-verify.json`,
        `${JSON.stringify({ original: originalVectorDigest, snapshot, exact: true }, null, 2)}\n`,
      );
    }

    const assetReport = source.assets
      ? verifySnapshotAssets(destination)
      : undefined;
    if (assetReport) {
      await Bun.write(
        `${config.backupDir}/${source.name}.asset-verify.json`,
        `${JSON.stringify(assetReport, null, 2)}\n`,
      );
      reportAssetVerification(assetReport, output);
      if (assetReport.failed > 0) {
        throw new Error(
          `${source.name}: asset verification failed: ${assetReport.failed} of ${assetReport.assets} referenced assets`,
        );
      }
    }

    const file = Bun.file(destination);
    const { quickCheck: quickCheckDriver, ...sourceMetadata } = source;
    captures.push({
      ...sourceMetadata,
      status: "captured",
      required: true,
      startedAt,
      completedAt: new Date().toISOString(),
      bytes: file.size,
      sha256: await sha256(destination),
      quickCheckDriver,
      quickCheck: check,
      ...(assetReport && {
        assetVerification: {
          references: assetReport.references,
          assets: assetReport.assets,
          totalBytes: assetReport.totalBytes,
          orphanUploads: assetReport.orphanUploads,
          verified: assetReport.verified,
          failed: assetReport.failed,
        },
      }),
    });
  }

  await Bun.write(
    `${config.backupDir}/database-captures.json`,
    `${JSON.stringify(captures, null, 2)}\n`,
  );
  return captures;
}

type RemoteCapture = Pick<
  GitCaptureRecord,
  "upstream" | "observedRemoteHead" | "aheadBehind"
>;

/** Where the checkout stands against the remote its brain syncs with. */
async function captureRemote(contentRoot: string): Promise<RemoteCapture> {
  const git = async (args: string[]): Promise<string> =>
    text((await runCommand("git", args, contentRoot)).stdout);
  const upstream = await git(["rev-parse", "--abbrev-ref", "@{upstream}"]);
  const remoteBranch = upstream.replace(/^[^/]+\//, "");
  if (!remoteBranch) throw new Error("Content checkout has no remote branch");
  const observedRemoteHead = text(
    (
      await runCommand(
        "git",
        ["ls-remote", "origin", `refs/heads/${remoteBranch}`],
        contentRoot,
        gitRemoteEnvironment(),
      )
    ).stdout,
  ).split(/\s+/)[0];
  if (!observedRemoteHead)
    throw new Error("Content remote head is unavailable");
  const aheadBehind = await git([
    "rev-list",
    "--left-right",
    "--count",
    `HEAD...${upstream}`,
  ]);
  return { upstream, observedRemoteHead, aheadBehind };
}

/**
 * Whether the checkout belongs to a repository its owner connected in Studio.
 * The brain keeps that connection's token to itself, so the remote can't be
 * asked here, whatever brain.yaml names.
 */
function connectedInStudio(contentRoot: string): boolean {
  const binding = `${contentRoot}/.git/rizom-owner-git.json`;
  return lstatSync(binding, { throwIfNoEntry: false }) !== undefined;
}

async function captureGitCheckout(
  contentRoot: string,
  backupDir: string,
  asksRemote: boolean,
): Promise<GitCaptureRecord> {
  const git = async (args: string[]): Promise<CommandResult> =>
    runCommand("git", args, contentRoot);
  const head = text((await git(["rev-parse", "HEAD"])).stdout);
  const tree = text((await git(["rev-parse", "HEAD^{tree}"])).stdout);
  const branch = text((await git(["branch", "--show-current"])).stdout);
  // Without a remote in brain.yaml, an origin still in the checkout is one
  // the brain no longer syncs with, and may be gone.
  const remote: RemoteCapture = asksRemote
    ? await captureRemote(contentRoot)
    : { upstream: null, observedRemoteHead: null, aheadBehind: null };
  const status = await git([
    "status",
    "--porcelain=v1",
    "--branch",
    "--untracked-files=all",
  ]);
  const dirtyStatus = await git([
    "status",
    "--porcelain=v1",
    "--untracked-files=all",
  ]);
  const staged = await git(["diff", "--cached", "--binary", "--full-index"]);
  const unstaged = await git(["diff", "--binary", "--full-index"]);
  const untracked = await git([
    "ls-files",
    "--others",
    "--exclude-standard",
    "-z",
  ]);
  const ignored = await git([
    "ls-files",
    "--others",
    "--ignored",
    "--exclude-standard",
    "-z",
  ]);
  const refs = await git(["show-ref"]);

  await Promise.all([
    Bun.write(`${backupDir}/content-status.txt`, status.stdout),
    Bun.write(`${backupDir}/content-staged.patch`, staged.stdout),
    Bun.write(`${backupDir}/content-unstaged.patch`, unstaged.stdout),
    Bun.write(`${backupDir}/content-untracked.zlist`, untracked.stdout),
    Bun.write(`${backupDir}/content-ignored.zlist`, ignored.stdout),
    Bun.write(`${backupDir}/content-head.txt`, `${head}\n`),
    Bun.write(`${backupDir}/content-tree.txt`, `${tree}\n`),
    ...(asksRemote
      ? [
          Bun.write(
            `${backupDir}/content-observed-remote.txt`,
            `${remote.observedRemoteHead}\n`,
          ),
          Bun.write(
            `${backupDir}/content-ahead-behind.txt`,
            `${remote.aheadBehind}\n`,
          ),
        ]
      : []),
  ]);

  await git(["bundle", "create", `${backupDir}/content.bundle`, "--all"]);
  const bundleVerify = await git([
    "bundle",
    "verify",
    `${backupDir}/content.bundle`,
  ]);
  await Bun.write(
    `${backupDir}/content-bundle-verify.txt`,
    `${new TextDecoder().decode(bundleVerify.stdout)}${new TextDecoder().decode(bundleVerify.stderr)}`,
  );
  await Bun.write(`${backupDir}/content-refs.txt`, refs.stdout);

  for (const [listName, archiveName] of [
    ["content-untracked.zlist", "content-untracked.tar"],
    ["content-ignored.zlist", "content-ignored.tar"],
  ] as const) {
    const archivePath = `${backupDir}/${archiveName}`;
    await runCommand("tar", [
      "--null",
      "--no-recursion",
      "-C",
      contentRoot,
      "-cf",
      archivePath,
      `--files-from=${backupDir}/${listName}`,
    ]);
    await runCommand("tar", [
      "--compare",
      `--file=${archivePath}`,
      "-C",
      contentRoot,
    ]);
  }

  const [
    postHead,
    postStatus,
    postStaged,
    postUnstaged,
    postUntracked,
    postIgnored,
    postRefs,
  ] = await Promise.all([
    git(["rev-parse", "HEAD"]),
    git(["status", "--porcelain=v1", "--branch", "--untracked-files=all"]),
    git(["diff", "--cached", "--binary", "--full-index"]),
    git(["diff", "--binary", "--full-index"]),
    git(["ls-files", "--others", "--exclude-standard", "-z"]),
    git(["ls-files", "--others", "--ignored", "--exclude-standard", "-z"]),
    git(["show-ref"]),
  ]);
  const stable =
    text(postHead.stdout) === head &&
    bytesEqual(postStatus.stdout, status.stdout) &&
    bytesEqual(postStaged.stdout, staged.stdout) &&
    bytesEqual(postUnstaged.stdout, unstaged.stdout) &&
    bytesEqual(postUntracked.stdout, untracked.stdout) &&
    bytesEqual(postIgnored.stdout, ignored.stdout) &&
    bytesEqual(postRefs.stdout, refs.stdout);
  if (!stable) {
    throw new Error("Content checkout changed during snapshot capture");
  }

  return {
    head,
    tree,
    branch,
    ...remote,
    clean: dirtyStatus.stdout.length === 0,
    stagedPatchBytes: staged.stdout.length,
    unstagedPatchBytes: unstaged.stdout.length,
    untrackedFiles: nullDelimitedCount(untracked.stdout),
    ignoredFiles: nullDelimitedCount(ignored.stdout),
    bundleVerified: true,
  };
}

async function captureContent({
  contentRoot,
  backupDir,
}: PredeployCaptureConfig): Promise<
  { git: GitCaptureRecord } | { git: null; contentArchive: string }
> {
  // Inspect the running brain's configuration copied into this snapshot, not
  // the incoming deploy or the presence of a Git credential.
  const brain: unknown = Bun.YAML.parse(
    await Bun.file(`${backupDir}/brain.yaml`).text(),
  );
  if (!isPlainRecord(brain)) throw new Error("Invalid brain.yaml");
  const plugins = brain["plugins"];
  const sync = isPlainRecord(plugins) ? plugins["directory-sync"] : undefined;
  const remote = isPlainRecord(sync) ? sync["git"] : undefined;
  const hasRemote =
    isPlainRecord(remote) &&
    (remote["repo"] !== undefined || remote["gitUrl"] !== undefined);

  // Never fall back to a plain archive if verification of a checkout fails.
  if (lstatSync(`${contentRoot}/.git`, { throwIfNoEntry: false })) {
    const asksRemote = hasRemote && !connectedInStudio(contentRoot);
    return {
      git: await captureGitCheckout(contentRoot, backupDir, asksRemote),
    };
  }
  if (hasRemote) {
    throw new Error("Content checkout missing for configured Git sync");
  }

  const contentArchive = "content.tar";
  const archive = `${backupDir}/${contentArchive}`;
  await runCommand("tar", ["-C", contentRoot, "-cf", archive, "."]);
  await runCommand("tar", [
    "--compare",
    `--file=${archive}`,
    "-C",
    contentRoot,
  ]);
  return { git: null, contentArchive };
}

export async function capturePredeployBackup(
  config: PredeployCaptureConfig,
  output: PredeployCaptureOutput = consoleOutput,
): Promise<void> {
  const databases = await captureDatabases(config, output);
  const content = await captureContent(config);
  const manifest = {
    schemaVersion: 1,
    outcome: "verified",
    ...config.metadata,
    completedAt: new Date().toISOString(),
    databases,
    ...content,
  };
  await Bun.write(
    `${config.backupDir}/manifest.json`,
    `${JSON.stringify(manifest, null, 2)}\n`,
  );
}

export function captureConfigFromEnvironment(): PredeployCaptureConfig {
  const value = (name: string): string => {
    const result = process.env[name];
    if (!result) throw new Error(`Missing ${name}`);
    return result;
  };
  return {
    backupDir: value("BACKUP_DIR"),
    contentRoot: "/app/brain-data",
    databases: [
      {
        source: "/data/brain.db",
        name: "brain.db",
        method: "vacuum",
        quickCheck: "bun",
        logicalVector: false,
        assets: true,
      },
      {
        source: "/data/brain-jobs.db",
        name: "brain-jobs.db",
        method: "vacuum",
        quickCheck: "bun",
        logicalVector: false,
      },
      {
        source: "/data/conversations.db",
        name: "conversations.db",
        method: "vacuum",
        quickCheck: "bun",
        logicalVector: false,
      },
      {
        source: "/data/embeddings.db",
        name: "embeddings.db",
        method: "serialize",
        quickCheck: "libsql",
        logicalVector: true,
      },
      {
        source: "/data/runtime-state.db",
        name: "runtime-state.db",
        method: "vacuum",
        quickCheck: "bun",
        logicalVector: false,
      },
      {
        source: "/app/data/auth/auth.db",
        name: "auth.db",
        method: "vacuum",
        quickCheck: "bun",
        logicalVector: false,
      },
    ],
    metadata: {
      snapshotId: value("SNAPSHOT_ID"),
      targetHandle: value("TARGET_HANDLE"),
      host: value("HOST_IDENTIFIER"),
      startedAt: value("STARTED_AT"),
      sourceVersion: value("SOURCE_VERSION"),
      targetVersion: value("TARGET_VERSION"),
      toolVersion: value("TOOL_VERSION"),
      containerId: value("CONTAINER_ID"),
      imageId: value("SOURCE_IMAGE_ID"),
      imageDigest: value("SOURCE_IMAGE_DIGEST"),
    },
  };
}

if (import.meta.main && process.argv.includes("--capture")) {
  await capturePredeployBackup(captureConfigFromEnvironment());
}

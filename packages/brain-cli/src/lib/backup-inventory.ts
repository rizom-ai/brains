import { Database } from "bun:sqlite";
import {
  reviewRestoredExports,
  type ExportReview,
} from "@brains/directory-sync/restore-review";
import { isUtf8 } from "node:buffer";
import {
  copyFile,
  lstat,
  mkdir,
  readdir,
  readlink,
  rm,
} from "node:fs/promises";
import { join, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { holdRestoredPublications } from "@brains/content-pipeline/restore";
import { RuntimeStateService } from "@brains/runtime-state";
import { captureDatabases } from "@brains/deploy-support/database-snapshot";
import {
  isDatabaseLeaseFresh,
  readDatabaseLeases,
} from "@brains/entity-service";
import { sharedUploadScope } from "@brains/plugins";
import { createSealing } from "@brains/plugins/internal/sealing";
import { isNotFoundError } from "@brains/utils/predicates";
import { runProcess } from "@brains/utils/run-process";
import { z } from "@brains/utils/zod";
import { parseBrainYaml } from "./brain-yaml";
import pkg from "../../package.json" with { type: "json" };
import {
  databases,
  homeserver,
  isRetiredAuthFile,
  keepsLink,
  optionalFiles,
  RecoveryError,
  requiredFiles,
  trees,
  type BackupLink,
} from "./backup-manifest";
import {
  openOfflineRun,
  resolveOfflineDatabase,
  type OfflineDatabaseDeps,
} from "./offline-database";

const instance = z.object({
  brain: z.literal("brain"),
  database: z.never().optional(),
  domain: z.string().min(1).optional(),
  bundles: z.array(z.string()),
  add: z.array(z.string()).optional(),
  plugins: z
    .object({
      "auth-service": z
        .object({
          replica: z.never().optional(),
          storageDir: z.never().optional(),
        })
        .optional(),
      "directory-sync": z
        .object({
          syncPath: z.never().optional(),
          // Only the standard seed-content/ tree, which the inventory holds.
          seedContentPath: z.string().optional(),
        })
        .optional(),
      "matrix-server": z.never().optional(),
    })
    .optional(),
});

const supported =
  "Offline backup covers standard local storage without replicas or custom paths.";

/** Name the setting at fault, never its value. */
function unsupported(setting: string): RecoveryError {
  return new RecoveryError(
    `brain.yaml ${setting} is not supported. ${supported}`,
  );
}

/**
 * The domain in brain.yaml names the brain; one without a domain is named by
 * its key fingerprints alone, so `domain` must then be absent too. Answers
 * whether a Matrix homeserver runs beside this brain.
 */
export async function verifyConfig(
  root: string,
  domain: string | undefined,
): Promise<{ usesHomeserver: boolean }> {
  const config = instance.safeParse(parseBrainYaml(root));
  if (!config.success) {
    const path = config.error.issues[0]?.path ?? [];
    throw unsupported(path.length > 0 ? path.join(".") : "content");
  }
  const { data } = config;
  const seed = data.plugins?.["directory-sync"]?.seedContentPath;
  if (seed !== undefined && resolve(root, seed) !== join(root, "seed-content"))
    throw unsupported("plugins.directory-sync.seedContentPath");
  if (data.domain !== domain)
    throw new RecoveryError(
      data.domain === undefined
        ? "brain.yaml names no domain: omit --domain."
        : domain === undefined
          ? "Pass the domain from brain.yaml with --domain."
          : "--domain does not match the domain in brain.yaml.",
    );
  const dependencies = z.object({
    dependencies: z.object({ "@rizom/brain": z.literal(pkg.version) }),
  });
  if (
    !dependencies.safeParse(await Bun.file(join(root, "package.json")).json())
      .success
  )
    throw new RecoveryError(
      "Use the exact @rizom/brain version pinned by this instance.",
    );
  return {
    usesHomeserver: [...data.bundles, ...(data.add ?? [])].some((id) =>
      id.includes("matrix"),
    ),
  };
}

/**
 * The homeserver's secrets and its database only work together, and a
 * database only opens with the list of its tables that it names itself.
 */
async function verifyHomeserver(
  root: string,
  files: string[],
  usesHomeserver: boolean,
): Promise<void> {
  const { directory, config, database } = homeserver;
  if (
    !usesHomeserver &&
    !files.some((path) => path.startsWith(`${directory}/`))
  )
    return;
  const current = join(database, "CURRENT");
  const tables = files.includes(current)
    ? (await Bun.file(join(root, current)).text()).trim()
    : "";
  if (
    !files.includes(config) ||
    !/^MANIFEST-\d+$/.test(tables) ||
    !files.includes(join(database, tables))
  )
    throw new RecoveryError(
      "The Matrix homeserver's configuration or database is missing or incomplete.",
    );
}

async function verifyGit(
  root: string,
  files: string[],
  directories: string[],
): Promise<void> {
  const git = "brain-data/.git";
  if (
    files.includes(git) ||
    files.some(
      (path) =>
        path.startsWith(`${git}/`) &&
        (path.endsWith(".lock") ||
          path.endsWith("/alternates") ||
          path.endsWith(".promisor") ||
          path.includes("/worktrees/")),
    )
  ) {
    throw new RecoveryError(
      "Expected a stopped, self-contained local checkout.",
    );
  }
  if (!directories.includes(git)) return;
  await offlineGit(root, ["fsck", "--full", "--no-dangling"]);
}

async function offlineGit(root: string, args: string[]): Promise<string> {
  const result = await runProcess(
    [
      "git",
      "--git-dir=.git",
      "-c",
      "core.fsmonitor=false",
      "-c",
      "core.hooksPath=/dev/null",
      "--no-optional-locks",
      "--no-replace-objects",
      ...args,
    ],
    {
      cwd: join(root, "brain-data"),
      env: {
        PATH: process.env["PATH"],
        GIT_CONFIG_NOSYSTEM: "1",
        GIT_CONFIG_GLOBAL: "/dev/null",
        GIT_NO_LAZY_FETCH: "1",
        GIT_ALLOW_PROTOCOL: "",
      },
    },
  );
  if (result.exitCode !== 0)
    throw new RecoveryError("Local Git history failed verification.");
  return result.stdout;
}

/**
 * Finish what Git was doing when a live snapshot froze the checkout. Only for
 * a private copy no Git process can reach: there every lock is a dead one, and
 * a zero-length object is one whose bytes never reached the disk. Staged
 * content that is lost with it is still in the working tree, so the index is
 * rebuilt from HEAD. False when a commit itself lost an object.
 */
async function repairFrozenCheckout(root: string): Promise<boolean> {
  const git = join(root, "brain-data/.git");
  const info = await lstat(git).catch(() => undefined);
  if (!info?.isDirectory()) return true;
  const files = (await readdir(git, { recursive: true, withFileTypes: true }))
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name));
  const objects = join(git, "objects") + sep;
  await Promise.all(
    files.map(async (path) => {
      const dead =
        path.endsWith(".lock") ||
        (path.startsWith(objects) && (await lstat(path)).size === 0);
      if (dead) await rm(path);
    }),
  );
  const succeeds = (args: string[]): Promise<boolean> =>
    offlineGit(root, args).then(
      () => true,
      () => false,
    );
  const fsck = ["fsck", "--full", "--no-dangling"];
  if (await succeeds(fsck)) return true;
  // Before the first commit an absent index is the empty one.
  if (!(await succeeds(["read-tree", "HEAD"])))
    await rm(join(git, "index"), { force: true });
  return succeeds(fsck);
}

/**
 * Make a private snapshot of a running brain look like a stopped one. Its
 * leases name processes that hold the original, never this copy, so they are
 * retired here; maintenance would have frozen the database half rewritten.
 * False when the snapshot fell between a commit and its object reaching the
 * disk, which a later snapshot does not.
 */
export async function settleLiveCopy(root: string): Promise<boolean> {
  const db = new Database(join(root, "data/brain.db"), { readwrite: true });
  try {
    if (
      db.query("SELECT 1 FROM database_leases WHERE role='maintenance'").get()
    )
      throw new RecoveryError(
        "An offline maintenance command holds data/brain.db. Wait for it to finish, then retry.",
      );
    db.run("DELETE FROM database_leases");
  } finally {
    db.close();
  }
  return repairFrozenCheckout(root);
}

function checkOwnerKeys(db: Database, secret: string | undefined): void {
  const sealing = createSealing(secret);
  const rows = db.query<{ key: string; value: string }, []>(
    "SELECT key, value FROM runtime_state_records WHERE namespace = 'owner.settings'",
  );
  for (const row of rows.iterate()) {
    const value = z
      .object({ revision: z.int().positive(), sealed: z.string() })
      .parse(JSON.parse(row.value));
    const sealer = sealing.forPurpose(`owner-setting:${row.key}`);
    if (!sealer) throw new Error("Missing BRAIN_ENCRYPTION_KEY");
    sealer.open(value.sealed, `${row.key}:${value.revision}`);
  }
}

export async function verifyInventory(
  root: string,
  domain: string | undefined,
  secret: string | undefined,
  files: string[],
  directories: string[],
): Promise<Record<string, number>> {
  const { usesHomeserver } = await verifyConfig(root, domain);
  await verifyHomeserver(root, files, usesHomeserver);
  await verifyGit(root, files, directories);
  const migrations: Record<string, number> = {};
  for (const [path, table] of Object.entries(databases)) {
    const db = new Database(join(root, path), { readonly: true });
    try {
      if (
        db.query<{ quick_check: string }, []>("PRAGMA quick_check").get()
          ?.quick_check !== "ok" ||
        !db
          .query("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?")
          .get(table)
      )
        throw new RecoveryError(`Invalid ${path}`);
      const latest = db
        .query<{ version: number }, []>(
          "SELECT MAX(created_at) AS version FROM __drizzle_migrations",
        )
        .get();
      if (!latest?.version)
        throw new RecoveryError(`Missing migration history for ${path}`);
      migrations[path] = latest.version;
      if (table === "runtime_state_records") checkOwnerKeys(db, secret);
    } finally {
      db.close();
    }
  }
  return migrations;
}

/** Read queue membership without booting the application or rewriting entities. */
export async function holdPublicationQueue(root: string): Promise<void> {
  const state = RuntimeStateService.createFresh({
    url: pathToFileURL(join(root, "data/runtime-state.db")).href,
  });
  try {
    const db = new Database(join(root, "data/brain.db"), { readonly: true });
    try {
      const queued = db.query<{ entityType: string; entityId: string }, []>(
        `SELECT entityType, id AS entityId FROM entities WHERE json_extract(metadata,'$.status')='queued'`,
      );
      await holdRestoredPublications(state, queued.iterate());
    } finally {
      db.close();
    }
  } finally {
    state.close();
  }
}

interface Inventory {
  files: string[];
  directories: string[];
  links: BackupLink[];
  stamps: string[];
}

// The temporary upload store is never archived (backup plan, section 1). The
// exception for inputs of unfinished jobs is not built here.
const uploadStore = join("data", sharedUploadScope.namespace);

/** Regular files the backup leaves out of the snapshot. */
async function countUploads(root: string): Promise<number> {
  const info = await lstat(join(root, uploadStore));
  if (!info.isDirectory())
    throw new RecoveryError(`Expected a directory: ${uploadStore}.`);
  const entries = await readdir(join(root, uploadStore), {
    recursive: true,
    withFileTypes: true,
  });
  return entries.filter((entry) => entry.isFile()).length;
}

/** What stands at a path, and a refusal that names a file nobody can open. */
async function entryAt(
  root: string,
  path: string,
): Promise<Awaited<ReturnType<typeof lstat>>> {
  try {
    return await lstat(join(root, path));
  } catch (error) {
    // Bytes that are no text were read as U+FFFD, which is not their name.
    if (isNotFoundError(error) && path.includes("\uFFFD"))
      throw new RecoveryError(
        `Backup cannot read ${path}: its name is not UTF-8. Rename it.`,
        { cause: error },
      );
    throw error;
  }
}

async function readLink(root: string, path: string): Promise<BackupLink> {
  if (!keepsLink(path))
    throw new RecoveryError(
      `Backup refuses the link ${path}: put what it leads to in its place.`,
    );
  const target = await readlink(join(root, path), "buffer");
  if (!isUtf8(target))
    throw new RecoveryError(
      `Backup refuses the link ${path}: its target is not UTF-8.`,
    );
  return { path, target: target.toString("utf8") };
}

/** Never follow a link out of the instance. Include dotfiles, empty directories,
 * ignored content, Git objects and the index, not just the committed tree. */
async function inventory(
  root: string,
  destination?: string,
): Promise<Inventory> {
  const result: Inventory = {
    files: [],
    directories: [],
    links: [],
    stamps: [],
  };
  async function visit(path: string): Promise<void> {
    const source = join(root, path);
    const info = await entryAt(root, path);
    result.stamps.push(
      JSON.stringify([path, info.ino, info.size, info.ctimeMs]),
    );
    if (info.isDirectory()) {
      result.directories.push(path);
      if (destination) await mkdir(join(destination, path), { mode: 0o700 });
      for (const child of (await readdir(source)).sort())
        await visit(join(path, child));
    } else if (info.isFile()) {
      result.files.push(path);
      if (destination) await copyFile(source, join(destination, path));
    } else if (info.isSymbolicLink()) {
      result.links.push(await readLink(root, path));
    } else
      throw new RecoveryError(
        `Backup refuses ${path}: it is not a file, a directory or a link.`,
      );
  }
  const below = async (directory: string): Promise<string[]> =>
    (await readdir(join(root, directory))).map((name) => join(directory, name));
  const names = [...(await readdir(root)), ...(await below("data"))];
  if (names.includes(homeserver.directory)) {
    names.push(...(await below(homeserver.directory)));
    if (destination)
      await mkdir(join(destination, homeserver.directory), { mode: 0o700 });
  }
  for (const path of [...requiredFiles, ...optionalFiles, ...trees]) {
    if (path in databases) continue;
    if (
      requiredFiles.includes(path) ||
      path === "brain-data" ||
      names.includes(path)
    )
      await visit(path);
  }
  return result;
}

/** Review only the isolated copy, never a configured remote or a live app. */
export async function reviewExportQueue(
  root: string,
  snapshotId: string,
): Promise<ExportReview> {
  const { files, directories, links } = await inventory(root);
  await verifyGit(root, files, directories);
  if (
    [...files, ...directories].some((path) =>
      /^brain-data\/\.git\/(MERGE_HEAD|CHERRY_PICK_HEAD|REVERT_HEAD|rebase-apply|rebase-merge|sequencer)$/.test(
        path,
      ),
    )
  )
    throw new RecoveryError(
      "Finish reviewing the interrupted local Git operation before approval.",
    );
  const data = join(root, "data");
  for (const file of ["brain.db", "runtime-state.db"]) {
    if (!(await lstat(join(data, file))).isFile())
      throw new RecoveryError("Expected local recovery databases.");
  }
  const db = new Database(join(data, "brain.db"), { readonly: true });
  try {
    const hashes = new Map<string, string>();
    if (db.query("SELECT 1 FROM entity_export_intents LIMIT 1").get()) {
      for (const path of files) {
        if (
          !path.startsWith("brain-data/") ||
          path.startsWith("brain-data/.git/objects/")
        )
          continue;
        const hash = new Bun.CryptoHasher("sha256");
        for await (const chunk of Bun.file(join(root, path)).stream())
          hash.update(chunk);
        hashes.set(path.slice("brain-data/".length), hash.digest("hex"));
      }
    }
    const state = RuntimeStateService.createFresh({
      url: pathToFileURL(join(data, "runtime-state.db")).href,
    });
    try {
      const rows =
        db.query(`SELECT i.entity_type AS entityType, i.entity_id AS entityId, i.operation, i.revision,
        e.contentHash, e.content, e.metadata FROM entity_export_intents i
        LEFT JOIN entities e ON e.entityType=i.entity_type AND e.id=i.entity_id
        ORDER BY i.entity_type, i.entity_id`);
      return await reviewRestoredExports({
        snapshotId,
        configHash: Bun.SHA256.hash(
          await Bun.file(join(root, "brain.yaml")).bytes(),
          "hex",
        ),
        state,
        files: hashes,
        links,
        pending: rows.iterate(),
        git: directories.includes("brain-data/.git")
          ? (args): Promise<string> => offlineGit(root, args)
          : undefined,
      });
    } finally {
      state.close();
    }
  } finally {
    db.close();
  }
}

/** Answers how many uploaded files the snapshot leaves out. */
async function checkStorage(
  root: string,
  deps: OfflineDatabaseDeps & { env: NodeJS.ProcessEnv },
): Promise<number> {
  const custom = [
    deps.env["DATABASE_URL"] && "DATABASE_URL",
    resolve(root, deps.env["XDG_DATA_HOME"] ?? "data") !== join(root, "data") &&
      "XDG_DATA_HOME",
    deps.env["MATRIX_DATA_DIR"] && "MATRIX_DATA_DIR",
  ].find(Boolean);
  if (custom)
    throw new RecoveryError(
      `Only standard local data paths are supported: unset ${custom}.`,
    );
  const missing = new Set(Object.keys(databases));
  const unknown: string[] = [];
  let uploads = 0;
  for (const path of ["data", "data/auth"]) {
    const info = await lstat(join(root, path)).catch(() => undefined);
    if (!info?.isDirectory())
      throw new RecoveryError(`Expected a local ${path} directory.`);
    for (const name of await readdir(join(root, path))) {
      const file = join(path, name);
      if (file === "data/auth" || isRetiredAuthFile(file)) continue;
      if (file === uploadStore) {
        uploads = await countUploads(root);
        continue;
      }
      missing.delete(file);
      const base = file.replace(/-(wal|shm)$/, "");
      if (
        !(base in databases) &&
        base !== "data/embeddings.db" &&
        !optionalFiles.includes(file)
      ) {
        unknown.push(file);
        continue;
      }
      if (!(await lstat(join(root, file))).isFile())
        throw new RecoveryError(`Expected a regular file: ${file}.`);
    }
  }
  // All at once: each may need a decision of its own.
  if (unknown.length)
    throw new RecoveryError(`Unsupported storage: ${unknown.join(", ")}.`);
  if (missing.size)
    throw new RecoveryError(`Missing database: ${[...missing].join(", ")}`);
  for (const path of Object.keys(databases)) {
    if (path === "data/brain.db") continue;
    const holders = await deps.findHolders(join(root, path));
    if (!holders) throw new RecoveryError(`Cannot confirm ${path} is stopped.`);
    if (holders.length)
      throw new RecoveryError(
        `${path} is in use by process(es) ${holders.join(", ")}.`,
      );
  }
  return uploads;
}

export interface StageOptions {
  /** Continue past leases a crash left; a fresh lease still refuses. */
  ignoreStaleHeartbeat?: boolean | undefined;
  /** The instance is a private copy of one instant, which nothing writes to. */
  frozen?: boolean | undefined;
}

export async function stageOfflineBrain(
  root: string,
  stage: string,
  domain: string | undefined,
  deps: OfflineDatabaseDeps & { env: NodeJS.ProcessEnv },
  options: StageOptions = {},
): Promise<Inventory & { uploadsLeftOut: number }> {
  const uploadsLeftOut = await checkStorage(root, deps);
  const offline = await resolveOfflineDatabase(
    root,
    "data/brain.db",
    deps,
    options,
  );
  if ("success" in offline)
    throw new RecoveryError(
      offline.message ?? "Cannot confirm data/brain.db is offline.",
    );
  const run = await openOfflineRun(offline.path, { command: "backup" });
  if ("success" in run)
    throw new RecoveryError(
      run.message ?? "Could not acquire the maintenance lease.",
    );
  try {
    // Our fresh lease now excludes every writer, so any other lease is one a
    // crash left, which only the operator's override lets through.
    const stale = (await readDatabaseLeases(run.connection.client))
      .filter((lease) => !isDatabaseLeaseFresh(lease))
      .map((lease) => lease.id);
    if (stale.length && !options.ignoreStaleHeartbeat)
      throw new RecoveryError(
        "data/brain.db holds a lease a crash left. If no brain runs on this database, rerun with --ignore-stale-heartbeat.",
      );
    await mkdir(join(stage, "data/auth"), { recursive: true, mode: 0o700 });
    const before = await inventory(root, stage);
    const { usesHomeserver } = await verifyConfig(stage, domain);
    if (!options.frozen && usesHomeserver)
      throw new RecoveryError(
        "This brain has a Matrix homeserver, which --stopped cannot tell is stopped too. Use --live on its server.",
      );
    await captureDatabases(
      {
        backupDir: stage,
        databases: Object.keys(databases).map((name) => ({
          name,
          source: join(root, name),
          method: "vacuum",
          quickCheck: "bun",
          logicalVector: false,
          assets: name === "data/brain.db",
        })),
      },
      {
        stdout: () => {},
        stderr: () => {
          throw new RecoveryError("brain.db: asset verification failed.");
        },
      },
    );
    // Only our own maintenance lease may have appeared during the copy. Do
    // not turn it, or a dead writer's lease, into a stale writer on the
    // replacement; the source keeps the dead lease untouched.
    const copy = new Database(join(stage, "data/brain.db"));
    try {
      const removed = copy.run(
        "DELETE FROM database_leases WHERE role='maintenance' AND command='backup' AND pid=?",
        [process.pid],
      );
      const retired = copy.run(
        "DELETE FROM database_leases WHERE id IN (SELECT value FROM json_each(?))",
        [JSON.stringify(stale)],
      );
      if (
        removed.changes !== 1 ||
        retired.changes !== stale.length ||
        copy.query("SELECT 1 FROM database_leases").get()
      )
        throw new RecoveryError("Unexpected writer during capture.");
      copy.run("PRAGMA wal_checkpoint(TRUNCATE)");
    } finally {
      copy.close();
    }
    const after = await inventory(root);
    if (JSON.stringify(before.stamps) !== JSON.stringify(after.stamps))
      throw new RecoveryError("Files changed during capture.");
    before.files.push(...Object.keys(databases));
    return { ...before, uploadsLeftOut };
  } finally {
    await run.finish();
  }
}

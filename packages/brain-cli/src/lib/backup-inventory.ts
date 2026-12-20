import { Database } from "bun:sqlite";
import {
  reviewRestoredExports,
  type ExportReview,
} from "@brains/directory-sync/restore-review";
import { copyFile, lstat, mkdir, readdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { holdRestoredPublications } from "@brains/content-pipeline/restore";
import { RuntimeStateService } from "@brains/runtime-state";
import { captureDatabases } from "@brains/deploy-support/database-snapshot";
import { createSealing } from "@brains/plugins/internal/sealing";
import { runProcess } from "@brains/utils/run-process";
import { z } from "@brains/utils/zod";
import { parseBrainYaml } from "./brain-yaml";
import pkg from "../../package.json" with { type: "json" };
import {
  databases,
  optionalFiles,
  RecoveryError,
  requiredFiles,
  trees,
} from "./backup-manifest";
import {
  openOfflineRun,
  resolveOfflineDatabase,
  type OfflineDatabaseDeps,
} from "./offline-database";

const instance = z.object({
  brain: z.literal("brain"),
  database: z.never().optional(),
  domain: z.string().min(1),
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
          seedContentPath: z.never().optional(),
        })
        .optional(),
      "matrix-server": z.never().optional(),
    })
    .optional(),
});

export async function verifyConfig(
  root: string,
  domain: string,
): Promise<void> {
  const config = instance.safeParse(parseBrainYaml(root));
  if (
    !config.success ||
    config.data.domain !== domain ||
    [...config.data.bundles, ...(config.data.add ?? [])].some((id) =>
      id.includes("matrix"),
    )
  ) {
    throw new RecoveryError(
      "Expected the named domain and standard local storage without Matrix, replicas or custom paths.",
    );
  }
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
  domain: string,
  secret: string | undefined,
  files: string[],
  directories: string[],
): Promise<Record<string, number>> {
  await verifyConfig(root, domain);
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
  stamps: string[];
}

/** Never follow a link out of the instance. Include dotfiles, empty directories,
 * ignored content, Git objects and the index, not just the committed tree. */
async function inventory(
  root: string,
  destination?: string,
): Promise<Inventory> {
  const result: Inventory = { files: [], directories: [], stamps: [] };
  async function visit(path: string): Promise<void> {
    const source = join(root, path);
    const info = await lstat(source);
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
    } else throw new RecoveryError("Backup refuses links and special files.");
  }
  const names = await readdir(root);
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
  const { files, directories } = await inventory(root);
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

async function checkStorage(
  root: string,
  deps: OfflineDatabaseDeps & { env: NodeJS.ProcessEnv },
): Promise<void> {
  if (
    deps.env["DATABASE_URL"] ||
    resolve(root, deps.env["XDG_DATA_HOME"] ?? "data") !== join(root, "data") ||
    deps.env["MATRIX_DATA_DIR"]
  )
    throw new RecoveryError("Only standard local data paths are supported.");
  const missing = new Set(Object.keys(databases));
  for (const path of ["data", "data/auth"]) {
    if (!(await lstat(join(root, path))).isDirectory())
      throw new RecoveryError(`Expected a local ${path} directory.`);
    for (const name of await readdir(join(root, path))) {
      const file = join(path, name);
      if (file === "data/auth") continue;
      missing.delete(file);
      const base = file.replace(/-(wal|shm)$/, "");
      if (!(base in databases) && base !== "data/embeddings.db")
        throw new RecoveryError(`Unsupported storage in ${path}.`);
      if (!(await lstat(join(root, file))).isFile())
        throw new RecoveryError(`Expected regular files in ${path}.`);
    }
  }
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
}

export async function stageOfflineBrain(
  root: string,
  stage: string,
  domain: string,
  deps: OfflineDatabaseDeps & { env: NodeJS.ProcessEnv },
): Promise<Inventory> {
  await checkStorage(root, deps);
  const offline = await resolveOfflineDatabase(root, "data/brain.db", deps);
  if ("success" in offline)
    throw new RecoveryError(
      "Cannot confirm data/brain.db is offline: database in use, unreadable or a lease remains.",
    );
  const run = await openOfflineRun(offline.path, { command: "backup" });
  if ("success" in run)
    throw new RecoveryError("Could not acquire the maintenance lease.");
  try {
    const before = await inventory(root, stage);
    await verifyConfig(stage, domain);
    await mkdir(join(stage, "data/auth"), { recursive: true, mode: 0o700 });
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
    // not turn it into a stale writer on the replacement.
    const copy = new Database(join(stage, "data/brain.db"));
    try {
      const removed = copy.run(
        "DELETE FROM database_leases WHERE role='maintenance' AND command='backup' AND pid=?",
        [process.pid],
      );
      if (
        removed.changes !== 1 ||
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
    return before;
  } finally {
    await run.finish();
  }
}

import { Database } from "bun:sqlite";
import { afterEach, beforeEach, expect, test } from "bun:test";
import {
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  stat,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MigrationManager } from "@brains/app";
import {
  AuthCredentialStore,
  AuthRuntimeDatabase,
  AuthService,
} from "@brains/auth-service";
import {
  EmbeddingJobHandler,
  EntityRegistry,
  EntityService,
  migrateEmbeddingDatabase,
} from "@brains/entity-service";
import notePackage from "@brains/note";
import { createSealing } from "@brains/plugins/internal/sealing";
import { createMockShell } from "@brains/plugins/test";
import {
  createMockProgressReporter,
  createSilentLogger,
} from "@brains/test-utils";
import { runProcess, runProcessOrThrow } from "@brains/utils/run-process";
import { createClient } from "@libsql/client";
import pkg from "../package.json" with { type: "json" };
import { readManifest, recoveryKeys } from "../src/lib/backup-archive";
import { runRecovery } from "../src/commands/backup";
import { snapshotSubvolume } from "../src/lib/live-snapshot";
import { parseArgs } from "../src/parse-args";
import { runCommand } from "../src/run-command";
import { PNG, leaseFrom } from "./helpers/binary-asset-fixture";
import { declaredType } from "./helpers/declared-type";
import {
  MockLoadEmbeddingService,
  MockLoadTracker,
} from "./helpers/mocked-ai-load-services";

const domain = "drill.example.org";
const yaml = `brain: brain\nbundleContract: capability-bundles-v1\ndomain: ${domain}\nbundles: [core]\n`;
const env = {
  BRAIN_BACKUP_KEY: Buffer.alloc(32, 2).toString("base64url"),
  BRAIN_ENCRYPTION_KEY: "x".repeat(32),
};
const deps = {
  env,
  snapshotTree: snapshotSubvolume,
  findHolders: async (): Promise<number[]> => [],
};
let root: string;
let source: string;
let store: string;
let target: string;
const database = (dir: string, name: string): string =>
  join(dir, "data", `${name}.db`);
const backup = (): ReturnType<typeof runRecovery> =>
  runRecovery("backup", source, [], { store, domain, stopped: true }, deps);
const restore = (
  id: string,
  expected = domain,
  keys = env,
): ReturnType<typeof runRecovery> =>
  runRecovery(
    "restore",
    root,
    [id],
    { store, domain: expected, to: target },
    { ...deps, env: keys },
  );

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "brain-drill-"));
  source = join(root, "original");
  store = join(root, "store");
  target = join(root, "replacement");
  await mkdir(store);
  await mkdir(join(source, "data/auth"), { recursive: true });
  await mkdir(join(source, "brain-data"));
  await writeFile(join(source, "brain.yaml"), yaml);
  await writeFile(
    join(source, "package.json"),
    JSON.stringify({ dependencies: { "@rizom/brain": pkg.version } }),
  );
  await writeFile(join(source, "bun.lock"), "lockfile");
  // Migration clients can retain file descriptors after setup. Give every
  // drill the same stopped databases that a separate CLI process requires.
  const fixture = join(root, "fixture");
  const storageDir = join(fixture, "data/auth");
  await mkdir(storageDir, { recursive: true });
  await new MigrationManager(createSilentLogger()).runAllMigrations({
    database: `file:${database(fixture, "brain")}`,
    jobQueueDatabase: `file:${database(fixture, "brain-jobs")}`,
    conversationDatabase: `file:${database(fixture, "conversations")}`,
    runtimeStateDatabase: `file:${database(fixture, "runtime-state")}`,
  });
  const auth = new AuthService({ storageDir, issuer: `https://${domain}` });
  const user = await auth.createUser({
    displayName: "Operator",
    role: "admin",
  });
  await auth.close();
  const db = new AuthRuntimeDatabase({ storageDir });
  await db.start();
  await new AuthCredentialStore(db.db).addPasskey({
    id: "p1",
    userId: user.userId,
    publicKey: "public-key",
    counter: 42,
    credentialBackedUp: false,
  });
  await db.stop();
  for (const name of [
    "brain",
    "brain-jobs",
    "runtime-state",
    "conversations",
    "auth/auth",
  ]) {
    const reader = new Database(database(fixture, name), { readonly: true });
    try {
      reader.run("VACUUM INTO ?", [database(source, name)]);
    } finally {
      reader.close();
    }
  }
  // A closing connection can still remove its WAL files while this walks the
  // tree; only the copies made above matter.
  await rm(fixture, { recursive: true, force: true });
});
afterEach(async () => rm(root, { recursive: true, force: true }));

function seed(): void {
  const brain = new Database(database(source, "brain"));
  const digest = new Bun.CryptoHasher("sha256").update(PNG).digest("hex");
  brain.run(
    "INSERT INTO asset_uploads (upload_id, created) VALUES ('upload', 1)",
  );
  brain.run(
    "INSERT INTO asset_chunks (upload_id, ordinal, bytes) VALUES ('upload',0,?)",
    [PNG],
  );
  brain.run(
    "INSERT INTO assets (digest,upload_id,size_bytes,chunk_count,created) VALUES (?,'upload',?,1,1)",
    [digest, PNG.length],
  );
  brain.run(
    `INSERT INTO entities (id,entityType,content,contentHash,metadata,created,updated) VALUES ('pic','image',?,'pic-hash','{}',1,1),('guide','note','Lighthouse recovery','guide-hash','{}',1,1)`,
    [`asset://sha256/${digest}`],
  );
  brain.close();
  const jobs = new Database(database(source, "brain-jobs"));
  jobs.run(
    "INSERT INTO job_queue (id,type,data,metadata,createdAt,scheduledFor) VALUES ('pending-1','publish','{}','{}',1,2)",
  );
  jobs.close();
  const conversations = new Database(database(source, "conversations"));
  conversations.run(
    "INSERT INTO conversations (id,session_id,interface_type,started,last_active,created,updated,channel_id) VALUES ('chat','session','web','1','1','1','1','channel')",
  );
  conversations.run(
    "INSERT INTO messages (id,conversation_id,role,content,timestamp) VALUES ('m1','chat','user','private message','1')",
  );
  conversations.close();
}

async function capture(): Promise<string> {
  const result = await backup();
  expect(result.success, result.message).toBe(true);
  const [id] = await readdir(store);
  if (!id) throw new Error("No completed point");
  expect(result.message).toContain(id);
  return id;
}

async function verifySearch(): Promise<void> {
  const logger = createSilentLogger();
  const registry = EntityRegistry.createFresh(logger);
  const note = declaredType(notePackage, "@brains/note", "note");
  registry.registerEntityType("note", note.schema, note.adapter);
  const embeddingService = new MockLoadEmbeddingService(new MockLoadTracker(), {
    dimensions: 64,
    delayMs: 0,
  });
  const embeddingDbConfig = { url: `file:${database(target, "embeddings")}` };
  const client = createClient(embeddingDbConfig);
  await migrateEmbeddingDatabase(client, embeddingService.identity);
  client.close();
  const service = EntityService.createFresh({
    dbConfig: { url: `file:${database(target, "brain")}` },
    embeddingDbConfig,
    embeddingService,
    logger,
    entityRegistry: registry,
    jobQueueService: createMockShell().getJobQueueService(),
  });
  try {
    await service.initialize();
    expect((await service.backfillMissingEmbeddings()).queued).toBeGreaterThan(
      0,
    );
    const handler = EmbeddingJobHandler.createFresh(service, embeddingService);
    await handler.process(
      {
        entityType: "note",
        id: "guide",
        contentHash: "guide-hash",
        operation: "create",
      },
      "rebuild-guide",
      createMockProgressReporter(),
    );
    expect((await service.backfillMissingEmbeddings()).queued).toBe(0);
    const hits = await service.search({ query: "Lighthouse" });
    expect(hits[0]?.entity).toMatchObject({
      id: "guide",
      content: "Lighthouse recovery",
    });
  } finally {
    service.close();
  }
}

test("a clean directory recovers all five databases without the source or any Git repository", async () => {
  seed();
  const sealer = createSealing(env.BRAIN_ENCRYPTION_KEY).forPurpose(
    "owner-setting:drill",
  );
  if (!sealer) throw new Error("Expected a sealer");
  const state = new Database(database(source, "runtime-state"));
  state.run("PRAGMA journal_mode=WAL");
  state.run(
    "INSERT INTO runtime_state_records (namespace,key,value,created_at,updated_at) VALUES ('owner.settings','drill',?,1,1)",
    [
      JSON.stringify({
        revision: 1,
        sealed: sealer.seal("saved token", "drill:1"),
      }),
    ],
  );
  await writeFile(join(source, "brain-data/private.md"), "local edit");
  await writeFile(join(source, ".env"), "outside the snapshot");
  await writeFile(database(source, "embeddings"), "disposable");
  const id = await capture().finally(() => state.close());
  await rm(source, { recursive: true });
  for (const name of await readdir(join(store, id))) {
    const bytes = await readFile(join(store, id, name));
    for (const secret of [
      domain,
      "local edit",
      "private message",
      "SQLite format",
      env.BRAIN_ENCRYPTION_KEY,
    ])
      expect(bytes.includes(secret)).toBe(false);
  }
  const result = await restore(id);
  expect(result.success, result.message).toBe(true);
  expect((await stat(target)).mode & 0o077).toBe(0);
  expect(await readFile(join(target, "brain-data/private.md"), "utf8")).toBe(
    "local edit",
  );
  expect(await Bun.file(join(target, ".env")).exists()).toBe(false);
  expect(await Bun.file(database(target, "embeddings")).exists()).toBe(false);
  const auth = new AuthRuntimeDatabase({
    storageDir: join(target, "data/auth"),
  });
  await auth.start();
  expect(await new AuthCredentialStore(auth.db).getPasskey("p1")).toMatchObject(
    { counter: 42 },
  );
  await auth.stop();
  const brain = new Database(database(target, "brain"));
  expect(brain.query("SELECT * FROM database_leases").all()).toEqual([]);
  expect(brain.query("SELECT bytes FROM asset_chunks").get()).toEqual({
    bytes: PNG,
  });
  brain.close();
  const jobs = new Database(database(target, "brain-jobs"));
  expect(
    jobs.query("SELECT status FROM job_queue WHERE id='pending-1'").get(),
  ).toEqual({ status: "pending" });
  jobs.close();
  const messages = new Database(database(target, "conversations"));
  expect(messages.query("SELECT content FROM messages").get()).toEqual({
    content: "private message",
  });
  messages.close();
  const restored = new Database(database(target, "runtime-state"));
  const row = restored
    .query<{ sealed: string }, []>(
      "SELECT json_extract(value,'$.sealed') AS sealed FROM runtime_state_records",
    )
    .get();
  expect(sealer.open(row?.sealed ?? "", "drill:1")).toBe("saved token");
  restored.close();
  await verifySearch();
}, 15000);

test("preserves a local Git index, history, empty directories and multi-block uncommitted edits", async () => {
  const cwd = join(source, "brain-data");
  const git = (dir: string, ...args: string[]): Promise<string> =>
    runProcessOrThrow(["git", ...args], { cwd: dir });
  await git(cwd, "init", "-q");
  await writeFile(join(cwd, "draft.md"), "committed");
  await git(cwd, "add", "draft.md");
  await git(
    cwd,
    "-c",
    "user.email=test@example.org",
    "-c",
    "user.name=Drill",
    "-c",
    "commit.gpgsign=false",
    "commit",
    "-qm",
    "first local commit",
  );
  await writeFile(join(cwd, "draft.md"), "staged");
  await git(cwd, "add", "draft.md");
  await writeFile(join(cwd, "draft.md"), "pending");
  await mkdir(join(cwd, "empty"));
  const data = Buffer.concat([Buffer.alloc(1024 * 1024, 5), PNG]);
  await writeFile(join(cwd, "asset"), data);
  const id = await capture();
  await rm(source, { recursive: true });
  const result = await restore(id);
  expect(result.success, result.message).toBe(true);
  const dir = join(target, "brain-data");
  expect(await git(dir, "show", "HEAD:draft.md")).toBe("committed");
  expect(await git(dir, "show", ":draft.md")).toBe("staged");
  expect(await readFile(join(dir, "draft.md"), "utf8")).toBe("pending");
  expect(await readdir(join(dir, "empty"))).toEqual([]);
  expect((await readFile(join(dir, "asset"))).equals(data)).toBe(true);
});

test("restoring revokes copied sessions without changing the original or sharing OAuth keys between restores", async () => {
  const issuer = `https://${domain}`;
  const storage = (dir: string): AuthService =>
    new AuthService({ storageDir: join(dir, "data/auth"), issuer });
  const original = storage(source);
  const { cookie } = await original.createAuthSession();
  const request = new Request(issuer, { headers: { cookie } });
  const session = await original.getAuthSession(request);
  expect(session).toBeDefined();
  const before = await original.getJwks();
  await original.close();
  const id = await capture();
  const keys = [before];
  for (const name of ["replacement", "another"]) {
    target = join(root, name);
    const result = await restore(id);
    expect(result.success, result.message).toBe(true);
    const restored = storage(target);
    try {
      expect(await restored.getAuthSession(request)).toBeUndefined();
      const current = await restored.getJwks();
      expect(keys).not.toContainEqual(current);
      keys.push(current);
    } finally {
      await restored.close();
    }
  }
  const untouched = storage(source);
  try {
    expect(await untouched.getAuthSession(request)).toEqual(session);
    expect(await untouched.getJwks()).toEqual(before);
  } finally {
    await untouched.close();
  }
});

test("a restore holds workers, tools and Git until local approval of this snapshot and domain", async () => {
  seed();
  const queue = new Database(database(source, "brain-jobs"));
  queue.run(`INSERT INTO job_queue (id,type,data,metadata,createdAt,scheduledFor,status,attemptId,leaseExpiresAt)
    VALUES ('expired','publish','{}','{}',1,2,'processing','unacknowledged',3)`);
  queue.close();
  const id = await capture();
  expect((await restore(id)).success).toBe(true);
  const command = (...args: string[]): ReturnType<typeof runCommand> =>
    runCommand(parseArgs(args), target);
  const approval = ["recovery", "approve", id, "--domain", domain];
  const held = async (...args: string[]): Promise<void> => {
    const result = await command(...args);
    expect(result.success).toBe(false);
    expect(result.message).toContain("recovery hold");
  };
  for (const args of [
    ["start"],
    ["start", "--child=worker"],
    ["start", "--child=web"],
    ["start", "--child=git-broker"],
    ["start", "--startup-check"],
    ["chat"],
    ["eval"],
    ["status"],
    ["tool", "publish"],
  ])
    await held(...args);
  expect((await command("help", "recovery", "approve")).message).toContain(
    "--reconciled",
  );
  expect((await command("assets", "verify")).success).toBe(true);
  for (const args of [
    approval,
    [...approval, "--reconciled", "--remote", domain],
    [
      "recovery",
      "approve",
      crypto.randomUUID(),
      "--domain",
      domain,
      "--reconciled",
    ],
    [
      "recovery",
      "approve",
      id,
      "--domain",
      "other.example.org",
      "--reconciled",
    ],
  ])
    expect((await command(...args)).success).toBe(false);
  await writeFile(
    join(target, "brain.yaml"),
    yaml.replace(domain, "other.example.org"),
  );
  expect((await command(...approval, "--reconciled")).success).toBe(false);
  await writeFile(join(target, "brain.yaml"), yaml);
  await held("start");
  const jobs = new Database(database(target, "brain-jobs"), { readonly: true });
  expect(
    jobs.query("SELECT id,status,attemptId FROM job_queue ORDER BY id").all(),
  ).toEqual([
    { id: "expired", status: "processing", attemptId: "unacknowledged" },
    { id: "pending-1", status: "pending", attemptId: null },
  ]);
  jobs.close();
  const result = await command(...approval, "--reconciled");
  expect(result.success, result.message).toBe(true);
  expect((await command(...approval, "--reconciled")).success).toBe(false);
  expect(await readdir(join(target, "data"))).not.toContain(
    "restore-hold.json",
  );
  // Placing the brain on a server still asks where it came from.
  expect(
    JSON.parse(await readFile(join(target, "recovery-point.json"), "utf8")),
  ).toMatchObject({ snapshotId: id });
});

const recovery = (...args: string[]): ReturnType<typeof runCommand> =>
  runCommand(parseArgs(["recovery", ...args]), target);

function approval(id: string, review?: string): ReturnType<typeof runCommand> {
  return recovery(
    "approve",
    id,
    "--domain",
    domain,
    "--reconciled",
    ...(review ? ["--reviewed-exports", review] : []),
  );
}

async function reviewExports(): Promise<{
  summary: string;
  fingerprint: string;
}> {
  const result = await recovery("exports");
  expect(result.success, result.message).toBe(true);
  const summary = result.message ?? "";
  const fingerprint = /--reviewed-exports ([a-f0-9]{64})/.exec(summary)?.[1];
  if (!fingerprint) throw new Error("Missing review fingerprint");
  return { summary, fingerprint };
}

function pendingExports(): void {
  seed();
  const db = new Database(database(source, "brain"));
  db.run(`INSERT INTO entity_export_intents (entity_type,entity_id,operation,revision,marked_at) VALUES
    ('note','guide','upsert','rev-a',1),('note','private-deletion','delete','rev-b',2)`);
  db.close();
  const state = new Database(database(source, "runtime-state"));
  for (const name of ["guide", "private-deletion"]) {
    state.run(
      `INSERT INTO runtime_state_records (namespace,key,value,created_at,updated_at) VALUES ('directory-sync.base',?,?,1,1)`,
      [
        "note:" + name,
        JSON.stringify({
          hash: "prior",
          fileBytes: Bun.SHA256.hash("base", "hex"),
        }),
      ],
    );
  }
  state.close();
}

test("offline review compares pending writes and deletes, binds approval to the reviewed copy and never acknowledges them", async () => {
  pendingExports();
  await writeFile(join(source, "brain-data/guide.md"), "base");
  await writeFile(
    join(source, "brain-data/private-deletion.md"),
    "private content",
  );
  const id = await capture();
  expect((await restore(id)).success).toBe(true);
  expect((await approval(id)).message).toContain("brain recovery exports");
  const first = await reviewExports();
  expect(first.summary).toContain("upsert: matches last synced file");
  expect(first.summary).toContain("entity changed since sync");
  expect(first.summary).toContain("delete: differs from last synced file");
  expect(first.summary).not.toContain("private");
  expect(first.summary).not.toContain("Lighthouse");
  expect((await reviewExports()).fingerprint).toBe(first.fingerprint);
  await writeFile(join(target, "brain-data/guide.md"), "edited after review");
  expect((await approval(id, first.fingerprint)).success).toBe(false);
  const second = await reviewExports();
  const db = new Database(database(target, "brain"));
  db.run(
    "UPDATE entity_export_intents SET revision='rev-new' WHERE entity_id='guide'",
  );
  db.close();
  expect((await approval(id, second.fingerprint)).success).toBe(false);
  expect(
    (await approval(id, (await reviewExports()).fingerprint)).success,
  ).toBe(true);
  expect(
    await readFile(join(target, "brain-data/private-deletion.md"), "utf8"),
  ).toBe("private content");
  expect(await readFile(join(target, "brain-data/guide.md"), "utf8")).toBe(
    "edited after review",
  );
  const check = new Database(database(target, "brain"), { readonly: true });
  expect(
    check.query("SELECT count(*) AS n FROM entity_export_intents").get(),
  ).toEqual({ n: 2 });
  check.close();
  expect((await recovery("exports")).success).toBe(false);
});

test("a staged version and changes to local Git history invalidate export review without fetching or touching the index", async () => {
  pendingExports();
  const git = (dir: string, ...args: string[]): Promise<string> =>
    runProcessOrThrow(
      [
        "git",
        "-c",
        "user.email=drill@example.org",
        "-c",
        "user.name=Drill",
        "-c",
        "commit.gpgsign=false",
        ...args,
      ],
      { cwd: join(dir, "brain-data") },
    );
  await git(source, "init", "-q");
  await git(
    source,
    "remote",
    "add",
    "origin",
    "https://unreachable.invalid/private.git",
  );
  await writeFile(join(source, "brain-data/guide.md"), "base");
  await git(source, "add", "guide.md");
  await git(source, "commit", "-qm", "initial");
  const head = (await git(source, "rev-parse", "HEAD")).trim();
  const state = new Database(database(source, "runtime-state"));
  state.run(
    `INSERT INTO runtime_state_records (namespace,key,value,created_at,updated_at) VALUES ('directory-sync.git-reconciliation','current',?,1,1)`,
    [
      JSON.stringify({
        checkpoint: {
          remoteFingerprint: "0".repeat(64),
          branch: (await git(source, "branch", "--show-current")).trim(),
          lastReconciledGitHead: head,
        },
      }),
    ],
  );
  state.close();
  await writeFile(join(source, "brain-data/guide.md"), "staged");
  await git(source, "add", "guide.md");
  await writeFile(join(source, "brain-data/guide.md"), "working");
  const id = await capture();
  expect((await restore(id)).success).toBe(true);
  const before = await readFile(join(target, "brain-data/.git/index"));
  const first = await reviewExports();
  expect(first.summary).toContain("HEAD matches checkpoint");
  expect(first.summary).toContain("staged changes");
  expect(first.summary).toContain("staged Markdown change");
  expect(first.summary).not.toContain("unreachable.invalid");
  expect(await readFile(join(target, "brain-data/.git/index"))).toEqual(before);
  expect(await git(target, "show", ":guide.md")).toBe("staged");
  await git(target, "add", "guide.md");
  expect((await approval(id, first.fingerprint)).success).toBe(false);
  const second = await reviewExports();
  await git(target, "commit", "-qm", "local");
  expect((await approval(id, second.fingerprint)).success).toBe(false);
  expect((await reviewExports()).summary).toContain(
    "HEAD differs from checkpoint",
  );
  expect((await recovery("exports", "--remote", domain)).success).toBe(false);
}, 15000);

test("supports an unborn branch but refuses unresolved index entries even with a previous review", async () => {
  pendingExports();
  await runProcessOrThrow(["git", "init", "-q"], {
    cwd: join(source, "brain-data"),
  });
  const id = await capture();
  expect((await restore(id)).success).toBe(true);
  const review = await reviewExports();
  expect(review.summary).toContain("No first commit");
  const cwd = join(target, "brain-data");
  const hash = (
    await runProcessOrThrow(["git", "hash-object", "-w", "--stdin"], {
      cwd,
      stdin: "unmerged",
    })
  ).trim();
  await runProcessOrThrow(["git", "update-index", "--index-info"], {
    cwd,
    stdin: `100644 ${hash} 2\tguide.md\n`,
  });
  expect((await recovery("exports")).success).toBe(false);
  expect((await approval(id, review.fingerprint)).success).toBe(false);
  expect(await runProcessOrThrow(["git", "ls-files", "-u"], { cwd })).toContain(
    hash,
  );
}, 15000);

test("missing export targets and links fail closed without naming private files", async () => {
  pendingExports();
  const id = await capture();
  expect((await restore(id)).success).toBe(true);
  const { fingerprint } = await reviewExports();
  const path = join(target, "brain-data/private-deletion.md");
  await symlink(join(source, "brain.yaml"), path);
  // The brain deletes nothing through a link, but what was reviewed is gone.
  const linked = await reviewExports();
  expect(linked.summary).toContain("delete: no standard Markdown file");
  expect(linked.summary).not.toContain("private");
  expect(linked.fingerprint).not.toBe(fingerprint);
  expect((await approval(id, fingerprint)).success).toBe(false);
  await rm(path);
  const db = new Database(database(target, "brain"));
  db.run("DELETE FROM entities WHERE id='guide'");
  db.close();
  const broken = await recovery("exports");
  expect(broken.success).toBe(false);
  expect(broken.message).not.toContain("guide");
  expect((await approval(id, fingerprint)).success).toBe(false);
  expect(await readdir(join(target, "data"))).toContain("restore-hold.json");
});

test("startup approval does not release publications that were queued at capture", async () => {
  seed();
  const brain = new Database(database(source, "brain"));
  brain.run(
    `INSERT INTO entities (id,entityType,content,contentHash,metadata,created,updated) VALUES ('queued','newsletter','body','hash','{"status":"queued"}',1,1)`,
  );
  brain.close();
  const id = await capture();
  expect((await restore(id)).success).toBe(true);
  expect(
    (
      await runCommand(
        parseArgs([
          "recovery",
          "approve",
          id,
          "--domain",
          domain,
          "--reconciled",
        ]),
        target,
      )
    ).success,
  ).toBe(true);
  const holds = (dir: string): unknown[] => {
    const state = new Database(database(dir, "runtime-state"), {
      readonly: true,
    });
    try {
      return state
        .query(
          "SELECT key FROM runtime_state_records WHERE namespace='content-pipeline.restore-holds.v1'",
        )
        .all();
    } finally {
      state.close();
    }
  };
  expect(holds(source)).toEqual([]);
  expect(holds(target)).toEqual([{ key: "newsletter/queued" }]);
});

test("unreadable publication evidence prevents a restore without exposing its contents", async () => {
  const db = new Database(database(source, "runtime-state"));
  db.run(
    `INSERT INTO runtime_state_records (namespace,key,value,created_at,updated_at) VALUES ('content-pipeline.publish-attempts.v1','newsletter/private','{"owner":"private-attempt-details"}',1,1)`,
  );
  db.close();
  const result = await restore(await capture());
  expect(result.success).toBe(false);
  expect(result.message).not.toContain("private-attempt-details");
  expect((await readdir(root)).sort()).toEqual(["original", "store"]);
});

test("damaged holds cannot be approved or bypassed by local handoff or the standalone broker", async () => {
  const id = await capture();
  expect((await restore(id)).success).toBe(true);
  const path = join(target, "data/restore-hold.json");
  const local = join(target, "node_modules/@rizom/brain/dist");
  await mkdir(local, { recursive: true });
  await writeFile(join(local, "brain.js"), 'throw new Error("local CLI ran")');
  await writeFile(path, "private malformed state");
  const approve = (): ReturnType<typeof runCommand> =>
    runCommand(
      parseArgs([
        "recovery",
        "approve",
        id,
        "--domain",
        domain,
        "--reconciled",
      ]),
      target,
    );
  const result = await approve();
  expect(result.success).toBe(false);
  expect(result.message).not.toContain("private malformed state");
  for (const [file, ...args] of [
    ["index.ts", "start"],
    ["git-broker-entrypoint.ts"],
  ] as const) {
    const run = await runProcess(
      [process.execPath, join(import.meta.dir, "../src", file), ...args],
      { cwd: target, env: { PATH: process.env["PATH"], INIT_CWD: target } },
    );
    expect(run.exitCode).not.toBe(0);
    expect(run.stderr + run.stdout).toContain("recovery hold");
  }
  await rm(path);
  await symlink(join(target, "missing"), path);
  expect((await approve()).success).toBe(false);
  expect((await runCommand(parseArgs(["start"]), target)).message).toContain(
    "recovery hold",
  );
}, 15000);

test("an auth invalidation failure never publishes a restored directory", async () => {
  const db = new Database(database(source, "auth/auth"));
  db.run(`CREATE TRIGGER prevent_new_oauth_key BEFORE INSERT ON oauth_signing_keys
    WHEN NEW.purpose='oauth' BEGIN SELECT RAISE(ABORT, 'private auth error'); END`);
  db.close();
  const result = await restore(await capture());
  expect(result.success).toBe(false);
  expect(result.message).not.toContain("private auth error");
  expect((await readdir(root)).sort()).toEqual(["original", "store"]);
});

test("refuses wrong identity, keys, altered ciphertext and existing destinations", async () => {
  const id = await capture();
  expect((await restore(id, "other.example.org")).success).toBe(false);
  expect(
    (
      await restore(id, domain, {
        ...env,
        BRAIN_ENCRYPTION_KEY: "y".repeat(32),
      })
    ).success,
  ).toBe(false);
  expect(
    (
      await restore(id, domain, {
        ...env,
        BRAIN_BACKUP_KEY: Buffer.alloc(32, 3).toString("base64url"),
      })
    ).success,
  ).toBe(false);
  expect(
    (await restore(id, domain, { ...env, BRAIN_BACKUP_KEY: "" })).success,
  ).toBe(false);
  expect(await readdir(root)).not.toContain("replacement");
  await mkdir(target);
  await writeFile(join(target, "keep"), "untouched");
  expect((await restore(id)).success).toBe(false);
  expect(await readFile(join(target, "keep"), "utf8")).toBe("untouched");
  await rm(target, { recursive: true });
  await writeFile(join(store, id, "0"), "damaged");
  expect((await restore(id)).success).toBe(false);
  expect((await readdir(root)).sort()).toEqual(["original", "store"]);
});

async function files(dir: string): Promise<Record<string, string>> {
  const paths = await readdir(dir, { recursive: true });
  const entries = await Promise.all(
    paths.sort().map(async (path) => {
      const full = join(dir, path);
      return (await stat(full)).isFile()
        ? [[path, await readFile(full, "utf8")] as const]
        : [];
    }),
  );
  return Object.fromEntries(entries.flat());
}

test("a brain scaffolded by brain init with the default recipe and no domain backs up and restores with its seed content, leaving uploads out", async () => {
  await rm(join(source, "brain.yaml"));
  await rm(join(source, "package.json"));
  const init = await runCommand(
    parseArgs(["init", source, "--no-interactive"]),
    root,
  );
  expect(init.success, init.message).toBe(true);
  const config = await readFile(join(source, "brain.yaml"), "utf8");
  expect(config).toContain("seedContentPath: ./seed-content");
  expect(config).not.toContain("domain:");
  // Preserve both init's local data exclusions and operator-specific rules.
  const ignore = `${await readFile(join(source, ".gitignore"), "utf8")}private-notes/\n`;
  await writeFile(join(source, ".gitignore"), ignore);
  const seedContent = await files(join(source, "seed-content"));
  expect(Object.keys(seedContent).length).toBeGreaterThan(0);
  const upload = join(
    source,
    "data/upload/uploads",
    `upload-${crypto.randomUUID()}`,
  );
  await mkdir(upload, { recursive: true });
  await writeFile(join(upload, "content"), "uploaded bytes");
  await writeFile(join(upload, "record.json"), "{}");

  const captured = await runRecovery(
    "backup",
    source,
    [],
    { store, stopped: true },
    deps,
  );
  expect(captured.success, captured.message).toBe(true);
  const [id] = await readdir(store);
  if (!id) throw new Error("No completed point");
  expect(captured.message).toContain(
    "Uploads were not captured: 2 file(s) in data/upload/ left out.",
  );
  const manifest = await readManifest(join(store, id), id, recoveryKeys(env));
  const capturedPaths = [
    ...manifest.directories,
    ...manifest.files.map(({ path }) => path),
  ];
  expect(capturedPaths).toContain("data/brain.db");
  expect(capturedPaths.some((path) => path.includes("upload"))).toBe(false);
  await rm(source, { recursive: true });
  const restoreTo = (
    to: string,
    keys: Record<string, string> = env,
    flags: Record<string, string> = {},
  ): ReturnType<typeof runRecovery> =>
    runRecovery(
      "restore",
      root,
      [id],
      { store, to, ...flags },
      { ...deps, env: keys },
    );

  const wrongBrain = await restoreTo(target, env, { domain });
  expect(wrongBrain.success).toBe(false);
  expect(wrongBrain.message).toContain("domain");
  expect(
    (await restoreTo(target, { ...env, BRAIN_ENCRYPTION_KEY: "y".repeat(32) }))
      .success,
  ).toBe(false);
  const missingKey = await restoreTo(target, { ...env, BRAIN_BACKUP_KEY: "" });
  expect(missingKey.success).toBe(false);
  expect(missingKey.message).toContain("BRAIN_BACKUP_KEY");
  expect(await readdir(root)).not.toContain("replacement");

  const restored = await restoreTo(target);
  expect(restored.success, restored.message).toBe(true);
  expect(await readFile(join(target, "brain.yaml"), "utf8")).toBe(config);
  expect(await readFile(join(target, ".gitignore"), "utf8")).toBe(ignore);
  expect(await files(join(target, "seed-content"))).toEqual(seedContent);
  expect(await readdir(join(target, "data"))).not.toContain("upload");
  const approve = (...flags: string[]): ReturnType<typeof runCommand> =>
    runCommand(
      parseArgs(["recovery", "approve", id, "--reconciled", ...flags]),
      target,
    );
  expect((await approve("--domain", domain)).success).toBe(false);
  const approved = await approve();
  expect(approved.success, approved.message).toBe(true);

  await writeFile(join(store, id, "0"), "damaged");
  const another = join(root, "another");
  expect((await restoreTo(another)).success).toBe(false);
  expect(await readdir(root)).not.toContain("another");
}, 30000);

test("refusals name the unsupported setting, domain or path", async () => {
  const refusal = async (
    flags: Record<string, string | boolean> = { domain },
  ): Promise<string> => {
    const result = await runRecovery(
      "backup",
      source,
      [],
      { store, stopped: true, ...flags },
      deps,
    );
    expect(result.success).toBe(false);
    return result.message ?? "";
  };
  await writeFile(
    join(source, "brain.yaml"),
    `${yaml}plugins:\n  directory-sync:\n    seedContentPath: ./elsewhere\n`,
  );
  expect(await refusal()).toContain("plugins.directory-sync.seedContentPath");
  await writeFile(
    join(source, "brain.yaml"),
    `${yaml}database: libsql://primary.example.org\n`,
  );
  expect(await refusal()).toContain("database");
  await writeFile(
    join(source, "brain.yaml"),
    yaml.replace("[core]", "[core, matrix]"),
  );
  expect(await refusal()).toContain("--live");
  await writeFile(join(source, "brain.yaml"), yaml);
  expect(await refusal({ domain: "other.example.org" })).toContain("--domain");
  expect(await refusal({})).toContain("--domain");
  await writeFile(
    join(source, "brain.yaml"),
    yaml.replace(`domain: ${domain}\n`, ""),
  );
  expect(await refusal()).toContain("--domain");
  await writeFile(join(source, "brain.yaml"), yaml);
  await mkdir(join(source, "data/other"));
  expect(await refusal()).toContain("data/other");
  await rm(join(source, "data/other"), { recursive: true });
  await writeFile(join(source, "data/upload"), "not the upload store");
  expect(await refusal()).toContain("data/upload");
  expect(await readdir(store)).toEqual([]);
});

test("a lease a crash left refuses by default and --ignore-stale-heartbeat retires it only in the copy", async () => {
  const path = database(source, "brain");
  await leaseFrom(path, { ageMs: 60 * 60 * 1000 });
  const refused = await backup();
  expect(refused.success).toBe(false);
  expect(refused.message).toContain("--ignore-stale-heartbeat");
  expect(
    (await runCommand(parseArgs(["help", "backup"]), source)).message,
  ).toContain("--ignore-stale-heartbeat");
  const result = await runRecovery(
    "backup",
    source,
    [],
    { store, domain, stopped: true, "ignore-stale-heartbeat": true },
    deps,
  );
  expect(result.success, result.message).toBe(true);
  const [id] = await readdir(store);
  if (!id) throw new Error("No completed point");
  const leases = (dir: string): unknown[] => {
    const db = new Database(database(dir, "brain"), { readonly: true });
    try {
      return db.query("SELECT role FROM database_leases").all();
    } finally {
      db.close();
    }
  };
  expect(leases(source)).toEqual([{ role: "brain" }]);
  expect((await restore(id)).success).toBe(true);
  expect(leases(target)).toEqual([]);

  await leaseFrom(path);
  const live = await runRecovery(
    "backup",
    source,
    [],
    { store, domain, stopped: true, "ignore-stale-heartbeat": true },
    deps,
  );
  expect(live.success).toBe(false);
  expect(live.message).toContain("in use");
  expect(await readdir(store)).toEqual([id]);
});

test("the operator CLI captures and restores without booting the application", async () => {
  const cli = (cwd: string, ...args: string[]): Promise<string> =>
    runProcessOrThrow(
      [process.execPath, join(import.meta.dir, "../src/index.ts"), ...args],
      {
        cwd,
        env: {
          PATH: process.env["PATH"],
          INIT_CWD: cwd,
          ...(cwd === target ? {} : env),
        },
      },
    );
  const point = ["--domain", domain, "--store", store];
  const output = await cli(source, "backup", "--stopped", ...point);
  const [id] = await readdir(store);
  if (!id) throw new Error("No CLI snapshot");
  expect(output).toContain(id);
  await rm(source, { recursive: true });
  expect(await cli(root, "restore", id, "--to", target, ...point)).toContain(
    "recovery hold",
  );
  expect(await cli(target, "help")).toContain("recovery hold");
  expect(
    await cli(
      target,
      "recovery",
      "approve",
      id,
      "--domain",
      domain,
      "--reconciled",
    ),
  ).toContain("Nothing was started");
  expect(await cli(target, "help")).not.toContain("recovery hold");
  expect(await readFile(join(target, "brain.yaml"), "utf8")).toBe(yaml);
}, 30000);

test("refuses an unconfirmed stop and another writer", async () => {
  const result = await runCommand(
    parseArgs(["backup", "--domain", domain, "--store", store]),
    source,
  );
  expect(result.message).toContain("--stopped");
  await leaseFrom(database(source, "brain"));
  expect((await backup()).message).toContain("in use");
});

test("a failed capture keeps the preceding point usable and does not disclose configuration", async () => {
  const id = await capture();
  await writeFile(
    join(source, "brain.yaml"),
    `${yaml}brain: private-configuration-value\n`,
  );
  const failure = await backup();
  expect(failure.success).toBe(false);
  expect(failure.message).not.toContain("private-configuration-value");
  expect(await readdir(store)).toEqual([id]);
  expect((await restore(id)).success).toBe(true);
});

test("keeps the record `brain assets:migrate` leaves beside the database", async () => {
  const record = "data/binary-asset-migration.json";
  await writeFile(join(source, record), '{"runs":[]}\n');
  const id = await capture();
  const restored = await restore(id);
  expect(restored.success, restored.message).toBe(true);
  expect(await readFile(join(target, record), "utf8")).toBe('{"runs":[]}\n');
});

test("leaves out the auth files that auth.db replaced", async () => {
  await writeFile(join(source, "data/auth/a2a-signing-key.jwk"), "old key");
  await writeFile(join(source, "data/auth/oauth-sessions.json"), "{}");
  await writeFile(
    join(source, "data/auth/oauth-passkeys.json.reset-20260718T141738"),
    "{}",
  );
  await capture();
  expect(await readdir(join(source, "data/auth"))).toContain(
    "a2a-signing-key.jwk",
  );
  await writeFile(join(source, "data/auth/other.jwk"), "unknown");
  await writeFile(join(source, "data/unknown.db"), "unknown");
  const { message } = await backup();
  expect(message).toContain("Unsupported storage");
  expect(message).toContain("data/auth/other.jwk");
  expect(message).toContain("data/unknown.db");
  expect(message).not.toContain("a2a-signing-key");
});

test("fails closed on missing databases, custom storage and external primaries", async () => {
  await writeFile(
    join(source, "brain.yaml"),
    `${yaml}database: libsql://primary.example.org\n`,
  );
  expect((await backup()).success).toBe(false);
  await writeFile(
    join(source, "brain.yaml"),
    `${yaml}plugins:\n  auth-service:\n    replica:\n      syncUrl: libsql://primary.example.org\n`,
  );
  expect((await backup()).message).toContain("replicas");
  await writeFile(join(source, "data/unknown.db"), "private");
  expect((await backup()).message).toContain("Unsupported storage");
  await rm(join(source, "data/unknown.db"));
  await rm(database(source, "brain-jobs"));
  expect((await backup()).message).toContain("brain-jobs.db");
  expect(await readdir(store)).toEqual([]);
});

test("a link outside the content or damaged asset cannot publish a point or leave a maintenance lease", async () => {
  seed();
  const link = join(source, "seed-content");
  await symlink(join(source, "brain-data"), link);
  expect((await backup()).message).toContain("the link seed-content");
  await rm(link);
  const brain = new Database(database(source, "brain"));
  brain.run("DELETE FROM asset_chunks");
  brain.close();
  expect((await backup()).message).toContain("asset verification failed");
  expect(await readdir(store)).toEqual([]);
  const check = new Database(database(source, "brain"));
  expect(check.query("SELECT * FROM database_leases").all()).toEqual([]);
  check.close();
});

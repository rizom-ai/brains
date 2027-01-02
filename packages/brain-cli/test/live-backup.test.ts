import { Database } from "bun:sqlite";
import { afterEach, beforeEach, expect, test } from "bun:test";
import {
  copyFile,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  readlink,
  rename,
  rm,
  symlink,
  truncate,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MigrationManager } from "@brains/app";
import { AuthRuntimeDatabase } from "@brains/auth-service";
import { createSilentLogger } from "@brains/test-utils";
import { runProcessOrThrow } from "@brains/utils/run-process";
import pkg from "../package.json" with { type: "json" };
import { runRecovery } from "../src/commands/backup";
import { mountsBelow, snapshotSubvolume } from "../src/lib/live-snapshot";
import type { CommandResult } from "../src/lib/command-result";
import { leaseFrom } from "./helpers/binary-asset-fixture";

/**
 * Set to a directory on btrfs to take real snapshots; elsewhere a recursive
 * copy of the idle fixture stands in for one.
 */
const btrfs = process.env["BRAIN_BTRFS_TEST_DIR"];
const domain = "live.example.org";
const env = {
  BRAIN_BACKUP_KEY: Buffer.alloc(32, 2).toString("base64url"),
  BRAIN_ENCRYPTION_KEY: "x".repeat(32),
};
let root: string;
let source: string;
let store: string;
let target: string;

const snapshotTree = btrfs
  ? snapshotSubvolume
  : async (from: string, to: string): Promise<void> => {
      await runProcessOrThrow(["cp", "-a", from, to]);
    };
// The brain runs: whoever asks about the source must hear that it is held.
const deps = {
  env,
  snapshotTree,
  findHolders: async (): Promise<number[]> => [4242],
};
const live = (
  flags: Record<string, string | boolean> = {},
  overrides: Partial<Omit<typeof deps, "env">> & {
    env?: NodeJS.ProcessEnv;
  } = {},
): Promise<CommandResult> =>
  runRecovery(
    "backup",
    source,
    [],
    { store, domain, live: true, ...flags },
    { ...deps, ...overrides },
  );
const git = (...args: string[]): Promise<string> =>
  runProcessOrThrow(
    [
      "git",
      "-c",
      "user.email=test@example.org",
      "-c",
      "user.name=Live",
      "-c",
      "commit.gpgsign=false",
      ...args,
    ],
    { cwd: join(source, "brain-data") },
  );
const objectPath = (dir: string, id: string): string =>
  join(dir, "brain-data/.git/objects", id.slice(0, 2), id.slice(2));

async function restored(): Promise<void> {
  const [id] = await readdir(store);
  if (!id) throw new Error("No completed point");
  const result = await runRecovery(
    "restore",
    root,
    [id],
    { store, domain, to: target },
    deps,
  );
  expect(result.success, result.message).toBe(true);
}

/** Nothing published, and no private copy left beside the instance. */
async function expectNothingLeft(): Promise<void> {
  expect(await readdir(store)).toEqual([]);
  expect((await readdir(root)).sort()).toEqual(["original", "store"]);
}

beforeEach(async () => {
  root = await mkdtemp(join(btrfs ?? tmpdir(), "brain-live-"));
  source = join(root, "original");
  store = join(root, "store");
  target = join(root, "replacement");
  await mkdir(store);
  if (btrfs) {
    await runProcessOrThrow(["btrfs", "subvolume", "create", source]);
  } else await mkdir(source);
  await mkdir(join(source, "data/auth"), { recursive: true });
  await mkdir(join(source, "brain-data"));
  await writeFile(
    join(source, "brain.yaml"),
    `brain: brain\nbundleContract: capability-bundles-v1\ndomain: ${domain}\nbundles: [core]\n`,
  );
  await writeFile(
    join(source, "package.json"),
    JSON.stringify({ dependencies: { "@rizom/brain": pkg.version } }),
  );
  await writeFile(join(source, "bun.lock"), "lockfile");
  // A migration client that closes late can delete the write-ahead log a later
  // connection of this process still writes to, so the instance gets copies.
  const fixture = await mkdtemp(join(tmpdir(), "brain-live-fixture-"));
  const storageDir = join(fixture, "auth");
  await mkdir(storageDir);
  const url = (name: string): string => `file:${join(fixture, `${name}.db`)}`;
  await new MigrationManager(createSilentLogger()).runAllMigrations({
    database: url("brain"),
    jobQueueDatabase: url("brain-jobs"),
    conversationDatabase: url("conversations"),
    runtimeStateDatabase: url("runtime-state"),
  });
  const auth = new AuthRuntimeDatabase({ storageDir });
  await auth.start();
  await auth.stop();
  for (const name of [
    "brain",
    "brain-jobs",
    "conversations",
    "runtime-state",
    "auth/auth",
  ]) {
    const reader = new Database(join(fixture, `${name}.db`), {
      readonly: true,
    });
    try {
      reader.run("VACUUM INTO ?", [join(source, "data", `${name}.db`)]);
    } finally {
      reader.close();
    }
  }
  await rm(fixture, { recursive: true, force: true });
  await git("init", "-q");
  await writeFile(join(source, "brain-data/note.md"), "committed");
  await git("add", "note.md");
  await git("commit", "-qm", "first");
});
afterEach(async () => rm(root, { recursive: true, force: true }));

test("backs up a running brain without touching its lease or its open databases", async () => {
  const path = join(source, "data/brain.db");
  await leaseFrom(path);
  const writer = new Database(path);
  try {
    writer.run("PRAGMA journal_mode=WAL");
    writer.run(
      "INSERT INTO entities (id,entityType,content,contentHash,metadata,created,updated) VALUES ('guide','note','only in the log','hash','{}',1,1)",
    );
    const result = await live();
    expect(result.success, result.message).toBe(true);
    expect(result.message).toContain("kept running");
    expect(writer.query("SELECT role FROM database_leases").all()).toEqual([
      { role: "brain" },
    ]);
  } finally {
    writer.close();
  }
  expect((await readdir(root)).sort()).toEqual(["original", "store"]);
  await restored();
  const copy = new Database(join(target, "data/brain.db"), { readonly: true });
  try {
    expect(
      copy.query("SELECT content FROM entities WHERE id='guide'").get(),
    ).toEqual({ content: "only in the log" });
    expect(copy.query("SELECT 1 FROM database_leases").get()).toBeNull();
  } finally {
    copy.close();
  }
}, 30000);

test("recovers a checkout caught mid-write and keeps the edit", async () => {
  await writeFile(join(source, "brain-data/note.md"), "edited");
  await git("add", "note.md");
  const staged = (await git("rev-parse", ":note.md")).trim();
  await rm(objectPath(source, staged), { force: true });
  await writeFile(objectPath(source, staged), "");
  const lock = join(source, "brain-data/.git/index.lock");
  await writeFile(lock, "");
  const result = await live();
  expect(result.success, result.message).toBe(true);
  // The live checkout is Git's to finish, not ours.
  expect(await Bun.file(lock).exists()).toBe(true);
  expect(await Bun.file(objectPath(source, staged)).exists()).toBe(true);
  await restored();
  const cwd = join(target, "brain-data");
  expect(await readFile(join(cwd, "note.md"), "utf8")).toBe("edited");
  expect(
    await runProcessOrThrow(["git", "status", "--porcelain"], { cwd }),
  ).toBe(" M note.md\n");
}, 30000);

test("recovers a checkout caught before its first commit", async () => {
  await rm(join(source, "brain-data/.git"), { recursive: true });
  await git("init", "-q");
  await git("add", "note.md");
  const staged = (await git("rev-parse", ":note.md")).trim();
  await rm(objectPath(source, staged), { force: true });
  await writeFile(objectPath(source, staged), "");
  const result = await live();
  expect(result.success, result.message).toBe(true);
  await restored();
  expect(await readFile(join(target, "brain-data/note.md"), "utf8")).toBe(
    "committed",
  );
}, 30000);

test("takes a fresh snapshot when the newest commit had not reached the disk", async () => {
  const head = (await git("rev-parse", "HEAD")).trim();
  const copies: string[] = [];
  const result = await live(
    {},
    {
      snapshotTree: async (from, to) => {
        await snapshotTree(from, to);
        copies.push(to);
        if (copies.length > 1) return;
        await rm(objectPath(to, head), { force: true });
        await writeFile(objectPath(to, head), "");
      },
    },
  );
  expect(result.success, result.message).toBe(true);
  expect(new Set(copies).size).toBe(2);
  await restored();
  const cwd = join(target, "brain-data");
  expect(
    (await runProcessOrThrow(["git", "rev-parse", "HEAD"], { cwd })).trim(),
  ).toBe(head);
}, 30000);

test("refuses a checkout whose committed history lost an object", async () => {
  const blob = (await git("rev-parse", "HEAD:note.md")).trim();
  await runProcessOrThrow(["chmod", "u+w", objectPath(source, blob)]);
  await truncate(objectPath(source, blob), 0);
  const result = await live();
  expect(result.success).toBe(false);
  expect(result.message).toContain("Git history failed verification");
  await expectNothingLeft();
}, 30000);

test("keeps a note under any name its file system takes", async () => {
  const names = ["2026: Q1 plan.md", "a\\b.md", "two\nlines.md", "..."];
  await mkdir(join(source, "brain-data/C:"));
  for (const name of names)
    await writeFile(join(source, "brain-data/C:", name), name);
  const result = await live();
  expect(result.success, result.message).toBe(true);
  await restored();
  const copy = join(target, "brain-data/C:");
  expect((await readdir(copy)).sort()).toEqual([...names].sort());
  for (const name of names)
    expect(await readFile(join(copy, name), "utf8")).toBe(name);
}, 30000);

test("keeps links in the content as links, and never what they lead to", async () => {
  const outside = join(root, "original-secrets");
  await mkdir(outside);
  await writeFile(join(outside, "private.md"), "not the brain's");
  const content = join(source, "brain-data");
  const links = {
    "alias.md": "note.md",
    gone: "never/was.md",
    shared: outside,
  };
  for (const [name, leadsTo] of Object.entries(links))
    await symlink(leadsTo, join(content, name));
  await git("add", "-A");
  await git("commit", "-qm", "links");
  const result = await live();
  expect(result.success, result.message).toBe(true);
  await restored();
  const cwd = join(target, "brain-data");
  for (const [name, leadsTo] of Object.entries(links))
    expect(await readlink(join(cwd, name))).toBe(leadsTo);
  expect(
    await runProcessOrThrow(["git", "status", "--porcelain"], { cwd }),
  ).toBe("");
  expect(await readdir(outside)).toEqual(["private.md"]);
}, 30000);

test("names what it cannot keep", async () => {
  const refusal = async (path: string, make: string): Promise<string> => {
    await runProcessOrThrow(["bash", "-c", make], { cwd: source });
    const result = await live();
    expect(result.success, path).toBe(false);
    await runProcessOrThrow(["bash", "-c", `rm -rf -- ${path}`], {
      cwd: source,
    });
    await expectNothingLeft();
    return result.message ?? "";
  };
  expect(
    await refusal(
      "brain-data/.git/refs/alias",
      "ln -s heads brain-data/.git/refs/alias",
    ),
  ).toContain(
    "Backup refuses the link brain-data/.git/refs/alias: put what it leads to in its place.",
  );
  expect(
    await refusal("src", "mkdir src && ln -s /srv/site src/site"),
  ).toContain(
    "Backup refuses the link src/site: put what it leads to in its place.",
  );
  expect(await refusal("brain-data/pipe", "mkfifo brain-data/pipe")).toContain(
    "Backup refuses brain-data/pipe: it is not a file, a directory or a link.",
  );
  // Linux names a file in bytes; these are Latin-1, not text.
  expect(
    await refusal(
      "brain-data/$'caf\\xe9.md'",
      "touch brain-data/$'caf\\xe9.md'",
    ),
  ).toContain(
    "Backup cannot read brain-data/caf\uFFFD.md: its name is not UTF-8.",
  );
  expect(
    await refusal("brain-data/latin", "ln -s $'caf\\xe9.md' brain-data/latin"),
  ).toContain(
    "Backup refuses the link brain-data/latin: its target is not UTF-8.",
  );
}, 60000);

test("refuses while offline maintenance rewrites the database", async () => {
  await leaseFrom(join(source, "data/brain.db"), { role: "maintenance" });
  const result = await live();
  expect(result.success).toBe(false);
  expect(result.message).toContain("maintenance");
  await expectNothingLeft();
}, 30000);

test("needs exactly one of --stopped and --live, and a store outside the instance", async () => {
  expect((await live({ stopped: true })).message).toContain("--live");
  await mkdir(join(source, "store"));
  const inside = await live({ store: join(source, "store") });
  expect(inside.success).toBe(false);
  expect(inside.message).toContain("outside the instance");
  await expectNothingLeft();
});

test("says what a live backup needs when the instance is no btrfs subvolume", async () => {
  if (btrfs) {
    // A plain directory on btrfs cannot be snapshotted either.
    source = join(root, "plain");
    await mkdir(source);
  }
  const result = await live({}, { snapshotTree: snapshotSubvolume });
  expect(result.success).toBe(false);
  expect(result.message).toContain("btrfs subvolume");
  expect(result.message).toContain("--stopped");
  expect(await readdir(store)).toEqual([]);
});

/** Rearrange the fixture as a deployed server keeps it. */
async function deploy(): Promise<string> {
  const runtime = join(root, "app");
  await mkdir(runtime);
  // Copied: a rename cannot leave the subvolume.
  for (const name of ["package.json", "bun.lock"]) {
    await copyFile(join(source, name), join(runtime, name));
    await rm(join(source, name));
  }
  await mkdir(join(source, "brain-runtime"));
  await rename(join(source, "data/auth"), join(source, "brain-runtime/auth"));
  await rename(join(source, "data"), join(source, "brain-state"));
  await mkdir(join(source, "brain-state/backups/predeploy-1"), {
    recursive: true,
  });
  await mkdir(join(source, "brain-config"));
  return runtime;
}

test("backs up a deployed brain from its volume, with the image's package files", async () => {
  const runtime = await deploy();
  await leaseFrom(join(source, "brain-state/brain.db"));
  const before = await readdir(source, { recursive: true });
  const result = await live(
    { runtime },
    { env: { ...env, XDG_DATA_HOME: "/data" } },
  );
  expect(result.success, result.message).toBe(true);
  // Only SQLite may have removed its own logs meanwhile; we moved nothing.
  expect(before).toEqual(
    expect.arrayContaining(await readdir(source, { recursive: true })),
  );
  await restored();
  expect(await readdir(join(target, "data"))).not.toContain("backups");
  expect(await Bun.file(join(target, "data/auth/auth.db")).exists()).toBe(true);
  expect(await readFile(join(target, "brain-data/note.md"), "utf8")).toBe(
    "committed",
  );
}, 30000);

test("leaves a deployed brain's uploads out, and says so", async () => {
  const runtime = await deploy();
  const uploads = join(source, "brain-runtime/upload/uploads");
  await mkdir(uploads, { recursive: true });
  await writeFile(join(uploads, "photo.png"), "temporary");
  const result = await live({ runtime });
  expect(result.success, result.message).toBe(true);
  expect(result.message).toContain("Uploads were not captured: 1 file(s)");
  expect(await readFile(join(uploads, "photo.png"), "utf8")).toBe("temporary");
  await restored();
  expect(await readdir(join(target, "data"))).not.toContain("upload");
}, 30000);

const homeserverConfig = `[global]
server_name = "${domain}"
registration_token = "${"r".repeat(43)}"

[[global.identity_provider]]
client_secret = "${"c".repeat(43)}"
`;

/** A deployed brain with the Matrix bundle, its homeserver in use. */
async function deployHomeserver(): Promise<string> {
  const runtime = await deploy();
  const yaml = join(source, "brain.yaml");
  await writeFile(
    yaml,
    (await readFile(yaml, "utf8")).replace("[core]", "[core, matrix]"),
  );
  const matrix = join(source, "brain-matrix");
  const files = {
    "tuwunel.toml": homeserverConfig,
    "db/CURRENT": "MANIFEST-000005\n",
    "db/MANIFEST-000005": "tables",
    "db/000004.log": "newest messages",
    "db/media/AbC_1-": "photo",
    "backup/meta/1": "predeploy",
    "backup-media/AbC_1-": "photo",
    "db.replaced-20261201T010203Z/CURRENT": "earlier",
    ".started-config.sha256": "hash",
    "../brain-state/matrix-devices/ann/store.db": "one-time keys",
  };
  await Promise.all(
    Object.entries(files).map(([path, text]) =>
      Bun.write(join(matrix, path), text),
    ),
  );
  return runtime;
}

test("backs up a deployed brain's Matrix homeserver from the same instant", async () => {
  const runtime = await deployHomeserver();
  const result = await live({ runtime });
  expect(result.success, result.message).toBe(true);
  await restored();
  const matrix = join(target, "matrix");
  expect((await readdir(matrix)).sort()).toEqual(["db", "tuwunel.toml"]);
  expect(await readFile(join(matrix, "db/000004.log"), "utf8")).toBe(
    "newest messages",
  );
  expect(await readFile(join(matrix, "db/media/AbC_1-"), "utf8")).toBe("photo");
  // The brain's own devices make themselves anew: an old store would give out
  // its one-time keys a second time.
  expect(await readdir(join(target, "data"))).not.toContain("matrix-devices");
  // The restored homeserver signs everyone out before it answers.
  const config = await readFile(join(matrix, "tuwunel.toml"), "utf8");
  expect(config).toContain("query raw clear token_userdeviceid --confirm");
  expect(config).toContain(homeserverConfig.trimEnd());
  expect(
    await readFile(join(source, "brain-matrix/tuwunel.toml"), "utf8"),
  ).toBe(homeserverConfig);
}, 30000);

test.each([
  ["its configuration", "tuwunel.toml"],
  ["its database", "db"],
  ["the list of its tables", "db/MANIFEST-000005"],
])(
  "refuses a homeserver without %s",
  async (_name, path) => {
    const runtime = await deployHomeserver();
    await rm(join(source, "brain-matrix", path), { recursive: true });
    const result = await live({ runtime });
    expect(result.success).toBe(false);
    expect(result.message).toContain("Matrix homeserver");
    expect(await readdir(store)).toEqual([]);
  },
  30000,
);

test("names homeserver files it does not know", async () => {
  const runtime = await deployHomeserver();
  await writeFile(join(source, "brain-matrix/ledger"), "unknown");
  const result = await live({ runtime });
  expect(result.success).toBe(false);
  expect(result.message).toContain("brain-matrix/ledger");
  expect(await readdir(store)).toEqual([]);
}, 30000);

test("names deployed storage it does not know instead of leaving it out", async () => {
  const runtime = await deploy();
  await mkdir(join(source, "brain-runtime/ledger"));
  const result = await live({ runtime });
  expect(result.success).toBe(false);
  expect(result.message).toContain("brain-runtime/ledger");
  await rm(join(source, "brain-runtime/ledger"), { recursive: true });
  await mkdir(join(source, "brain-extra"));
  expect((await live({ runtime })).message).toContain("brain-extra");
  expect(await readdir(store)).toEqual([]);
}, 30000);

test("takes --runtime only with --live", async () => {
  const result = await live({ live: false, stopped: true, runtime: root });
  expect(result.success).toBe(false);
  expect(result.message).toContain("--runtime");
});

test.skipIf(!btrfs)(
  "refuses content in a subvolume of its own, which a snapshot leaves out",
  async () => {
    const content = join(source, "brain-data");
    await rm(content, { recursive: true });
    await runProcessOrThrow(["btrfs", "subvolume", "create", content]);
    await writeFile(join(content, "note.md"), "would be missing");
    const result = await live();
    expect(result.success).toBe(false);
    expect(result.message).toContain("brain-data");
    await expectNothingLeft();
  },
  30000,
);

test("checks individual instance files as well as directories for separate mounts", () => {
  const mounted = [
    "brain.yaml",
    "package.json",
    "bun.lock",
    ".gitignore",
    ".env.schema",
    "tsconfig.json",
    "data/auth",
    "brain-state/brain.db",
    "brain-runtime/auth",
    "brain-data/note.md",
    "src/theme.css",
    "seed-content",
    "brain-matrix/db",
  ];
  const info = [...mounted, "node_modules", "scratch/log.txt"]
    .map((path) => `36 35 98:0 / /srv/brain/${path} rw - btrfs /dev/sdb rw`)
    .join("\n");
  expect(mountsBelow(info, "/srv/brain")).toEqual(mounted);
});

test("cannot verify a live snapshot without its mount table", () => {
  expect(() => mountsBelow("", "/srv/brain")).toThrow("mount table");
});

test("finds mounts below the instance, with escaped paths", () => {
  const line = (path: string): string =>
    `36 35 98:0 / ${path} rw,noatime shared:1 - btrfs /dev/sdb rw`;
  const info = [
    line("/"),
    line("/srv/my\\040brain"),
    line("/srv/my\\040brain/brain-data"),
    line("/srv/my\\040brain-two/data"),
  ].join("\n");
  expect(mountsBelow(info, "/srv/my brain")).toEqual(["brain-data"]);
  expect(mountsBelow(info, "/srv/other")).toEqual([]);
});

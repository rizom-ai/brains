import { afterEach, describe, expect, it, spyOn } from "bun:test";
import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import {
  acquireDatabaseLease,
  computeAssetDigest,
  createAssetRef,
  DatabaseLeaseConflictError,
  openOfflineEntityDatabase,
  readDatabaseLeases,
  type DatabaseLeaseRecord,
} from "@brains/entity-service";
import { computeContentHash } from "@brains/utils/hash";
import { z } from "@brains/utils/zod";
import { runAssetsMigrate } from "../src/commands/assets-migrate";
import { runAssetsVerify } from "../src/commands/assets-verify";
import {
  dataUrl,
  fixture,
  GIF,
  leaseFrom,
  mainEraFixture,
  PNG,
  removeFixtures,
  stopped,
  walBytes,
} from "./helpers/binary-asset-fixture";
import {
  BINARY_ASSET_KINDS,
  IMAGE_ASSET_KIND,
} from "../src/lib/binary-asset-kinds";
import { planBinaryAssetMigration } from "../src/lib/binary-asset-migration-plan";
import { runBinaryAssetMigration } from "../src/lib/binary-asset-migration-run";

afterEach(removeFixtures);

/** One row's stored content. */
async function inlineContent(path: string, id: string): Promise<string> {
  const client = openOfflineEntityDatabase(path).client;
  try {
    const result = await client.execute({
      sql: "SELECT content FROM entities WHERE id = ?",
      args: [id],
    });
    return String(result.rows[0]?.["content"]);
  } finally {
    client.close();
  }
}

/** Every lease left on a database. */
async function leasesOn(path: string): Promise<DatabaseLeaseRecord[]> {
  const client = openOfflineEntityDatabase(path).client;
  try {
    return await readDatabaseLeases(client);
  } finally {
    client.close();
  }
}

const manifestSchema = z.object({
  runs: z.array(
    z.object({ entries: z.array(z.record(z.string(), z.unknown())) }),
  ),
});

describe("planBinaryAssetMigration for images", () => {
  it("reports what migrating every inline image would do", async () => {
    const path = await fixture(
      [
        ["cover", dataUrl("png", PNG)],
        ["cover-copy", dataUrl("png", PNG)],
        ["avatar", dataUrl("gif", GIF)],
        ["logo", dataUrl("svg+xml", Buffer.from("<svg/>"))],
        ["broken", "data:image/png;base64,@@@@"],
        ["done", `asset://sha256/${"b".repeat(64)}`],
      ],
      ["cover", "logo"],
    );
    const client = openOfflineEntityDatabase(path).client;
    try {
      const plan = await planBinaryAssetMigration(client, IMAGE_ASSET_KIND, {
        databaseBytes: 1000,
      });

      expect(plan).toMatchObject({
        inlineRows: 5,
        ready: 3,
        blocked: [
          { id: "broken", reason: "malformed" },
          { id: "logo", reason: "svg" },
        ],
        alreadyMigrated: 1,
        uniqueDigests: 2,
        duplicateRows: 1,
        alreadyStoredDigests: 0,
        bytesToStore: PNG.byteLength + GIF.byteLength,
        ftsRows: 2,
        contentHashChanges: 3,
      });
      const inlineBytes =
        2 * dataUrl("png", PNG).length + dataUrl("gif", GIF).length;
      expect(plan.inlineBytesFreed).toBe(inlineBytes);
      const afterMigration = 1000 + PNG.byteLength + GIF.byteLength;
      expect(plan.disk).toEqual({
        databaseBytes: 1000,
        backupBytes: 1000,
        afterMigrationBytes: afterMigration,
        vacuumBytes: afterMigration - inlineBytes,
        peakBytes: 1000 + afterMigration + (afterMigration - inlineBytes),
      });
    } finally {
      client.close();
    }
  });

  it("counts bytes already stored as assets as nothing to store", async () => {
    const path = await fixture([["cover", dataUrl("png", PNG)]]);
    const client = openOfflineEntityDatabase(path).client;
    try {
      await client.execute(
        "INSERT INTO asset_uploads (upload_id, created) VALUES ('u', 1)",
      );
      await client.execute({
        sql: "INSERT INTO assets (digest, upload_id, size_bytes, chunk_count, created) VALUES (?, 'u', ?, 1, 1)",
        args: [computeAssetDigest(PNG), PNG.byteLength],
      });

      const plan = await planBinaryAssetMigration(client, IMAGE_ASSET_KIND, {
        databaseBytes: 0,
      });

      expect(plan.alreadyStoredDigests).toBe(1);
      expect(plan.bytesToStore).toBe(0);
    } finally {
      client.close();
    }
  });
});

describe("assets:migrate", () => {
  it("passes a dry-run with no blockers", async () => {
    const path = await fixture([["cover", dataUrl("png", PNG)]]);

    const result = await runAssetsMigrate(
      "/",
      { database: path, dryRun: true },
      stopped,
    );

    expect(result.success).toBe(true);
    expect(result.message).toContain("1 inline image(s): 1 ready, 0 blocked");
  });

  it("fails a dry-run that finds blockers, naming each row", async () => {
    const path = await fixture([
      ["cover", dataUrl("png", PNG)],
      ["logo", dataUrl("svg+xml", Buffer.from("<svg/>"))],
    ]);

    const result = await runAssetsMigrate(
      "/",
      { database: path, dryRun: true },
      stopped,
    );

    expect(result.success).toBe(false);
    expect(result.message).toContain("logo: svg");
    expect(result.message).toContain("svg: ");
  });

  it("refuses a remote database", async () => {
    const result = await runAssetsMigrate(
      "/",
      { database: "libsql://brain.example.com", dryRun: true },
      stopped,
    );

    expect(result.success).toBe(false);
    expect(result.message).toContain("local");
  });

  it("refuses a database that does not exist", async () => {
    const result = await runAssetsMigrate(
      "/",
      { database: "/nonexistent/brain.db", dryRun: true },
      stopped,
    );

    expect(result.success).toBe(false);
    expect(result.message).toContain("/nonexistent/brain.db");
  });

  it("refuses while another process holds the database open", async () => {
    const path = await fixture([]);

    const result = await runAssetsMigrate(
      "/",
      { database: path, dryRun: true },
      { findHolders: async (): Promise<number[]> => [4242] },
    );

    expect(result.success).toBe(false);
    expect(result.message).toContain("4242");
  });

  it("refuses while a brain in another container renews its lease, naming it", async () => {
    const path = await fixture([["cover", dataUrl("png", PNG)]]);
    await leaseFrom(path, { hostname: "3f2a9c1b7d0e", pid: 41 });

    const result = await runAssetsMigrate(
      "/",
      { database: path, ignoreStaleHeartbeat: true },
      stopped,
    );

    expect(result.success).toBe(false);
    expect(result.message).toContain("process 41 on host 3f2a9c1b7d0e");
    expect(result.message).toContain("Stop the brain first");
    expect(result.message).not.toContain("--ignore-stale-heartbeat");
    expect(await inlineContent(path, "cover")).toStartWith("data:");
  });

  it("refuses a lease a crash left until told to ignore it", async () => {
    const path = await fixture([["cover", dataUrl("png", PNG)]]);
    await leaseFrom(path, { hostname: "crashed-container", ageMs: 3_600_000 });

    const refused = await runAssetsMigrate("/", { database: path }, stopped);

    expect(refused.success).toBe(false);
    expect(refused.message).toContain("crashed-container");
    expect(refused.message).toContain("--ignore-stale-heartbeat");

    const migrated = await runAssetsMigrate(
      "/",
      {
        database: path,
        ignoreStaleHeartbeat: true,
        manifest: join(dirname(path), "manifest.json"),
      },
      stopped,
    );

    expect(migrated.success).toBe(true);
    expect(await inlineContent(path, "cover")).toStartWith("asset://");
  });

  it("holds a maintenance lease for the run, so a brain cannot start", async () => {
    const path = await fixture([["cover", dataUrl("png", PNG)]]);
    let during: DatabaseLeaseRecord[] = [];
    let brainStart: unknown;

    const result = await runAssetsMigrate(
      "/",
      { database: path, manifest: join(dirname(path), "manifest.json") },
      stopped,
      async (connection) => {
        during = await readDatabaseLeases(connection.client);
        const brain = openOfflineEntityDatabase(path).client;
        try {
          brainStart = await acquireDatabaseLease(brain, {
            role: "brain",
          }).then(
            () => undefined,
            (error: unknown) => error,
          );
        } finally {
          brain.close();
        }
      },
    );

    expect(result.success).toBe(true);
    expect(during).toHaveLength(1);
    expect(during[0]).toMatchObject({
      role: "maintenance",
      command: "assets:migrate",
      pid: process.pid,
    });
    expect(brainStart).toBeInstanceOf(DatabaseLeaseConflictError);
    expect(String(brainStart)).toContain("assets:migrate");
    expect(await leasesOn(path)).toEqual([]);
  });

  it("refuses when it cannot tell whether the app is stopped", async () => {
    const path = await fixture([]);

    const result = await runAssetsMigrate(
      "/",
      { database: path, dryRun: true },
      { findHolders: async (): Promise<undefined> => undefined },
    );

    expect(result.success).toBe(false);
    expect(result.message).toContain("cannot confirm");
  });

  it("migrates every inline image and records it in the manifest", async () => {
    const path = await fixture(
      [
        ["cover", dataUrl("png", PNG)],
        ["cover-copy", dataUrl("png", PNG)],
        ["avatar", dataUrl("gif", GIF)],
      ],
      ["cover"],
    );
    const manifestPath = join(dirname(path), "manifest.json");

    const result = await runAssetsMigrate(
      "/",
      { database: path, manifest: manifestPath },
      stopped,
    );

    expect(result.success).toBe(true);
    expect(result.message).toContain("Migrated 3 image(s)");
    const client = openOfflineEntityDatabase(path).client;
    try {
      const rows = await client.execute(
        "SELECT id, content FROM entities WHERE entityType = 'image' ORDER BY id",
      );
      expect(rows.rows.map((row) => String(row["content"]))).toEqual([
        createAssetRef(computeAssetDigest(GIF)),
        createAssetRef(computeAssetDigest(PNG)),
        createAssetRef(computeAssetDigest(PNG)),
      ]);
      expect(
        Number(
          (await client.execute("SELECT COUNT(*) FROM entity_fts"))
            .rows[0]?.[0],
        ),
      ).toBe(0);
    } finally {
      client.close();
    }
    const manifestText = await readFile(manifestPath, "utf8");
    expect(manifestText).not.toContain("base64");
    const manifest = manifestSchema.parse(JSON.parse(manifestText));
    expect(manifest.runs).toHaveLength(1);
    expect(manifest.runs[0]?.entries).toContainEqual({
      entityType: "image",
      id: "cover",
      outcome: "migrated",
      oldContentHash: "hash-cover",
      newContentHash: computeContentHash(
        createAssetRef(computeAssetDigest(PNG)),
      ),
      digest: computeAssetDigest(PNG),
      mediaType: "image/png",
      sizeBytes: PNG.byteLength,
    });
  });

  it("migrates a markdown seed's row, which keeps its file's newline", async () => {
    // As import stored an image from a `.md` file: its data URL, then "\n".
    const path = await fixture([["seed", `${dataUrl("png", PNG)}\n`]]);

    const result = await runAssetsMigrate(
      "/",
      { database: path, manifest: join(dirname(path), "manifest.json") },
      stopped,
    );

    expect(result.success).toBe(true);
    const client = openOfflineEntityDatabase(path).client;
    try {
      const rows = await client.execute(
        "SELECT content FROM entities WHERE id = 'seed'",
      );
      expect(String(rows.rows[0]?.["content"])).toBe(
        createAssetRef(computeAssetDigest(PNG)),
      );
    } finally {
      client.close();
    }
  });

  it("migrates a completed image whose bytes equal the old placeholder as an ordinary asset", async () => {
    // PNG is the very 1x1 the pending placeholder held; this image is complete.
    const path = await fixture([["tiny", dataUrl("png", PNG)]]);
    const manifestPath = join(dirname(path), "manifest.json");

    const result = await runAssetsMigrate(
      "/",
      { database: path, manifest: manifestPath },
      stopped,
    );

    expect(result.success).toBe(true);
    const manifest = manifestSchema.parse(
      JSON.parse(await readFile(manifestPath, "utf8")),
    );
    expect(manifest.runs[0]?.entries).toContainEqual(
      expect.objectContaining({ id: "tiny", outcome: "migrated" }),
    );
    const client = openOfflineEntityDatabase(path).client;
    try {
      const rows = await client.execute(
        "SELECT content FROM entities WHERE id = 'tiny'",
      );
      expect(String(rows.rows[0]?.["content"])).toBe(
        createAssetRef(computeAssetDigest(PNG)),
      );
    } finally {
      client.close();
    }
  });

  it("leaves no write-ahead log behind once it has migrated", async () => {
    const path = await fixture([
      ["cover", dataUrl("png", PNG)],
      ["avatar", dataUrl("gif", GIF)],
    ]);

    const result = await runAssetsMigrate(
      "/",
      { database: path, manifest: join(dirname(path), "manifest.json") },
      stopped,
    );

    expect(result.success).toBe(true);
    // The command owns the only connection: it checkpoints and truncates the
    // log before it closes, so the database file holds every write.
    expect(await walBytes(path)).toBe(0);
  });

  it("records the rows a failing run committed, and its error, in the manifest", async () => {
    const path = await fixture([["cover", dataUrl("png", PNG)]]);
    const manifestPath = join(dirname(path), "manifest.json");

    const result = await runAssetsMigrate(
      "/",
      { database: path, manifest: manifestPath },
      stopped,
      async (_connection, entries) => {
        entries.push({
          entityType: "image",
          id: "cover",
          outcome: "changed",
          oldContentHash: "hash-cover",
        });
        throw new Error("disk full");
      },
    );

    expect(result.success).toBe(false);
    expect(result.message).toContain("disk full");
    expect(result.message).toContain(manifestPath);
    const run = z
      .object({
        runs: z.array(
          z.object({
            entries: z.array(z.record(z.string(), z.unknown())),
            error: z.string(),
          }),
        ),
      })
      .parse(JSON.parse(await readFile(manifestPath, "utf8"))).runs[0];
    expect(run?.entries).toEqual([
      {
        entityType: "image",
        id: "cover",
        outcome: "changed",
        oldContentHash: "hash-cover",
      },
    ]);
    expect(run?.error).toContain("disk full");
  });

  it("skips completed rows on a rerun and appends the run", async () => {
    const path = await fixture([["cover", dataUrl("png", PNG)]]);
    const manifestPath = join(dirname(path), "manifest.json");
    await runAssetsMigrate(
      "/",
      { database: path, manifest: manifestPath },
      stopped,
    );

    const rerun = await runAssetsMigrate(
      "/",
      { database: path, manifest: manifestPath },
      stopped,
    );

    expect(rerun.success).toBe(true);
    expect(rerun.message).toContain("Migrated 0 image(s)");
    const manifest = manifestSchema.parse(
      JSON.parse(await readFile(manifestPath, "utf8")),
    );
    expect(manifest.runs.map((run) => run.entries.length)).toEqual([1, 0]);
  });

  it("refuses to migrate while any image is blocked, writing nothing", async () => {
    const path = await fixture([
      ["cover", dataUrl("png", PNG)],
      ["logo", dataUrl("svg+xml", Buffer.from("<svg/>"))],
    ]);

    const result = await runAssetsMigrate("/", { database: path }, stopped);

    expect(result.success).toBe(false);
    expect(result.message).toContain("logo: svg");
    const client = openOfflineEntityDatabase(path).client;
    try {
      const cover = await client.execute(
        "SELECT content FROM entities WHERE id = 'cover'",
      );
      expect(String(cover.rows[0]?.["content"])).toStartWith("data:");
    } finally {
      client.close();
    }
  });

  it("brings a database written by main to the staged schema before migrating", async () => {
    const path = await mainEraFixture([["cover", dataUrl("png", PNG)]]);

    const preview = await runAssetsMigrate(
      "/",
      { database: path, dryRun: true },
      stopped,
    );
    const result = await runAssetsMigrate("/", { database: path }, stopped);

    expect(preview.success).toBe(true);
    expect(result.success).toBe(true);
    expect(result.message).toContain("Migrated 1 image(s)");
  });

  it("migrates around images awaiting their bytes and clears an old placeholder", async () => {
    const path = await fixture([
      ["cover", dataUrl("png", PNG)],
      ["pending", ""],
      // A failed image written while pending images held a 1x1 placeholder.
      ["failed", dataUrl("png", PNG)],
      // A regeneration that failed over an existing image keeps its bytes.
      ["failed-real", dataUrl("gif", GIF)],
    ]);
    const client = openOfflineEntityDatabase(path).client;
    try {
      await client.execute(
        "UPDATE entities SET metadata = json_object('status', 'pending') WHERE id = 'pending'",
      );
      await client.execute(
        "UPDATE entities SET metadata = json_object('status', 'failed', 'format', 'png', 'width', 1, 'height', 1) WHERE id = 'failed'",
      );
      await client.execute(
        "UPDATE entities SET metadata = json_object('status', 'failed') WHERE id = 'failed-real'",
      );
    } finally {
      client.close();
    }
    const manifest = join(dirname(path), "manifest.json");

    const dryRun = await runAssetsMigrate(
      "/",
      { database: path, dryRun: true },
      stopped,
    );
    expect(dryRun.success).toBe(true);
    expect(dryRun.message).toContain("2 inline image(s): 2 ready, 0 blocked");
    expect(dryRun.message).toContain(
      "2 image(s) awaiting their bytes; 1 old placeholder to clear.",
    );

    const migration = await runAssetsMigrate(
      "/",
      { database: path, manifest },
      stopped,
    );
    expect(migration.success).toBe(true);
    const entries = manifestSchema.parse(
      JSON.parse(await readFile(manifest, "utf8")),
    ).runs[0]?.entries;
    expect(entries).toContainEqual(
      expect.objectContaining({ id: "failed", outcome: "cleared" }),
    );
    expect(entries).toContainEqual(
      expect.objectContaining({ id: "failed-real", outcome: "migrated" }),
    );
    const after = openOfflineEntityDatabase(path).client;
    try {
      const failed = await after.execute(
        "SELECT content, metadata FROM entities WHERE id = 'failed'",
      );
      expect(failed.rows[0]?.["content"]).toBe("");
      expect(JSON.parse(String(failed.rows[0]?.["metadata"]))).toEqual({
        status: "failed",
      });
    } finally {
      after.close();
    }

    const verify = await runAssetsVerify("/", { database: path }, stopped);
    expect(verify.success).toBe(true);
  });
});

describe("assets:migrate write-ahead log", () => {
  // The work is long by nature: fewer or smaller rows stay under the limit
  // even when FTS5 folds segments on its own. It takes about a second
  // alone; 30 s leaves a loaded machine room without hiding a hang.
  it("keeps the log within one row's work while it runs, full-text compaction included", async () => {
    // High-entropy images, each indexed for full-text search as inline
    // storage indexed it: its data URL tokenized whole. Enough rows that
    // FTS5 would fold earlier rows' segments into a later row's removal.
    const rows = Array.from({ length: 16 }, (_, index): [string, string] => [
      `image-${index}`,
      dataUrl(
        "png",
        Buffer.concat([PNG.subarray(0, 33), randomBytes(384 * 1024)]),
      ),
    ]);
    const path = await fixture(rows);
    const client = openOfflineEntityDatabase(path).client;
    try {
      for (const [id, content] of rows) {
        await client.execute({
          sql: "INSERT INTO entity_fts (entity_id, entity_type, content) VALUES (?, 'image', ?)",
          args: [id, content],
        });
      }
      await client.execute("PRAGMA wal_checkpoint(TRUNCATE)");
    } finally {
      client.close();
    }
    const largestRow = Math.max(...rows.map(([, content]) => content.length));
    // The run collects garbage around every row to hold memory down, which
    // is most of its time and nothing the log's size depends on.
    const collect = spyOn(Bun, "gc").mockImplementation(() => 0);
    // SQLite reuses the log's file from its start and never shrinks it until
    // the run closes, so its size after the last row is the largest it had.
    let peak = 0;

    const result = await runAssetsMigrate(
      "/",
      { database: path, manifest: join(dirname(path), "manifest.json") },
      stopped,
      async (connection, entries) => {
        await runBinaryAssetMigration(connection, BINARY_ASSET_KINDS, entries);
        peak = await walBytes(path);
      },
    ).finally(() => collect.mockRestore());

    expect(result.success).toBe(true);
    // The automatic checkpoint threshold (1,000 pages of 4 KiB) plus one
    // row's transaction, whose removal from the full-text index writes
    // about as much as the row holds: never the whole run's work.
    expect(peak).toBeGreaterThan(0);
    expect(peak).toBeLessThan(4 * 1024 * 1024 + 2 * largestRow);
  }, 30_000);
});

describe("assets:migrate full-text settings", () => {
  const settings = async (path: string): Promise<Array<[string, number]>> => {
    const client = openOfflineEntityDatabase(path).client;
    try {
      const result = await client.execute(
        "SELECT k, v FROM entity_fts_config ORDER BY k",
      );
      return result.rows.map((row) => [String(row["k"]), Number(row["v"])]);
    } finally {
      client.close();
    }
  };
  const prepare = async (statements: string[]): Promise<string> => {
    const path = await fixture([["inline", dataUrl("png", PNG)]], ["inline"]);
    const client = openOfflineEntityDatabase(path).client;
    try {
      await client.execute(
        "INSERT INTO entity_fts (entity_id, entity_type, content) VALUES ('note', 'note', 'durable words')",
      );
      for (const statement of statements) await client.execute(statement);
    } finally {
      client.close();
    }
    return path;
  };
  const migrate = (path: string): ReturnType<typeof runAssetsMigrate> =>
    runAssetsMigrate(
      "/",
      { database: path, manifest: join(dirname(path), "manifest.json") },
      stopped,
    );

  it("leaves the index's settings as it found them and its other rows searchable", async () => {
    const path = await prepare([]);
    const before = await settings(path);

    expect((await migrate(path)).success).toBe(true);

    expect(await settings(path)).toEqual(before);
    const client = openOfflineEntityDatabase(path).client;
    try {
      const found = await client.execute(
        "SELECT entity_id FROM entity_fts WHERE entity_fts MATCH 'durable'",
      );
      expect(found.rows.map((row) => row["entity_id"])).toEqual(["note"]);
    } finally {
      client.close();
    }
  });

  it("keeps a brain's own merge settings", async () => {
    const path = await prepare([
      "INSERT INTO entity_fts(entity_fts, rank) VALUES('automerge', 8)",
    ]);

    expect((await migrate(path)).success).toBe(true);

    expect(await settings(path)).toEqual([
      ["automerge", 8],
      ["version", 4],
    ]);
  });

  it("removes the suspended settings an interrupted run left behind", async () => {
    const path = await prepare([
      "INSERT INTO entity_fts(entity_fts, rank) VALUES('automerge', 0)",
      "INSERT INTO entity_fts(entity_fts, rank) VALUES('crisismerge', 1999)",
    ]);

    expect((await migrate(path)).success).toBe(true);

    expect(await settings(path)).toEqual([["version", 4]]);
  });
});

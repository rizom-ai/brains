import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openOfflineEntityDatabase } from "@brains/entity-service";
import { migrateEntities } from "@brains/entity-service/migrate";
import { createSilentLogger } from "@brains/test-utils";

export const PNG: Buffer = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);
// A second, distinct image: a GIF header is enough to describe it.
export const GIF: Buffer = Buffer.from(
  "R0lGODlhAQABAIAAAP///wAAACwAAAAAAQABAAACAkQBADs=",
  "base64",
);
export const dataUrl = (type: string, bytes: Buffer): string =>
  `data:image/${type};base64,${bytes.toString("base64")}`;

/** A small, real PDF: its signature, one page, and its end marker. */
export const PDF: Buffer = Buffer.from(
  "%PDF-1.4\n1 0 obj << /Type /Pages /Count 1 >> endobj\n%%EOF\n",
);
export const pdfDataUrl = (bytes: Buffer): string =>
  `data:application/pdf;base64,${bytes.toString("base64")}`;

const directories: string[] = [];

/** Remove every database a test created; call from afterEach. */
export async function removeFixtures(): Promise<void> {
  await Promise.all(
    directories.splice(0).map((path) => rm(path, { recursive: true })),
  );
}

/**
 * A stopped app's entity database with inline binaries in every state:
 * images unless a row names another type, with the metadata it gives.
 */
export async function fixture(
  rows: Array<
    | [id: string, content: string]
    | [
        id: string,
        content: string,
        entityType: string,
        metadata?: Record<string, unknown>,
      ]
  >,
  fts: string[] = [],
): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), "assets-migrate-"));
  directories.push(directory);
  const path = join(directory, "brain.db");
  await migrateEntities({ url: `file:${path}` }, createSilentLogger());
  const client = openOfflineEntityDatabase(path).client;
  try {
    await client.execute(
      "CREATE VIRTUAL TABLE IF NOT EXISTS entity_fts USING fts5(entity_id UNINDEXED, entity_type UNINDEXED, content)",
    );
    await Promise.all(
      rows.map(([id, content, entityType = "image", metadata = {}]) =>
        client.execute({
          sql: "INSERT INTO entities (id, entityType, content, contentHash, metadata, created, updated) VALUES (?, ?, ?, ?, ?, 1, 2)",
          args: [
            id,
            entityType,
            content,
            `hash-${id}`,
            JSON.stringify(metadata),
          ],
        }),
      ),
    );
    await Promise.all(
      fts.map((id) =>
        client.execute({
          sql: "INSERT INTO entity_fts (entity_id, entity_type, content) VALUES (?, 'image', 'inline')",
          args: [id],
        }),
      ),
    );
  } finally {
    client.close();
  }
  return path;
}

/** When `0013_staged_asset_chunks` was generated, as its journal records it. */
const STAGED_ASSET_MIGRATION_AT = 1792135342713;

/** A database written by main, before the staged asset schema migration. */
export async function mainEraFixture(
  rows: Array<[id: string, content: string]>,
): Promise<string> {
  const path = await fixture(rows);
  const client = openOfflineEntityDatabase(path).client;
  try {
    // Rewind who last changed an entry (0025), who made one (0024), what belongs to an entry (0023),
    // cursor lookups (0022), rule announcements (0021), the brains an entry
    // was written from (0020), generation retention (0019), record groups
    // (0018), the portfolio index move (0017) and sharing key (0016).
    await client.execute("ALTER TABLE entities DROP COLUMN updated_by");
    await client.execute("ALTER TABLE entities DROP COLUMN created_by");
    await client.execute("DROP TABLE entity_attachments");
    await client.execute("DROP INDEX entities_type_id_idx");
    await client.execute("DROP INDEX projection_wave_rules_unannounced_idx");
    await client.execute(
      "ALTER TABLE projection_wave_rules DROP COLUMN unannounced_at",
    );
    await client.execute("ALTER TABLE entities DROP COLUMN from_brains");
    await client.execute("ALTER TABLE entities DROP COLUMN quoted_brains");
    await client.execute("DROP INDEX entities_generation_stub_idx");
    await client.execute("ALTER TABLE entities DROP COLUMN generation_stub");
    await client.execute("ALTER TABLE entities DROP COLUMN groups");
    await client.execute("DROP TABLE portfolio_type_move");
    await client.execute("ALTER TABLE entities DROP COLUMN sharing_key");
    await client.execute("DROP TABLE entity_read_text");
    await client.execute("DROP TABLE database_leases");
    await client.execute("DROP TABLE asset_chunks");
    await client.execute("DROP TABLE assets");
    await client.execute("DROP TABLE asset_uploads");
    await client.execute(
      "CREATE TABLE assets (digest text PRIMARY KEY NOT NULL, bytes blob NOT NULL, size_bytes integer NOT NULL, created integer NOT NULL)",
    );
    // Main's last migration came before the staged asset chunks (0013).
    await client.execute({
      sql: "DELETE FROM __drizzle_migrations WHERE created_at >= ?",
      args: [STAGED_ASSET_MIGRATION_AT],
    });
  } finally {
    client.close();
  }
  return path;
}

/**
 * A lease another process left on the database: fresh by default, as a
 * running brain in another container keeps it; `ageMs` back-dates its last
 * heartbeat, so an hour-old one is what a crash leaves.
 */
export async function leaseFrom(
  path: string,
  lease: {
    role?: "brain" | "maintenance";
    command?: string;
    hostname?: string;
    pid?: number;
    ageMs?: number;
  } = {},
): Promise<void> {
  const heartbeatAt = Date.now() - (lease.ageMs ?? 1_000);
  const client = openOfflineEntityDatabase(path).client;
  try {
    await client.execute({
      sql: "INSERT INTO database_leases (id, role, command, hostname, pid, started_at, heartbeat_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      args: [
        crypto.randomUUID(),
        lease.role ?? "brain",
        lease.command ?? null,
        lease.hostname ?? "brain-container",
        lease.pid ?? 41,
        heartbeatAt - 60_000,
        heartbeatAt,
        heartbeatAt + 60_000,
      ],
    });
  } finally {
    client.close();
  }
}

/** No other process holds the database: the app is stopped. */
export const stopped = { findHolders: async (): Promise<number[]> => [] };

/** The size of a database's write-ahead log; 0 when it has none. */
export async function walBytes(path: string): Promise<number> {
  const wal = Bun.file(`${path}-wal`);
  return (await wal.exists()) ? wal.size : 0;
}

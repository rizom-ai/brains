import { expect, it } from "bun:test";
import { createClient, type Client } from "@libsql/client";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ensureFtsTable } from "../src/db";
import { finishPortfolioIndexMove } from "../src/db/portfolio-index-move";
import {
  attachEmbeddingDatabase,
  migrateEmbeddingDatabase,
} from "../src/db/embedding-db";
import { migrateEntities } from "../src/migrate";

const migration = await Bun.file(
  new URL("../drizzle/0017_portfolio_case_studies.sql", import.meta.url),
).text();
async function fixture(
  run: (client: Client, index: string) => Promise<void>,
): Promise<void> {
  const dir = await mkdtemp(join(tmpdir(), "portfolio-move-"));
  try {
    const url = `file:${join(dir, "entity.db")}`;
    await migrateEntities({ url });
    const index = join(dir, "embeddings.db");
    const emb = createClient({ url: `file:${index}` });
    try {
      await migrateEmbeddingDatabase(emb, {
        model: "fixture",
        dimensions: 2,
        promptRevision: 0,
      });
    } finally {
      emb.close();
    }
    const db = createClient({ url });
    try {
      await finishPortfolioIndexMove(db, index);
      await attachEmbeddingDatabase(db, index);
      await db.batch([
        `INSERT INTO entities(id,entityType,content,contentHash,metadata,created,updated,visibility,sharing_key) VALUES ('one','project','untouched','hash','{"title":"Example","year":2024,"slug":"stable","status":"published"}',11,22,'restricted','same-key'),('custom','project','not a portfolio','other','{}',11,22,'shared',null)`,
        `INSERT INTO entity_fts(entity_type,entity_id,content) VALUES ('project','one','untouched')`,
        `INSERT INTO emb.embeddings(entity_type,entity_id,content_hash,embedding) VALUES ('project','one','hash',vector32('[1,0]'))`,
        `INSERT INTO entity_export_intents VALUES ('project','one','upsert','hash',11)`,
      ]);
      await db.execute("DETACH DATABASE emb");
      await ensureFtsTable(db);
      await run(db, index);
    } finally {
      db.close();
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
it("moves only portfolio rows and indexes and never moves a later work project with the same ID", async () => {
  await fixture(async (db, index) => {
    await db.batch(migration.split("--> statement-breakpoint"));
    await finishPortfolioIndexMove(db, index);
    await attachEmbeddingDatabase(db, index);
    expect(
      (
        await db.execute(
          `SELECT id,entityType,content,contentHash,visibility,sharing_key,created,updated FROM entities ORDER BY id`,
        )
      ).rows,
    ).toMatchObject([
      { id: "custom", entityType: "project" },
      {
        id: "one",
        entityType: "case-study",
        content: "untouched",
        contentHash: "hash",
        visibility: "restricted",
        sharing_key: "same-key",
        created: 11,
        updated: 22,
      },
    ]);
    for (const table of [
      "entity_fts",
      "entity_fts_rowids",
      "entity_export_intents",
      "emb.embeddings",
    ])
      expect(
        (
          await db.execute(
            `SELECT entity_type FROM ${table} WHERE entity_id='one'`,
          )
        ).rows[0]?.["entity_type"],
      ).toBe("case-study");
    await db.execute(
      `INSERT INTO entity_fts(entity_type,entity_id,content) VALUES ('project','one','later')`,
    );
    await ensureFtsTable(db);
    await finishPortfolioIndexMove(db, index);
    expect(
      (
        await db.execute(
          `SELECT entity_type FROM entity_fts WHERE entity_fts MATCH 'later'`,
        )
      ).rows[0]?.["entity_type"],
    ).toBe("project");
  });
});
it("does not overwrite an existing case study on collision", async () => {
  await fixture(async (db) => {
    await db.execute(
      `INSERT INTO entities(id,entityType,content,contentHash,created,updated) VALUES ('one','case-study','original','existing',0,0)`,
    );
    await expect(
      db.batch(migration.split("--> statement-breakpoint")),
    ).rejects.toThrow("UNIQUE");
    expect(
      (
        await db.execute(
          `SELECT content FROM entities WHERE id='one' ORDER BY entityType`,
        )
      ).rows.map((row) => row["content"]),
    ).toEqual(["original", "untouched"]);
  });
});

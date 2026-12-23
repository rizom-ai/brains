import type { Client } from "@libsql/client";

/** Migration 0017 runs before FTS and the separate vector index exist. Finish
 * only its exact ID set, once. A later work project can reuse the same ID. */
export async function finishPortfolioIndexMove(
  client: Client,
  indexPath: string,
): Promise<void> {
  const pending =
    "SELECT 1 FROM main.sqlite_master WHERE type='table' AND name='portfolio_type_move'";
  if (!(await client.execute(pending)).rows.length) return;
  const tx = await client.transaction("write");
  try {
    // Another process can finish the cutover while this process waits for the lock.
    if ((await tx.execute(pending)).rows.length) {
      if (
        (await tx.execute("SELECT 1 FROM portfolio_type_move LIMIT 1")).rows
          .length
      ) {
        await tx.execute(`UPDATE entity_fts SET entity_type='case-study' WHERE rowid IN (
      SELECT fts_rowid FROM entity_fts_rowids WHERE entity_type='project' AND entity_id IN (SELECT id FROM portfolio_type_move)
    )`);
        await tx.execute(
          `UPDATE entity_fts_rowids SET entity_type='case-study' WHERE entity_type='project' AND entity_id IN (SELECT id FROM portfolio_type_move)`,
        );
        // libSQL gives a transaction its own connection. Attach on that
        // connection, not on the long-lived search connection.
        await tx.execute({
          sql: "ATTACH DATABASE ? AS portfolio_index",
          args: [indexPath],
        });
        await tx.execute(
          `UPDATE portfolio_index.embeddings SET entity_type='case-study' WHERE entity_type='project' AND (entity_id,content_hash) IN (SELECT id, hash FROM portfolio_type_move)`,
        );
      }
      await tx.execute("DROP TABLE portfolio_type_move");
    }
    await tx.commit();
  } finally {
    tx.close();
  }
}

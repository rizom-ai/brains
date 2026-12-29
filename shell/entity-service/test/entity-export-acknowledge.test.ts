import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { createEntityDatabase } from "../src/db";
import { EntityExportStore } from "../src/entity-export-store";
import { createTestEntityDatabase } from "./helpers/test-entity-db";

describe("entity export acknowledgement", () => {
  let database: Awaited<ReturnType<typeof createTestEntityDatabase>>;
  let entityDb: ReturnType<typeof createEntityDatabase>;
  let exports: EntityExportStore;

  beforeEach(async () => {
    database = await createTestEntityDatabase();
    entityDb = createEntityDatabase(database.config);
    exports = new EntityExportStore(entityDb.db);
  });

  afterEach(async () => {
    entityDb.client.close();
    await database.cleanup();
  });

  it("acknowledges a backlog larger than one SQL statement can name", async () => {
    // A backlog past SQLite's expression depth (1000) once made every
    // acknowledgement fail, so exports never settled again.
    await entityDb.db.transaction(async (tx) => {
      for (const index of Array.from({ length: 2500 }, (_, i) => i)) {
        await exports.record(tx, {
          entityType: "note",
          entityId: `note-${index}`,
          operation: "upsert",
        });
      }
    });
    const listed = await exports.list();
    expect(listed).toHaveLength(2500);
    await entityDb.client.execute(
      "UPDATE entity_export_intents SET revision = 'remarked' WHERE entity_id = 'note-1700'",
    );

    expect(await exports.acknowledge(listed)).toBe(2499);

    const remaining = await exports.list();
    expect(
      remaining.map((intent) => [intent.entityId, intent.revision]),
    ).toEqual([["note-1700", "remarked"]]);
  });
});

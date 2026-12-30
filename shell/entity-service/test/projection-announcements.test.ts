import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";
import { ProjectionStore, type ProjectionWriteIntent } from "../src";
import { createEntityDatabase } from "../src/db";
import { entities } from "../src/schema/entities";
import { createTestEntityDatabase } from "./helpers/test-entity-db";

describe("what a projection rule changed", () => {
  let database: Awaited<ReturnType<typeof createTestEntityDatabase>>;
  let connection: ReturnType<typeof createEntityDatabase>;
  let store: ProjectionStore;

  beforeEach(async () => {
    database = await createTestEntityDatabase();
    connection = createEntityDatabase(database.config);
    store = new ProjectionStore(connection.db);
  });

  afterEach(async () => {
    connection.client.close();
    await database.cleanup();
  });

  it("is kept until it was told, less what changed since", async () => {
    await store.markDirty({
      sourceType: "document",
      sourceId: "doc-1",
      revision: "hash-1",
      operation: "upsert",
      markedAt: 10,
    });
    await store.claimPendingWave({
      waveId: "wave",
      graphFingerprint: "graph",
      startedAt: 20,
    });
    await store.putWaveRules("wave", [
      { ruleId: "topics", targetType: "topic", level: 0 },
      { ruleId: "idle", targetType: "topic", level: 0 },
    ]);
    const topic = (id: string): ProjectionWriteIntent => ({
      operation: "upsert",
      entity: {
        id,
        entityType: "topic",
        content: `# ${id}`,
        metadata: {},
        visibility: "public",
      },
    });
    const result = {
      waveId: "wave",
      ruleVersion: "1",
      inputFingerprint: "input",
      completedAt: 30,
    };
    await store.applyRuleResult({
      ...result,
      ruleId: "idle",
      writeIntents: [],
    });
    expect(await store.listUnannounced()).toEqual([]);
    const applied = await store.applyRuleResult({
      ...result,
      ruleId: "topics",
      jobId: "job-1",
      writeIntents: [topic("kept"), topic("gone")],
    });
    expect(applied).not.toHaveProperty("unannouncedAt");
    await store.completeWave("wave", 40);
    await connection.db.delete(entities).where(eq(entities.id, "gone"));

    const kept = applied?.changedTargets.filter(
      ({ entityId }) => entityId === "kept",
    );
    const topics = { waveId: "wave", ruleId: "topics" };
    const untold = [{ ...topics, jobId: "job-1", targets: kept ?? [] }];
    expect(await store.listUnannounced()).toEqual(untold);
    expect(await store.listUnannounced(topics)).toEqual(untold);
    expect(await store.listUnannounced({ ...topics, ruleId: "idle" })).toEqual(
      [],
    );
    await store.markAnnounced(topics);
    expect(await store.listUnannounced()).toEqual([]);
  });
});

import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { ProjectionStore } from "../src";
import { createEntityDatabase } from "../src/db";
import { createTestEntityDatabase } from "./helpers/test-entity-db";

describe("where a projection rule stands", () => {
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

  /** A wave in which the assessment follows the skills it is made from. */
  async function startWave(waveId: string, at: number): Promise<void> {
    await store.markDirty({
      sourceType: "agent",
      sourceId: "agent-1",
      revision: `hash-${waveId}`,
      operation: "upsert",
      markedAt: at,
    });
    await store.claimPendingWave({
      waveId,
      graphFingerprint: "graph-1",
      startedAt: at + 1,
    });
    await store.putWaveRules(waveId, [
      { ruleId: "skills", targetType: "skill", level: 0 },
      { ruleId: "assessment", targetType: "assessment", level: 1 },
    ]);
  }

  async function complete(waveId: string, ruleId: string): Promise<void> {
    await store.queueWaveRule(waveId, ruleId, `${waveId}-${ruleId}`);
    await store.applyRuleResult({
      waveId,
      ruleId,
      ruleVersion: "1",
      inputFingerprint: `${waveId}-${ruleId}`,
      writeIntents: [],
      completedAt: 100,
    });
  }

  it("is idle until a wave takes it up, and again once it is done", async () => {
    expect(await store.getRuleStanding("assessment")).toBe("idle");

    await startWave("wave-1", 10);
    expect(await store.getRuleStanding("assessment")).toBe("running");
    expect(await store.getRuleStanding("another")).toBe("idle");

    await complete("wave-1", "skills");
    expect(await store.getRuleStanding("skills")).toBe("idle");
    expect(await store.getRuleStanding("assessment")).toBe("running");

    await complete("wave-1", "assessment");
    expect(await store.getRuleStanding("assessment")).toBe("idle");
  });

  it("is failed from the wave that failed without it until a later one completes", async () => {
    await startWave("wave-1", 10);
    await complete("wave-1", "skills");
    await store.failWaveWithIncident({
      waveId: "wave-1",
      ruleId: "assessment",
      jobId: null,
      failureReason: "Projection rule job exhausted retries",
      failedAt: 30,
    });
    expect(await store.getRuleStanding("assessment")).toBe("failed");
    expect(await store.getRuleStanding("skills")).toBe("idle");

    await startWave("wave-2", 40);
    expect(await store.getRuleStanding("assessment")).toBe("failed");

    await complete("wave-2", "skills");
    await complete("wave-2", "assessment");
    await store.completeWave("wave-2", 110);
    expect(await store.getRuleStanding("assessment")).toBe("idle");
  });

  it("is failed when a rule it waits for failed", async () => {
    await startWave("wave-1", 10);
    await store.failWaveWithIncident({
      waveId: "wave-1",
      ruleId: "skills",
      jobId: null,
      failureReason: "Projection rule job exhausted retries",
      failedAt: 30,
    });

    expect(await store.getRuleStanding("assessment")).toBe("failed");
  });
});

import { describe, expect, it } from "bun:test";
import { createSqliteClient } from "@brains/db";
import { RuntimeStateService } from "@brains/runtime-state";
import { migrateRuntimeState } from "@brains/runtime-state/migrate";
import { createSilentLogger, createTestDatabase } from "@brains/test-utils";
import { TopicVoteIndex } from "../../src/lib/topic-vote-index";
import { topicVoteSchema, type TopicVote } from "../../src/schemas/votes";

function vote(slug: string): TopicVote {
  return {
    contentHash: "version",
    visibility: "public",
    promptVersion: "prompt",
    supported: [{ slug, title: slug, relevanceScore: 1 }],
    proposal: null,
  };
}

async function database(): Promise<
  Awaited<ReturnType<typeof createTestDatabase>>
> {
  return createTestDatabase({
    prefix: "topic-index-",
    filename: "runtime-state.db",
    migrate: (url) => migrateRuntimeState({ url }, createSilentLogger()),
  });
}

async function keys(reader: TopicVoteIndex, slug: string): Promise<string[]> {
  return [...new Set(await Array.fromAsync(reader.candidateKeys(slug)))].sort();
}

describe("durable topic candidates", () => {
  it("finds and removes entries across scan and index page boundaries", async () => {
    const temp = await database();
    try {
      const db = temp.track(createSqliteClient({ url: temp.url }));
      await db.execute({
        sql: `WITH RECURSIVE sources(id) AS (SELECT 0 UNION ALL SELECT id+1 FROM sources WHERE id<1000)
          INSERT INTO runtime_state_records (namespace,key,value,created_at,updated_at)
          SELECT 'topics.votes','note:' || id,?,0,0 FROM sources`,
        args: [JSON.stringify(vote("common"))],
      });
      const state = temp.track(
        RuntimeStateService.createFresh({ url: temp.url }),
      );
      const index = new TopicVoteIndex(state);
      await index.backfill();
      const all = await Array.fromAsync(index.candidateKeys("common"));
      expect(all).toHaveLength(1001);
      expect(new Set(all).size).toBe(1001);
      // Retire the boundary key, its neighbour and the final one-key page.
      const retired = all.filter((_, i) => [499, 500, 1000].includes(i));
      for (const key of retired) await index.delete(key);
      expect(await keys(index, "common")).toEqual(
        all.filter((key) => !retired.includes(key)).sort(),
      );
      expect(await keys(index, "unrelated")).toEqual([]);
    } finally {
      await temp.cleanup();
    }
  });

  it("restarts a partial upgrade with the latest votes, then follows worker changes on another connection", async () => {
    const temp = await database();
    try {
      const worker = temp.track(
        RuntimeStateService.createFresh({ url: temp.url }),
      );
      const ledger = worker.scoped({
        namespace: "topics.votes",
        schema: topicVoteSchema,
      });
      await ledger.set("note:one", vote("old"));
      await ledger.set("note:two", vote("old"));
      const db = temp.track(createSqliteClient({ url: temp.url }));
      await db.execute(`CREATE TRIGGER interrupt BEFORE INSERT ON runtime_state_records
        WHEN NEW.namespace = 'topics.migrations' BEGIN SELECT RAISE(ABORT, 'restart'); END`);
      await expect(new TopicVoteIndex(worker).backfill()).rejects.toThrow(
        "Failed query",
      );
      await db.execute("DROP TRIGGER interrupt");
      await ledger.set("note:one", vote("new"));
      await ledger.set("post:three", vote("new"));
      const writer = new TopicVoteIndex(worker);
      await writer.set("post:four", vote("other"));

      const web = temp.track(
        RuntimeStateService.createFresh({ url: temp.url }),
      );
      const reader = new TopicVoteIndex(web);
      await reader.backfill();
      expect(await keys(reader, "old")).toEqual(["note:two"]);
      expect(await keys(reader, "new")).toEqual(["note:one", "post:three"]);
      expect(await keys(reader, "other")).toEqual(["post:four"]);
      await writer.set("note:one", vote("old"));
      await writer.delete("post:three");
      await writer.delete("post:four");
      expect(await keys(reader, "old")).toEqual(["note:one", "note:two"]);
      expect(await keys(reader, "new")).toEqual([]);
      expect(await keys(reader, "other")).toEqual([]);
    } finally {
      await temp.cleanup();
    }
  });

  it("repairs a write interrupted before or after publishing a vote", async () => {
    const temp = await database();
    try {
      const state = temp.track(
        RuntimeStateService.createFresh({ url: temp.url }),
      );
      const writer = new TopicVoteIndex(state);
      await writer.backfill();
      await writer.set("note:one", vote("old"));
      const db = temp.track(createSqliteClient({ url: temp.url }));
      await db.execute(`CREATE TRIGGER interrupt BEFORE INSERT ON runtime_state_records
        WHEN NEW.namespace = 'topics.votes' BEGIN SELECT RAISE(ABORT, 'before'); END`);
      await expect(writer.set("note:one", vote("new"))).rejects.toThrow(
        "Failed query",
      );
      await db.execute("DROP TRIGGER interrupt");
      expect(await writer.get("note:one")).toEqual(vote("old"));
      const next = new TopicVoteIndex(state);
      await next.repair();
      expect(await keys(next, "old")).toEqual(["note:one"]);
      expect(await keys(next, "new")).toEqual([]);

      await db.execute(`CREATE TRIGGER interrupt BEFORE DELETE ON runtime_state_records
        WHEN OLD.namespace = 'topics.members' BEGIN SELECT RAISE(ABORT, 'after'); END`);
      await expect(next.set("note:one", vote("new"))).rejects.toThrow(
        "Failed query",
      );
      await db.execute("DROP TRIGGER interrupt");
      expect(await writer.get("note:one")).toEqual(vote("new"));
      await writer.repair();
      expect(await keys(writer, "old")).toEqual([]);
      expect(await keys(writer, "new")).toEqual(["note:one"]);
    } finally {
      await temp.cleanup();
    }
  });
});

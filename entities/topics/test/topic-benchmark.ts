import { createSqliteClient } from "@brains/db";
import { RuntimeStateService } from "@brains/runtime-state";
import { migrateRuntimeState } from "@brains/runtime-state/migrate";
import { createSilentLogger, createTestDatabase } from "@brains/test-utils";
import { topicSourcesBySlug } from "../src/lib/topic-source-counts";
import { chunk } from "../src/lib/topic-extraction-decisions";
import { TopicVoteIndex } from "../src/lib/topic-vote-index";
import { topicsPluginConfigSchema } from "../src/schemas/config";
import type { TopicVote } from "../src/schemas/votes";

const config = topicsPluginConfigSchema.parse({});
const promptVersion = "benchmark";
const hits = 100;
const largest = 100_000;
const budgetsMs = {
  aggregate: 60,
  backfill: 2500,
  "indexed-votes": 5,
  "popular-votes": 1000,
};

function report(
  mode: keyof typeof budgetsMs,
  size: number,
  elapsedMs: number,
  samplesMs?: number[],
): void {
  console.log(
    JSON.stringify({
      mode,
      size,
      ...(samplesMs ? { medianMs: elapsedMs, samplesMs } : { elapsedMs }),
    }),
  );
  if (
    size === largest &&
    Bun.argv.includes("--check") &&
    elapsedMs > budgetsMs[mode]
  ) {
    throw new Error(
      `${mode} at ${size} votes took ${elapsedMs.toFixed(1)} ms, over the ${budgetsMs[mode]} ms budget`,
    );
  }
}
const vote: TopicVote = {
  contentHash: "current",
  visibility: "public",
  promptVersion,
  supported: [{ slug: "design", title: "Design", relevanceScore: 1 }],
  proposal: null,
};

async function sample(
  mode: keyof typeof budgetsMs,
  size: number,
  run: () => number | Promise<number>,
  expected: number,
): Promise<void> {
  const samples: number[] = [];
  for (let iteration = 0; iteration < 9; iteration++) {
    const start = performance.now();
    const actual = await run();
    const elapsed = performance.now() - start;
    if (actual !== expected)
      throw new Error(`Expected ${expected} members, got ${actual}`);
    if (iteration >= 2) samples.push(elapsed);
  }
  samples.sort((a, b) => a - b);
  const median = samples[3];
  if (median === undefined) throw new Error("Missing topic samples");
  report(mode, size, median, samples);
}

/** Worst case for copying an ever-longer array on each append. */
async function popularTopic(size: number): Promise<void> {
  const sources = Array.from({ length: size }, (_, index) => ({
    key: "note:" + String(index),
    contentHash: vote.contentHash,
  }));
  const input = {
    sources,
    votes: new Map(sources.map(({ key }) => [key, vote])),
    aliases: new Map<string, string>(),
    config,
    promptVersion,
  };
  await sample(
    "aggregate",
    size,
    () => topicSourcesBySlug(input).bySlug.get("design")?.length ?? 0,
    size,
  );
}

/** Keep the requested topic's population fixed as the ledger grows. */
async function indexedTopic(size: number): Promise<void> {
  const logger = createSilentLogger();
  const temp = await createTestDatabase({
    prefix: "topic-benchmark-",
    filename: "state.db",
    migrate: (url) => migrateRuntimeState({ url }, logger),
  });
  try {
    const db = temp.track(createSqliteClient({ url: temp.url }));
    const target = JSON.stringify(vote);
    const other = JSON.stringify({
      ...vote,
      supported: [{ slug: "other", title: "Other", relevanceScore: 1 }],
    });
    await db.execute({
      sql: `WITH RECURSIVE notes(id) AS (SELECT 0 UNION ALL SELECT id + 1 FROM notes WHERE id + 1 < ?)
          INSERT INTO runtime_state_records (namespace, key, value, created_at, updated_at)
          SELECT 'topics.votes', 'note:' || id, CASE WHEN id < ? THEN ? ELSE ? END, 0, 0 FROM notes`,
      args: [size, hits, target, other],
    });
    const state = temp.track(
      RuntimeStateService.createFresh({ url: temp.url }, logger),
    );
    await state.initialize();
    const reader = new TopicVoteIndex(state);
    const start = performance.now();
    await reader.backfill();
    report("backfill", size, performance.now() - start);
    await sample(
      "indexed-votes",
      size,
      async () => {
        const keys = await Array.fromAsync(reader.candidateKeys("design"));
        const votes = await reader.list({ keys });
        return votes.filter(
          ({ value }) => value.supported[0]?.slug === "design",
        ).length;
      },
      hits,
    );
    await sample(
      "popular-votes",
      size,
      async () => {
        let total = 0;
        const keys = await Array.fromAsync(reader.candidateKeys("other"));
        for (const page of chunk(keys, 500)) {
          const votes = await reader.list({ keys: page });
          total += votes.filter(
            ({ value }) => value.supported[0]?.slug === "other",
          ).length;
        }
        return total;
      },
      size - hits,
    );
  } finally {
    await temp.cleanup();
  }
}

for (const size of [1_000, 5_000, 10_000, 20_000, largest]) {
  await popularTopic(size);
  await indexedTopic(size);
}

import { Database } from "bun:sqlite";
import { fileURLToPath } from "node:url";
import { MOCK_DIMENSIONS } from "./helpers/mock-services";
import {
  setupEntityService,
  type EntityServiceTestContext,
} from "./helpers/setup-entity-service";
import { minimalTestAdapter, minimalTestSchema } from "./helpers/test-schemas";

// Opt in on a quiet benchmark host. Shared CI runners have variable CPU
// and disk throughput, so correctness is checked on every run independently.
const budgetsMs = { lexical: 35, hybrid: 1200 };
const largest = 200_000;

// Use the real search path with a fixed query vector and one lexical hit per
// 100 documents. Seed outside the timed region, including the attached vectors.
function seed(
  ctx: EntityServiceTestContext,
  to: number,
  semantic: boolean,
): void {
  using db = new Database(fileURLToPath(ctx.dbConfig.url));
  db.query("ATTACH DATABASE ? AS emb").run(
    fileURLToPath(ctx.embeddingDbConfig.url),
  );
  const entry = db.query(`INSERT INTO entities
    (id, entityType, content, contentHash, metadata, created, updated, visibility)
    VALUES (?, 'test', ?, ?, '{}', 0, 0, 'public')`);
  const text = db.query(
    "INSERT INTO entity_fts (entity_id, entity_type, content) VALUES (?, 'test', ?)",
  );
  const vector = db.query(
    "INSERT INTO emb.embeddings (entity_id, entity_type, embedding, content_hash) VALUES (?, 'test', ?, ?)",
  );
  const values = new Float32Array(MOCK_DIMENSIONS).fill(0.1);
  const blob = new Uint8Array(values.buffer);
  db.transaction(() => {
    for (let i = 0; i < to; i++) {
      const id = String(to - i - 1).padStart(6, "0");
      const content = `${i % 100 === 99 ? "Quokka" : "Field"} notes ${id}`;
      entry.run(id, content, id);
      text.run(id, content);
      if (semantic) {
        values[0] = (i % 100) / 100;
        vector.run(id, blob, id);
      }
    }
  })();
}

async function benchmark(semantic: boolean, size: number): Promise<void> {
  const ctx = await setupEntityService(
    [{ name: "test", schema: minimalTestSchema, adapter: minimalTestAdapter }],
    { embeddingsEnabled: semantic },
  );
  try {
    seed(ctx, size, semantic);
    const samples: number[] = [];
    for (let run = 0; run < 9; run++) {
      const start = performance.now();
      const rows = await ctx.entityService.search({
        query: "Quokka",
        options: { limit: 10 },
      });
      const elapsed = performance.now() - start;
      if (
        rows.length !== 10 ||
        rows.some(
          ({ entity }, index) =>
            entity.id !== String(index * 100).padStart(6, "0") ||
            !entity.content.startsWith("Quokka"),
        )
      ) {
        throw new Error("Expected ten matching notes");
      }
      if (run >= 2) samples.push(elapsed);
    }
    samples.sort((a, b) => a - b);
    const mode = semantic ? "hybrid" : "lexical";
    const medianMs = samples[3];
    if (medianMs === undefined) throw new Error("Missing search samples");
    console.log(
      JSON.stringify({
        mode,
        size,
        medianMs,
        samplesMs: samples,
      }),
    );
    if (
      size === largest &&
      Bun.argv.includes("--check") &&
      medianMs > budgetsMs[mode]
    ) {
      throw new Error(
        `${mode} median ${medianMs.toFixed(1)} ms exceeds ${budgetsMs[mode]} ms at ${size} entries`,
      );
    }
  } finally {
    await ctx.cleanup();
  }
}

for (const size of [1_000, 10_000, 100_000, largest]) {
  await benchmark(false, size);
  await benchmark(true, size);
}

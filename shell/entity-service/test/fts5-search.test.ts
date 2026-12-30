import { createTestEntity } from "../src/test/index";
import { describe, test, expect, beforeEach, afterEach } from "bun:test";
import { storeCurrentEmbedding } from "./helpers/store-current-embedding";
import {
  setupEntityService,
  type EntityServiceTestContext,
} from "./helpers/setup-entity-service";
import { minimalTestSchema, minimalTestAdapter } from "./helpers/test-schemas";
import { SHELL_CHANNELS } from "@brains/contracts";
import { MOCK_DIMENSIONS } from "./helpers/mock-services";

describe("FTS5 full-text search", () => {
  let ctx: EntityServiceTestContext;

  beforeEach(async () => {
    ctx = await setupEntityService([
      { name: "test", schema: minimalTestSchema, adapter: minimalTestAdapter },
    ]);
  });

  afterEach(async () => {
    await ctx.cleanup();
  });

  test.each([true, false])(
    "history requires explicit opt-in, independently of failed stubs (embeddings: %s)",
    async (embeddingsEnabled) => {
      if (!embeddingsEnabled) {
        await ctx.cleanup();
        ctx = await setupEntityService(
          [
            {
              name: "test",
              schema: minimalTestSchema,
              adapter: minimalTestAdapter,
            },
          ],
          { embeddingsEnabled },
        );
      }
      for (const [id, metadata] of [
        ["current", {}],
        ["old-memory", { status: "superseded" }],
        [
          "old-note",
          { superseded: true, supersededBy: "refined-note/current" },
        ],
        // Its text is somebody's: only its publication failed.
        ["unpublished", { status: "failed" }],
        ["being-written", { status: "generating" }],
      ] as const) {
        const entity = createTestEntity("test", {
          id,
          content: `quokka ${id}`,
          metadata,
        });
        await ctx.entityService.createEntity({ entity });
        if (embeddingsEnabled)
          await storeCurrentEmbedding(ctx.entityService, {
            entityId: id,
            entityType: "test",
            embedding: new Float32Array(MOCK_DIMENSIONS).fill(0.1),
          });
      }
      // One the brain made for a generation that failed holds a title alone.
      const stub = createTestEntity("test", {
        id: "stub",
        content: "---\ntitle: quokka stub\n---\n",
        metadata: { status: "generating" },
      });
      await ctx.entityService.createEntity({
        entity: stub,
        options: { generationStub: "generation" },
      });
      await ctx.entityService.updateEntity({
        entity: { ...stub, metadata: { status: "failed" } },
        options: { generationFailure: true },
      });
      if (embeddingsEnabled)
        await storeCurrentEmbedding(ctx.entityService, {
          entityId: "stub",
          entityType: "test",
          embedding: new Float32Array(MOCK_DIMENSIONS).fill(0.1),
        });
      const ids = async (options: {
        includeHistory?: boolean;
        includeUngenerated?: boolean;
      }): Promise<string[]> =>
        (await ctx.entityService.search({ query: "quokka", options }))
          .map((hit) => hit.entity.id)
          .sort();
      expect(await ids({})).toEqual(["current", "unpublished"]);
      expect(await ids({ includeUngenerated: true })).toEqual([
        "being-written",
        "current",
        "stub",
        "unpublished",
      ]);
      expect(await ids({ includeHistory: true })).toEqual([
        "current",
        "old-memory",
        "old-note",
        "unpublished",
      ]);
    },
  );

  test("keyword search finds exact term in content", async () => {
    const entity = createTestEntity("test", {
      content: "A deep dive into TypeScript generics and type inference",
    });
    await ctx.entityService.createEntity({ entity: entity });

    // Store embedding so vector search works too
    await storeCurrentEmbedding(ctx.entityService, {
      entityId: entity.id,
      entityType: "test",
      embedding: new Float32Array(MOCK_DIMENSIONS).fill(0.1),
    });

    const results = await ctx.entityService.search({ query: "TypeScript" });
    expect(results.length).toBeGreaterThan(0);
    expect(results[0]?.entity.id).toBe(entity.id);
  });

  test("excerpts a result from its text, not its frontmatter", async () => {
    const entity = createTestEntity("test", {
      content:
        "---\ntitle: Wiederkunft\nsection: EH-ZA-6\n---\nDer Gedanke kehrt immer wieder.",
    });
    await ctx.entityService.createEntity({ entity });
    await storeCurrentEmbedding(ctx.entityService, {
      entityId: entity.id,
      entityType: "test",
      embedding: new Float32Array(MOCK_DIMENSIONS).fill(0.1),
    });

    const [result] = await ctx.entityService.search({ query: "Wiederkunft" });

    expect(result?.entity.id).toBe(entity.id);
    expect(result?.excerpt).toBe("Der Gedanke kehrt immer wieder.");
  });

  test("lexical search remains available when semantic indexing is disabled", async () => {
    await ctx.cleanup();
    ctx = await setupEntityService(
      [
        {
          name: "test",
          schema: minimalTestSchema,
          adapter: minimalTestAdapter,
        },
      ],
      { embeddingsEnabled: false },
    );
    const entity = createTestEntity("test", {
      content: "Offline quokka field guide",
    });
    await ctx.entityService.createEntity({ entity });

    const results = await ctx.entityService.search({
      query: "quokka",
      options: { types: ["test"] },
    });

    expect(results.map((result) => result.entity.id)).toEqual([entity.id]);
    expect(results[0]?.score).toBeGreaterThanOrEqual(0.5);
    await expect(
      ctx.entityService.searchWithDistances({ query: "quokka" }),
    ).rejects.toThrow("Semantic indexing is disabled");
  });

  test("lexical fallback applies minScore on a normalized bm25 scale", async () => {
    await ctx.cleanup();
    ctx = await setupEntityService(
      [
        {
          name: "test",
          schema: minimalTestSchema,
          adapter: minimalTestAdapter,
        },
      ],
      { embeddingsEnabled: false },
    );
    const entity = createTestEntity("test", {
      content: "Normalized wombat scoring notes",
    });
    await ctx.entityService.createEntity({ entity });

    const permissive = await ctx.entityService.search({
      query: "wombat",
      options: { types: ["test"], minScore: 0 },
    });
    expect(permissive.map((result) => result.entity.id)).toEqual([entity.id]);

    // Normalized bm25 relevance stays strictly below the type-weight
    // multiplier (1 for unweighted types), so a threshold of 1 filters
    // every lexical match while the system default of 0.5 admits it.
    const filtered = await ctx.entityService.search({
      query: "wombat",
      options: { types: ["test"], minScore: 1 },
    });
    expect(filtered).toEqual([]);
  });

  test("disabled semantic indexing registers no handler and queues no backfill", async () => {
    await ctx.cleanup();
    ctx = await setupEntityService(
      [
        {
          name: "test",
          schema: minimalTestSchema,
          adapter: minimalTestAdapter,
        },
      ],
      { embeddingsEnabled: false },
    );
    expect(ctx.jobQueueService.registerHandler).not.toHaveBeenCalledWith(
      SHELL_CHANNELS.embedding,
      expect.anything(),
    );

    const entity = createTestEntity("test", {
      content: "Offline backfill candidate",
    });
    await ctx.entityService.createEntity({ entity });

    expect(await ctx.entityService.backfillMissingEmbeddings()).toEqual({
      queued: 0,
      skipped: 0,
    });
  });

  test("FTS5 index is updated when entity content changes", async () => {
    const entity = createTestEntity("test", {
      content: "Introduction to Python programming",
    });
    await ctx.entityService.createEntity({ entity: entity });
    await storeCurrentEmbedding(ctx.entityService, {
      entityId: entity.id,
      entityType: "test",
      embedding: new Float32Array(MOCK_DIMENSIONS).fill(0.1),
    });

    // Update content
    await ctx.entityService.updateEntity({
      entity: {
        ...entity,
        content: "Advanced Rust memory management",
      },
    });
    await storeCurrentEmbedding(ctx.entityService, {
      entityId: entity.id,
      entityType: "test",
      embedding: new Float32Array(MOCK_DIMENSIONS).fill(0.2),
    });

    // Old term should not get FTS boost (lower score)
    const oldResults = await ctx.entityService.search({ query: "Python" });
    const oldScore =
      oldResults.find((r) => r.entity.id === entity.id)?.score ?? 0;

    // New term should get FTS boost (higher score)
    const newResults = await ctx.entityService.search({ query: "Rust" });
    const newScore =
      newResults.find((r) => r.entity.id === entity.id)?.score ?? 0;

    expect(newScore).toBeGreaterThan(oldScore);
  });

  test("FTS5 index is cleaned up when entity is deleted", async () => {
    const entity = createTestEntity("test", {
      content: "Unique keyword: xylophone orchestration techniques",
    });
    await ctx.entityService.createEntity({ entity: entity });
    await storeCurrentEmbedding(ctx.entityService, {
      entityId: entity.id,
      entityType: "test",
      embedding: new Float32Array(MOCK_DIMENSIONS).fill(0.1),
    });

    await ctx.entityService.deleteEntity({ entityType: "test", id: entity.id });

    const results = await ctx.entityService.search({ query: "xylophone" });
    expect(results).toHaveLength(0);
  });

  test("search handles queries with special FTS5 characters", async () => {
    const entity = createTestEntity("test", {
      content: "What topics does this brain cover?",
    });
    await ctx.entityService.createEntity({ entity: entity });
    await storeCurrentEmbedding(ctx.entityService, {
      entityId: entity.id,
      entityType: "test",
      embedding: new Float32Array(MOCK_DIMENSIONS).fill(0.1),
    });

    // These queries contain characters that break FTS5 if not escaped:
    // ? is a prefix operator, * is a glob, OR/AND are boolean operators
    const queries = [
      "What topics does this brain cover?",
      "search for something*",
      'query with "quotes" inside',
      "hello OR world",
      "test AND other",
    ];

    for (const q of queries) {
      // Should not throw
      const results = await ctx.entityService.search({ query: q });
      expect(Array.isArray(results)).toBe(true);
    }
  });

  test("search filters results by minimum score", async () => {
    const entity = createTestEntity("test", {
      content: "Relevance threshold search content",
    });
    await ctx.entityService.createEntity({ entity: entity });
    await storeCurrentEmbedding(ctx.entityService, {
      entityId: entity.id,
      entityType: "test",
      embedding: new Float32Array(MOCK_DIMENSIONS).fill(0.1),
    });

    const baseline = await ctx.entityService.search({ query: "relevance" });
    const score = baseline.find(
      (result) => result.entity.id === entity.id,
    )?.score;
    expect(score).toBeNumber();
    if (score === undefined) throw new Error("Expected search result score");

    const belowCutoff = await ctx.entityService.search({
      query: "relevance",
      options: { minScore: score + 0.001 },
    });
    expect(belowCutoff.find((result) => result.entity.id === entity.id)).toBe(
      undefined,
    );

    const aboveCutoff = await ctx.entityService.search({
      query: "relevance",
      options: { minScore: score - 0.001 },
    });
    expect(
      aboveCutoff.find((result) => result.entity.id === entity.id),
    ).toBeDefined();
  });

  test("search parameterizes caller-provided weight keys", async () => {
    const entity = createTestEntity("test", {
      content: "Weighted search content",
    });
    await ctx.entityService.createEntity({ entity: entity });
    await storeCurrentEmbedding(ctx.entityService, {
      entityId: entity.id,
      entityType: "test",
      embedding: new Float32Array(MOCK_DIMENSIONS).fill(0.1),
    });

    const results = await ctx.entityService.search({
      query: "weighted",
      options: {
        weight: { "test' THEN 999 ELSE 1 END --": 10 },
      },
    });

    expect(Array.isArray(results)).toBe(true);
  });

  test("keyword search boosts exact matches over semantic similarity", async () => {
    // Entity with exact keyword
    const exact = createTestEntity("test", {
      id: "exact-match",
      content: "TypeScript is a typed superset of JavaScript",
    });
    // Entity that's semantically similar but no exact keyword
    const similar = createTestEntity("test", {
      id: "similar",
      content: "Strongly typed programming languages improve code quality",
    });

    await ctx.entityService.createEntity({ entity: exact });
    await ctx.entityService.createEntity({ entity: similar });

    // Give both similar vector embeddings
    await storeCurrentEmbedding(ctx.entityService, {
      entityId: "exact-match",
      entityType: "test",
      embedding: new Float32Array(MOCK_DIMENSIONS).fill(0.1),
    });
    await storeCurrentEmbedding(ctx.entityService, {
      entityId: "similar",
      entityType: "test",
      embedding: new Float32Array(MOCK_DIMENSIONS).fill(0.1),
    });

    const results = await ctx.entityService.search({ query: "TypeScript" });
    expect(results.length).toBe(2);
    // Exact keyword match should rank first
    expect(results[0]?.entity.id).toBe("exact-match");
  });
});

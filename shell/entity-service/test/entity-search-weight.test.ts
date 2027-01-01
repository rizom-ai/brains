import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { createTestEntity, createTestEntityAdapter } from "../src/test";
import { baseEntitySchema } from "../src/types";
import { MOCK_DIMENSIONS } from "./helpers/mock-services";
import {
  setupEntityService,
  type EntityServiceTestContext,
} from "./helpers/setup-entity-service";
import { storeCurrentEmbedding } from "./helpers/store-current-embedding";

describe("hybrid ranking on the attached embedding database", () => {
  let ctx: EntityServiceTestContext;

  beforeEach(async () => {
    ctx = await setupEntityService(
      ["post", "topic", "deck"].map((name) => ({
        name,
        schema: baseEntitySchema,
        adapter: createTestEntityAdapter(name),
      })),
    );
  });
  afterEach(async () => {
    await ctx.cleanup();
  });

  async function add(
    entityType: string,
    id: string,
    {
      content = "Some text",
      visibility = "public",
      same = 1,
    }: {
      content?: string;
      visibility?: "public" | "restricted";
      same?: number;
    } = {},
  ): Promise<void> {
    const entity = createTestEntity(entityType, { id, visibility, content });
    await ctx.entityService.createEntity({ entity });
    // The query is a constant positive vector. Changing the sign of a
    // quarter of its coordinates gives a cosine similarity of one half.
    const embedding = new Float32Array(MOCK_DIMENSIONS).fill(0.1);
    embedding.fill(-0.1, MOCK_DIMENSIONS * same);
    await storeCurrentEmbedding(ctx.entityService, {
      entityType,
      entityId: id,
      embedding,
    });
  }

  test("orders by similarity for omitted and empty weights, with a hard distance cutoff", async () => {
    await add("topic", "nearest");
    await add("post", "second", { same: 0.75 });
    await add("deck", "opposite", { same: 0, content: "Quokka" });
    for (const options of [{}, { weight: {} }]) {
      const results = await ctx.entityService.search({
        query: "Quokka",
        options,
      });
      expect(results.map(({ entity }) => entity.id)).toEqual([
        "nearest",
        "second",
      ]);
      expect(results[0]?.score).toBeCloseTo(0.7);
      expect(results[1]?.score).toBeCloseTo(0.525);
    }
  });

  test("weights only the vector component and leaves unlisted types at weight one", async () => {
    await add("topic", "keyword", { content: "Quokka" });
    await add("post", "boosted", { same: 0.75 });
    await add("deck", "plain");
    const results = await ctx.entityService.search({
      query: "Quokka",
      options: { weight: { post: 2, topic: 0.5 } },
    });
    expect(results.map(({ entity }) => entity.id)).toEqual([
      "boosted",
      "plain",
      "keyword",
    ]);
    expect(results[0]?.score).toBeCloseTo(1.05);
    expect(results[1]?.score).toBeCloseTo(0.7);
    expect(results[2]?.score).toBeCloseTo(0.65);
  });

  test("filters before paging and resolves tied ids by type before fetching content", async () => {
    await add("topic", "z");
    await add("topic", "same", { content: "Topic text" });
    await add("post", "same", { content: "Post text" });
    await add("deck", "private", {
      visibility: "restricted",
      content: "Quokka",
    });
    await add("deck", "below", { same: 0.75 });
    const options = {
      visibilityScope: "public",
      minScore: 0.6,
      limit: 2,
    } as const;
    const first = await ctx.entityService.search({ query: "Quokka", options });
    expect(first.map(({ entity }) => entity.content.trimEnd())).toEqual([
      "Post text",
      "Topic text",
    ]);
    const next = await ctx.entityService.search({
      query: "Quokka",
      options: { ...options, offset: 2 },
    });
    expect(next.map(({ entity }) => entity.id)).toEqual(["z"]);
  });
});

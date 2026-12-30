import { afterEach, describe, expect, mock, test } from "bun:test";
import { storeCurrentEmbedding } from "./helpers/store-current-embedding";
import { createTestEntity } from "../src/test/index";
import {
  setupEntityService,
  type EntityServiceTestContext,
} from "./helpers/setup-entity-service";
import { minimalTestAdapter, minimalTestSchema } from "./helpers/test-schemas";
import { MOCK_DIMENSIONS, mockEmbeddingService } from "./helpers/mock-services";
import type { IEmbeddingService } from "../src/embedding-types";
import type { SearchQueryVector } from "../src/types";

const { identity } = mockEmbeddingService;

/** A vector pointing mostly along one axis. */
function along(axis: number): number[] {
  return Array.from({ length: MOCK_DIMENSIONS }, (_, index) =>
    index === axis ? 1 : 0.01,
  );
}

/** An embedding service that counts its calls and embeds along axis 1. */
function countingEmbedder(): IEmbeddingService & {
  embedQuery: ReturnType<typeof mock<IEmbeddingService["embedQuery"]>>;
} {
  return {
    identity,
    embedQuery: mock<IEmbeddingService["embedQuery"]>(async () => ({
      embedding: Float32Array.from(along(1)),
      usage: { tokens: 3 },
    })),
    embedDocuments: mockEmbeddingService.embedDocuments,
  };
}

describe("a search that brings its query's vector", () => {
  let ctx: EntityServiceTestContext | undefined;
  afterEach(async () => {
    await ctx?.cleanup();
    ctx = undefined;
  });

  async function seeded(
    embeddingService: IEmbeddingService,
    embeddingsEnabled = true,
  ): Promise<EntityServiceTestContext> {
    const context = await setupEntityService(
      [
        {
          name: "test",
          schema: minimalTestSchema,
          adapter: minimalTestAdapter,
        },
      ],
      { embeddingService, embeddingsEnabled },
    );
    await context.entityService.initialize();
    await Promise.all(
      [
        { id: "first", axis: 0 },
        { id: "second", axis: 1 },
      ].map(async ({ id, axis }) => {
        const entity = createTestEntity("test", {
          id,
          content: `Notes ${id}`,
          visibility: "public",
        });
        await context.entityService.createEntity({ entity });
        await storeCurrentEmbedding(context.entityService, {
          entityId: id,
          entityType: "test",
          embedding: Float32Array.from(along(axis)),
        });
      }),
    );
    return context;
  }

  test("compares it directly when it is of this brain's model, embedding nothing", async () => {
    const embedder = countingEmbedder();
    ctx = await seeded(embedder);
    const vector: SearchQueryVector = { ...identity, values: along(0) };

    const found = await ctx.entityService.search({
      query: "anything",
      options: { vector },
    });

    expect(embedder.embedQuery).not.toHaveBeenCalled();
    expect(found[0]?.entity.id).toBe("first");
  });

  test("embeds the words as ever when the vector is of another model, size or revision, or unsound", async () => {
    const others: SearchQueryVector[] = [
      { ...identity, model: "openai:other", values: along(0) },
      {
        ...identity,
        dimensions: MOCK_DIMENSIONS - 1,
        values: along(0).slice(1),
      },
      { ...identity, promptRevision: 7, values: along(0) },
      { ...identity, values: along(0).slice(1) },
      { ...identity, values: [Number.NaN, ...along(0).slice(1)] },
    ];
    const embedder = countingEmbedder();
    ctx = await seeded(embedder);
    const context = ctx;

    const firsts = await Promise.all(
      others.map(async (vector) => {
        const found = await context.entityService.search({
          query: "  the   words ",
          options: { vector },
        });
        return found[0]?.entity.id;
      }),
    );

    expect(firsts).toEqual(others.map(() => "second"));
    expect(embedder.embedQuery.mock.calls.map(([text]) => text)).toEqual(
      others.map(() => "the words"),
    );
  });

  test("searches the words alone when the brain indexes no meaning", async () => {
    const embedder = countingEmbedder();
    ctx = await seeded(embedder, false);

    const found = await ctx.entityService.search({
      query: "Notes first",
      options: { vector: { ...identity, values: along(1) } },
    });

    expect(embedder.embedQuery).not.toHaveBeenCalled();
    expect(found.map((result) => result.entity.id)).toContain("first");
  });
});

describe("a query's vector, to send to another brain", () => {
  let ctx: EntityServiceTestContext | undefined;
  afterEach(async () => {
    await ctx?.cleanup();
    ctx = undefined;
  });

  test("is of the words as this brain's own search would embed them, with its model", async () => {
    const embedder = countingEmbedder();
    ctx = await setupEntityService([], { embeddingService: embedder });

    const vector = await ctx.entityService.embedSearchQuery(
      "  tea \n ceremonies ",
    );

    expect(embedder.embedQuery.mock.calls.map(([text]) => text)).toEqual([
      "tea ceremonies",
    ]);
    expect(vector).toEqual({
      ...identity,
      values: Array.from(Float32Array.from(along(1))),
    });
  });

  test("is none when the brain indexes no meaning", async () => {
    const embedder = countingEmbedder();
    ctx = await setupEntityService([], {
      embeddingService: embedder,
      embeddingsEnabled: false,
    });

    expect(await ctx.entityService.embedSearchQuery("tea")).toBeUndefined();
    expect(embedder.embedQuery).not.toHaveBeenCalled();
  });
});

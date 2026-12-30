import { createClient } from "@libsql/client";
import { createTestEntity } from "../src/test/index";
import { afterEach, beforeEach, describe, expect, test, spyOn } from "bun:test";
import { storeCurrentEmbedding } from "./helpers/store-current-embedding";
import {
  setupEntityService,
  type EntityServiceTestContext,
} from "./helpers/setup-entity-service";
import { MOCK_DIMENSIONS, mockEmbeddingService } from "./helpers/mock-services";
import {
  imageAdapter,
  imageSchema,
  minimalTestAdapter,
  minimalTestSchema,
} from "./helpers/test-schemas";

describe("projectSemanticSpace", () => {
  let ctx: EntityServiceTestContext;

  beforeEach(async () => {
    ctx = await setupEntityService([
      { name: "test", schema: minimalTestSchema, adapter: minimalTestAdapter },
      { name: "image", schema: imageSchema, adapter: imageAdapter },
    ]);
    await ctx.entityService.initialize();
  });

  afterEach(async () => {
    await ctx.cleanup();
  });

  async function seedEmbedding(options: {
    id: string;
    entityType?: "test" | "image";
    visibility?: "public" | "shared" | "restricted";
    values: number[];
  }): Promise<void> {
    const entityType = options.entityType ?? "test";
    const entity = createTestEntity(entityType, {
      id: options.id,
      content: `Content for ${options.id}`,
      visibility: options.visibility ?? "public",
    });
    const embedding = new Float32Array(MOCK_DIMENSIONS);
    embedding.set(options.values);

    await ctx.entityService.createEntity({ entity });
    await storeCurrentEmbedding(ctx.entityService, {
      entityId: entity.id,
      entityType,
      embedding,
    });
  }

  // A row of a type the brain no longer loads keeps its embedding; a
  // projection of the whole corpus reads only the types it loads, so no
  // reader is handed a type it cannot parse.
  test("projects only the types the brain loads", async () => {
    await seedEmbedding({ id: "kept", values: [1, 0] });
    await seedEmbedding({ id: "stale", values: [0, 1] });
    for (const url of [ctx.dbConfig.url, ctx.embeddingDbConfig.url]) {
      const db = createClient({ url });
      await db.execute(
        url === ctx.dbConfig.url
          ? "UPDATE entities SET entityType = 'wish' WHERE id = 'stale'"
          : "UPDATE embeddings SET entity_type = 'wish' WHERE entity_id = 'stale'",
      );
      db.close();
    }

    const result = await ctx.entityService.projectSemanticSpace({});

    expect(result.points.map(({ entityId }) => entityId)).toEqual(["kept"]);
  });

  test("projects visible entities without exposing vectors", async () => {
    await seedEmbedding({ id: "origin", values: [1, 0] });
    await seedEmbedding({ id: "near", values: [1, 0] });
    await seedEmbedding({ id: "far", values: [0, 1] });

    const result = await ctx.entityService.projectSemanticSpace({
      types: ["test"],
      origin: { entityId: "origin", entityType: "test" },
    });

    expect(result.origin).toEqual({
      kind: "entity",
      entityId: "origin",
      entityType: "test",
    });
    expect(result.points.map(({ entityId }) => entityId)).toEqual([
      "far",
      "near",
    ]);
    expect(result.points[0]?.coordinates).toHaveLength(2);
    expect(result.points[0]?.coordinates.every(Number.isFinite)).toBe(true);
    expect(result.points[0]).not.toHaveProperty("embedding");
    expect(
      result.points.find(({ entityId }) => entityId === "near")
        ?.distanceToOrigin,
    ).toBeCloseTo(0);
    expect(
      result.points.find(({ entityId }) => entityId === "far")
        ?.distanceToOrigin,
    ).toBeCloseTo(1);
    expect(result.distanceRange).toEqual({ min: 0, max: 1 });
  });

  test("public search and map projection share an enabled index", async () => {
    await seedEmbedding({ id: "origin", values: [1, 0] });
    await seedEmbedding({ id: "near", values: [1, 0] });
    await seedEmbedding({
      id: "private",
      visibility: "restricted",
      values: [1, 0],
    });
    const vector = new Float32Array(MOCK_DIMENSIONS);
    vector[0] = 1;
    const provider = spyOn(
      mockEmbeddingService,
      "embedQuery",
    ).mockResolvedValue({ embedding: vector, usage: { tokens: 1 } });
    try {
      const results = await ctx.entityService.search({
        query: "Content",
        options: { visibilityScope: "public" },
      });
      expect(results.map(({ entity }) => entity.id).sort()).toEqual([
        "near",
        "origin",
      ]);
    } finally {
      provider.mockRestore();
    }
    const map = await ctx.entityService.projectSemanticSpace({
      types: ["test"],
      visibilityScope: "public",
      origin: { entityId: "origin", entityType: "test" },
    });
    expect(map.points.map(({ entityId }) => entityId)).toEqual(["near"]);
  });

  test("filters projected points by entity type", async () => {
    await seedEmbedding({ id: "origin", values: [1, 0] });
    await seedEmbedding({ id: "test-entity", values: [1, 0] });
    await seedEmbedding({
      id: "image-entity",
      entityType: "image",
      values: [0, 1],
    });

    const result = await ctx.entityService.projectSemanticSpace({
      types: ["image"],
      origin: { entityId: "origin", entityType: "test" },
    });

    expect(result.points.map(({ entityId }) => entityId)).toEqual([
      "image-entity",
    ]);
  });

  test("projects only the listed entities", async () => {
    await seedEmbedding({ id: "a", values: [1, 0] });
    await seedEmbedding({ id: "b", values: [0, 1] });
    await seedEmbedding({ id: "c", values: [1, 1] });
    await seedEmbedding({ id: "img", entityType: "image", values: [0, 1] });

    const result = await ctx.entityService.projectSemanticSpace({
      entities: [
        { entityType: "test", entityId: "a" },
        { entityType: "image", entityId: "img" },
        { entityType: "test", entityId: "missing" },
      ],
    });

    expect(
      result.points
        .map(({ entityType, entityId }) => `${entityType}:${entityId}`)
        .sort(),
    ).toEqual(["image:img", "test:a"]);
  });

  test("measures points from an origin of another type, within the scope", async () => {
    await seedEmbedding({ id: "origin", values: [1, 0] });
    await seedEmbedding({ id: "other", values: [0, 1] });
    await seedEmbedding({ id: "near", entityType: "image", values: [1, 0] });
    await seedEmbedding({ id: "far", entityType: "image", values: [0, 1] });
    await seedEmbedding({
      id: "hidden",
      visibility: "restricted",
      values: [1, 0],
    });

    const result = await ctx.entityService.projectSemanticSpace({
      types: ["image"],
      origin: { entityId: "origin", entityType: "test" },
    });
    const distance = (id: string): number | undefined =>
      result.points.find(({ entityId }) => entityId === id)?.distanceToOrigin;

    expect(result.origin).toEqual({
      kind: "entity",
      entityId: "origin",
      entityType: "test",
    });
    expect(distance("near")).toBeCloseTo(0);
    expect(distance("far")).toBeCloseTo(1);

    // An origin outside the caller's scope is not used.
    const hidden = await ctx.entityService.projectSemanticSpace({
      types: ["image"],
      origin: { entityId: "hidden", entityType: "test" },
    });
    expect(hidden.origin).toEqual({ kind: "centroid" });
  });

  test("fails closed to public visibility and allows explicit scope widening", async () => {
    await seedEmbedding({ id: "public-entity", values: [1, 0] });
    await seedEmbedding({
      id: "shared-entity",
      visibility: "shared",
      values: [0, 1],
    });
    await seedEmbedding({
      id: "restricted-entity",
      visibility: "restricted",
      values: [-1, 0],
    });

    const defaultResult = await ctx.entityService.projectSemanticSpace({
      types: ["test"],
    });
    const sharedResult = await ctx.entityService.projectSemanticSpace({
      types: ["test"],
      visibilityScope: "shared",
    });
    const restrictedResult = await ctx.entityService.projectSemanticSpace({
      types: ["test"],
      visibilityScope: "restricted",
    });

    expect(defaultResult.points.map(({ entityId }) => entityId)).toEqual([
      "public-entity",
    ]);
    expect(sharedResult.points.map(({ entityId }) => entityId)).toEqual([
      "public-entity",
      "shared-entity",
    ]);
    expect(restrictedResult.points.map(({ entityId }) => entityId)).toEqual([
      "public-entity",
      "restricted-entity",
      "shared-entity",
    ]);
  });

  test("falls back to the visible point centroid when the origin is unavailable", async () => {
    await seedEmbedding({ id: "one", values: [1, 0] });
    await seedEmbedding({ id: "two", values: [0, 1] });

    const result = await ctx.entityService.projectSemanticSpace({
      types: ["test"],
      origin: { entityId: "missing", entityType: "test" },
    });

    expect(result.origin).toEqual({ kind: "centroid" });
    expect(result.points[0]?.distanceToOrigin).toBeCloseTo(1 - Math.SQRT1_2);
    expect(result.points[1]?.distanceToOrigin).toBeCloseTo(1 - Math.SQRT1_2);
  });

  test("returns semantic neighbor relationships below the requested distance", async () => {
    await seedEmbedding({ id: "one", values: [1, 0] });
    await seedEmbedding({ id: "two", values: [0.99, 0.01] });
    await seedEmbedding({ id: "three", values: [0, 1] });

    const result = await ctx.entityService.projectSemanticSpace({
      types: ["test"],
      maxNeighborDistance: 0.1,
    });

    expect(result.neighbors).toHaveLength(1);
    expect(result.neighbors[0]).toMatchObject({
      source: { entityId: "one", entityType: "test" },
      target: { entityId: "two", entityType: "test" },
    });
    expect(result.neighbors[0]?.distance).toBeLessThan(0.1);
  });
});

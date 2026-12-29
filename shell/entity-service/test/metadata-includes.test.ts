import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { insertTestEntity } from "./helpers/test-entity-db";
import { MOCK_DIMENSIONS as DIMENSIONS } from "./helpers/mock-services";
import {
  setupEntityService,
  type EntityServiceTestContext,
} from "./helpers/setup-entity-service";
import { postAdapter, postSchema } from "./helpers/test-schemas";

/** A Board column lists only one member's cards, so its limit applies to them. */
describe("metadata includes filter", () => {
  let ctx: EntityServiceTestContext;
  const posts: Array<[string, unknown]> = [
    [
      "both",
      [
        { id: "ana", name: "Ana" },
        { id: "ben", name: "Ben" },
      ],
    ],
    ["ana", [{ id: "ana", name: "Ana B." }]],
    ["ben", [{ id: "ben", name: "Ben" }]],
    ["nobody", []],
    ["scalar", "ana"],
    ["object", { id: "ana" }],
    ["missing", undefined],
  ];

  beforeEach(async () => {
    ctx = await setupEntityService([
      { name: "post", schema: postSchema, adapter: postAdapter },
    ]);
    await Promise.all(
      posts.map(([slug, assignedTo], index) =>
        insertTestEntity(
          ctx.dbConfig,
          {
            id: slug,
            entityType: "post",
            content: slug,
            metadata: {
              slug,
              status: index % 2 ? "open" : "done",
              ...(assignedTo === undefined ? {} : { assignedTo }),
            },
            created: Date.now(),
            updated: Date.now() + index,
            embedding: new Float32Array(DIMENSIONS),
          },
          ctx.embeddingDbConfig,
        ),
      ),
    );
    await ctx.entityService.initialize();
  });

  afterEach(async () => {
    await ctx.cleanup();
  });

  async function ids(
    metadataIncludes: Record<string, Record<string, string>>,
    metadata?: Record<string, string>,
  ): Promise<string[]> {
    const listed = await ctx.entityService.listEntities({
      entityType: "post",
      options: {
        filter: { metadataIncludes, ...(metadata ? { metadata } : {}) },
        sortFields: [{ field: "updated", direction: "desc" }],
      },
    });
    return listed.map((entity) => entity.id);
  }

  test("lists entities whose array field holds a matching element", async () => {
    expect(await ids({ assignedTo: { id: "ana" } })).toEqual(["ana", "both"]);
    expect(await ids({ assignedTo: { id: "ben" } })).toEqual(["ben", "both"]);
    expect(await ids({ assignedTo: { id: "cleo" } })).toEqual([]);
  });

  test("requires every field on the same element", async () => {
    expect(await ids({ assignedTo: { id: "ana", name: "Ana" } })).toEqual([
      "both",
    ]);
    expect(await ids({ assignedTo: { id: "ana", name: "Ben" } })).toEqual([]);
  });

  test("combines with equality filters and counts the same entities", async () => {
    expect(
      await ids({ assignedTo: { id: "ana" } }, { status: "open" }),
    ).toEqual(["ana"]);
    expect(
      await ctx.entityService.countEntities({
        entityType: "post",
        options: {
          filter: { metadataIncludes: { assignedTo: { id: "ana" } } },
        },
      }),
    ).toBe(2);
  });

  test("refuses keys that are not field names", async () => {
    for (const filter of [
      { "assignedTo') OR ('1": { id: "x" } },
      { assignedTo: { "id') OR ('1": "x" } },
    ]) {
      await expect(ids(filter)).rejects.toThrow("Invalid metadata filter key");
    }
  });
});

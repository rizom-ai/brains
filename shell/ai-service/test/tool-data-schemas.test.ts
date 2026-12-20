import { describe, expect, it } from "bun:test";
import {
  getToolDataSchema,
  listToolDataSchema,
  searchToolDataSchema,
  sourceEntitySchema,
  toolSourcesDataSchema,
} from "../src/tool-data-schemas";

describe("read tool data schemas", () => {
  it("reads an entity, keeping extra fields and defaulting its metadata", () => {
    const entity = sourceEntitySchema.parse({
      id: "n1",
      entityType: "note",
      visibility: "shared",
    });
    expect(entity).toEqual({
      id: "n1",
      entityType: "note",
      visibility: "shared",
      metadata: {},
    });
    expect(
      sourceEntitySchema.safeParse({ id: "", entityType: "note" }).success,
    ).toBe(false);
  });

  it("reads search, get, list and own-source results", () => {
    const search = searchToolDataSchema.parse({
      results: [
        { entity: { id: "n1", entityType: "note" }, score: 0.8, excerpt: "x" },
      ],
    });
    expect(search.results[0]?.score).toBe(0.8);
    expect(
      searchToolDataSchema.safeParse({
        results: [
          { entity: { id: "n1", entityType: "note" }, score: Infinity },
        ],
      }).success,
    ).toBe(false);
    expect(
      getToolDataSchema.parse({ entity: { id: "p1", entityType: "post" } })
        .entity.metadata,
    ).toEqual({});
    expect(
      listToolDataSchema.parse({ entities: [{ id: "a", entityType: "note" }] })
        .entities,
    ).toHaveLength(1);
    expect(toolSourcesDataSchema.safeParse({ sources: [1, "x"] }).success).toBe(
      true,
    );
    expect(toolSourcesDataSchema.safeParse({}).success).toBe(false);
  });
});

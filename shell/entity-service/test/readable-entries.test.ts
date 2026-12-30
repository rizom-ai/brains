import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { createTestEntityAdapter } from "../src/test";
import { baseEntitySchema, type ContentVisibility } from "../src/types";
import {
  setupEntityService,
  type EntityServiceTestContext,
} from "./helpers/setup-entity-service";

describe("which of these entries a scope reads", () => {
  let ctx: EntityServiceTestContext;
  beforeEach(async () => {
    ctx = await setupEntityService(
      ["note", "post"].map((name) => ({
        name,
        adapter: createTestEntityAdapter(name),
        schema: baseEntitySchema,
      })),
      { embeddingsEnabled: false },
    );
    const write = (
      entityType: string,
      id: string,
      visibility: ContentVisibility,
    ): Promise<unknown> =>
      ctx.entityService.createEntity({
        entity: { entityType, id, content: "Text", metadata: {}, visibility },
      });
    await write("note", "open", "public");
    await write("note", "team", "shared");
    await write("note", 'odd "id"', "shared");
    await write("note", "closed", "restricted");
    await write("post", "closed", "shared");
    await write("post", "unasked", "public");
  });
  afterEach(() => ctx.cleanup());

  const asked = [
    { entityType: "note", id: "open" },
    { entityType: "note", id: "team" },
    { entityType: "note", id: 'odd "id"' },
    { entityType: "note", id: "closed" },
    { entityType: "note", id: "gone" },
    { entityType: "post", id: "closed" },
  ];
  const readable = async (
    visibilityScope?: ContentVisibility,
  ): Promise<string[]> =>
    (
      await ctx.entityService.readableEntries({
        entries: asked,
        visibilityScope,
      })
    )
      .map(({ entityType, id }) => `${entityType}/${id}`)
      .sort();

  it("names those within the scope, by type and id", async () => {
    expect(await readable("shared")).toEqual([
      'note/odd "id"',
      "note/open",
      "note/team",
      "post/closed",
    ]);
    expect(await readable("restricted")).toEqual([
      "note/closed",
      'note/odd "id"',
      "note/open",
      "note/team",
      "post/closed",
    ]);
  });

  it("names the public ones alone when no scope is given", async () => {
    expect(await readable()).toEqual(["note/open"]);
  });

  it("names none when none are asked for", async () => {
    expect(
      await ctx.entityService.readableEntries({
        entries: [],
        visibilityScope: "restricted",
      }),
    ).toEqual([]);
  });
});

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import {
  makesPublic,
  startingVisibility,
  startingVisibilityFrom,
  type EntityTypeConfig,
} from "../src";
import {
  noteSchema,
  noteAdapter,
  createNoteInput,
} from "./helpers/test-schemas";
import {
  setupEntityService,
  type EntityServiceTestContext,
} from "./helpers/setup-entity-service";

describe("where an entry of a type starts", () => {
  const typed = (
    config: EntityTypeConfig,
  ): { getEntityTypeConfig: () => EntityTypeConfig } => ({
    getEntityTypeConfig: () => config,
  });
  const narrow = typed({ defaultVisibility: "restricted" });

  test("is public, unless the type says otherwise", () => {
    expect(startingVisibility("note", typed({}))).toBe("public");
    expect(startingVisibility("event", narrow)).toBe("restricted");
    expect(
      startingVisibility(
        "card",
        typed({ fixedVisibility: "shared", defaultVisibility: "restricted" }),
      ),
    ).toBe("shared");
  });

  test("is the narrowest level its writer may give, never public", () => {
    expect(startingVisibilityFrom("admin", "event", narrow)).toBe("restricted");
    expect(startingVisibilityFrom("trusted", "event", narrow)).toBe("shared");
    expect(startingVisibilityFrom("trusted", "note", typed({}))).toBe("public");
  });

  test("makes nothing public that names no level", () => {
    expect(makesPublic("event", undefined, {}, narrow)).toBe(false);
    expect(makesPublic("note", undefined, {}, typed({}))).toBe(true);
    expect(
      makesPublic("event", undefined, { visibility: "public" }, narrow),
    ).toBe(true);
  });
});

describe("a type that starts Restricted", () => {
  let ctx: EntityServiceTestContext;

  beforeEach(async () => {
    ctx = await setupEntityService([
      {
        name: "note",
        schema: noteSchema,
        adapter: noteAdapter,
        config: { defaultVisibility: "restricted" },
      },
    ]);
  });

  afterEach(async () => {
    await ctx.cleanup();
  });

  const note = createNoteInput({ title: "Note", content: "Body", tags: [] });
  /** The record, and the document it is written to its file as. */
  async function stored(
    id: string,
  ): Promise<{ visibility: string; document: string }> {
    const record = await ctx.entityService.getEntity({
      entityType: "note",
      id,
      visibilityScope: "restricted",
    });
    if (!record) throw new Error("Missing entity");
    return {
      visibility: record.visibility,
      document: ctx.entityService.serializeEntity(record),
    };
  }

  test("stores a record nobody named a level for as Restricted", async () => {
    const { visibility: _named, ...unnamed } = note;
    const { entityId } = await ctx.entityService.createEntity({
      entity: unnamed,
    });
    const record = await stored(entityId);
    expect(record.visibility).toBe("restricted");
    expect(record.document).toContain("visibility: restricted");
  });

  test("stores a public record as asked, and its document says so", async () => {
    const { entityId } = await ctx.entityService.createEntity({
      entity: { ...note, visibility: "public" },
    });
    const record = await stored(entityId);
    expect(record.visibility).toBe("public");
    expect(record.document).toContain("visibility: public");
  });
});

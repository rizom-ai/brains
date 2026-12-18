import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import {
  noteSchema,
  noteAdapter,
  createNoteInput,
} from "./helpers/test-schemas";
import {
  setupEntityService,
  type EntityServiceTestContext,
} from "./helpers/setup-entity-service";

describe("a type with a fixed visibility", () => {
  let ctx: EntityServiceTestContext;

  beforeEach(async () => {
    ctx = await setupEntityService([
      {
        name: "note",
        schema: noteSchema,
        adapter: noteAdapter,
        config: { fixedVisibility: "public" },
      },
    ]);
  });

  afterEach(async () => {
    await ctx.cleanup();
  });

  const note = createNoteInput({ title: "Note", content: "Body", tags: [] });

  test("stores a record at its visibility", async () => {
    const { entityId } = await ctx.entityService.createEntity({
      entity: { ...note, visibility: "public" },
    });
    const stored = await ctx.entityService.getEntity({
      entityType: "note",
      id: entityId,
    });
    expect(stored?.visibility).toBe("public");
  });

  test("refuses a create at any other visibility as a policy, which sync retries rather than quarantines", async () => {
    const error = await ctx.entityService
      .createEntity({ entity: { ...note, visibility: "shared" } })
      .catch((cause: unknown) => cause);
    expect(error).toMatchObject({
      name: "EntityValidationError",
      phase: "persist",
    });
    expect(String(error)).toContain("always public");
  });

  test("refuses an update that moves a record to another visibility", async () => {
    const { entityId } = await ctx.entityService.createEntity({
      entity: note,
    });
    const stored = await ctx.entityService.getEntity({
      entityType: "note",
      id: entityId,
    });
    if (!stored) throw new Error("Missing entity");
    const error = await ctx.entityService
      .updateEntity({ entity: { ...stored, visibility: "restricted" } })
      .catch((cause: unknown) => cause);
    expect(error).toMatchObject({
      name: "EntityValidationError",
      phase: "persist",
    });
  });
});

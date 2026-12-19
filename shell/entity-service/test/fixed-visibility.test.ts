import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { fileURLToPath } from "node:url";
import { applyVisibilityToMarkdown } from "../src/frontmatter";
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

  /** A row stored before its type was pinned, as the export wrote it then. */
  async function storedBeforePinning(
    visibility: "shared" | "restricted",
  ): Promise<string> {
    const { entityId } = await ctx.entityService.createEntity({
      entity: note,
    });
    const db = new Database(fileURLToPath(ctx.dbConfig.url));
    const row = db
      .query<{ content: string }, [string]>(
        "SELECT content FROM entities WHERE id = ?",
      )
      .get(entityId);
    if (!row) throw new Error("Missing row");
    db.query(
      "UPDATE entities SET visibility = ?, content = ? WHERE id = ?",
    ).run(
      visibility,
      applyVisibilityToMarkdown(row.content, visibility),
      entityId,
    );
    db.close();
    return entityId;
  }

  test("brings records stored before the type was pinned to its visibility", async () => {
    const shared = await storedBeforePinning("shared");
    const pinned = await ctx.entityService.createEntity({
      entity: createNoteInput({ title: "Pinned", content: "Body", tags: [] }),
    });

    expect(await ctx.entityService.applyFixedVisibility()).toEqual({
      repaired: 1,
      skipped: 0,
    });
    const repaired = await ctx.entityService.getEntity({
      entityType: "note",
      id: shared,
    });
    expect(repaired?.visibility).toBe("public");
    expect(repaired?.content).not.toContain("visibility:");
    expect(
      (
        await ctx.entityService.getEntity({
          entityType: "note",
          id: pinned.entityId,
        })
      )?.visibility,
    ).toBe("public");
    // An edit that keeps the stored visibility is accepted again.
    if (!repaired) throw new Error("Missing entity");
    await ctx.entityService.updateEntity({
      entity: { ...repaired, content: `${repaired.content}\n\nEdited` },
    });
    expect(await ctx.entityService.applyFixedVisibility()).toEqual({
      repaired: 0,
      skipped: 0,
    });
  });
});

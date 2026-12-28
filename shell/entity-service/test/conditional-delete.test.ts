import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { entityRevision } from "../src/entity-revision";
import type { DeleteEntityRequest } from "../src/types";
import {
  noteAdapter,
  noteSchema,
  createNoteInput,
} from "./helpers/test-schemas";
import {
  setupEntityService,
  type EntityServiceTestContext,
} from "./helpers/setup-entity-service";

describe("deleteEntity with an expected content hash", () => {
  let ctx: EntityServiceTestContext;

  beforeEach(async () => {
    ctx = await setupEntityService([
      { name: "note", schema: noteSchema, adapter: noteAdapter },
    ]);
  });

  afterEach(async () => {
    await ctx.cleanup();
  });

  async function createNote(): Promise<{ id: string; contentHash: string }> {
    const { entityId } = await ctx.entityService.createEntity({
      entity: createNoteInput({ title: "Draft", content: "Body", tags: [] }),
    });
    const note = await ctx.entityService.getEntity(
      { entityType: "note", id: entityId },
      noteSchema,
    );
    if (!note) throw new Error("Note should exist");
    return { id: note.id, contentHash: note.contentHash };
  }

  async function retirement(
    visibility: "public" | "shared" = "public",
    groups?: string[],
  ): Promise<DeleteEntityRequest> {
    const { entityService } = ctx;
    const write = async (id: string, day: number): Promise<string> => {
      await entityService.createEntity({
        entity: {
          ...createNoteInput({ title: id, content: "Body", tags: [] }, id),
          // A document normally names itself in its filename.
          metadata: { filename: `${id}.pdf` },
          visibility,
          ...(groups && { groups }),
          created: `2025-02-0${day}T00:00:00Z`,
        },
      });
      const stored = await entityService.getEntityRaw({
        entityType: "note",
        id,
        visibilityScope: visibility,
      });
      if (!stored) throw new Error("Expected a stored note");
      return entityRevision(stored);
    };
    return {
      entityType: "note",
      id: "older-file",
      options: {
        retireIfUnused: {
          expectedRevision: await write("older-file", 1),
          replacementId: "newer-file",
          replacementRevision: await write("newer-file", 2),
        },
      },
    };
  }

  test("retires an unused older record only while the reviewed replacement exists", async () => {
    const request = await retirement();
    expect(await ctx.entityService.deleteEntity(request)).toBe(true);
    expect(
      await ctx.entityService.getEntity({
        entityType: "note",
        id: "newer-file",
      }),
    ).not.toBeNull();
  });

  test("checks all references but discloses only those readable by this reviewer", async () => {
    const { entityService } = ctx;
    await retirement();
    const request = {
      entityType: "note",
      id: "older-file",
      visibilityScope: "public",
      replacementId: "newer-file",
    } as const;
    expect(
      (await entityService.reviewArtifact(request, async () => false))?.kind,
    ).toBe("unused");
    expect(
      await entityService.reviewArtifact(request, async () => true),
    ).toMatchObject({ kind: "used", uses: [] });
    await entityService.createEntity({
      entity: {
        ...createNoteInput(
          { title: "Secret", content: "older-file", tags: [] },
          "secret",
        ),
        visibility: "restricted",
      },
    });
    expect(
      await entityService.reviewArtifact(request, async () => false),
    ).toMatchObject({ kind: "used", uses: [] });
    expect(
      await entityService.reviewArtifact(
        { ...request, visibilityScope: "restricted" },
        async () => false,
      ),
    ).toMatchObject({
      kind: "used",
      uses: [{ entityType: "note", id: "secret" }],
    });
  });
  test("pages only readable uses and keeps its place when an earlier use goes away", async () => {
    const { entityService } = ctx;
    const removal = await retirement();
    const request = {
      entityType: "note",
      id: "older-file",
      replacementId: "newer-file",
      visibilityScope: "public",
    } as const;
    for (const id of ["g", "b", "f", "a", "c", "d", "e", "z"]) {
      await entityService.createEntity({
        entity: {
          ...createNoteInput(
            { title: id, content: "older-file", tags: [] },
            id,
          ),
          visibility: id === "b" || id === "z" ? "restricted" : "public",
        },
      });
    }
    const first = await entityService.reviewArtifact(
      request,
      async () => false,
    );
    if (first?.kind !== "used" || !first.nextAfter)
      throw new Error("Expected a second page");
    expect(first.uses.map((use) => use.id)).toEqual(["a", "c", "d", "e", "f"]);
    expect(first.nextAfter).toEqual({ entityType: "note", id: "f" });
    await entityService.deleteEntity({ entityType: "note", id: "a" });
    const next = await entityService.reviewArtifact(
      { ...request, usesAfter: first.nextAfter },
      async () => false,
    );
    expect(next).toMatchObject({
      kind: "used",
      uses: [{ entityType: "note", id: "g" }],
    });
    expect(next).not.toHaveProperty("nextAfter");
    // Exactly five visible uses: the private ones must not trigger a sixth row or continuation.
    const exact = await entityService.reviewArtifact(
      request,
      async () => false,
    );
    if (exact?.kind !== "used") throw new Error("Expected uses");
    expect(exact.uses).toHaveLength(5);
    expect(exact.nextAfter).toBeUndefined();
    expect(await entityService.deleteEntity(removal)).toBe(false);
  });

  test("a replacement removed before retirement keeps the original", async () => {
    const request = await retirement();
    await ctx.entityService.deleteEntity({
      entityType: "note",
      id: "newer-file",
    });
    expect(await ctx.entityService.deleteEntity(request)).toBe(false);
  });

  test("keeps an earlier file assigned to a group even without a direct sharing key", async () => {
    const request = await retirement("shared", ["Board"]);
    expect(await ctx.entityService.deleteEntity(request)).toBe(false);
  });

  test("a sharing grant prepared after the read protects the original", async () => {
    const request = await retirement("shared");
    const row = await ctx.entityService.getEntityRaw({
      entityType: "note",
      id: request.id,
      visibilityScope: "shared",
    });
    if (!row) throw new Error("Expected a shared note");
    expect(await ctx.entityService.sharingTarget(row, true)).not.toBeNull();
    expect(await ctx.entityService.deleteEntity(request)).toBe(false);
  });

  test("a metadata-only attachment keeps the original regardless of the draft's visibility", async () => {
    const request = await retirement();
    await ctx.entityService.createEntity({
      entity: {
        ...createNoteInput(
          { title: "Private", content: "Unpublished", tags: [] },
          "draft",
        ),
        visibility: "restricted",
        metadata: { documents: [{ id: request.id }] },
      },
    });
    expect(await ctx.entityService.deleteEntity(request)).toBe(false);
  });

  test("a restricted reference added after the read prevents automatic removal", async () => {
    const request = await retirement();
    await ctx.entityService.createEntity({
      entity: {
        ...createNoteInput(
          { title: "Private", content: "[[document/older-file]]", tags: [] },
          "link",
        ),
        visibility: "restricted",
      },
    });
    expect(await ctx.entityService.deleteEntity(request)).toBe(false);
    expect(
      await ctx.entityService.getEntity({ entityType: "note", id: request.id }),
    ).not.toBeNull();
  });

  test("deletes the version that was read", async () => {
    const note = await createNote();

    const deleted = await ctx.entityService.deleteEntity({
      entityType: "note",
      id: note.id,
      options: { expectedContentHash: note.contentHash },
    });

    expect(deleted).toBe(true);
    expect(
      await ctx.entityService.getEntity({ entityType: "note", id: note.id }),
    ).toBeNull();
  });

  test("keeps an entity that changed since it was read", async () => {
    const note = await createNote();
    const current = await ctx.entityService.getEntity(
      { entityType: "note", id: note.id },
      noteSchema,
    );
    if (!current) throw new Error("Note should exist");
    await ctx.entityService.updateEntity({
      entity: { ...current, content: "Changed meanwhile" },
    });

    const deleted = await ctx.entityService.deleteEntity({
      entityType: "note",
      id: note.id,
      options: { expectedContentHash: note.contentHash },
    });

    expect(deleted).toBe(false);
    const kept = await ctx.entityService.getEntity(
      { entityType: "note", id: note.id },
      noteSchema,
    );
    expect(kept?.content).toContain("Changed meanwhile");
  });
});

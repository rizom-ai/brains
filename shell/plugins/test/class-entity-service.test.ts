import { describe, expect, it, spyOn } from "bun:test";
import { z } from "@brains/utils/zod";
import { createMockShell } from "../src/test/mock-shell";
import { baseEntitySchema, createTestEntityAdapter } from "../test";
import type { BaseEntity } from "@brains/entity-service";
import { classEntityServiceOf } from "../src";
import { probeRuntime } from "../src/test/probe-service-runtime";

/**
 * The entity service a first-party service converted from a class reads
 * and writes through, as its class did through context.entityService: a
 * read parsed by the schema it names, as the entity service parses one,
 * and every write handed on as written. Email triage and the forms engine
 * read and write their records through it.
 */

const noteSchema = baseEntitySchema.extend({
  entityType: z.literal("note"),
  metadata: z.object({ title: z.string() }),
});

describe("a converted class's entity service", () => {
  it("parses a read by the schema it names, and hands a write on as written", async () => {
    const shell = createMockShell();
    shell
      .getEntityRegistry()
      .registerEntityType(
        "note",
        baseEntitySchema,
        createTestEntityAdapter("note"),
      );
    const entities = classEntityServiceOf(await probeRuntime(shell));

    await entities.createEntity({
      entity: {
        id: "n1",
        entityType: "note",
        content: "One",
        visibility: "public",
        metadata: { title: "One", extra: true },
      },
    });
    await entities.upsertEntity({
      entity: {
        id: "n2",
        entityType: "note",
        content: "Two",
        visibility: "public",
        metadata: { title: "Two" },
        contentHash: "",
        created: "2026-01-01T00:00:00.000Z",
        updated: "2026-01-01T00:00:00.000Z",
      },
    });
    const request = {
      entityType: "note",
      id: "n1",
      visibilityScope: "public" as const,
    };
    const raw = await entities.getEntity(request);
    const parsed = await entities.getEntity(request, noteSchema);
    expect(raw?.metadata).toEqual({ title: "One", extra: true });
    // The schema strips what it does not name, as the entity service's own
    // parse does.
    expect(parsed?.metadata).toEqual({ title: "One" });
    expect(parsed?.entityType).toBe("note");

    const listed = await entities.listEntities(
      {
        entityType: "note",
        options: { filter: { visibilityScope: "public" } },
      },
      noteSchema,
    );
    expect(listed.map(({ id }) => id).sort()).toEqual(["n1", "n2"]);
    expect(
      await entities.countEntities({
        entityType: "note",
        options: { filter: { visibilityScope: "public" } },
      }),
    ).toBe(2);

    if (!raw) throw new Error("Missing note");
    await entities.updateEntity({ entity: { ...raw, content: "One, again" } });
    expect((await entities.getEntity(request))?.content).toBe("One, again");
  });

  it("parses a search hit by the schema it names, and deletes a record", async () => {
    const shell = createMockShell();
    shell
      .getEntityRegistry()
      .registerEntityType(
        "note",
        baseEntitySchema,
        createTestEntityAdapter("note"),
      );
    const entities = classEntityServiceOf(await probeRuntime(shell));
    await entities.createEntity({
      entity: {
        id: "n1",
        entityType: "note",
        content: "One",
        visibility: "public",
        metadata: { title: "One", extra: true },
      },
    });

    const search = {
      query: "One",
      options: { types: ["note"], visibilityScope: "public" as const },
    };
    const stored = await entities.getEntity({
      entityType: "note",
      id: "n1",
      visibilityScope: "public",
    });
    if (!stored) throw new Error("Missing note");
    // The fake holds no vectors, so the hit is the one the brain would give.
    spyOn(shell.getEntityService(), "search").mockResolvedValue([
      { entity: stored, score: 0.9, excerpt: "One" },
    ]);
    const [raw] = await entities.search(search);
    const [parsed] = await entities.search(search, noteSchema);
    expect(raw?.entity.metadata).toEqual({ title: "One", extra: true });
    expect(parsed?.entity.metadata).toEqual({ title: "One" });
    expect(parsed?.score).toBe(raw?.score);

    await entities.deleteEntity({ entityType: "note", id: "n1" });
    expect(
      await entities.getEntity({
        entityType: "note",
        id: "n1",
        visibilityScope: "public",
      }),
    ).toBeNull();
  });

  it("reads whether the brain holds a type", async () => {
    const shell = createMockShell();
    shell
      .getEntityRegistry()
      .registerEntityType(
        "note",
        baseEntitySchema,
        createTestEntityAdapter("note"),
      );
    const { entityReads } = await probeRuntime(shell);
    expect(entityReads.hasEntityType("note")).toBe(true);
    expect(entityReads.hasEntityType("deck")).toBe(false);
  });

  it("still names who made a record when it parses a read", async () => {
    const shell = createMockShell();
    shell
      .getEntityRegistry()
      .registerEntityType(
        "note",
        baseEntitySchema,
        createTestEntityAdapter("note"),
      );
    const entities = classEntityServiceOf(await probeRuntime(shell));
    const niels = { kind: "user" as const, userId: "usr_niels" };
    await entities.createEntity({
      entity: {
        id: "intergov",
        entityType: "note",
        content: "Niels takes the round",
        visibility: "shared",
        metadata: { title: "Intergov" },
      },
      options: { eventContext: { actor: niels } },
    });
    const visibilityScope = "shared" as const;
    // No type's schema names the maker; the record still has it.
    const maker = (entity: BaseEntity | null): unknown => entity?.createdBy;

    expect(
      maker(
        await entities.getEntity(
          { entityType: "note", id: "intergov", visibilityScope },
          noteSchema,
        ),
      ),
    ).toEqual(niels);
    expect(
      (
        await entities.listEntities(
          { entityType: "note", options: { filter: { visibilityScope } } },
          noteSchema,
        )
      ).map(maker),
    ).toEqual([niels]);
  });
});

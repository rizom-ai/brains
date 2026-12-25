import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { createClient } from "@libsql/client";
import type { BaseEntity } from "@brains/contracts";
import { computeContentHash, stableJson } from "@brains/utils/hash";
import { createEntityDatabase } from "../src/db";
import { EntityExportStore } from "../src/entity-export-store";
import { ProjectionWriteIntentApplier } from "../src/projection-write-intent-applier";
import { createTestEntity } from "../src/test/index";
import {
  setupEntityService,
  type EntityServiceTestContext,
} from "./helpers/setup-entity-service";
import {
  minimalTestAdapter,
  minimalTestSchema,
  noteAdapter,
  noteSchema,
  type Note,
} from "./helpers/test-schemas";

const text = (header: string): string => `---\n${header}\n---\nBudget\n`;

describe("the groups a record is kept for", () => {
  let ctx: EntityServiceTestContext;

  beforeEach(async () => {
    ctx = await setupEntityService(
      [
        {
          name: "test",
          schema: minimalTestSchema,
          adapter: minimalTestAdapter,
        },
        { name: "note", schema: noteSchema, adapter: noteAdapter },
      ],
      { embeddingsEnabled: false },
    );
    await ctx.entityService.initialize();
  });
  afterEach(async () => {
    ctx.entityService.close();
    await ctx.cleanup();
  });

  async function stored(id = "budget"): Promise<BaseEntity> {
    const entity = await ctx.entityService.getEntity({
      entityType: "test",
      id,
      visibilityScope: "restricted",
    });
    if (!entity) throw new Error(`Missing ${id}`);
    return entity;
  }
  async function create(fields: Partial<BaseEntity>): Promise<void> {
    await ctx.entityService.createEntity({
      entity: createTestEntity("test", {
        id: "budget",
        content: "Budget",
        visibility: "restricted",
        ...fields,
      }),
    });
  }

  it("stores the names trimmed, once each and in a stable order, with the text", async () => {
    await create({ groups: [" Finance", "board", "Board", "finance "] });
    const entity = await stored();
    expect(entity.groups).toEqual(["board", "Finance"]);
    expect(entity.content).toBe(
      text("visibility: restricted\ngroups:\n  - board\n  - Finance"),
    );
    expect(entity.metadata).not.toHaveProperty("groups");
  });

  it("refuses a name no group can have", async () => {
    const refused = [[""], ["x".repeat(81)]].map((groups) =>
      create({ groups }).then(
        () => "stored",
        () => "refused",
      ),
    );
    expect(await Promise.all(refused)).toEqual(["refused", "refused"]);
  });

  it("never takes a name from the text alone", async () => {
    await create({ content: text("groups:\n  - Board") });
    const created = await stored();
    expect(created.groups).toBeUndefined();
    expect(created.content).not.toContain("groups");
    // Nor does reading a document as an entity hand one over.
    expect(
      ctx.entityService.deserializeEntity(text("groups: [Board]"), "test"),
    ).not.toHaveProperty("groups");
  });

  it("keeps them through a write that does not name any", async () => {
    await create({ groups: ["Board"] });
    const { groups: _groups, ...rest } = await stored();
    await ctx.entityService.updateEntity({
      entity: { ...rest, content: "New text" },
    });
    const updated = await stored();
    expect(updated.groups).toEqual(["Board"]);
    expect(updated.content).toContain("New text");
    expect(updated.content).toContain("groups:\n  - Board");
  });

  it("keeps them through a type's own typed body and frontmatter", async () => {
    await ctx.entityService.createEntity<Note>({
      entity: {
        id: "plan",
        entityType: "note",
        title: "Plan",
        tags: [],
        content: "Body",
        metadata: {},
        visibility: "restricted",
        groups: ["Board"],
      },
    });
    const entity = await ctx.entityService.getEntity({
      entityType: "note",
      id: "plan",
      visibilityScope: "restricted",
    });
    expect(entity?.groups).toEqual(["Board"]);
    if (!entity) throw new Error("Missing plan");
    expect(ctx.entityService.serializeEntity(entity)).toContain(
      "groups:\n  - Board",
    );
    expect(
      ctx.entityService.unknownFrontmatterKeys(
        text("title: Plan\ngroups: [Board]"),
        "note",
      ),
    ).toEqual([]);
  });

  it("changes them alone, and clears them with an empty list", async () => {
    await create({ groups: ["Board"] });
    const before = await stored();
    await ctx.entityService.updateEntity({
      entity: { ...before, groups: ["Board", "Finance"] },
    });
    const wider = await stored();
    expect(wider.groups).toEqual(["Board", "Finance"]);
    expect(wider.contentHash).not.toBe(before.contentHash);
    await ctx.entityService.updateEntity({ entity: { ...wider, groups: [] } });
    const cleared = await stored();
    expect(cleared.groups).toBeUndefined();
    expect(cleared.content).toBe(text("visibility: restricted"));
  });

  it("writes nothing when the names are the same", async () => {
    await create({ groups: ["Board"] });
    const before = await stored();
    const result = await ctx.entityService.updateEntity({
      entity: { ...before, groups: ["Board"] },
    });
    expect(result.skipped).toBe(true);
    expect((await stored()).updated).toBe(before.updated);
  });

  it("has none on a public record, and drops them when one becomes public", async () => {
    await create({ visibility: "public", groups: ["Board"] });
    expect((await stored()).groups).toBeUndefined();
    await create({ id: "kept", groups: ["Board"] });
    await ctx.entityService.updateEntity({
      entity: { ...(await stored("kept")), visibility: "public" },
    });
    const opened = await stored("kept");
    expect(opened.groups).toBeUndefined();
    expect(opened.content).toBe("Budget\n");
  });

  it("carries them to a new id", async () => {
    await create({ groups: ["Board"] });
    await ctx.entityService.renameEntity({
      entityType: "test",
      id: "budget",
      newId: "budget-2027",
    });
    expect((await stored("budget-2027")).groups).toEqual(["Board"]);
  });

  it("gives a write its own revision, and leaves an ordinary record's as it was", async () => {
    await create({ groups: ["Board"] });
    const request = {
      entityType: "test",
      id: "budget",
      visibilityScope: "restricted" as const,
    };
    const before = await ctx.entityService.getEntityWriteSnapshot(request);
    await ctx.entityService.updateEntity({
      entity: { ...(await stored()), groups: ["Finance"] },
    });
    const after = await ctx.entityService.getEntityWriteSnapshot(request);
    if (!before || !after) throw new Error("No snapshot");
    expect(after.revision).not.toBe(before.revision);

    // As it was computed before records named groups.
    await create({ id: "ordinary" });
    const { contentHash, metadata, visibility } = await stored("ordinary");
    expect(
      await ctx.entityService.getEntityWriteSnapshot({
        ...request,
        id: "ordinary",
      }),
    ).toMatchObject({
      revision: computeContentHash(
        stableJson({ contentHash, metadata, visibility }),
      ),
    });
  });

  it("keeps them when a projection rewrites the record", async () => {
    await create({ groups: ["Board"] });
    const { db, client } = createEntityDatabase(ctx.dbConfig);
    try {
      const applier = new ProjectionWriteIntentApplier({
        entityExportStore: new EntityExportStore(db),
      });
      const intent = {
        operation: "upsert" as const,
        entity: {
          id: "budget",
          entityType: "test",
          content: text("visibility: restricted"),
          metadata: {},
          visibility: "restricted" as const,
        },
      };
      const owner = { ruleId: "r", ruleVersion: "1", inputFingerprint: "f" };
      await db.transaction((transaction) =>
        applier.apply(transaction, intent, 10, owner),
      );
      const projected = await stored();
      expect(projected.groups).toEqual(["Board"]);
      expect(projected.content).toContain("groups:\n  - Board");
      await db.transaction((transaction) =>
        applier.apply(
          transaction,
          {
            ...intent,
            entity: { ...intent.entity, content: "x", visibility: "public" },
          },
          11,
          owner,
        ),
      );
      expect((await stored()).groups).toBeUndefined();
    } finally {
      client.close();
    }
  });

  it("migrates rows stored before the field without changing them", async () => {
    const migration = await Bun.file(
      new URL("../drizzle/0018_entity_groups.sql", import.meta.url),
    ).text();
    const db = createClient({ url: ":memory:" });
    try {
      await db.execute(
        "CREATE TABLE entities (id text NOT NULL, content text NOT NULL, visibility text NOT NULL, sharing_key text)",
      );
      await db.execute(
        "INSERT INTO entities VALUES ('budget', 'untouched', 'restricted', 'same-key')",
      );
      await db.batch(migration.split("--> statement-breakpoint"));
      expect((await db.execute("SELECT * FROM entities")).rows).toMatchObject([
        {
          id: "budget",
          content: "untouched",
          visibility: "restricted",
          sharing_key: "same-key",
          groups: null,
        },
      ]);
    } finally {
      db.close();
    }
  });
});

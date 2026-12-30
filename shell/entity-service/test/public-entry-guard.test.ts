import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { StaysHereRefusal } from "@brains/contracts";
import { trackPeerContent } from "@brains/operation-context";
import { caughtError } from "@brains/test-utils";
import { createClient } from "@libsql/client";
import { withKeptHereConsent } from "../src/kept-here-consent";
import { createTestEntity, createTestEntityAdapter } from "../src/test/index";
import {
  baseEntitySchema,
  type BaseEntity,
  type EntityWriteSnapshot,
  type UpdateEntityOptions,
} from "../src/types";
import {
  setupEntityService,
  type EntityServiceTestContext,
} from "./helpers/setup-entity-service";

const BRAIN = "third.example";
const PAGE = { entityType: "note", id: "page" };

/** The refusal of a write that must not go through. */
function refused(write: Promise<unknown> | undefined): Promise<Error> {
  if (!write) throw new Error("No such write");
  return write.then(() => {
    throw new Error("It went through");
  }, caughtError);
}

describe("a public entry that would leave the site", () => {
  let ctx: EntityServiceTestContext;
  /** Runs once an update is planned, before its transaction. */
  let beforeCommit = async (): Promise<void> => {};

  beforeEach(async () => {
    beforeCommit = async (): Promise<void> => {};
    ctx = await setupEntityService(
      ["note", "remark"].map((name) => ({
        name,
        schema: baseEntitySchema,
        adapter: createTestEntityAdapter(name),
        ...(name === "remark" && {
          config: { quotesEntry: { typeField: "onType", idField: "onId" } },
        }),
      })),
      {
        mutationAdmission: {
          assertMutationAdmission: (): Promise<void> => beforeCommit(),
        },
      },
    );
    await create("page");
  });

  afterEach(async () => {
    await ctx.cleanup();
  });

  const create = (
    id: string,
    fields: Partial<BaseEntity> = {},
    entityType = "note",
  ): Promise<unknown> =>
    ctx.entityService.createEntity({
      entity: createTestEntity(entityType, {
        id,
        content: id,
        visibility: "public",
        ...fields,
      }),
    });

  const stored = async (
    id: string,
    entityType = "note",
  ): Promise<EntityWriteSnapshot> => {
    const found = await ctx.entityService.getEntityWriteSnapshot({
      entityType,
      id,
      visibilityScope: "restricted",
    });
    if (!found) throw new Error(`No ${entityType} ${id}`);
    return found;
  };

  const onTheSite = async (id: string, entityType = "note"): Promise<boolean> =>
    (await ctx.entityService.getEntity({
      entityType,
      id,
      visibilityScope: "public",
    })) !== null;

  type Options = Pick<UpdateEntityOptions, "statesFromBrains">;
  const agreed = (entry = PAGE, brains = [BRAIN]): Options =>
    withKeptHereConsent<Options>(entry, brains, {});
  type Write = (options: Options) => Promise<unknown>;

  /** What Allow sharing does. */
  const clear = async (): Promise<unknown> =>
    ctx.entityService.updateEntity({
      entity: { ...(await stored("page")).entity, fromBrains: [] },
      options: { statesFromBrains: true },
    });

  /** Every way an existing entry is written, each naming the brain its own way. */
  const writes: Record<string, Write> = {
    update: async (options) =>
      ctx.entityService.updateEntity({
        entity: { ...(await stored("page")).entity, fromBrains: [BRAIN] },
        options,
      }),
    "update by a job that read the brain": async (options) => {
      const { entity } = await stored("page");
      return trackPeerContent(
        () =>
          ctx.entityService.updateEntity({
            entity: { ...entity, content: "Rewritten" },
            options,
          }),
        [BRAIN],
      );
    },
    "update that also takes it off public": async (options) =>
      ctx.entityService.updateEntity({
        entity: {
          ...(await stored("page")).entity,
          fromBrains: [BRAIN],
          visibility: "shared",
        },
        options,
      }),
    upsert: async (options) =>
      ctx.entityService.upsertEntity({
        entity: { ...(await stored("page")).entity, fromBrains: [BRAIN] },
        options,
      }),
    "file import": async (options) => {
      const { entity, revision } = await stored("page");
      return ctx.entityService.upsertEntity({
        entity: { ...entity, fromBrains: [BRAIN] },
        options: {
          ...options,
          statesFromBrains: true,
          contentForm: "document",
          persistenceOrigin: "directory-sync",
          conditionalWrite: { expectedRevision: revision },
        },
      });
    },
    "conflict apply": async (options) => {
      const { entity } = await stored("page");
      return ctx.entityService.updateEntity({
        entity: {
          ...entity,
          content: `---\nfromBrains:\n  - ${BRAIN}\n---\nThe losing edit`,
        },
        options: {
          ...options,
          contentForm: "document",
          expectedContentHash: entity.contentHash,
        },
      });
    },
    "merge under a receipt": async (options) =>
      ctx.entityService.applyEntityMutationOnce({
        receipt: { namespace: "test", key: "merge" },
        operation: "update",
        request: {
          entity: { ...(await stored("page")).entity, fromBrains: [BRAIN] },
          options,
        },
      }),
    "fold of a kept entry into it": async (options) => {
      await create("kept", { fromBrains: [BRAIN] });
      const [page, kept] = [await stored("page"), await stored("kept")];
      return ctx.entityService.foldEntity({
        source: {
          entityType: "note",
          id: "kept",
          expectedRevision: kept.revision,
        },
        targetRevision: page.revision,
        entity: page.entity,
        options,
      });
    },
  };

  for (const [name, write] of Object.entries(writes)) {
    it(`${name}: is refused in words, and writes nothing`, async () => {
      const refusal = await refused(write({}));

      if (!(refusal instanceof StaysHereRefusal)) throw refusal;
      expect(refusal.publicMessage).toContain(`Nothing was saved.`);
      expect(refusal.publicMessage).toContain(BRAIN);
      expect(refusal.publicMessage).toContain("To keep it public");
      expect(await onTheSite("page")).toBe(true);
      expect((await stored("page")).entity.content).toContain("page");
    });

    it(`${name}: goes through once someone agreed to it`, async () => {
      await write(agreed());

      expect((await stored("page")).entity.fromBrains).toEqual([BRAIN]);
      expect(await onTheSite("page")).toBe(false);
    });
  }

  it.each<[string, () => Options]>([
    ["another entry", (): Options => agreed({ ...PAGE, id: "other" })],
    ["another brain", (): Options => agreed(PAGE, ["other.example"])],
    ["more brains", (): Options => agreed(PAGE, [BRAIN, "other.example"])],
    [
      "nobody, by a name for it",
      (): Options =>
        Object.assign(
          {},
          { [Symbol.for("@brains/kept-here-consent")]: "note/page" },
        ),
    ],
    [
      "nobody, by a value of its own",
      (): Options =>
        Object.fromEntries(
          Object.getOwnPropertySymbols(agreed()).map((key) => [key, {}]),
        ),
    ],
  ])("takes no agreement given for %s", async (_, options) => {
    const refusal = await refused(writes["update"]?.(options()));
    expect(refusal).toBeInstanceOf(StaysHereRefusal);
    expect(await onTheSite("page")).toBe(true);
  });

  it("takes an agreement for one write", async () => {
    const options = agreed();
    await writes["update"]?.(options);
    await clear();
    const refusal = await refused(writes["update"]?.(options));
    expect(refusal).toBeInstanceOf(StaysHereRefusal);
    expect(await onTheSite("page")).toBe(true);
  });

  describe("when an Admin allows sharing while a write is under way", () => {
    beforeEach(async () => {
      await writes["update"]?.(agreed());
    });

    /** Runs the write; the entry is cleared once the write has been planned. */
    const overtaken = async (
      options: UpdateEntityOptions,
    ): Promise<unknown> => {
      const { entity } = await stored("page");
      let planned = false;
      beforeCommit = async (): Promise<void> => {
        if (planned) return;
        planned = true;
        await clear();
      };
      return ctx.entityService.updateEntity({
        entity: { ...entity, metadata: { touched: true } },
        options: { carriesNoReadContent: true, ...options },
      });
    };

    it("does not take the entry off the site again", async () => {
      expect(await refused(overtaken({}))).toBeInstanceOf(StaysHereRefusal);
      expect(await onTheSite("page")).toBe(true);
      expect((await stored("page")).entity).not.toHaveProperty("fromBrains");
    });

    it("takes no agreement to another brain's words for it", async () => {
      const options = agreed(PAGE, ["other.example"]);
      expect(await refused(overtaken(options))).toBeInstanceOf(
        StaysHereRefusal,
      );
      expect(await onTheSite("page")).toBe(true);
    });
  });

  it("is not folded away into a kept entry either", async () => {
    await create("kept", { fromBrains: [BRAIN] });
    const [page, kept] = [await stored("page"), await stored("kept")];
    const refusal = await refused(
      ctx.entityService.foldEntity({
        source: {
          entityType: "note",
          id: "page",
          expectedRevision: page.revision,
        },
        targetRevision: kept.revision,
        entity: kept.entity,
      }),
    );
    expect(refusal).toBeInstanceOf(StaysHereRefusal);
    expect(await onTheSite("page")).toBe(true);
  });

  it("is refused for what quotes the entry, before either is written", async () => {
    await create(
      "remark",
      { metadata: { onType: "note", onId: "page" } },
      "remark",
    );
    // Shared, so that only the remark is on the site, as an earlier release
    // could leave it.
    await ctx.entityService.updateEntity({
      entity: { ...(await stored("page")).entity, visibility: "shared" },
    });
    const db = createClient({ url: ctx.dbConfig.url });
    try {
      await db.execute(
        "UPDATE entities SET visibility = 'public' WHERE entityType = 'remark'",
      );
    } finally {
      db.close();
    }
    const mark = async (options: Options): Promise<unknown> =>
      ctx.entityService.updateEntity({
        entity: { ...(await stored("page")).entity, fromBrains: [BRAIN] },
        options,
      });

    expect(await refused(mark({}))).toBeInstanceOf(StaysHereRefusal);
    expect((await stored("page")).entity).not.toHaveProperty("fromBrains");
    expect(await onTheSite("remark", "remark")).toBe(true);

    await mark(agreed());
    expect((await stored("remark", "remark")).entity.fromBrains).toEqual([
      BRAIN,
    ]);
  });

  it("leaves alone a new entry, one kept here already and one not on the site", async () => {
    await create("new", { fromBrains: [BRAIN] });
    await ctx.entityService.updateEntity({
      entity: {
        ...(await stored("new")).entity,
        fromBrains: [BRAIN, "fourth.example"],
      },
    });
    expect((await stored("new")).entity.fromBrains).toEqual([
      "fourth.example",
      BRAIN,
    ]);

    await create("shared", { visibility: "shared" });
    await ctx.entityService.updateEntity({
      entity: { ...(await stored("shared")).entity, fromBrains: [BRAIN] },
    });
    expect((await stored("shared")).entity.fromBrains).toEqual([BRAIN]);
  });

  it("lets a generation fill the placeholder it made", async () => {
    await ctx.entityService.createEntity({
      entity: createTestEntity("note", {
        id: "stub",
        content: "",
        visibility: "public",
        metadata: { status: "generating" },
      }),
      options: { generationStub: "generation" },
    });
    const { entity } = await stored("stub");
    await trackPeerContent(
      () =>
        ctx.entityService.updateEntity({
          entity: { ...entity, content: "Text", metadata: { status: "draft" } },
        }),
      [BRAIN],
    );
    expect((await stored("stub")).entity.fromBrains).toEqual([BRAIN]);
  });
});

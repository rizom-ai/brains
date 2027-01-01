import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { caughtError } from "@brains/test-utils";
import { createClient, type InValue, type Row } from "@libsql/client";
import { z } from "@brains/utils/zod";
import { BaseEntityAdapter } from "../src/adapters/base-entity-adapter";
import { entityUpdatedChannel } from "../src/entity-event-channels";
import { withKeptHereConsent } from "../src/kept-here-consent";
import {
  baseEntitySchema,
  type BaseEntity,
  type ContentVisibility,
  type EntityMutationAdmission,
} from "../src/types";
import {
  setupEntityService,
  type EntityServiceTestContext,
} from "./helpers/setup-entity-service";

const BRAIN = "third.example";

class TestAdapter extends BaseEntityAdapter<BaseEntity> {
  constructor(entityType: string, frontmatterSchema: z.ZodObject) {
    super({
      entityType,
      purpose: `A ${entityType} for unit tests.`,
      schema: baseEntitySchema,
      frontmatterSchema,
    });
  }
  public override toMarkdown(entity: BaseEntity): string {
    return entity.content;
  }
  public fromMarkdown(markdown: string): Partial<BaseEntity> {
    this.parseFrontMatter(markdown, this.frontmatterSchema);
    return {};
  }
}

interface Published {
  channel: string;
  payload: Record<string, unknown>;
}

describe("what follows an entry", () => {
  let ctx: EntityServiceTestContext;
  let published: Published[];
  let admit: EntityMutationAdmission["assertMutationAdmission"];

  beforeEach(async () => {
    published = [];
    admit = async (): Promise<void> => {};
    ctx = await setupEntityService(
      [
        {
          name: "page",
          schema: baseEntitySchema,
          adapter: new TestAdapter(
            "page",
            z.object({
              title: z.string().meta({ translatable: true }).optional(),
            }),
          ),
        },
        {
          name: "translation",
          schema: baseEntitySchema,
          adapter: new TestAdapter("translation", z.looseObject({})),
        },
        {
          name: "remark",
          schema: baseEntitySchema,
          adapter: new TestAdapter("remark", z.looseObject({})),
          config: { quotesEntry: { typeField: "onType", idField: "onId" } },
        },
      ],
      {
        mutationAdmission: {
          assertMutationAdmission: (target): Promise<void> => admit(target),
        },
        messageBus: {
          send: async (message): Promise<{ success: true }> => {
            published.push({
              channel: message.type,
              payload: z.record(z.string(), z.unknown()).parse(message.payload),
            });
            return { success: true };
          },
        },
      },
    );
  });

  afterEach(async () => {
    await ctx.cleanup();
  });

  const create = (
    entityType: string,
    id: string,
    fields: Partial<BaseEntity> = {},
    options: { persistenceOrigin?: "directory-sync" } = {},
  ): Promise<unknown> =>
    ctx.entityService.createEntity({
      entity: {
        id,
        entityType,
        content: `---\ntitle: ${id}\n---\n`,
        metadata: {},
        visibility: "public",
        ...fields,
      },
      options,
    });

  const read = async (entityType: string, id: string): Promise<BaseEntity> => {
    const entity = await ctx.entityService.getEntity({
      entityType,
      id,
      visibilityScope: "restricted",
    });
    if (!entity) throw new Error(`No ${entityType} ${id}`);
    return entity;
  };

  const policy = async (
    entityType: string,
    id: string,
  ): Promise<{ visibility: ContentVisibility; fromBrains?: string[] }> => {
    const { visibility, fromBrains } = await read(entityType, id);
    return { visibility, ...(fromBrains && { fromBrains }) };
  };

  const move = async (
    visibility: ContentVisibility,
    id = "home",
  ): Promise<unknown> =>
    ctx.entityService.updateEntity({
      entity: { ...(await read("page", id)), visibility },
    });

  const name = async (fromBrains: string[]): Promise<unknown> => {
    const page = await read("page", "home");
    return ctx.entityService.updateEntity({
      entity: { ...page, fromBrains },
      options: withKeptHereConsent(page, fromBrains, {
        statesFromBrains: true,
      }),
    });
  };

  async function sql(statement: string, args: InValue[] = []): Promise<Row[]> {
    const db = createClient({ url: ctx.dbConfig.url });
    try {
      return (await db.execute({ sql: statement, args })).rows;
    } finally {
      db.close();
    }
  }

  const quote = { metadata: { onType: "page", onId: "home" } } as const;

  describe("is written with it", () => {
    it("or not at all: a withdrawal that cannot take a version along does not happen", async () => {
      await create("page", "home");
      await create("translation", "page:home:fr");
      await create("remark", "one", quote);
      await sql(`CREATE TRIGGER refuse BEFORE UPDATE ON entities
        WHEN NEW.entityType = 'translation'
        BEGIN SELECT RAISE(ABORT, 'refused'); END`);

      expect(await move("restricted").catch(caughtError)).toBeInstanceOf(Error);
      expect(await policy("page", "home")).toEqual({ visibility: "public" });
      expect(await policy("remark", "one")).toEqual({ visibility: "public" });

      await sql("DROP TRIGGER refuse");
      await move("restricted");
      expect(await policy("translation", "page:home:fr")).toEqual({
        visibility: "restricted",
      });
      expect(await policy("remark", "one")).toEqual({
        visibility: "restricted",
      });
    });

    // A file's name gives an id an emoji, which the database counts as one
    // character and JavaScript as two.
    it("whatever characters its id has", async () => {
      await create("page", "🎉 party");
      await create("translation", "page:🎉 party:fr");
      await move("restricted", "🎉 party");
      expect(await policy("translation", "page:🎉 party:fr")).toEqual({
        visibility: "restricted",
      });
      await move("public", "🎉 party");
      expect(await policy("translation", "page:🎉 party:fr")).toEqual({
        visibility: "public",
      });
    });

    it("so that nothing that runs after the entry's write finds it wider", async () => {
      await create("page", "home");
      await create("translation", "page:home:fr");
      await create("remark", "one", quote);
      const found: unknown[] = [];
      const stop = ctx.entityService.setProjectionWakeup(async () => {
        found.push([
          await policy("page", "home"),
          await policy("translation", "page:home:fr"),
          await policy("remark", "one"),
        ]);
      });
      await move("shared");
      await name([BRAIN]);
      stop();
      const shared = { visibility: "shared" };
      const kept = { ...shared, fromBrains: [BRAIN] };
      expect(found[0]).toEqual([shared, shared, shared]);
      expect(found.at(-1)).toEqual([kept, kept, kept]);
    });

    it("also when its type cannot read its text", async () => {
      await create("page", "home");
      await create("translation", "page:home:fr");
      await sql(
        "UPDATE entities SET content = ? WHERE entityType = 'translation'",
        ["---\ntitle: [\n---\n"],
      );
      await move("restricted");
      const [row] = await sql(
        "SELECT visibility, content FROM entities WHERE entityType = 'translation'",
      );
      expect(row?.["visibility"]).toBe("restricted");
      expect(row?.["content"]).toBe("---\ntitle: [\n---\n");
    });

    it("and what follows it in turn", async () => {
      await create("page", "home");
      await create("translation", "page:home:fr");
      await create("remark", "one", {
        metadata: { onType: "translation", onId: "page:home:fr" },
      });
      await move("restricted");
      expect(await policy("remark", "one")).toEqual({
        visibility: "restricted",
      });
    });

    it("and says so once it is stored, for search, export and projections too", async () => {
      await create("page", "home");
      await create("translation", "page:home:fr");
      published = [];
      await sql("DELETE FROM projection_dirty_inputs");
      await move("restricted");
      expect(
        published
          .filter(({ channel }) => channel === entityUpdatedChannel.name)
          .map(({ payload }) => [
            payload["entityType"],
            z.object({ visibility: z.string() }).parse(payload["entity"])
              .visibility,
          ]),
      ).toEqual([
        ["translation", "restricted"],
        ["page", "restricted"],
      ]);
      const version = await read("translation", "page:home:fr");
      expect(version.content).toContain("visibility: restricted");
      expect(
        await sql(
          "SELECT source_type FROM projection_dirty_inputs ORDER BY source_type",
        ),
      ).toMatchObject([
        { source_type: "page" },
        { source_type: "translation" },
      ]);
      expect(
        (await ctx.entityService.listPendingEntityExports()).map(
          ({ entityId }) => entityId,
        ),
      ).toContain("page:home:fr");
    });
  });

  describe("is written with it by a projection rule", () => {
    it("among the targets the rule reports", async () => {
      await create("page", "home");
      await create("remark", "one", quote);
      const store = ctx.entityService.getProjectionStore();
      await store.claimPendingWave({
        waveId: "wave",
        graphFingerprint: "graph",
        startedAt: 1,
      });
      await store.putWaveRules("wave", [
        { ruleId: "pages", targetType: "page", level: 0 },
      ]);
      await store.queueWaveRule("wave", "pages", "job");
      const outcome = await store.applyRuleResult({
        waveId: "wave",
        ruleId: "pages",
        ruleVersion: "1",
        inputFingerprint: "input",
        writeIntents: [
          {
            operation: "upsert",
            entity: {
              id: "home",
              entityType: "page",
              content: "---\ntitle: home\nvisibility: restricted\n---\n",
              metadata: {},
              visibility: "restricted",
            },
            readContentHash: (await read("page", "home")).contentHash,
          },
        ],
        completedAt: 2,
      });
      const remark = await read("remark", "one");
      expect(remark.visibility).toBe("restricted");
      expect(outcome?.changedTargets).toMatchObject([
        { entityType: "page", entityId: "home" },
        {
          entityType: "remark",
          entityId: "one",
          operation: "upsert",
          contentHash: remark.contentHash,
        },
      ]);
    });
  });

  describe("is never opened with the entry", () => {
    it("when it only quotes it", async () => {
      await create("page", "home", { visibility: "restricted" });
      await create("remark", "one", { ...quote, visibility: "restricted" });
      await move("public");
      expect(await policy("remark", "one")).toEqual({
        visibility: "restricted",
      });
    });
  });

  describe("keeps a save made while its entry is written", () => {
    it("of a version's text", async () => {
      await create("page", "home");
      await create("translation", "page:home:fr");
      const version = await read("translation", "page:home:fr");
      let saved: Promise<unknown> | undefined;
      admit = async ({ entityType, operation }): Promise<void> => {
        if (saved || entityType !== "translation" || operation !== "update")
          return;
        saved = ctx.entityService.updateEntity({
          entity: { ...version, content: "---\ntitle: Accueil\n---\n" },
        });
        // Time enough for the save, where nothing keeps it waiting.
        await Promise.race([saved, Bun.sleep(150)]);
      };
      await move("restricted");
      await saved;
      const now = await read("translation", "page:home:fr");
      expect(now.content).toContain("Accueil");
      expect(now.visibility).toBe("restricted");
    });
  });

  describe("is held to the entry when it is written itself", () => {
    it("as it is made", async () => {
      await create("page", "home", {
        visibility: "restricted",
        fromBrains: [BRAIN],
      });
      await create("translation", "page:home:fr", {
        fromBrains: ["own.example"],
      });
      await create("remark", "one", quote);
      expect(await policy("translation", "page:home:fr")).toEqual({
        visibility: "restricted",
        fromBrains: ["own.example", BRAIN],
      });
      expect(await policy("remark", "one")).toEqual({
        visibility: "restricted",
        fromBrains: [BRAIN],
      });
    });

    it("as it is saved again", async () => {
      await create("page", "home", { visibility: "shared" });
      await create("translation", "page:home:fr");
      await ctx.entityService.updateEntity({
        entity: {
          ...(await read("translation", "page:home:fr")),
          content: "---\ntitle: Accueil\n---\n",
          visibility: "public",
        },
      });
      expect(await policy("translation", "page:home:fr")).toEqual({
        visibility: "shared",
      });
    });

    it("also when the entry changes after the write was planned", async () => {
      await create("page", "home");
      admit = async ({ entityType }): Promise<void> => {
        if (entityType !== "translation") return;
        admit = async (): Promise<void> => {};
        await move("restricted");
      };
      await create("translation", "page:home:fr");
      expect(await policy("translation", "page:home:fr")).toEqual({
        visibility: "restricted",
      });
    });

    it("when it is stored before its entry", async () => {
      await create("translation", "page:home:fr");
      await create("remark", "one", quote);
      await create("page", "home", { visibility: "restricted" });
      expect(await policy("translation", "page:home:fr")).toEqual({
        visibility: "restricted",
      });
      expect(await policy("remark", "one")).toEqual({
        visibility: "restricted",
      });
    });

    it("and a file that says otherwise is written back", async () => {
      await create("page", "home", { visibility: "restricted" });
      await create(
        "translation",
        "page:home:fr",
        {},
        {
          persistenceOrigin: "directory-sync",
        },
      );
      expect(
        (await ctx.entityService.listPendingEntityExports()).map(
          ({ entityId }) => entityId,
        ),
      ).toContain("page:home:fr");
    });

    it("without refusing the save of a version whose entry left the site", async () => {
      await create("page", "home");
      await create("translation", "page:home:fr");
      await sql(
        "UPDATE entities SET from_brains = ? WHERE entityType = 'page'",
        [JSON.stringify([BRAIN])],
      );
      await ctx.entityService.updateEntity({
        entity: {
          ...(await read("translation", "page:home:fr")),
          content: "---\ntitle: Accueil\n---\n",
        },
      });
      expect(await policy("translation", "page:home:fr")).toEqual({
        visibility: "public",
        fromBrains: [BRAIN],
      });
    });
  });

  describe("is put right at start", () => {
    const stored = (
      visibility: ContentVisibility,
      fromBrains: string[] | null,
      entityType: string,
    ): Promise<Row[]> =>
      sql(
        "UPDATE entities SET visibility = ?, from_brains = ? WHERE entityType = ?",
        [visibility, fromBrains && JSON.stringify(fromBrains), entityType],
      );

    it("where it can be read by more people than the entry", async () => {
      await create("page", "home");
      await create("page", "open");
      await create("translation", "page:home:fr");
      await create("translation", "page:open:fr");
      await create("remark", "one", quote);
      await sql(
        "UPDATE entities SET visibility = 'restricted', from_brains = ? WHERE id = 'home'",
        [JSON.stringify([BRAIN])],
      );

      expect(await ctx.entityService.holdFollowersToEntries()).toEqual({
        changed: 2,
        skipped: 0,
      });
      const kept: { visibility: ContentVisibility; fromBrains: string[] } = {
        visibility: "restricted",
        fromBrains: [BRAIN],
      };
      expect(await policy("translation", "page:home:fr")).toEqual(kept);
      expect(await policy("remark", "one")).toEqual(kept);
      expect(await policy("translation", "page:open:fr")).toEqual({
        visibility: "public",
      });
      expect(await ctx.entityService.holdFollowersToEntries()).toEqual({
        changed: 0,
        skipped: 0,
      });
    });

    it("and never opened", async () => {
      await create("page", "home");
      await create("translation", "page:home:fr");
      await create("remark", "one", quote);
      await create("translation", "page:gone:fr");
      await stored("restricted", ["own.example"], "translation");
      await stored("shared", [BRAIN], "remark");
      await sql(
        "UPDATE entities SET quoted_brains = ? WHERE entityType = 'remark'",
        [JSON.stringify([BRAIN])],
      );
      const before = await sql("SELECT * FROM entities ORDER BY id");
      expect(await ctx.entityService.holdFollowersToEntries()).toEqual({
        changed: 0,
        skipped: 0,
      });
      expect(await sql("SELECT * FROM entities ORDER BY id")).toEqual(before);
    });

    it("one by one, so that one that fails does not keep the rest open", async () => {
      await create("page", "home");
      await create("translation", "page:home:fr");
      await create("translation", "page:home:nl");
      await stored("restricted", null, "page");
      await sql(`CREATE TRIGGER refuse BEFORE UPDATE ON entities
        WHEN NEW.id = 'page:home:fr'
        BEGIN SELECT RAISE(ABORT, 'refused'); END`);
      expect(await ctx.entityService.holdFollowersToEntries()).toEqual({
        changed: 1,
        skipped: 1,
      });
      expect(await policy("translation", "page:home:nl")).toEqual({
        visibility: "restricted",
      });
    });
  });
});

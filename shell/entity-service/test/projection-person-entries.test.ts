import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { z } from "@brains/utils/zod";
import { BaseEntityAdapter } from "../src/adapters/base-entity-adapter";
import type {
  ProjectionEntityWrite,
  ProjectionWriteIntent,
} from "../src/projection-contracts";
import type { ProjectionWaveRule } from "../src/schema/projection-state";
import { baseEntitySchema, type BaseEntity } from "../src/types";
import {
  setupEntityService,
  type EntityServiceTestContext,
} from "./helpers/setup-entity-service";

const TYPE = "digest";
const KEY = { entityType: TYPE, id: "weekly" };

class DigestAdapter extends BaseEntityAdapter<BaseEntity> {
  constructor() {
    super({
      entityType: TYPE,
      purpose: "A digest for unit tests.",
      schema: baseEntitySchema,
      frontmatterSchema: z.looseObject({}),
    });
  }
  public override toMarkdown(entity: BaseEntity): string {
    return entity.content;
  }
  public fromMarkdown(): Partial<BaseEntity> {
    return {};
  }
}

describe("a rule and an entry a person made or changed last", () => {
  let ctx: EntityServiceTestContext;
  let waves: number;

  beforeEach(async () => {
    waves = 0;
    ctx = await setupEntityService([
      { name: TYPE, schema: baseEntitySchema, adapter: new DigestAdapter() },
    ]);
  });

  afterEach(async () => {
    await ctx.cleanup();
  });

  const stored = async (): Promise<BaseEntity | null> =>
    ctx.entityService.getEntity({
      ...KEY,
      visibilityScope: "restricted",
      source: true,
    });

  const owned = (): Promise<boolean> =>
    ctx.entityService.isProjectionOwnedEntity(KEY);

  async function current(): Promise<BaseEntity> {
    const entity = await stored();
    if (!entity) throw new Error("No digest");
    return entity;
  }

  const write = (
    content: string,
    fields: Partial<ProjectionEntityWrite> = {},
    readContentHash?: string,
  ): ProjectionWriteIntent => ({
    operation: "upsert",
    entity: { ...KEY, content, metadata: {}, visibility: "public", ...fields },
    ...(readContentHash !== undefined && { readContentHash }),
  });

  /** What one run of the rule stores. */
  async function run(
    intent: ProjectionWriteIntent,
  ): Promise<ProjectionWaveRule["changedTargets"]> {
    waves += 1;
    const store = ctx.entityService.getProjectionStore();
    const waveId = `wave-${waves}`;
    await store.markDirty({
      sourceType: "note",
      sourceId: "source",
      revision: waveId,
      operation: "upsert",
      markedAt: waves,
    });
    await store.claimPendingWave({
      waveId,
      graphFingerprint: "graph",
      startedAt: waves,
    });
    await store.putWaveRules(waveId, [
      { ruleId: "digests", targetType: TYPE, level: 0 },
    ]);
    const outcome = await store.applyRuleResult({
      waveId,
      ruleId: "digests",
      ruleVersion: "1",
      inputFingerprint: waveId,
      writeIntents: [intent],
      completedAt: waves,
    });
    await store.completeWave(waveId, waves);
    if (!outcome) throw new Error("The rule's run was superseded");
    return outcome.changedTargets;
  }

  const change = async (fields: Partial<BaseEntity>): Promise<BaseEntity> => {
    await ctx.entityService.updateEntity({
      entity: { ...(await current()), ...fields },
    });
    return current();
  };

  const create = async (
    fields: Partial<BaseEntity> = {},
  ): Promise<BaseEntity> => {
    await ctx.entityService.createEntity({
      entity: {
        ...KEY,
        content: "A person's words",
        metadata: {},
        visibility: "public",
        ...fields,
      },
    });
    return current();
  };

  it("goes on writing and deleting what the rule wrote itself", async () => {
    await run(write("First"));
    expect(await run(write("Second"))).toHaveLength(1);
    expect((await current()).content).toContain("Second");

    await run({ operation: "delete", ...KEY });
    expect(await stored()).toBeNull();
  });

  it("opens an entry the rule itself kept private", async () => {
    await run(write("First", { visibility: "restricted" }));
    await run(write("First", { visibility: "public" }));
    expect((await current()).visibility).toBe("public");
  });

  it("leaves one a person made private as it is", async () => {
    await run(write("First"));
    const hidden = await change({ visibility: "restricted" });

    expect(await run(write("Second"))).toEqual([]);
    expect(await current()).toEqual(hidden);
    expect(await owned()).toBe(false);
  });

  it("leaves the words a person put there", async () => {
    await run(write("First"));
    const reworded = await change({ content: "A person's words" });

    expect(await run(write("Second"))).toEqual([]);
    expect(await current()).toEqual(reworded);
  });

  it("leaves one a person made by hand, and does not take it over", async () => {
    const own = await create({ visibility: "restricted" });

    expect(await run(write("Second"))).toEqual([]);
    expect(await current()).toEqual(own);
    expect(await owned()).toBe(false);
  });

  it("does not delete one a person changed", async () => {
    await run(write("First"));
    const reworded = await change({ content: "A person's words" });

    expect(await run({ operation: "delete", ...KEY })).toEqual([]);
    expect(await current()).toEqual(reworded);
  });

  describe("that the rule read and worked from", () => {
    it("is written and deleted, and stays the person's", async () => {
      const own = await create({ visibility: "restricted" });
      await run(
        write(
          "A person's words, with a cover",
          { visibility: "restricted" },
          own.contentHash,
        ),
      );

      const covered = await current();
      expect(covered.content).toContain("with a cover");
      expect(await owned()).toBe(false);

      await run({
        operation: "delete",
        ...KEY,
        readContentHash: covered.contentHash,
      });
      expect(await stored()).toBeNull();
    });

    it("is left as it is once the person changed it since", async () => {
      const read = await create();
      const reworded = await change({ content: "Newer words" });

      await run(write("From the older words", {}, read.contentHash));
      await run({
        operation: "delete",
        ...KEY,
        readContentHash: read.contentHash,
      });
      expect(await current()).toEqual(reworded);
    });

    it("is never shown to more people", async () => {
      const own = await create({ visibility: "restricted" });

      await run(write("For everyone", {}, own.contentHash));
      expect(await current()).toEqual(own);
    });
  });
});

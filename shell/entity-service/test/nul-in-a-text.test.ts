import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { EntityValidationError } from "../src/errors";
import type { BaseEntity } from "../src/types";
import {
  setupEntityService,
  type EntityServiceTestContext,
} from "./helpers/setup-entity-service";
import { minimalTestAdapter, minimalTestSchema } from "./helpers/test-schemas";

/**
 * The database reads a text back only up to its first NUL character, so an
 * entry that holds one would come back without what follows it.
 */

let context: EntityServiceTestContext;
beforeEach(async () => {
  context = await setupEntityService(
    [
      {
        name: "test",
        schema: minimalTestSchema,
        adapter: minimalTestAdapter,
      },
    ],
    { embeddingsEnabled: false },
  );
});
afterEach(() => context.cleanup());

const note = (content: string, metadata = {}): BaseEntity => ({
  id: "minutes",
  entityType: "test",
  content,
  metadata,
  visibility: "public",
  contentHash: "",
  created: "2026-01-01T00:00:00.000Z",
  updated: "2026-01-01T00:00:00.000Z",
});
const stored = (): Promise<BaseEntity | null> =>
  context.entityService.getEntity({ entityType: "test", id: "minutes" });

const REFUSAL =
  "The text after “We agreed” cannot be kept: a NUL character stands there. Remove it, and save again.";

describe("a text with a NUL character", () => {
  it("is refused on create, and says where it stands", async () => {
    const refused = await context.entityService
      .createEntity({
        entity: note("# Minutes\n\nWe agreed\u0000 to meet again."),
      })
      .catch((error: unknown) => error);

    expect(refused).toBeInstanceOf(EntityValidationError);
    expect(String(refused)).toContain(REFUSAL);
    expect(await stored()).toBeNull();
  });

  it("is refused on update, and leaves the entry as it was", async () => {
    await context.entityService.createEntity({ entity: note("We met.") });

    await expect(
      context.entityService.updateEntity({
        entity: note("We met.\n\nWe agreed\u0000 to meet again."),
      }),
    ).rejects.toThrow(REFUSAL);
    expect((await stored())?.content.trim()).toBe("We met.");
  });

  it("keeps every word when the brain wrote it, and not the character", async () => {
    await context.entityService.createEntity({
      entity: note("We agreed\u0000 to meet again."),
      options: { bodyWrittenBy: "brain" },
    });

    expect((await stored())?.content.trim()).toBe("We agreed to meet again.");
  });
});

describe("what a rule derives with a NUL character", () => {
  it("keeps every word, and not the character", async () => {
    const store = context.entityService.getProjectionStore();
    await store.markDirty({
      sourceType: "test",
      sourceId: "source",
      revision: "1",
      operation: "upsert",
      markedAt: 1,
    });
    await store.claimPendingWave({
      waveId: "wave",
      graphFingerprint: "graph",
      startedAt: 1,
    });
    await store.putWaveRules("wave", [
      { ruleId: "digests", targetType: "test", level: 0 },
    ]);
    await store.applyRuleResult({
      waveId: "wave",
      ruleId: "digests",
      ruleVersion: "1",
      inputFingerprint: "1",
      writeIntents: [
        {
          operation: "upsert",
          entity: {
            entityType: "test",
            id: "minutes",
            content: "We agreed\u0000 to meet again.",
            metadata: {},
            visibility: "public",
          },
        },
      ],
      completedAt: 1,
    });

    expect((await stored())?.content.trim()).toBe("We agreed to meet again.");
  });
});

describe("a search for a NUL character", () => {
  it("finds what the rest of the words find", async () => {
    await context.entityService.createEntity({ entity: note("We agreed.") });

    const found = await context.entityService.search({ query: "agreed\u0000" });

    expect(found.map(({ entity }) => entity.id)).toEqual(["minutes"]);
  });
});

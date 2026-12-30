import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { CreateInterceptionResult } from "@brains/entity-service";
import { createSilentLogger } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import { createPluginHarness } from "../src/test/harness";
import {
  defineEntity,
  defineEntityPackage,
  instantiatePluginPackageDefinition,
  type EntityDefinition,
} from "../src";

const metadata = z.object({ title: z.string(), count: z.number() });

/** A create route that raises a record's count, while others write too. */
describe("a create route that updates what it read", () => {
  let dataDir = "";
  let harness: ReturnType<typeof createPluginHarness>;
  /** What happens between the route's read and the runtime's write. */
  let meanwhile: () => Promise<void> = async () => {};
  let states = true;
  let asked = 0;

  const memo: EntityDefinition<"memo", typeof metadata> = defineEntity({
    type: "memo",
    purpose: "Counts how often it was asked for.",
    metadata,
    create: {
      fromContent: {
        resolve: async ({ entities }) => {
          asked += 1;
          const read = await entities.get(memo, "kept");
          await meanwhile();
          if (!read) return { refuse: "It is gone" };
          return {
            update: {
              id: read.id,
              content: read.content,
              metadata: { ...read.metadata, count: read.metadata.count + 1 },
              ...(states && { expectedContentHash: read.contentHash }),
            },
          };
        },
      },
    },
  });

  const change = async (count: number, title = "kept"): Promise<void> => {
    const service = harness.getEntityService();
    const stored = await service.getEntity({ entityType: "memo", id: "kept" });
    if (!stored) throw new Error("no memo");
    await service.updateEntity({
      entity: { ...stored, metadata: { title, count } },
    });
  };
  const kept = async (): Promise<Record<string, unknown> | undefined> =>
    (
      await harness
        .getEntityService()
        .getEntity({ entityType: "memo", id: "kept" })
    )?.metadata;
  const ask = async (): Promise<CreateInterceptionResult | undefined> =>
    harness.getEntityRegistry().getCreateInterceptor("memo")?.(
      { entityType: "memo", title: "kept", content: "Again" },
      {
        interfaceType: "cli",
        actor: { kind: "user", userId: "tester" },
        userPermissionLevel: "admin",
      },
    );

  beforeEach(async () => {
    dataDir = await mkdtemp(join(tmpdir(), "entity-create-conflict-"));
    meanwhile = async (): Promise<void> => {};
    states = true;
    asked = 0;
    harness = createPluginHarness({
      logger: createSilentLogger("entity-create-conflict"),
      dataDir,
    });
    for (const plugin of instantiatePluginPackageDefinition(
      defineEntityPackage({ id: "memos", entities: [memo] }),
      {},
      { name: "@fixture/memos", version: "0.1.0" },
    ))
      await harness.installPlugin(plugin);
    await harness.getEntityService().createEntity({
      entity: {
        id: "kept",
        entityType: "memo",
        content: "There",
        metadata: { title: "kept", count: 1 },
      },
    });
  });

  afterEach(async () => {
    await harness.reset();
    await rm(dataDir, { recursive: true, force: true });
  });

  it("asks the route again when the record changed after it was read", async () => {
    meanwhile = async (): Promise<void> => {
      if (asked === 1) await change(7, "Renamed");
    };

    expect(await ask()).toEqual({
      kind: "handled",
      result: { success: true, data: { status: "updated", entityId: "kept" } },
    });
    expect(await kept()).toEqual({ title: "Renamed", count: 8 });
    expect(asked).toBe(2);
  });

  it("goes by what the route decides the second time", async () => {
    meanwhile = async (): Promise<void> => {
      if (asked === 1)
        await harness
          .getEntityService()
          .deleteEntity({ entityType: "memo", id: "kept" });
    };

    expect(await ask()).toMatchObject({
      result: { success: false },
    });
    expect(await kept()).toBeUndefined();
  });

  it("writes nothing while the record keeps changing, and says so", async () => {
    meanwhile = (): Promise<void> => change(100 + asked);

    expect(await ask()).toEqual({
      kind: "handled",
      result: {
        success: false,
        error: 'memo "kept" kept changing while it was updated; try again',
      },
    });
    expect(await kept()).toEqual({ title: "kept", count: 100 + asked });
  });

  it("still updates for a route that names no version", async () => {
    states = false;

    expect(await ask()).toMatchObject({ result: { success: true } });
    expect(await kept()).toEqual({ title: "kept", count: 2 });
  });
});

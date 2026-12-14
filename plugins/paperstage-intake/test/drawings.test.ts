import { describe, expect, it } from "bun:test";
import { defineEntity, defineEntityPackage } from "@brains/sdk/entities";
import { instantiatePluginPackageDefinition } from "@brains/plugins";
import { z } from "@brains/utils/zod";
import { removeDrawingsOf } from "../src/drawings";
import { createPaperstagePastePackage } from "../src";
import { brain, type Harness } from "./brain";

const pieceType = defineEntityPackage({
  id: "paperstage-piece",
  entities: [
    defineEntity({
      type: "paperstage-piece",
      purpose: "A drawn piece.",
      metadata: z.object({ format: z.string().optional() }),
    }),
  ],
});

const ONLY_HERE = "drawn-a1b2c3d4e5f6a1b2c3d4";
const ALSO_ELSEWHERE = "drawn-b1b2c3d4e5f6a1b2c3d4";
const LIBRARY = "ag-kite";

async function withPieces(domain?: string): Promise<Harness> {
  const { harness } = await brain(domain ? { domain } : {});
  const [plugin] = instantiatePluginPackageDefinition(
    pieceType,
    {},
    { name: "@brains/paperstage-piece", version: "0.0.0-test" },
    { pluginId: "paperstage-piece" },
  );
  if (!plugin) throw new Error("No plugin");
  await harness.installPlugin(plugin);
  const entities = harness.getEntityService();
  for (const id of [ONLY_HERE, ALSO_ELSEWHERE, LIBRARY]) {
    await entities.createEntity({
      entity: {
        id,
        entityType: "paperstage-piece",
        visibility: "public",
        content: "bytes",
        metadata: { format: "webp" },
      },
    });
  }
  await entities.createEntity({
    entity: {
      id: "still-here",
      entityType: "paperstage",
      visibility: "restricted",
      content: `# Still here\n\n## A\n\n<!-- .actor: src="${ALSO_ELSEWHERE}" -->\n`,
      metadata: { title: "Still here", slug: "still-here", status: "draft" },
    },
  });
  return harness;
}

describe("a deleted talk's drawings", () => {
  it("go with it, unless another talk still shows them; library pieces stay", async () => {
    const harness = await withPieces();
    const entities = harness.getEntityService();
    const runtime = { entityReads: entities, entityWrites: entities };
    const deleted = [
      "# Gone",
      "## A",
      `<!-- .actor: src="${ONLY_HERE}" -->`,
      `<!-- .actor: src="${ALSO_ELSEWHERE}" -->`,
      `<!-- .actor: src="${LIBRARY}" -->`,
    ].join("\n\n");

    const removed = await removeDrawingsOf(runtime, deleted);

    expect(removed).toEqual([ONLY_HERE]);
    const left = await entities.listEntities({
      entityType: "paperstage-piece",
      options: { filter: { visibilityScope: "public" } },
    });
    expect(left.map((piece) => piece.id).sort()).toEqual(
      [ALSO_ELSEWHERE, LIBRARY].sort(),
    );
  });

  it("names nothing to remove when the talk drew nothing", async () => {
    const harness = await withPieces();
    const entities = harness.getEntityService();
    const runtime = { entityReads: entities, entityWrites: entities };

    expect(await removeDrawingsOf(runtime, "# Plain\n\n## A\n")).toEqual([]);
  });
});

describe("deleting a talk", () => {
  it("takes the pictures drawn for it, as the paste package hears the deletion", async () => {
    const harness = await withPieces("brain.test");
    const [paste] = instantiatePluginPackageDefinition(
      createPaperstagePastePackage(),
      {},
      { name: "@brains/paperstage-intake", version: "0.0.0-test" },
      { pluginId: "paperstage-paste" },
    );
    if (!paste) throw new Error("No plugin");
    await harness.installPlugin(paste);
    const entities = harness.getEntityService();
    const talk = {
      id: "goes",
      entityType: "paperstage",
      visibility: "restricted" as const,
      content: `# Goes\n\n## A\n\n<!-- .actor: src="${ONLY_HERE}" -->\n`,
      contentHash: "x",
      created: new Date(0).toISOString(),
      updated: new Date(0).toISOString(),
      metadata: { title: "Goes", slug: "goes", status: "draft" },
    };

    // As the entity service announces a deletion, with the entity it was.
    await harness.sendMessage(
      "entity:deleted",
      { entityType: "paperstage", entityId: "goes", entity: talk },
      "entity-service",
      true,
    );

    expect(
      await entities.getEntity({
        entityType: "paperstage-piece",
        id: ONLY_HERE,
        visibilityScope: "public",
      }),
    ).toBeNull();
  });
});

describe("a deleted claim", () => {
  it("leaves the content repo's history too: it holds an email", async () => {
    const { harness } = await brain();
    expect(
      harness.getEntityRegistry().getEntityTypeConfig("paperstage-claim")
        .deletedHistory,
    ).toBe("purged");
  });
});

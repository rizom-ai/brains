import { describe, expect, it } from "bun:test";
import { defineEntity, defineEntityPackage } from "@brains/sdk/entities";
import { instantiatePluginPackageDefinition } from "@brains/plugins";
import { z } from "@brains/utils/zod";
import {
  UNUSED_DRAWING_DAYS,
  removePicturesOf,
  sweepUnusedDrawings,
  type DeletedTalk,
} from "../src/drawings";
import { KEPT_DRAFT_DAYS } from "../src/draft";
import { createPaperstagePastePackage } from "../src";
import { DAY, brain, type Harness } from "./brain";

const pictureType = (type: string): ReturnType<typeof defineEntityPackage> =>
  defineEntityPackage({
    id: type,
    entities: [
      defineEntity({
        type,
        purpose: "A picture.",
        metadata: z.object({
          format: z.string().optional(),
          from: z.string().optional(),
        }),
      }),
    ],
  });

const ONLY_HERE = "drawn-a1b2c3d4e5f6a1b2c3d4";
const ALSO_ELSEWHERE = "drawn-b1b2c3d4e5f6a1b2c3d4";
const IN_A_SET = "drawn-c1b2c3d4e5f6a1b2c3d4";
const ORPHAN = "drawn-e1b2c3d4e5f6a1b2c3d4--flat";
const LATER_ORPHAN = "drawn-f1b2c3d4e5f6a1b2c3d4--flat";
const LIBRARY = "ag-kite";
const COVER = "goes-cover";
const SHARED_COVER = "shared-cover";

type Runtime = Parameters<typeof removePicturesOf>[0];

async function withPictures(
  domain?: string,
  drawnInFamilies: string[] = [],
): Promise<{
  harness: Harness;
  runtime: Runtime;
}> {
  const { harness } = await brain(domain ? { domain } : {});
  for (const type of ["paperstage-piece", "image", "paperstage-set"]) {
    const [plugin] = instantiatePluginPackageDefinition(
      pictureType(type),
      {},
      { name: `@brains/${type}`, version: "0.0.0-test" },
      { pluginId: type },
    );
    if (!plugin) throw new Error("No plugin");
    await harness.installPlugin(plugin);
  }
  const entities = harness.getEntityService();
  const picture = async (entityType: string, id: string): Promise<void> => {
    await entities.createEntity({
      entity: {
        id,
        entityType,
        visibility: "public",
        content: "bytes",
        metadata: {
          format: "webp",
          ...(id.includes("--") && { from: id.split("--")[0] }),
        },
      },
    });
  };
  for (const id of [
    ONLY_HERE,
    ALSO_ELSEWHERE,
    IN_A_SET,
    LIBRARY,
    ...drawnInFamilies,
  ]) {
    await picture("paperstage-piece", id);
  }
  await picture("image", COVER);
  await picture("image", SHARED_COVER);
  await entities.createEntity({
    entity: {
      id: "still-here",
      entityType: "paperstage",
      visibility: "restricted",
      content: `---\ncoverImageId: ${SHARED_COVER}\n---\n# Still here\n\n## A\n\n<!-- .actor: src="${ALSO_ELSEWHERE}" -->\n`,
      metadata: {
        title: "Still here",
        slug: "still-here",
        status: "draft",
        coverImageId: SHARED_COVER,
      },
    },
  });
  await entities.createEntity({
    entity: {
      id: "a-set",
      entityType: "paperstage-set",
      visibility: "public",
      content: `![Kept](entity://paperstage-piece/${IN_A_SET})`,
      metadata: {},
    },
  });
  return {
    harness,
    runtime: { entityReads: entities, entityWrites: entities },
  };
}

async function ids(harness: Harness, entityType: string): Promise<string[]> {
  return (
    await harness.getEntityService().listEntities({
      entityType,
      options: { filter: { visibilityScope: "public" } },
    })
  )
    .map((entity) => entity.id)
    .sort();
}

const goneTalk = (body: string, coverImageId?: string): DeletedTalk => ({
  content: body,
  metadata: {
    title: "Gone",
    ...(coverImageId ? { coverImageId } : {}),
  },
});

describe("a deleted talk's pictures", () => {
  it("go with it unless something else still shows them; library pieces stay", async () => {
    const { harness, runtime } = await withPictures();
    const body = [
      "# Gone",
      "## A",
      `<!-- .actor: src="${ONLY_HERE}" -->`,
      `<!-- .actor: src="${ALSO_ELSEWHERE}" -->`,
      `<!-- .actor: src="${IN_A_SET}" -->`,
      `<!-- .actor: src="${LIBRARY}" -->`,
    ].join("\n\n");

    const removed = await removePicturesOf(runtime, goneTalk(body, COVER));

    expect(removed.sort()).toEqual([COVER, ONLY_HERE].sort());
    expect(await ids(harness, "paperstage-piece")).toEqual(
      [ALSO_ELSEWHERE, IN_A_SET, LIBRARY].sort(),
    );
    expect(await ids(harness, "image")).toEqual([SHARED_COVER]);
  });

  it("takes a piece's drawings in the other families with it, and no other's", async () => {
    const { harness, runtime } = await withPictures(undefined, [
      `${ONLY_HERE}--flat`,
      `${ONLY_HERE}--print`,
      `${ALSO_ELSEWHERE}--flat`,
      `${LIBRARY}--flat`,
    ]);
    const body = [ONLY_HERE, ALSO_ELSEWHERE, LIBRARY]
      .map((id) => `<!-- .actor: src="${id}" -->`)
      .join("\n\n");

    expect((await removePicturesOf(runtime, goneTalk(body))).sort()).toEqual(
      [ONLY_HERE, `${ONLY_HERE}--flat`, `${ONLY_HERE}--print`].sort(),
    );
    expect(await ids(harness, "paperstage-piece")).toEqual(
      [
        ALSO_ELSEWHERE,
        `${ALSO_ELSEWHERE}--flat`,
        IN_A_SET,
        LIBRARY,
        `${LIBRARY}--flat`,
      ].sort(),
    );
  });

  it("keeps a cover image another talk also has", async () => {
    const { harness, runtime } = await withPictures();

    expect(
      await removePicturesOf(runtime, goneTalk("# Gone\n", SHARED_COVER)),
    ).toEqual([]);
    expect(await ids(harness, "image")).toEqual([COVER, SHARED_COVER].sort());
  });

  it("names nothing to remove when the talk has no pictures", async () => {
    const { runtime } = await withPictures();

    expect(
      await removePicturesOf(runtime, goneTalk("# Plain\n\n## A\n")),
    ).toEqual([]);
  });
});

describe("a deleted talk's picture that cannot be removed", () => {
  it("does not keep its cover", async () => {
    const { harness, runtime } = await withPictures();
    const refusing: Runtime = {
      ...runtime,
      entityWrites: {
        ...runtime.entityWrites,
        deleteEntity: async (request) => {
          if (request.id === ONLY_HERE) throw new Error("The file is in use");
          return runtime.entityWrites.deleteEntity(request);
        },
      },
    };

    const failure = await removePicturesOf(refusing, {
      content: `<!-- .actor: src="${ONLY_HERE}" -->`,
      metadata: { coverImageId: COVER },
    }).catch((error: unknown) => error);

    expect(String(failure)).toContain("1 of 2 failed: The file is in use");
    expect(await ids(harness, "image")).toEqual([SHARED_COVER]);
  });
});

describe("unused drawings", () => {
  it("wait as long as a draft does: a picture drawn for a talk still being written stays", () => {
    expect(UNUSED_DRAWING_DAYS).toBeGreaterThanOrEqual(KEPT_DRAFT_DAYS);
  });

  it("are swept once older than that, and only drawn ones nothing shows", async () => {
    const { harness, runtime } = await withPictures();
    const signal = new AbortController().signal;
    const drawnAt = Date.parse(
      (
        await harness.getEntityService().getEntity({
          entityType: "paperstage-piece",
          id: ONLY_HERE,
          visibilityScope: "public",
        })
      )?.updated ?? "",
    );

    expect(
      await sweepUnusedDrawings(
        runtime,
        signal,
        drawnAt + (UNUSED_DRAWING_DAYS - 1) * DAY,
      ),
    ).toEqual([]);
    expect(
      await sweepUnusedDrawings(
        runtime,
        signal,
        drawnAt + (UNUSED_DRAWING_DAYS + 1) * DAY,
      ),
    ).toEqual([ONLY_HERE]);
    expect(await ids(harness, "paperstage-piece")).toEqual(
      [ALSO_ELSEWHERE, IN_A_SET, LIBRARY].sort(),
    );
  });

  it("that cannot be removed does not keep the others", async () => {
    const { harness, runtime } = await withPictures(undefined, [
      ORPHAN,
      LATER_ORPHAN,
    ]);
    const refused: string[] = [];
    const refusing: Runtime = {
      ...runtime,
      entityWrites: {
        ...runtime.entityWrites,
        deleteEntity: async (request) => {
          if (refused.length > 0)
            return runtime.entityWrites.deleteEntity(request);
          refused.push(request.id);
          throw new Error("The file is in use");
        },
      },
    };

    const failure = await sweepUnusedDrawings(
      refusing,
      new AbortController().signal,
    ).catch((error: unknown) => error);

    expect(String(failure)).toContain("1 of 2 failed: The file is in use");
    const left = await ids(harness, "paperstage-piece");
    expect([ORPHAN, LATER_ORPHAN].filter((id) => left.includes(id))).toEqual(
      refused,
    );
  });
});

describe("a drawing in another family", () => {
  const GONE = "drawn-d1b2c3d4e5f6a1b2c3d4";

  it("is swept at once when its piece is gone, as one finished after its talk was deleted", async () => {
    const { harness, runtime } = await withPictures(undefined, [
      `${GONE}--flat`,
      `${ONLY_HERE}--flat`,
      `${LIBRARY}--flat`,
    ]);

    expect(
      await sweepUnusedDrawings(runtime, new AbortController().signal),
    ).toEqual([`${GONE}--flat`]);
    expect(await ids(harness, "paperstage-piece")).toEqual(
      [
        ONLY_HERE,
        `${ONLY_HERE}--flat`,
        ALSO_ELSEWHERE,
        IN_A_SET,
        LIBRARY,
        `${LIBRARY}--flat`,
      ].sort(),
    );
  });

  it("is swept with its piece", async () => {
    const { runtime } = await withPictures(undefined, [`${ONLY_HERE}--flat`]);

    expect(
      (
        await sweepUnusedDrawings(
          runtime,
          new AbortController().signal,
          Date.now() + (UNUSED_DRAWING_DAYS + 1) * DAY,
        )
      ).sort(),
    ).toEqual([ONLY_HERE, `${ONLY_HERE}--flat`]);
  });
});

describe("deleting a talk", () => {
  it("takes its pictures, as the paste package hears the deletion", async () => {
    const { harness } = await withPictures("brain.test");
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
      metadata: {
        title: "Goes",
        slug: "goes",
        status: "draft",
        coverImageId: COVER,
      },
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
    expect(await ids(harness, "image")).toEqual([SHARED_COVER]);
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

import { describe, expect, it } from "bun:test";
import type {
  BaseEntity,
  NearestToEntityRequest,
} from "@brains/entity-service";
import { createSilentLogger } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import { createMockShell } from "../src/test/mock-shell";
import { createPluginHarness } from "../src/test/harness";
import {
  defineEntity,
  defineEntityPackage,
  instantiatePluginPackageDefinition,
} from "../src";
import { findRelatedEntities } from "../src/service/related-entities";

function near(
  entityId: string,
  distance: number,
): { entityId: string; entityType: string; distance: number } {
  return { entityId, entityType: "note", distance };
}

function note(
  id: string,
  metadata: Record<string, unknown>,
  content = "",
): BaseEntity {
  return {
    id,
    entityType: "note",
    content,
    contentHash: id,
    created: "2026-10-06T00:00:00.000Z",
    updated: "2026-10-06T00:00:00.000Z",
    visibility: "public",
    metadata,
  };
}

describe("findRelatedEntities", () => {
  it("asks the store for the nearest entries within the cutoff and limit, and names them", async () => {
    const shell = createMockShell();
    shell.addEntities([
      note("a", { title: "Erste Notiz", slug: "erste" }),
      note("b", {}, "---\ntitle: Zweite Notiz\n---\n\nErfunden.\n"),
      note("c", {}),
      note("d", { title: "Ferne Notiz" }),
    ]);
    const requests: NearestToEntityRequest[] = [];
    const related = await findRelatedEntities(
      {
        ...shell.getEntityService(),
        nearestToEntity: async (request) => {
          requests.push(request);
          return [near("a", 0.1), near("b", 0.3)];
        },
      },
      {
        origin: { entityType: "topic", entityId: "thema" },
        types: ["note"],
        maxDistance: 0.5,
        limit: 2,
      },
    );

    expect(requests).toEqual([
      {
        origin: { entityType: "topic", entityId: "thema" },
        types: ["note"],
        maxDistance: 0.5,
        limit: 2,
      },
    ]);
    expect(
      related.map((r) => [r.entity.id, r.title, r.slug, r.distance]),
    ).toEqual([
      ["a", "Erste Notiz", "erste", 0.1],
      ["b", "Zweite Notiz", null, 0.3],
    ]);
  });

  it("names an entry by its id when it has no title", async () => {
    const shell = createMockShell();
    shell.addEntities([note("c", {})]);
    const [related] = await findRelatedEntities(
      {
        ...shell.getEntityService(),
        nearestToEntity: async () => [near("c", 0.2)],
      },
      {
        origin: { entityType: "topic", entityId: "thema" },
        types: ["note"],
        maxDistance: 0.5,
        limit: 5,
      },
    );

    expect(related?.title).toBe("c");
  });

  it("skips entries that are gone", async () => {
    const shell = createMockShell();
    shell.addEntities([note("a", { title: "Da" })]);
    const related = await findRelatedEntities(
      {
        ...shell.getEntityService(),
        nearestToEntity: async () => [near("weg", 0.1), near("a", 0.2)],
      },
      {
        origin: { entityType: "topic", entityId: "thema" },
        types: ["note"],
        maxDistance: 0.5,
        limit: 5,
      },
    );

    expect(related.map((r) => r.entity.id)).toEqual(["a"]);
  });

  it("finds nothing in a brain without embeddings", async () => {
    const shell = createMockShell();
    const related = await findRelatedEntities(
      {
        ...shell.getEntityService(),
        nearestToEntity: async () => {
          throw new Error(
            "Semantic indexing is disabled for this Brain instance",
          );
        },
      },
      {
        origin: { entityType: "topic", entityId: "thema" },
        types: ["note"],
        maxDistance: 0.5,
        limit: 5,
      },
    );

    expect(related).toEqual([]);
  });
});

const memo = defineEntity({
  type: "memo",
  purpose: "A memo read as its body.",
  metadata: z.object({ title: z.string().optional() }),
});

describe("findRelatedEntities over a type read as its body", () => {
  // Its fields are its metadata: an untitled entry is named by its id,
  // whatever its body opens with.
  it.each([
    ["a block of key: value lines", "---\nkey: value\n---\nAfter the block."],
    [
      "a block naming a title and a status",
      "---\ntitle: Smuggled\nstatus: published\n---\nAfter the block.",
    ],
    [
      "a horizontal rule and a later rule",
      "---\n\nPart one.\n\n---\n\nPart two.",
    ],
    ["a ---js line", "---js\nconsole.log(1)\n---\nAfter."],
    ["an empty block", "---\n---\nAfter the empty block."],
  ])(
    "names an untitled entry whose body opens with %s by its id",
    async (_case, body) => {
      const harness = createPluginHarness({
        logger: createSilentLogger("related-entities"),
      });
      for (const plugin of instantiatePluginPackageDefinition(
        defineEntityPackage({ id: "memos", entities: [memo] }),
        {},
        { name: "@fixture/memos", version: "0.1.0" },
      )) {
        await harness.installPlugin(plugin);
      }
      const entityService = harness.getEntityService();
      await entityService.createEntity({
        entity: {
          id: "untitled",
          entityType: "memo",
          content: body,
          metadata: {},
        },
      });

      const related = await findRelatedEntities(
        {
          getEntity: entityService.getEntity.bind(entityService),
          nearestToEntity: async () => [
            { entityId: "untitled", entityType: "memo", distance: 0.2 },
          ],
        },
        {
          origin: { entityType: "topic", entityId: "thema" },
          types: ["memo"],
          maxDistance: 0.5,
          limit: 5,
        },
      );

      expect(related.map((r) => r.title)).toEqual(["untitled"]);
    },
  );
});

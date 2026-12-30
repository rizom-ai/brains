import { afterEach, describe, expect, test } from "bun:test";
import { storeCurrentEmbedding } from "./helpers/store-current-embedding";
import type { BaseEntity } from "../src/types";
import { createTestEntity } from "../src/test/index";
import {
  type EntityServiceTestContext,
  setupEntityService,
} from "./helpers/setup-entity-service";
import {
  minimalTestAdapter,
  minimalTestSchema,
  peerAdapter,
  peerSchema,
} from "./helpers/test-schemas";
import { MOCK_DIMENSIONS } from "./helpers/mock-services";

const target = { entityType: "peer", id: "folder/pitch" };
const address = `peer/${target.id}`;
const application = createTestEntity("peer", {
  id: target.id,
  content: "Quokka proposal",
});
const holder = (status: string, applications = [address]): BaseEntity =>
  createTestEntity("test", {
    id: "private-opportunity",
    visibility: "restricted",
    content: `private ${status}`,
    metadata: { status, applications, sources: [address] },
  });
let context: EntityServiceTestContext;
afterEach(async () => context.cleanup());
async function open(
  embeddingsEnabled = false,
): Promise<EntityServiceTestContext["entityService"]> {
  context = await setupEntityService(
    [
      {
        name: "test",
        schema: minimalTestSchema,
        adapter: minimalTestAdapter,
        config: {
          freezesReferences: {
            field: "applications",
            statuses: ["submitted", "won", "lost"],
            types: ["peer"],
          },
        },
      },
      { name: "peer", schema: peerSchema, adapter: peerAdapter },
    ],
    { embeddingsEnabled },
  );
  const service = context.entityService;
  await service.createEntity({ entity: application });
  return service;
}

describe("local references held by a submitted record", () => {
  test.each(["won", "lost"])(
    "blocks an old edit, deletion and rename after submission and after %s",
    async (answer) => {
      const service = await open();
      await service.createEntity({ entity: holder("drafting") });
      const before = await service.getEntity(target);
      if (!before) throw new Error("Missing draft");
      expect(before.frozen).toBeUndefined();
      for (const status of ["submitted", answer]) {
        await service.updateEntity({ entity: holder(status) });
        const read = await service.getEntityRaw(target);
        expect(read).toMatchObject({ frozen: true, content: before.content });
        expect(JSON.stringify(read)).not.toContain("private-opportunity");
        await expect(
          service.updateEntity({
            entity: { ...before, content: "A revision" },
            options: { expectedContentHash: before.contentHash },
          }),
        ).rejects.toThrow("frozen");
        await expect(service.deleteEntity(target)).rejects.toThrow("frozen");
        await expect(
          service.renameEntity({ ...target, newId: "different" }),
        ).rejects.toThrow("frozen");
        expect((await service.getEntity(target))?.content).toBe(before.content);
      }
    },
  );

  test("ignores sources, other brains, other types and similar ids; one live reference is sufficient", async () => {
    const service = await open();
    await service.createEntity({
      entity: holder("submitted", [
        `@other.example/${address}`,
        `test/${target.id}`,
        `${address}-copy`,
      ]),
    });
    await service.updateEntity({
      entity: { ...application, content: "Still a draft" },
    });
    expect((await service.getEntity(target))?.frozen).toBeUndefined();
    await service.createEntity({
      entity: { ...holder("lost", [` ${address}#Budget `]), id: "second" },
    });
    expect((await service.getEntity(target))?.frozen).toBe(true);
    await service.updateEntity({ entity: holder("passed") });
    await expect(service.deleteEntity(target)).rejects.toThrow("frozen");
    await service.deleteEntity({ entityType: "test", id: "second" });
    expect((await service.getEntity(target))?.frozen).toBeUndefined();
  });

  test("a fold cannot remove a frozen source or change the destination", async () => {
    const service = await open();
    const other = { ...target, id: "other" };
    await service.createEntity({
      entity: createTestEntity("peer", { id: other.id, content: "Unrelated" }),
    });
    const source = await service.getEntityWriteSnapshot(target);
    const destination = await service.getEntityWriteSnapshot(other);
    if (!source || !destination) throw new Error("Missing fold records");
    await service.createEntity({ entity: holder("submitted") });
    await expect(
      service.foldEntity({
        source: { ...target, expectedRevision: source.revision },
        targetRevision: destination.revision,
        entity: { ...destination.entity, content: "Merged" },
      }),
    ).rejects.toThrow("frozen");
    expect((await service.getEntity(other))?.content).toBe(
      destination.entity.content,
    );
    expect((await service.getEntity(target))?.content).toBe(
      source.entity.content,
    );
  });

  test.each([true, false])(
    "filters before search and listing, with explicit history (embeddings: %s)",
    async (enabled) => {
      const service = await open(enabled);
      await service.createEntity({ entity: holder("submitted") });
      if (enabled)
        await storeCurrentEmbedding(service, {
          entityType: target.entityType,
          entityId: target.id,
          embedding: new Float32Array(MOCK_DIMENSIONS).fill(0.1),
        });
      const listing = {
        entityType: target.entityType,
        options: { filter: { currentOnly: true } },
      };
      expect(await service.listEntities(listing)).toEqual([]);
      expect(await service.countEntities(listing)).toBe(0);
      expect(
        await service.listEntities({ entityType: target.entityType }),
      ).toMatchObject([{ frozen: true }]);
      expect(await service.search({ query: "Quokka" })).toEqual([]);
      expect(
        await service.search({
          query: "Quokka",
          options: { includeHistory: true },
        }),
      ).toMatchObject([{ entity: { id: target.id, frozen: true } }]);
    },
  );
});

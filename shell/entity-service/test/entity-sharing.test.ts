import { afterEach, describe, expect, test } from "bun:test";
import { createEntityDatabase, type EntityDatabase } from "../src/db";
import { EntityExportStore } from "../src/entity-export-store";
import {
  prepareSharingTarget,
  readGrantedEntityData,
  type SharingTarget,
} from "../src/entity-sharing";
import { ProjectionWriteIntentApplier } from "../src/projection-write-intent-applier";
import { entities } from "../src/schema/entities";
import { createTestEntity } from "../src/test/index";
import {
  setupEntityService,
  type EntityServiceTestContext,
} from "./helpers/setup-entity-service";
import { minimalTestAdapter, minimalTestSchema } from "./helpers/test-schemas";

const address = { entityType: "test", entityId: "budget" };
const record = createTestEntity("test", {
  id: address.entityId,
  content: "Budget",
  visibility: "restricted",
});

describe("private sharing keys", () => {
  let ctx: EntityServiceTestContext;
  let connection: EntityDatabase;

  async function setup(file = false): Promise<void> {
    ctx = await setupEntityService(
      [
        {
          name: "test",
          schema: minimalTestSchema,
          adapter: minimalTestAdapter,
          config: file
            ? {
                binaryStorage: "asset",
                embeddable: false,
                fullTextSearchable: false,
              }
            : {},
        },
      ],
      { embeddingsEnabled: false },
    );
    await ctx.entityService.initialize();
    connection = createEntityDatabase(ctx.dbConfig);
  }
  afterEach(async () => {
    connection.client.close();
    ctx.entityService.close();
    await ctx.cleanup();
  });
  async function prepare(): Promise<SharingTarget> {
    const target = await prepareSharingTarget(connection.db, address);
    if (!target) throw new Error("Missing share target");
    return target;
  }
  async function storedKey(): Promise<string | null | undefined> {
    const [row] = await connection.db
      .select({ key: entities.sharingKey })
      .from(entities);
    return row?.key;
  }

  test("first shares agree without changing ordinary reads, revision or exports", async () => {
    await setup();
    const service = ctx.entityService;
    expect(await prepareSharingTarget(connection.db, address)).toBeNull();
    await service.createEntity({ entity: record });
    expect(await storedKey()).toBeNull();
    const request = {
      entityType: record.entityType,
      id: record.id,
      visibilityScope: "restricted" as const,
    };
    const before = await service.getEntityWriteSnapshot(request);
    expect(before?.entity.content).toContain("Budget");
    expect(before?.entity).not.toHaveProperty("sharingKey");
    const pending = await service.listPendingEntityExports();
    const [one, two] = await Promise.all([prepare(), prepare()]);
    expect(one).toEqual(two);
    expect(await storedKey()).toBe(one.sharingKey);
    expect(await service.getEntityWriteSnapshot(request)).toEqual(before);
    expect(await service.listPendingEntityExports()).toEqual(pending);
    expect(
      await service.getEntity({ ...record, visibilityScope: "shared" }),
    ).toBeNull();
    const data = await readGrantedEntityData(connection.db, one);
    expect(data?.content).toContain("Budget");
    expect(data).not.toHaveProperty("sharingKey");
    expect(
      await readGrantedEntityData(connection.db, one, {
        publishedStatuses: ["published"],
      }),
    ).toBeNull();
    expect(
      await readGrantedEntityData(connection.db, {
        ...one,
        sharingKey: "wrong",
      }),
    ).toBeNull();
  });

  test("edits and widening preserve access, tightening clears it permanently", async () => {
    await setup();
    const service = ctx.entityService;
    await service.createEntity({ entity: record });
    const grant = await prepare();
    await service.updateEntity({ entity: { ...record, content: "Edited" } });
    expect(
      (await readGrantedEntityData(connection.db, grant))?.content,
    ).toContain("Edited");
    await service.updateEntity({ entity: { ...record, visibility: "shared" } });
    expect(await storedKey()).toBe(grant.sharingKey);
    await service.updateEntity({ entity: record });
    expect(await storedKey()).toBeNull();
    expect((await prepare()).sharingKey).not.toBe(grant.sharingKey);
    await service.updateEntity({ entity: { ...record, visibility: "public" } });
    expect(await prepareSharingTarget(connection.db, address)).toBeNull();
    expect(await readGrantedEntityData(connection.db, grant)).toBeNull();
    await service.updateEntity({ entity: { ...record, visibility: "shared" } });
    expect(await storedKey()).toBeNull();
  });

  test("a rename, recreation or offline replacement cannot inherit a grant", async () => {
    await setup();
    const service = ctx.entityService;
    await service.createEntity({ entity: record });
    const grant = await prepare();
    await service.renameEntity({
      entityType: record.entityType,
      id: record.id,
      newId: "moved",
    });
    expect(await storedKey()).toBeNull();
    await service.renameEntity({
      entityType: record.entityType,
      id: "moved",
      newId: record.id,
    });
    expect(await readGrantedEntityData(connection.db, grant)).toBeNull();
    const next = await prepare();
    await service.deleteEntity({
      entityType: record.entityType,
      id: record.id,
    });
    await service.createEntity({ entity: record });
    expect(await storedKey()).toBeNull();
    expect(await readGrantedEntityData(connection.db, next)).toBeNull();
    const last = await prepare();
    await service.upsertEntity({
      entity: { ...record, content: "Replacement" },
      options: { replaceInstance: true },
    });
    expect(await readGrantedEntityData(connection.db, last)).toBeNull();
  });

  test("an unchanged scan keeps the key but an explicit identical replacement clears it", async () => {
    await setup();
    const service = ctx.entityService;
    await service.createEntity({ entity: record });
    const grant = await prepare();
    await service.upsertEntity({
      entity: record,
      options: { persistenceOrigin: "directory-sync" },
    });
    expect(await storedKey()).toBe(grant.sharingKey);
    await service.upsertEntity({
      entity: record,
      options: { replaceInstance: true },
    });
    expect(await storedKey()).toBeNull();
  });

  test("file metadata can change but replacing bytes clears the key", async () => {
    await setup(true);
    const service = ctx.entityService;
    const original = await service.stageAsset(Buffer.from("file"));
    const file = { ...record, content: original.ref };
    await service.createEntity({ entity: file, stagedAsset: original });
    const grant = await prepare();
    await service.updateEntity({
      entity: { ...file, metadata: { title: "Caption" } },
    });
    expect(await storedKey()).toBe(grant.sharingKey);
    const replacement = await service.stageAsset(Buffer.from("new file"));
    await service.updateEntity({
      entity: { ...file, content: replacement.ref },
      stagedAsset: replacement,
    });
    expect(await storedKey()).toBeNull();
  });

  test("projection writes apply the same rule inside their transaction", async () => {
    await setup();
    const { db } = connection;
    const applier = new ProjectionWriteIntentApplier({
      entityExportStore: new EntityExportStore(db),
    });
    const project = (
      visibility: "shared" | "restricted",
    ): ReturnType<typeof applier.apply> =>
      db.transaction((tx) =>
        applier.apply(
          tx,
          {
            operation: "upsert",
            entity: { ...record, metadata: {}, visibility },
          },
          Date.now(),
          { ruleId: "test", ruleVersion: "1", inputFingerprint: "source" },
        ),
      );
    await project("shared");
    await prepare();
    await project("restricted");
    expect(await storedKey()).toBeNull();
  });
});

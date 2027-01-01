import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  EntityRegistry,
  EntityService,
  baseEntitySchema,
} from "@brains/entity-service";
import { migrateEntities } from "@brains/entity-service/migrate";
import {
  createRefusingEmbeddingService,
  createTestEntityAdapter,
} from "@brains/entity-service/test";
import type { ContentVisibility } from "@brains/plugins";
import { createMockShell } from "@brains/plugins/test";
import {
  createMockProgressReporter,
  createSilentLogger,
} from "@brains/test-utils";
import {
  selectPhotoJob,
  type SelectPhotoJobData,
} from "../src/handlers/select-photo-handler";

const TINY_PNG_DATA_URL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

const photo: SelectPhotoJobData = {
  photoId: "abc123",
  downloadLocation: "https://api.unsplash.com/photos/abc123/download",
  photographerName: "Jane Smith",
  photographerUrl: "https://unsplash.com/@janesmith",
  sourceUrl: "https://unsplash.com/photos/abc123",
  imageUrl: "https://images.unsplash.com/photo-abc123?w=1080",
};

/** Real storage and the real job; only the provider and the fetch are fakes. */
describe("a stock photo chosen for an entry", () => {
  let root: string;
  let service: EntityService;

  beforeEach(async () => {
    root = mkdtempSync(join(tmpdir(), "stock-photo-"));
    const logger = createSilentLogger();
    const dbConfig = { url: `file:${root}/entities.db` };
    await migrateEntities(dbConfig, logger);
    const registry = EntityRegistry.createFresh(logger);
    registry.registerEntityType(
      "post",
      baseEntitySchema,
      createTestEntityAdapter("post", { hasBody: true }),
    );
    registry.registerEntityType(
      "image",
      baseEntitySchema,
      createTestEntityAdapter("image", { hasBody: true }),
      { binaryStorage: "asset" },
    );
    service = EntityService.createFresh({
      dbConfig,
      embeddingDbConfig: { url: `file:${root}/embeddings.db` },
      entityRegistry: registry,
      logger,
      jobQueueService: createMockShell().getJobQueueService(),
      embeddingsEnabled: false,
      embeddingService: createRefusingEmbeddingService(),
    });
  });

  afterEach(() => {
    service.close();
    rmSync(root, { recursive: true, force: true });
  });

  const post = async (
    id: string,
    visibility: ContentVisibility,
  ): Promise<void> => {
    const stored = await service.getEntity({
      entityType: "post",
      id,
      visibilityScope: "restricted",
    });
    if (stored)
      await service.updateEntity({ entity: { ...stored, visibility } });
    else
      await service.createEntity({
        entity: {
          id,
          entityType: "post",
          content: "Tea",
          metadata: {},
          visibility,
        },
      });
  };

  const choose = (target?: string, jobId = `for-${target}`): Promise<unknown> =>
    selectPhotoJob({
      provider: {
        searchPhotos: async () => ({
          photos: [],
          total: 0,
          totalPages: 0,
          page: 1,
        }),
        triggerDownload: async (): Promise<void> => {},
      },
      entityService: service,
      fetchImage: async () => TINY_PNG_DATA_URL,
      receipts: service,
    }).process({
      input: {
        ...photo,
        ...(target && { targetEntityType: "post", targetEntityId: target }),
      },
      jobId,
      progress: createMockProgressReporter(),
      signal: new AbortController().signal,
    });

  const images = async (
    visibilityScope: ContentVisibility,
  ): Promise<string[]> =>
    (
      await service.listEntities({
        entityType: "image",
        options: { filter: { visibilityScope } },
      })
    )
      .map(({ id }) => id)
      .sort();

  it("is for who may read that entry", async () => {
    await post("tea", "public");
    expect(await choose("tea")).toMatchObject({
      imageEntityId: "abc123",
      coverSet: true,
    });
    expect(await images("public")).toEqual(["abc123"]);

    await post("tea", "restricted");
    expect(await images("shared")).toEqual([]);

    await post("tea", "public");
    expect(await images("public")).toEqual(["abc123"]);
  });

  it("is no more public than a private entry when it is chosen", async () => {
    await post("tea", "restricted");
    await choose("tea");
    await choose("tea", "again");
    expect(await images("shared")).toEqual([]);
    expect(await images("restricted")).toEqual(["abc123"]);
  });

  it("is for the widest audience of two entries it was chosen for", async () => {
    await post("tea", "public");
    await post("coffee", "public");
    await choose("tea");
    await choose("coffee");
    expect(await images("restricted")).toEqual(["abc123"]);

    await post("tea", "restricted");
    expect(await images("public")).toEqual(["abc123"]);
    await post("coffee", "restricted");
    expect(await images("shared")).toEqual([]);
  });

  it("is saved apart for an entry when the public cannot read the one saved", async () => {
    await post("tea", "restricted");
    await choose("tea");
    await post("coffee", "public");
    expect(await choose("coffee")).toMatchObject({ coverSet: true });
    await choose("coffee", "again");
    const [id, ...more] = await images("public");
    expect(more).toEqual([]);
    expect(id).not.toBe("abc123");
    expect(await images("restricted")).toHaveLength(2);
  });

  it("is on its own when it was chosen for none, whoever shows it", async () => {
    await choose();
    await post("tea", "public");
    await choose("tea");
    await post("tea", "restricted");
    expect(await images("public")).toEqual(["abc123"]);
  });
});

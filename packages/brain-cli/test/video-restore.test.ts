import { afterEach, describe, expect, it } from "bun:test";
import { existsSync, rmSync, statSync } from "fs";
import { join } from "path";
import {
  assetRefSchema,
  EntityRegistry,
  EntityService,
} from "@brains/entity-service";
import { migrateEntities } from "@brains/entity-service/migrate";
import { createRefusingEmbeddingService } from "@brains/entity-service/test";
import { instantiatePluginPackageDefinition } from "@brains/plugins";
import {
  createPluginHarness,
  isDeclaredEntityType,
  type DeclaredEntityTypePlugin,
} from "@brains/plugins/test";
import { createSilentLogger, createTempDir } from "@brains/test-utils";
import videoPackage, { VIDEO_MAX_BYTES } from "@brains/video";
import { mp4 } from "@brains/video/test";
import { DirectorySync } from "@brains/directory-sync";

/**
 * A video mirrored to the brain's files comes back from them: a brain
 * restored from its content repo keeps its videos, up to the video type's
 * own 50 MB limit, above the 25 MB every other asset type keeps.
 */
describe("restoring a video from its mirrored file", () => {
  const dirs: string[] = [];
  afterEach(() => {
    for (const dir of dirs.splice(0))
      if (existsSync(dir)) rmSync(dir, { recursive: true, force: true });
  });

  const services: EntityService[] = [];
  afterEach(() => {
    for (const service of services.splice(0)) service.close();
  });

  /** A brain with the video type, on a real entity store, mirroring to its files. */
  async function brain(): Promise<{
    service: EntityService;
    sync: DirectorySync;
    syncPath: string;
  }> {
    const dataDir = await createTempDir("test-video-restore-data-");
    const syncPath = await createTempDir("test-video-restore-files-");
    dirs.push(dataDir, syncPath);
    const logger = createSilentLogger("test");
    const harness = createPluginHarness<DeclaredEntityTypePlugin>({ dataDir });
    const [plugin] = instantiatePluginPackageDefinition(
      videoPackage,
      {},
      { name: "@brains/video", version: "0.0.0-test" },
      { pluginId: "video" },
    );
    if (!plugin || !isDeclaredEntityType(plugin)) throw new Error("no video");
    await harness.installPlugin(plugin);
    // The video type as its plugin registered it, on a real registry.
    const installed = harness.getEntityRegistry();
    const registry = EntityRegistry.createFresh(logger);
    const adapter = installed.getAdapter("video");
    registry.registerEntityType(
      "video",
      adapter.schema,
      adapter,
      installed.getEntityTypeConfig("video"),
    );
    const dbConfig = { url: `file:${dataDir}/entities.db` };
    await migrateEntities(dbConfig, logger);
    const service = EntityService.createFresh({
      dbConfig,
      embeddingDbConfig: { url: `file:${dataDir}/embeddings.db` },
      entityRegistry: registry,
      logger,
      jobQueueService: harness.getMockShell().getJobQueueService(),
      embeddingsEnabled: false,
      embeddingService: createRefusingEmbeddingService(),
    });
    services.push(service);
    // A record made in the store has no file yet: export writes one rather
    // than reading its absence as a deletion.
    const sync = new DirectorySync({
      syncPath,
      entityService: service,
      logger,
      deleteOnFileRemoval: false,
    });
    return { service, sync, syncPath };
  }

  it("brings back a video over 25 MB, its bytes and what they say", async () => {
    const bytes = mp4({ durationSeconds: 45, mediaBytes: 26 * 1024 * 1024 });
    expect(bytes.byteLength).toBeGreaterThan(26 * 1024 * 1024);
    expect(bytes.byteLength).toBeLessThan(VIDEO_MAX_BYTES);

    // The brain that kept the video mirrors it to its files.
    const original = await brain();
    const { service } = original;
    const staged = await service.stageAsset(bytes);
    await service.createEntity({
      entity: {
        id: "launch-day",
        entityType: "video",
        content: staged.ref,
        visibility: "public",
        metadata: {
          title: "Launch Day",
          filename: "Launch Day.mp4",
          mimeType: "video/mp4",
          sizeBytes: bytes.byteLength,
          durationSeconds: 45,
          width: 1280,
          height: 720,
        },
      },
      stagedAsset: staged,
    });
    await original.sync.exportEntities(["video"]);
    const mirrored = join(original.syncPath, "video");

    // A new brain restores from those files.
    const restored = await brain();
    const file = join(mirrored, "launch-day.md");
    expect(statSync(file).size).toBe(bytes.byteLength);
    const target = join(restored.syncPath, "video");
    await Bun.write(join(target, "launch-day.md"), Bun.file(file));

    const result = await restored.sync.importEntities();

    expect(result.imported).toBe(1);
    const entity = await restored.service.getEntity({
      entityType: "video",
      id: "launch-day",
      visibilityScope: "shared",
    });
    const ref = assetRefSchema.parse(entity?.content);
    expect(
      Buffer.from(await restored.service.readAsset(ref)).equals(bytes),
    ).toBe(true);
    expect(entity?.metadata).toMatchObject({
      mimeType: "video/mp4",
      sizeBytes: bytes.byteLength,
      durationSeconds: 45,
      width: 1280,
      height: 720,
    });
  }, 30_000);
});

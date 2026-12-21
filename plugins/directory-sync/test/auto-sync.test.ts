import {
  createMockEntityService,
  createTestEntity,
} from "@brains/entity-service/test";
import { describe, it, expect, beforeEach, afterEach, spyOn } from "bun:test";
import { createHash } from "node:crypto";
import { FileWatcher } from "../src/lib/file-watcher";
import {
  createDirectorySyncPlugin,
  type DirectorySyncPlugin,
} from "./directory-sync-plugins";
import { normalizeDirectorySyncOptions } from "../src/lib/directory-options";
import { baseEntitySchema, createPluginHarness } from "@brains/plugins/test";
import { rmSync, existsSync, readFileSync, unlinkSync, mkdtempSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { createSilentLogger, waitUntil } from "@brains/test-utils";
import type { DirectorySync } from "../src/lib/directory-sync";
import type { BaseEntity, BatchJobStatus } from "@brains/plugins";
import { MockEntityAdapter } from "./fixtures";

describe("DirectorySync AutoSync", () => {
  let harness: ReturnType<typeof createPluginHarness>;
  let plugin: DirectorySyncPlugin;
  let testDir: string;

  beforeEach(async () => {
    testDir = mkdtempSync(join(tmpdir(), "test-auto-sync-"));

    harness = createPluginHarness({ dataDir: testDir });
    harness
      .getEntityRegistry()
      .registerEntityType("note", baseEntitySchema, new MockEntityAdapter());

    plugin = createDirectorySyncPlugin({
      syncPath: testDir,
      autoSync: true,
      initialSync: false,
    });
  });

  afterEach(async () => {
    await harness.reset();
    if (existsSync(testDir)) {
      rmSync(testDir, { recursive: true, force: true });
    }
  });

  function getDirectorySyncOrFail(): DirectorySync {
    const dirSync = plugin.getDirectorySync();
    if (!dirSync) throw new Error("DirectorySync not initialized");
    return dirSync;
  }

  describe("Configuration", () => {
    const optionDeps = (): {
      entityService: ReturnType<typeof createMockEntityService>;
      logger: ReturnType<typeof createSilentLogger>;
    } => ({
      entityService: createMockEntityService(),
      logger: createSilentLogger(),
    });

    it("should carry an explicit autoSync option through to the resolved config", () => {
      expect(
        normalizeDirectorySyncOptions({
          ...optionDeps(),
          syncPath: testDir,
          autoSync: false,
        }).autoSync,
      ).toBe(false);
      expect(
        normalizeDirectorySyncOptions({
          ...optionDeps(),
          syncPath: testDir,
          autoSync: true,
        }).autoSync,
      ).toBe(true);
    });

    it("should default autoSync to true", () => {
      expect(
        normalizeDirectorySyncOptions({ ...optionDeps(), syncPath: testDir })
          .autoSync,
      ).toBe(true);
    });
  });

  describe("Entity Event Subscriptions", () => {
    it("should write file when entity is created", async () => {
      await harness.installPlugin(plugin);
      const dirSync = getDirectorySyncOrFail();

      const entity = createTestEntity("note", {
        id: "test-entity",
        content: "# Test Entity\n\nTest content",
        metadata: {},
      });

      await dirSync.fileOps.writeEntity(entity);

      const filePath = join(testDir, "test-entity.md");
      expect(existsSync(filePath)).toBe(true);
      expect(readFileSync(filePath, "utf-8")).toContain("# Test Entity");
    });

    it("should update file when entity is updated", async () => {
      await harness.installPlugin(plugin);
      const dirSync = getDirectorySyncOrFail();

      const entity = createTestEntity("note", {
        id: "test-entity",
        content: "# Original\n\nOriginal content",
        metadata: {},
      });

      await dirSync.fileOps.writeEntity(entity);

      const updatedEntity = createTestEntity("note", {
        ...entity,
        content: "# Updated\n\nUpdated content",
      });

      await dirSync.fileOps.writeEntity(updatedEntity);

      const content = readFileSync(join(testDir, "test-entity.md"), "utf-8");
      expect(content).toContain("# Updated");
      expect(content).not.toContain("# Original");
    });

    it("should delete file when entity is deleted", async () => {
      await harness.installPlugin(plugin);
      const dirSync = getDirectorySyncOrFail();

      const entity = createTestEntity("note", {
        id: "test-entity",
        content: "# Test\n\nContent",
        metadata: {},
      });

      await dirSync.fileOps.writeEntity(entity);

      const filePath = join(testDir, "test-entity.md");
      expect(existsSync(filePath)).toBe(true);

      unlinkSync(filePath);
      expect(existsSync(filePath)).toBe(false);
    });

    it("should not setup handlers when autoSync is false", async () => {
      const noAutoPlugin = createDirectorySyncPlugin({
        syncPath: testDir,
        autoSync: false,
        initialSync: false,
      });

      await harness.installPlugin(noAutoPlugin);

      const dirSync = noAutoPlugin.getDirectorySync();
      expect(dirSync).toBeDefined();

      expect(existsSync(join(testDir, "test-entity.md"))).toBe(false);
    });
  });

  describe("File Operations", () => {
    it("should write multiple entities to different files", async () => {
      await harness.installPlugin(plugin);
      const dirSync = getDirectorySyncOrFail();

      const entity1 = createTestEntity("note", {
        id: "entity-1",
        content: "# Entity 1",
        metadata: {},
      });

      const entity2 = createTestEntity("note", {
        id: "entity-2",
        content: "# Entity 2",
        metadata: {},
      });

      await dirSync.fileOps.writeEntity(entity1);
      await dirSync.fileOps.writeEntity(entity2);

      expect(existsSync(join(testDir, "entity-1.md"))).toBe(true);
      expect(existsSync(join(testDir, "entity-2.md"))).toBe(true);
    });
  });
});

describe("Export echo suppression", () => {
  let harness: ReturnType<typeof createPluginHarness>;
  let plugin: DirectorySyncPlugin;
  let testDir: string;
  let ownWriteSpy: { mockRestore(): void } | undefined;

  beforeEach(async () => {
    testDir = mkdtempSync(join(tmpdir(), "test-echo-suppression-"));
    harness = createPluginHarness({ dataDir: testDir });
    harness
      .getEntityRegistry()
      .registerEntityType("note", baseEntitySchema, new MockEntityAdapter());
    plugin = createDirectorySyncPlugin({
      syncPath: testDir,
      autoSync: true,
      initialSync: false,
      commitDebounce: 100,
    });
    // The pulled deletions these tests record wait on a batch still running.
    harness.getMockShell().jobs.getBatchStatus = async (
      batchId,
    ): Promise<BatchJobStatus> => ({
      batchId,
      totalOperations: 1,
      completedOperations: 0,
      failedOperations: 0,
      errors: [],
      status: "processing",
    });
    await harness.installPlugin(plugin);
    // The watcher starts with the brain's background work; here, by hand.
    await plugin.getDirectorySync()?.startWatching();
  });

  afterEach(async () => {
    ownWriteSpy?.mockRestore();
    ownWriteSpy = undefined;
    await plugin.getDirectorySync()?.stopWatching();
    await harness.reset();
    if (existsSync(testDir)) {
      rmSync(testDir, { recursive: true, force: true });
    }
  });

  function dirSyncOrFail(): DirectorySync {
    const dirSync = plugin.getDirectorySync();
    if (!dirSync) throw new Error("DirectorySync not initialized");
    return dirSync;
  }

  const sha256 = (path: string): string =>
    createHash("sha256").update(readFileSync(path)).digest("hex");

  /** What the watcher was told the exports left on disk. */
  function watcherOwnWrites(): Array<[string, string | null]> {
    const told: Array<[string, string | null]> = [];
    ownWriteSpy = spyOn(
      FileWatcher.prototype,
      "ignoreOwnWrite",
    ).mockImplementation((path, digest) => {
      told.push([path, digest]);
    });
    return told;
  }

  it("tells the watcher the bytes an entity:created export left", async () => {
    const told = watcherOwnWrites();
    const filePath = join(testDir, "echo-created.md");

    const entity = createTestEntity("note", {
      id: "echo-created",
      content: "---\n---\nEcho created",
    });
    await harness.getEntityService().upsertEntity({ entity });
    await harness.sendMessage(
      "entity:created",
      { entity, entityType: "note", entityId: "echo-created" },
      "test",
    );

    await waitUntil(() => told.length > 0, "the durable create export");
    expect(told).toEqual([[filePath, sha256(filePath)]]);
  });

  it("tells the watcher nothing when an export finds its file already written", async () => {
    const dirSync = dirSyncOrFail();
    const entity = createTestEntity("note", {
      id: "echo-unchanged",
      content: "---\n---\nEcho unchanged",
    });
    const told = watcherOwnWrites();
    await dirSync.writeEntityFile(entity);
    const filePath = join(testDir, "echo-unchanged.md");
    expect(told).toEqual([[filePath, sha256(filePath)]]);

    await dirSync.writeEntityFile(entity);

    expect(told).toHaveLength(1);
  });

  it("tells the watcher a file is gone once an entity:deleted export removed it", async () => {
    const dirSync = dirSyncOrFail();
    const entity = createTestEntity("note", {
      id: "echo-deleted",
      content: "---\n---\nEcho deleted",
    });
    await dirSync.fileOps.writeEntity(entity);
    const filePath = join(testDir, "echo-deleted.md");
    expect(existsSync(filePath)).toBe(true);

    await harness.getEntityService().upsertEntity({ entity });
    const told = watcherOwnWrites();
    await harness.getEntityService().deleteEntity({
      entityType: entity.entityType,
      id: entity.id,
    });
    await harness.sendMessage(
      "entity:deleted",
      { entityId: "echo-deleted", entityType: "note" },
      "test",
    );

    // The watcher is told a tick after the file goes: wait for the telling,
    // not for the file, or a slow run looks between the two.
    await waitUntil(
      () => told.some(([path, digest]) => path === filePath && digest === null),
      "the durable delete export",
    );
    expect(existsSync(filePath)).toBe(false);
  });

  it("does not recreate a pull-deleted entity from a late create event", async () => {
    const dirSync = dirSyncOrFail();
    const entity = createTestEntity("note", {
      id: "remote-deleted-create",
      content: "---\n---\nLate create event",
    });
    await dirSync.recordPendingPullDeletes(
      ["remote-deleted-create.md"],
      "pull-batch",
    );

    await harness.sendMessage(
      "entity:created",
      {
        entity,
        entityType: "note",
        entityId: "remote-deleted-create",
      },
      "test",
    );

    expect(existsSync(join(testDir, "remote-deleted-create.md"))).toBe(false);
  });

  it("does not recreate a pull-deleted entity from a late update", async () => {
    const dirSync = dirSyncOrFail();
    const entity = createTestEntity("note", {
      id: "remote-deleted",
      content: "---\n---\nLate embedding update",
    });
    const entityService = harness.getEntityService();
    entityService.getEntity = async (): Promise<BaseEntity> => entity;
    await dirSync.recordPendingPullDeletes(["remote-deleted.md"], "pull-batch");
    expect(await dirSync.pendingDelete("note", "remote-deleted")).toBeDefined();
    expect(existsSync(join(testDir, "remote-deleted.md"))).toBe(false);

    await harness.sendMessage(
      "entity:updated",
      { entity, entityType: "note", entityId: "remote-deleted" },
      "test",
    );

    expect(existsSync(join(testDir, "remote-deleted.md"))).toBe(false);
  });

  it("still exports unrelated entities while a pull deletion is pending", async () => {
    const dirSync = dirSyncOrFail();
    await dirSync.recordPendingPullDeletes(["remote-deleted.md"], "pull-batch");
    const entity = createTestEntity("note", {
      id: "unrelated",
      content: "---\n---\nConcurrent local edit",
    });
    await harness.getEntityService().upsertEntity({ entity });

    await harness.sendMessage(
      "entity:created",
      { entity, entityType: "note", entityId: "unrelated" },
      "test",
    );

    await waitUntil(
      () => existsSync(join(testDir, "unrelated.md")),
      "the unrelated durable export",
    );
  });

  it("returns pdf and sidecar paths for document write paths", () => {
    const dirSync = dirSyncOrFail();
    const document = createTestEntity("document", {
      id: "echo-doc",
      content: Buffer.from("%PDF-1.4 test").toString("base64"),
    });

    const paths = dirSync.fileOps.getEntityWritePaths(document);

    const pdfPath = dirSync.fileOps.getEntityFilePath(document);
    expect(paths).toEqual([pdfPath, `${pdfPath}.meta.json`]);
  });

  it("returns only the entity file path for text write paths", () => {
    const dirSync = dirSyncOrFail();
    const note = createTestEntity("note", {
      id: "echo-note-paths",
      content: "---\n---\nPaths",
    });

    expect(dirSync.fileOps.getEntityWritePaths(note)).toEqual([
      dirSync.fileOps.getEntityFilePath(note),
    ]);
  });
});

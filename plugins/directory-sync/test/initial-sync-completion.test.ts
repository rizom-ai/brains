import { createTestEntity } from "@brains/entity-service/test";
import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import { SYSTEM_CHANNELS, initialSyncCompletedChannel } from "@brains/plugins";
import {
  createDirectorySyncPlugin,
  type DirectorySyncPlugin,
} from "./directory-sync-plugins";
import { baseEntitySchema, createPluginHarness } from "@brains/plugins/test";
import { join } from "path";
import { tmpdir } from "os";
import { existsSync, rmSync, mkdirSync, writeFileSync, mkdtempSync } from "fs";
import { MockEntityAdapter } from "./fixtures";

describe("DirectorySyncPlugin - Initial Sync Completion", () => {
  let harness: ReturnType<typeof createPluginHarness<DirectorySyncPlugin>>;
  let testRoot: string;
  let syncPath: string;

  beforeEach(async () => {
    testRoot = mkdtempSync(join(tmpdir(), "test-directory-sync-"));
    syncPath = join(testRoot, "brain-data");
    mkdirSync(syncPath, { recursive: true });

    harness = createPluginHarness<DirectorySyncPlugin>({ dataDir: syncPath });

    const entityRegistry = harness.getEntityRegistry();
    entityRegistry.registerEntityType(
      "note",
      baseEntitySchema,
      new MockEntityAdapter(),
    );
  });

  afterEach(async () => {
    await harness.reset();
    if (existsSync(testRoot)) {
      rmSync(testRoot, { recursive: true, force: true });
    }
  });

  /**
   * Subscribe to sync:initial:completed, install plugin, send the internal
   * all-plugins-registered signal, and return the plugin and the collected
   * events array. The harness's batches report as completed when asked.
   */
  async function installAndTriggerInitialSync(): Promise<{
    plugin: DirectorySyncPlugin;
    events: string[];
    outcomes: unknown[];
  }> {
    const events: string[] = [];
    const outcomes: unknown[] = [];

    harness.subscribe(SYSTEM_CHANNELS.initialSyncCompleted, async (message) => {
      events.push(SYSTEM_CHANNELS.initialSyncCompleted);
      outcomes.push(message.payload);
      return { success: true };
    });

    const plugin = createDirectorySyncPlugin({
      syncPath,
      initialSync: true,
      autoSync: false,
    });

    await harness.installPlugin(plugin);

    await harness.sendMessage(SYSTEM_CHANNELS.pluginsRegistered, {
      timestamp: new Date().toISOString(),
      pluginCount: 1,
    });
    await Bun.sleep(0);

    return { plugin, events, outcomes };
  }

  it("queues the content's import instead of importing it, and completes with its batch", async () => {
    mkdirSync(join(syncPath, "note"), { recursive: true });
    writeFileSync(join(syncPath, "note", "test.md"), "# Test\n\nTest content");

    const { events } = await installAndTriggerInitialSync();

    expect(events).toContain(SYSTEM_CHANNELS.initialSyncCompleted);
    expect(
      await harness
        .getEntityService()
        .getEntity({ entityType: "note", id: "test" }),
    ).toBeNull();
  });

  it("should handle empty sync (no seed content)", async () => {
    const { events } = await installAndTriggerInitialSync();

    expect(events).toContain(SYSTEM_CHANNELS.initialSyncCompleted);
  });

  it("announces its outcome as the channel declares it", async () => {
    const { outcomes } = await installAndTriggerInitialSync();

    expect(
      outcomes.map((outcome) =>
        initialSyncCompletedChannel.schema.safeParse(outcome),
      ),
    ).toEqual([{ success: true, data: { success: true } }]);
  });

  it("exports the latest restricted revision before shutdown cancels its debounce", async () => {
    const service = harness.getEntityService();
    const entity = createTestEntity("note", {
      id: "handover",
      content: "# Handover",
    });
    await service.createEntity({ entity });
    const { plugin } = await installAndTriggerInitialSync();
    await plugin.ready();
    const file = Bun.file(join(syncPath, "handover.md"));
    expect(await file.text()).not.toContain("visibility: restricted");
    await service.upsertEntity({
      entity: {
        ...entity,
        visibility: "restricted",
        content: "---\nvisibility: restricted\n---\n# Handover",
      },
    });
    expect(await service.hasPendingEntityExports()).toBe(true);
    await plugin.shutdown();
    expect(await file.text()).toContain("visibility: restricted");
    expect(await service.hasPendingEntityExports()).toBe(false);
  });

  it("leaves a failed shutdown export pending for the next startup", async () => {
    const service = harness.getEntityService();
    const { plugin } = await installAndTriggerInitialSync();
    await plugin.ready();
    const sync = plugin.getDirectorySync();
    if (!sync) throw new Error("Directory sync did not start");
    sync.writeEntityFile = async (): Promise<never> => {
      throw new Error("Destination unavailable");
    };
    await service.createEntity({
      entity: createTestEntity("note", { id: "retry-on-start" }),
    });
    const failure = await plugin.shutdown().catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(Error);
    expect(await service.hasPendingEntityExports()).toBe(true);
  });

  it("exports a service-created entity whose lifecycle event was previously lost", async () => {
    const entityService = harness.getEntityService();
    const entity = createTestEntity("note", {
      id: "service-created-before-directory-sync",
      content: "This durable entity must reach Git before cleanup.",
    });
    await entityService.createEntity({ entity });
    expect(await entityService.listPendingEntityExports()).toHaveLength(1);

    const { plugin, events } = await installAndTriggerInitialSync();
    await plugin.ready();

    expect(events).toContain(SYSTEM_CHANNELS.initialSyncCompleted);
    expect(existsSync(join(syncPath, `${entity.id}.md`))).toBe(true);
    expect(await entityService.listPendingEntityExports()).toEqual([]);
  });
});

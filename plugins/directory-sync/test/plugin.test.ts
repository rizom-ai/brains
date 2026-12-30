import { type ToolResponse } from "@brains/plugins";
import { directorySyncStatusContract } from "@brains/contracts";
import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import {
  createDirectorySyncPlugin,
  type DirectorySyncPlugin,
} from "./directory-sync-plugins";
import {
  createPluginHarness,
  expectSuccess,
  recordStudioWorkspaces,
} from "@brains/plugins/test";
import type { PluginCapabilities } from "@brains/plugins/test";
import type { StudioWorkspaceRegistration } from "@brains/plugins";
import { baseEntitySchema } from "@brains/plugins/test";
import { z } from "@brains/utils/zod";
import { join } from "path";
import { tmpdir } from "os";
import { existsSync, rmSync, mkdtempSync } from "fs";
import { MockEntityAdapter } from "./fixtures";
import { createSilentLogger } from "@brains/test-utils";
import { BrokerConnection } from "../src/lib/broker/client";
import { startGitBrokerHost } from "../src/lib/broker/host";
import { gitBrokerSocketPath } from "../src/lib/broker/server";
import { getGitRemoteFingerprint } from "../src/lib/git-options";

describe("DirectorySyncPlugin", () => {
  let harness: ReturnType<typeof createPluginHarness<DirectorySyncPlugin>>;
  let plugin: DirectorySyncPlugin;
  let capabilities: PluginCapabilities;
  let syncPath: string;
  let workspaces: StudioWorkspaceRegistration[];

  beforeEach(async () => {
    syncPath = mkdtempSync(join(tmpdir(), "test-directory-sync-"));

    harness = createPluginHarness<DirectorySyncPlugin>({ dataDir: syncPath });
    ({ registered: workspaces } = recordStudioWorkspaces(
      harness.getMockShell(),
      { host: () => "/studio/workspaces/sync" },
    ));

    const entityRegistry = harness.getEntityRegistry();
    entityRegistry.registerEntityType(
      "note",
      baseEntitySchema,
      new MockEntityAdapter(),
    );
    entityRegistry.registerEntityType(
      "topic",
      baseEntitySchema,
      new MockEntityAdapter("topic"),
    );

    plugin = createDirectorySyncPlugin({
      syncPath,
      autoSync: false,
      initialSync: false,
    });

    capabilities = await harness.installPlugin(plugin);
    await plugin.ready();
  });

  afterEach(async () => {
    await harness.reset();
    if (existsSync(syncPath)) {
      rmSync(syncPath, { recursive: true, force: true });
    }
  });

  describe("Plugin Registration", () => {
    it("should register plugin and provide tools", () => {
      expect(capabilities).toBeDefined();
      expect(capabilities.tools).toBeDefined();
      expect(capabilities.tools.length).toBeGreaterThan(0);
    });

    it("should provide expected tools", () => {
      const toolNames = capabilities.tools.map((t) => t.name);
      // History reads git, which this brain has none of.
      expect(toolNames).toEqual([
        "directory-sync_status",
        "directory-sync_act",
      ]);
    });

    it("should register templates", () => {
      const templates = harness.getTemplates();
      expect(templates.has("directory-sync:status")).toBe(true);
    });

    it("should register request-driven Git progress health", async () => {
      expect(
        await harness.getMockShell().getOperationalHealthRegistry().getChecks(),
      ).toContainEqual({
        name: "directory-sync:git-progress",
        status: "healthy",
        message: "No stale directory Git pull",
      });
    });

    it("should register the optional Studio Sync workspace", () => {
      expect(workspaces.at(-1)).toMatchObject({
        id: "directory-sync:sync",
        pluginId: "directory-sync",
        label: "Content sync",
        rendererName: "DeclarativeOperatorWorkspace",
        priority: 50,
      });
    });
  });

  describe("Tool Functionality", () => {
    it("should initialize directory structure", async () => {
      // The plugin already initializes the directory in onRegister
      // So we expect it to exist
      expect(existsSync(syncPath)).toBe(true);
    });

    it("should handle sync operation", async () => {
      // Sync using the tool
      const syncTool = capabilities.tools.find(
        (t) => t.name === "directory-sync_act",
      );
      expect(syncTool).toBeDefined();
      if (!syncTool) throw new Error("Sync tool not found");

      const syncResult: ToolResponse = await syncTool.handler(
        { action: "sync", items: [{}] },
        {
          interfaceType: "test",
          actor: { kind: "user", userId: "test-user" },
          userPermissionLevel: "admin",
        },
      );

      // Sync either completes immediately when there is nothing to do or
      // queues a batch job; both report success, and only the queued form
      // carries a jobId. The previous jobId assertion sat inside an
      // `if (parsed.success)` guard, where the schema had already guaranteed
      // it — so it checked nothing whichever branch ran.
      expectSuccess(syncResult);
    });
  });

  describe("Message Handling", () => {
    it("should respond to sync status requests", async () => {
      const response = directorySyncStatusContract.response.parse(
        await harness.sendMessage(directorySyncStatusContract.name, {}, "test"),
      );

      expect(response).toBeDefined();
      expect(response.syncPath).toBe(syncPath);
      expect(response.isInitialized).toBe(true);
      expect(response.watchEnabled).toBe(false);
      expect(response.totalFiles).toBeGreaterThanOrEqual(0);
      expect(response.byEntityType).toBeDefined();
      // No git configured in this harness — status degrades, not errors.
      expect(response.git).toBeNull();
      expect(response.lastSync).toBeNull();
      expect(response.managementUrl).toBe("/studio/workspaces/sync");
    });
  });

  describe("startup recovery", () => {
    it("reconciles a replacement before running mutating initialization", async () => {
      const root = mkdtempSync(join(tmpdir(), "test-broker-recovery-order-"));
      const checkout = join(root, "checkout");
      const runtimeDir = join(root, "runtime");
      const socketPath = gitBrokerSocketPath(runtimeDir);
      const gitUrl = `file://${join(root, "missing-remote.git")}`;
      const pluginConfig = {
        syncPath: checkout,
        autoSync: false,
        initialSync: false,
        git: {
          gitUrl,
          branch: "main",
          authorName: "Test",
          authorEmail: "test@example.com",
          bootstrapFromSeed: false,
        },
      };
      const hostOptions = {
        socketPath,
        cwd: root,
        dataDir: checkout,
        pluginConfig,
        logger: createSilentLogger(),
      };

      let owner = await startGitBrokerHost(hostOptions);
      const seed = await BrokerConnection.connect(socketPath);
      await seed.registerCheckout({
        checkoutPath: checkout,
        branch: "main",
        remoteFingerprint: getGitRemoteFingerprint(gitUrl),
      });
      await seed.execute(checkout, { name: "initialize" });
      seed.close();
      await owner.stop();

      // This owner inherits a fully settled record. It is still closed because
      // the previous role may have lost the answer before advancing its queue
      // checkpoint. Plugin registration must replay through reads, open
      // admission, and only then perform mutating initialization.
      owner = await startGitBrokerHost(hostOptions);
      const localHarness = createPluginHarness<DirectorySyncPlugin>({
        dataDir: checkout,
        gitBrokerSocket: socketPath,
        gitBrokerCheckout: checkout,
      });
      const localPlugin = createDirectorySyncPlugin(pluginConfig);

      await localHarness.installPlugin(localPlugin);
      const statusConnection = await BrokerConnection.connect(socketPath);
      const status = await statusConnection.status();
      expect(status.admitsMutations).toBe(true);
      expect(status.recoveryPending).toBe(false);

      statusConnection.close();
      await localPlugin.shutdown();
      await localHarness.reset();
      await owner.stop();
      rmSync(root, { recursive: true, force: true });
    }, 60_000);

    it("records an interrupted unlinked pull instead of silently clearing it", async () => {
      const path = mkdtempSync(join(tmpdir(), "test-interrupted-pull-"));
      const localHarness = createPluginHarness<DirectorySyncPlugin>({
        dataDir: path,
      });
      const runtimeState = localHarness.getMockShell().getRuntimeState();
      const statusStore = runtimeState.scoped<unknown>({
        namespace: "directory-sync.operation-status",
        schema: z.unknown(),
      });
      await statusStore.set("current", {
        activeRun: {
          id: "interrupted-run",
          source: "periodic",
          state: "pulling",
          startedAt: "2025-01-01T00:00:00.000Z",
          lastProgressAt: "2025-01-01T00:00:01.000Z",
          imported: 0,
          skipped: 0,
          failed: 0,
          quarantined: 0,
          exported: 0,
        },
        recentRuns: [],
        issues: [],
      });

      const localPlugin = createDirectorySyncPlugin({
        syncPath: path,
        autoSync: false,
        initialSync: false,
      });
      await localHarness.installPlugin(localPlugin);

      const stored = z
        .looseObject({
          activeRun: z.unknown().optional(),
          recentRuns: z.array(
            z.looseObject({
              id: z.string(),
              outcome: z.string(),
              summary: z.string(),
            }),
          ),
          issues: z.array(
            z.looseObject({ kind: z.string(), message: z.string() }),
          ),
        })
        .parse(await statusStore.get("current"));
      expect(stored.activeRun).toBeUndefined();
      expect(stored.recentRuns[0]).toMatchObject({
        id: "interrupted-run",
        outcome: "failed",
        summary:
          "Interrupted Git handoff recovery requires a configured repository",
      });
      expect(stored.issues[0]).toMatchObject({
        kind: "git",
        message:
          "Interrupted Git handoff recovery requires a configured repository",
      });

      await localHarness.reset();
      rmSync(path, { recursive: true, force: true });
    });
  });

  describe("a repository taken out of the configuration", () => {
    it("leaves no failed pull behind", async () => {
      const path = mkdtempSync(join(tmpdir(), "test-former-repository-"));
      const localHarness = createPluginHarness({ dataDir: path });
      const runtimeState = localHarness.getMockShell().getRuntimeState();
      const statusStore = runtimeState.scoped<unknown>({
        namespace: "directory-sync.operation-status",
        schema: z.unknown(),
      });
      await statusStore.set("current", {
        recentRuns: [],
        issues: [
          {
            id: "git:Could not resolve host",
            kind: "git",
            message: "Could not resolve host",
            occurredAt: "2026-07-16T12:00:00.000Z",
          },
        ],
        failures: {
          git: {
            since: "2026-07-16T10:00:00.000Z",
            latest: "2026-07-16T12:00:00.000Z",
          },
        },
      });

      await localHarness.installPlugin(
        createDirectorySyncPlugin({
          syncPath: path,
          autoSync: false,
          initialSync: false,
        }),
      );

      expect(await statusStore.get("current")).toMatchObject({
        issues: [],
        failures: {},
      });
      expect(
        await localHarness
          .getMockShell()
          .getOperationalHealthRegistry()
          .getChecks(),
      ).toContainEqual({
        name: "directory-sync:git-progress",
        status: "healthy",
        message: "No stale directory Git pull",
      });

      await localHarness.reset();
      rmSync(path, { recursive: true, force: true });
    });
  });

  describe("git config without repo or gitUrl", () => {
    // Defaults supplied because the resolved DirectorySyncConfig type has them
    // as required (they're zod .default() fields, so resolution always fills them).
    const gitDefaults = {
      branch: "main",
      authorName: "Test",
      authorEmail: "test@example.com",
      bootstrapFromSeed: true,
    };

    it("should not enable git when git block has no repo and no gitUrl", async () => {
      const path = mkdtempSync(join(tmpdir(), "test-no-git-"));
      const localHarness = createPluginHarness<DirectorySyncPlugin>({
        dataDir: path,
      });
      const localPlugin = createDirectorySyncPlugin({
        syncPath: path,
        autoSync: false,
        initialSync: false,
        git: { ...gitDefaults },
      });

      // Should not throw — git is silently disabled when no repo/gitUrl provided
      await localHarness.installPlugin(localPlugin);
      expect(localPlugin.hasGitSync()).toBe(false);

      await localHarness.reset();
      if (existsSync(path)) {
        rmSync(path, { recursive: true, force: true });
      }
    });

    it("should not enable git when git block has only authToken (no repo/gitUrl)", async () => {
      const path = mkdtempSync(join(tmpdir(), "test-no-git-token-"));
      const localHarness = createPluginHarness<DirectorySyncPlugin>({
        dataDir: path,
      });
      const localPlugin = createDirectorySyncPlugin({
        syncPath: path,
        autoSync: false,
        initialSync: false,
        git: { ...gitDefaults, authToken: "some-token" },
      });

      await localHarness.installPlugin(localPlugin);
      expect(localPlugin.hasGitSync()).toBe(false);

      await localHarness.reset();
      if (existsSync(path)) {
        rmSync(path, { recursive: true, force: true });
      }
    });
  });
});

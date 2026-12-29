import { createTestEntityAdapter } from "@brains/entity-service/test";
import { createMockShell } from "../../src/test/mock-shell";
import { describe, expect, test, beforeEach, mock } from "bun:test";
import type { Plugin, PluginCapabilities } from "@brains/plugins";
import { PluginStatus } from "../../src/manager/types";
import { baseEntitySchema } from "@brains/entity-service";
import type { IShell } from "@brains/plugins";
import { PluginManager } from "../../src/manager/pluginManager";
import { createSilentLogger } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import { defineAnalyticsReport } from "../../src";
import { deferred } from "@brains/utils/deferred";

describe("Plugin shutdown lifecycle", () => {
  let pluginManager: PluginManager;
  let mockShell: ReturnType<typeof createMockShell>;

  beforeEach(() => {
    const logger = createSilentLogger();
    mockShell = createMockShell({ logger });
    pluginManager = PluginManager.createFresh(
      logger,
      mockShell.getDaemonRegistry(),
    );
    pluginManager.setShell(mockShell);
  });

  test("rejects follow-up registration from a ready hook", async () => {
    let readyContext: IShell | undefined;
    const plugin: Plugin = {
      id: "late-follow-up",
      version: "1.0.0",
      type: "service",
      description: "Test",
      packageName: "@test/late-follow-up",
      register: async (shell): Promise<PluginCapabilities> => {
        readyContext = shell;
        return { tools: [], resources: [] };
      },
      ready: async (): Promise<void> => {
        if (!readyContext) throw new Error("Missing ready context");
        readyContext.getInboxFollowUpRegistry().registerKind("late-follow-up", {
          kind: "late-follow-up",
          label: "Late follow-up",
          priority: 1,
          mode: "universal",
          permissionLevel: "admin",
          applies: () => true,
          resolve: () => ({ href: "/late" }),
        });
      },
    };
    pluginManager.registerPlugin(plugin);
    await pluginManager.initializePlugins();
    mockShell.getInboxFollowUpRegistry().finalize();

    await expect(pluginManager.readyPlugins()).rejects.toThrow(
      "Inbox follow-up registration is closed",
    );
  });

  test("disablePlugin should call plugin.shutdown() when defined", async () => {
    const shutdownMock = mock(() => Promise.resolve());

    const plugin: Plugin = {
      id: "test-plugin",
      version: "1.0.0",
      type: "service",
      description: "Test",
      packageName: "@test/plugin",
      register: async (): Promise<PluginCapabilities> => ({
        tools: [],
        resources: [],
      }),
      shutdown: shutdownMock,
    };

    pluginManager.registerPlugin(plugin);
    await pluginManager.initializePlugins();

    await pluginManager.disablePlugin("test-plugin");

    expect(shutdownMock).toHaveBeenCalledTimes(1);
  });

  test("concurrent disable callers join one teardown", async () => {
    const shutdownStarted = deferred();
    const releaseShutdown = deferred();
    const plugin: Plugin = {
      id: "concurrent-shutdown",
      version: "1.0.0",
      type: "service",
      description: "Test",
      packageName: "@test/concurrent-shutdown",
      register: async (): Promise<PluginCapabilities> => ({
        tools: [],
        resources: [],
      }),
      shutdown: async (): Promise<void> => {
        shutdownStarted.resolve();
        await releaseShutdown.promise;
      },
    };
    pluginManager.registerPlugin(plugin);
    await pluginManager.initializePlugins();

    const firstDisable = pluginManager.disablePlugin("concurrent-shutdown");
    await shutdownStarted.promise;
    let secondSettled = false;
    const secondDisable = pluginManager
      .disablePlugin("concurrent-shutdown")
      .then(() => {
        secondSettled = true;
      });
    await Promise.resolve();

    expect(secondSettled).toBe(false);
    releaseShutdown.resolve();
    await Promise.all([firstDisable, secondDisable]);
    expect(secondSettled).toBe(true);
  });

  test("drains scoped resource release before plugin shutdown", async () => {
    const releaseStarted = deferred();
    const releaseResources = deferred();
    let shutdownCalled = false;
    mockShell.unregisterPluginCapabilities = async (): Promise<void> => {
      releaseStarted.resolve();
      await releaseResources.promise;
    };
    const plugin: Plugin = {
      id: "ordered-shutdown",
      version: "1.0.0",
      type: "service",
      description: "Test",
      packageName: "@test/ordered-shutdown",
      register: async (): Promise<PluginCapabilities> => ({
        tools: [],
        resources: [],
      }),
      shutdown: async (): Promise<void> => {
        shutdownCalled = true;
      },
    };
    pluginManager.registerPlugin(plugin);
    await pluginManager.initializePlugins();

    const disabling = pluginManager.disablePlugin("ordered-shutdown");
    await releaseStarted.promise;
    expect(shutdownCalled).toBe(false);

    releaseResources.resolve();
    await disabling;
    expect(shutdownCalled).toBe(true);
  });

  test("disablePlugin should work when plugin has no shutdown method", async () => {
    const plugin: Plugin = {
      id: "no-shutdown-plugin",
      version: "1.0.0",
      type: "service",
      description: "Test",
      packageName: "@test/no-shutdown",
      register: async (): Promise<PluginCapabilities> => ({
        tools: [],
        resources: [],
      }),
    };

    pluginManager.registerPlugin(plugin);
    await pluginManager.initializePlugins();

    await pluginManager.disablePlugin("no-shutdown-plugin");

    expect(pluginManager.getPluginStatus("no-shutdown-plugin")).toBe(
      PluginStatus.DISABLED,
    );
  });

  test("disablePlugin should continue if plugin.shutdown() throws", async () => {
    const plugin: Plugin = {
      id: "failing-shutdown-plugin",
      version: "1.0.0",
      type: "service",
      description: "Test",
      packageName: "@test/failing-shutdown",
      register: async (): Promise<PluginCapabilities> => ({
        tools: [],
        resources: [],
      }),
      shutdown: async () => {
        throw new Error("shutdown failed");
      },
    };

    pluginManager.registerPlugin(plugin);
    await pluginManager.initializePlugins();

    // "continue" is the claim: a throwing shutdown is logged rather than
    // propagated, and the plugin still ends up disabled. Neither half was
    // asserted, so the test passed even if disablePlugin did nothing.
    await pluginManager.disablePlugin("failing-shutdown-plugin");

    expect(pluginManager.getPluginStatus("failing-shutdown-plugin")).toBe(
      PluginStatus.DISABLED,
    );
  });

  test("disablePlugin should close message subscriptions and unregister handlers", async () => {
    let messageCalls = 0;
    const unregisterHandlers = mock(() => {});
    const unregisterCapabilities = mock(() => {});
    mockShell.unregisterPluginCapabilities = unregisterCapabilities;
    const jobQueueService = mockShell.getJobQueueService();
    jobQueueService.unregisterPluginHandlers = unregisterHandlers;
    mockShell.getJobQueueService = (): typeof jobQueueService =>
      jobQueueService;

    const plugin: Plugin = {
      id: "scoped-plugin",
      version: "1.0.0",
      type: "service",
      description: "Test",
      packageName: "@test/scoped",
      register: async (shell): Promise<PluginCapabilities> => {
        shell.getMessageBus().subscribe("scoped:event", async () => {
          messageCalls++;
          return { success: true };
        });
        shell
          .getEntityRegistry()
          .registerEntityType(
            "scoped-entity",
            baseEntitySchema,
            createTestEntityAdapter("scoped-entity"),
          );
        shell.registerDaemon(
          "scoped-plugin:daemon",
          { start: async () => {}, stop: async () => {} },
          "scoped-plugin",
        );
        shell.getInboxRegistry().registerSource("scoped-plugin", {
          sourceId: "scoped-source",
          displayName: "Scoped source",
          list: async () => [],
          act: async () => undefined,
        });
        shell.getInboxFollowUpRegistry().registerKind("scoped-plugin", {
          kind: "scoped-follow-up",
          label: "Scoped follow-up",
          priority: 1,
          mode: "universal",
          permissionLevel: "admin",
          applies: () => true,
          resolve: () => ({ href: "/scoped" }),
        });
        shell
          .getOperationalHealthRegistry()
          .register("scoped-plugin", "test", () => ({ status: "healthy" }));
        return { tools: [], resources: [] };
      },
    };

    pluginManager.registerPlugin(plugin);
    await pluginManager.initializePlugins();
    mockShell.getInboxRegistry().finalize();
    mockShell.getInboxFollowUpRegistry().finalize();
    await mockShell.getMessageBus().send({
      type: "scoped:event",
      payload: {},
      sender: "test",
    });
    expect(messageCalls).toBe(1);
    expect(mockShell.getDaemonRegistry().has("scoped-plugin:daemon")).toBe(
      true,
    );
    expect(mockShell.getInboxRegistry().listSources()).toHaveLength(1);
    expect(mockShell.getInboxFollowUpRegistry().listKinds()).toHaveLength(1);
    expect(
      await mockShell.getOperationalHealthRegistry().getChecks(),
    ).toHaveLength(1);

    const registry = mockShell.getEntityRegistry();
    expect(registry.hasEntityType("scoped-entity")).toBe(true);
    await pluginManager.disablePlugin("scoped-plugin");
    expect(registry.hasEntityType("scoped-entity")).toBe(false);
    await mockShell.getMessageBus().send({
      type: "scoped:event",
      payload: {},
      sender: "test",
    });

    expect(messageCalls).toBe(1);
    expect(unregisterHandlers).toHaveBeenCalledWith("scoped-plugin");
    expect(unregisterCapabilities).toHaveBeenCalledWith("scoped-plugin");
    expect(mockShell.getDaemonRegistry().has("scoped-plugin:daemon")).toBe(
      false,
    );
    expect(mockShell.getInboxRegistry().listSources()).toEqual([]);
    expect(mockShell.getInboxFollowUpRegistry().listKinds()).toEqual([]);
    expect(await mockShell.getOperationalHealthRegistry().getChecks()).toEqual(
      [],
    );
  });

  test("scoped MessageBus.unsubscribe removes wrapped subscriptions", async () => {
    let messageCalls = 0;
    let unsubscribeViaBus: (() => void) | undefined;
    const handler = async (): Promise<{ success: true }> => {
      messageCalls++;
      return { success: true };
    };
    const plugin: Plugin = {
      id: "message-unsubscribe-plugin",
      version: "1.0.0",
      type: "service",
      description: "Test",
      packageName: "@test/message-unsubscribe",
      register: async (shell): Promise<PluginCapabilities> => {
        const bus = shell.getMessageBus();
        bus.subscribe("message-unsubscribe:event", handler);
        unsubscribeViaBus = (): void =>
          bus.unsubscribe("message-unsubscribe:event", handler);
        return { tools: [], resources: [] };
      },
    };

    pluginManager.registerPlugin(plugin);
    await pluginManager.initializePlugins();
    await mockShell.getMessageBus().send({
      type: "message-unsubscribe:event",
      payload: {},
      sender: "test",
    });
    unsubscribeViaBus?.();
    await mockShell.getMessageBus().send({
      type: "message-unsubscribe:event",
      payload: {},
      sender: "test",
    });

    expect(messageCalls).toBe(1);
    await pluginManager.disablePlugin("message-unsubscribe-plugin");
  });

  test("stops message admission and drains an admitted handler before plugin shutdown", async () => {
    const handlerStarted = deferred();
    const releaseHandler = deferred();
    let messageCalls = 0;
    let lateMessageCalls = 0;
    let handlerFinished = false;
    let shutdownCalled = false;
    let shutdownSawFinishedHandler = false;

    const plugin: Plugin = {
      id: "message-drain-plugin",
      version: "1.0.0",
      type: "service",
      description: "Test",
      packageName: "@test/message-drain",
      register: async (shell): Promise<PluginCapabilities> => {
        shell.getMessageBus().subscribe("message-drain:late", async () => {
          lateMessageCalls++;
          return { success: true };
        });
        shell.getMessageBus().subscribe("message-drain:event", async () => {
          messageCalls++;
          handlerStarted.resolve();
          await releaseHandler.promise;
          handlerFinished = true;
          return { success: true };
        });
        return { tools: [], resources: [] };
      },
      shutdown: async (): Promise<void> => {
        shutdownCalled = true;
        shutdownSawFinishedHandler = handlerFinished;
      },
    };

    pluginManager.registerPlugin(plugin);
    await pluginManager.initializePlugins();

    const sending = mockShell.getMessageBus().send({
      type: "message-drain:event",
      payload: {},
      sender: "test",
    });
    await handlerStarted.promise;

    const disabling = pluginManager.disablePlugin("message-drain-plugin");
    for (let attempt = 0; attempt < 20; attempt++) {
      await Promise.resolve();
    }
    const shutdownBeforeHandlerSettled = shutdownCalled;

    await mockShell.getMessageBus().send({
      type: "message-drain:event",
      payload: {},
      sender: "test",
    });
    await mockShell.getMessageBus().send({
      type: "message-drain:late",
      payload: {},
      sender: "test",
    });
    releaseHandler.resolve();
    await Promise.all([sending, disabling]);

    expect(shutdownBeforeHandlerSettled).toBe(false);
    expect(shutdownSawFinishedHandler).toBe(true);
    expect(messageCalls).toBe(1);
    expect(lateMessageCalls).toBe(0);
  });

  test("a final export can still read a type whose plugin stopped first", async () => {
    const registry = mockShell.getEntityRegistry();
    const adapter = createTestEntityAdapter("guide");
    const order: string[] = [];
    pluginManager.registerPlugin({
      id: "exporter",
      version: "1.0.0",
      type: "service",
      description: "Flushes pending writes",
      packageName: "@test/exporter",
      register: async () => ({ tools: [], resources: [] }),
      shutdown: async () => {
        if (registry.getAdapter("guide") === adapter) order.push("export");
      },
    });
    pluginManager.registerPlugin({
      id: "guides",
      version: "1.0.0",
      type: "service",
      description: "Registers a guide type",
      packageName: "@test/guides",
      dependencies: ["exporter"],
      register: async (shell) => {
        shell
          .getEntityRegistry()
          .registerEntityType("guide", baseEntitySchema, adapter);
        return { tools: [], resources: [] };
      },
      shutdown: async () => {
        order.push("guides");
      },
    });
    await pluginManager.initializePlugins();
    await pluginManager.shutdownPlugins();
    expect(order).toEqual(["guides", "export"]);
    expect(registry.hasEntityType("guide")).toBe(false);
  });

  test("failed registration should roll back scoped resources", async () => {
    const registrationError = new Error("registration failed");
    const shutdownMock = mock(async () => {});
    let messageCalls = 0;
    const plugin: Plugin = {
      id: "failing-registration",
      version: "1.0.0",
      type: "service",
      description: "Test",
      packageName: "@test/failing-registration",
      register: async (shell): Promise<PluginCapabilities> => {
        shell.getMessageBus().subscribe("failed:event", async () => {
          messageCalls++;
          return { success: true };
        });
        shell
          .getEntityRegistry()
          .registerEntityType(
            "failed-entity",
            baseEntitySchema,
            createTestEntityAdapter("failed-entity"),
          );
        shell.getDataSourceRegistry().register({
          id: "failed-source",
          name: "Failed source",
        });
        shell.getAttachmentRegistry().register("failed-entity", "preview", {
          resolve: () => undefined,
        });
        shell.getAnalyticsRegistry().register(
          defineAnalyticsReport({
            type: "failed-report",
            description: "Never kept.",
            params: z.object({}),
            handler: async () => ({}),
          }),
        );
        shell.getInboxFollowUpRegistry().registerKind("failing-registration", {
          kind: "failed-follow-up",
          label: "Failed follow-up",
          priority: 1,
          mode: "universal",
          permissionLevel: "admin",
          applies: () => true,
          resolve: () => ({ href: "/failed" }),
        });
        throw registrationError;
      },
      shutdown: shutdownMock,
    };

    pluginManager.registerPlugin(plugin);
    await pluginManager.initializePlugins();
    await mockShell.getMessageBus().send({
      type: "failed:event",
      payload: {},
      sender: "test",
    });

    expect(messageCalls).toBe(0);
    expect(mockShell.getEntityRegistry().hasEntityType("failed-entity")).toBe(
      false,
    );
    expect(mockShell.getDataSourceRegistry().has("shell:failed-source")).toBe(
      false,
    );
    expect(
      mockShell.getAttachmentRegistry().hasProvider("failed-entity", "preview"),
    ).toBe(false);
    expect(
      mockShell
        .getAnalyticsRegistry()
        .getDefinitions()
        .map((definition) => definition.type),
    ).not.toContain("failed-report");
    mockShell.getInboxFollowUpRegistry().finalize();
    expect(mockShell.getInboxFollowUpRegistry().listKinds()).toEqual([]);
    expect(shutdownMock).toHaveBeenCalledTimes(1);
    expect(pluginManager.getPluginStatus("failing-registration")).toBe(
      PluginStatus.ERROR,
    );
    expect(pluginManager.getFailedPlugins()[0]?.error).toBe(registrationError);
  });
});

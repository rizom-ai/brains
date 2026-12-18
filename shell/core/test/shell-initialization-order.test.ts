import { describe, it, expect, beforeEach, afterEach, spyOn } from "bun:test";
import { createTestShellConfig } from "./helpers/test-config";
import { Shell, type ShellDependencies } from "../src/shell";
import {
  createMockLogger,
  createSilentLogger,
  waitUntil,
} from "@brains/test-utils";
import { createTestDirectory } from "@brains/test-utils";
import { deferred } from "@brains/utils/deferred";
import type { Daemon, Plugin } from "@brains/plugins";
import { SYSTEM_CHANNELS } from "@brains/plugins";
import { internalFullScope } from "@brains/entity-service";
import { migrateEntities } from "@brains/entity-service/migrate";
import { migrateJobQueue } from "@brains/job-queue/migrate";
import { migrateRuntimeState } from "@brains/runtime-state/migrate";

const mockEmbeddingService = {
  identity: { model: "test:mock", dimensions: 1536, promptRevision: 0 },
  embedQuery: async (): Promise<{
    embedding: Float32Array;
    usage: { tokens: number };
  }> => ({
    embedding: new Float32Array(1536).fill(0.1),
    usage: { tokens: 10 },
  }),
  embedDocuments: async (
    texts: { content: string }[],
  ): Promise<{
    embeddings: Float32Array[];
    usage: { tokens: number };
  }> => ({
    embeddings: texts.map(() => new Float32Array(1536).fill(0.1)),
    usage: { tokens: texts.length * 10 },
  }),
};

const deps: ShellDependencies = {
  logger: createSilentLogger(),
  embeddingService: mockEmbeddingService,
};

describe("Shell initialization order", () => {
  let testDir: { dir: string; cleanup: () => Promise<void> };
  let shell: Shell;
  const initOrder: string[] = [];

  beforeEach(async (): Promise<void> => {
    testDir = await createTestDirectory();
    await migrateEntities({
      url: `file:${testDir.dir}/test.db`,
    });
    await migrateJobQueue({ url: `file:${testDir.dir}/test-jobs.db` });
    await migrateRuntimeState({
      url: `file:${testDir.dir}/test-runtime-state.db`,
    });
    initOrder.length = 0;
  });

  afterEach(async (): Promise<void> => {
    await shell.shutdown();
    await testDir.cleanup();
  });

  it("should start the HTTP host before plugins-registered initial sync handlers complete", async () => {
    const order: string[] = [];
    const finishInitialSync = deferred();
    const listener = Bun.listen({
      hostname: "127.0.0.1",
      port: 0,
      socket: { data() {} },
    });
    const port = listener.port;
    listener.stop(true);

    const directorySyncLikePlugin: Plugin = {
      id: "directory-sync-like-plugin",
      version: "1.0.0",
      type: "service",
      description: "Simulates slow initial sync",
      packageName: "@test/directory-sync-like-plugin",
      register: async (shellInstance) => {
        shellInstance
          .getMessageBus()
          .subscribe(SYSTEM_CHANNELS.pluginsRegistered, async () => {
            order.push("initial-sync-started");
            await finishInitialSync.promise;
            order.push("initial-sync-completed");
            return { success: true };
          });
        return { tools: [], resources: [] };
      },
    };

    const config = createTestShellConfig(testDir.dir, {
      http: {
        enabled: true,
        port,
        productionDistDir: `${testDir.dir}/dist/site-production`,
        previewDistDir: `${testDir.dir}/dist/site-preview`,
        sharedImagesDir: `${testDir.dir}/dist/images`,
      },
    });
    config.plugins = [directorySyncLikePlugin];
    shell = Shell.createFresh(config, deps);
    // Held open rather than made slow with a 50ms sleep. The claim in the name
    // is that the host is up *before the sync handler completes*, and
    // holding the handler is what lets that be asserted while it is still
    // running — the sleep only allowed a comparison of the two start indices,
    // which is a weaker statement than the test's own title.
    const initializing = shell.initialize();
    await waitUntil(
      () => order.includes("initial-sync-started"),
      "the initial sync handler to start",
    );

    const live = await fetch(`http://127.0.0.1:${port}/health/live`);
    expect(live.status).toBe(200);
    expect(order).not.toContain("initial-sync-completed");

    finishInitialSync.resolve();
    await initializing;

    expect(order).toContain("initial-sync-completed");
  });

  it("should complete plugins-registered handlers before job processing can start", async () => {
    let pluginsRegisteredHandlerCompleted = false;
    const finishReadyHandler = deferred();

    const testPlugin: Plugin = {
      id: "test-plugin",
      version: "1.0.0",
      type: "service",
      description: "Test plugin",
      packageName: "@test/plugin",
      register: async (shellInstance) => {
        shellInstance
          .getMessageBus()
          .subscribe(SYSTEM_CHANNELS.pluginsRegistered, async () => {
            initOrder.push("ready-handler-started");
            await finishReadyHandler.promise;
            pluginsRegisteredHandlerCompleted = true;
            initOrder.push("ready-handler-completed");
            return { success: true };
          });
        return { tools: [], resources: [] };
      },
    };

    const config = createTestShellConfig(testDir.dir);
    config.plugins = [testPlugin];
    shell = Shell.createFresh(config, deps);
    const initializing = shell.initialize();

    // The handler is held rather than slow, so "initialize did not return
    // early" is checked against the handler still running rather than against
    // a 50ms head start.
    await waitUntil(
      () => initOrder.includes("ready-handler-started"),
      "the plugins-registered handler to start",
    );
    expect(pluginsRegisteredHandlerCompleted).toBe(false);

    finishReadyHandler.resolve();
    await initializing;

    expect(pluginsRegisteredHandlerCompleted).toBe(true);
    expect(initOrder).toContain("ready-handler-started");
    expect(initOrder).toContain("ready-handler-completed");
  });

  it("should allow plugins to register entity adapters before jobs are processed", async () => {
    let adapterRegistered = false;

    const entityPlugin: Plugin = {
      id: "entity-plugin",
      version: "1.0.0",
      type: "service",
      description: "Entity plugin",
      packageName: "@test/entity-plugin",
      register: async () => {
        adapterRegistered = true;
        initOrder.push("entity-adapter-registered-in-onRegister");
        return { tools: [], resources: [] };
      },
    };

    const config = createTestShellConfig(testDir.dir);
    config.plugins = [entityPlugin];
    shell = Shell.createFresh(config, deps);
    await shell.initialize();

    expect(adapterRegistered).toBe(true);
    expect(initOrder).toContain("entity-adapter-registered-in-onRegister");
  });

  it("should call ready hooks after plugins-registered signal and before daemon startup", async () => {
    const daemon: Daemon = {
      start: async () => {
        initOrder.push("daemon-started");
      },
      stop: async () => {
        initOrder.push("daemon-stopped");
      },
    };

    const lifecyclePlugin: Plugin = {
      id: "lifecycle-plugin",
      version: "1.0.0",
      type: "interface",
      description: "Checks lifecycle ordering",
      packageName: "@test/lifecycle",
      register: async (shellInstance) => {
        initOrder.push("register");
        shellInstance
          .getMessageBus()
          .subscribe(SYSTEM_CHANNELS.pluginsRegistered, async () => {
            initOrder.push("plugins-ready");
            return { success: true };
          });
        shellInstance.registerDaemon(
          "lifecycle-daemon",
          daemon,
          "lifecycle-plugin",
        );
        return { tools: [], resources: [] };
      },
      ready: async () => {
        initOrder.push("ready");
      },
    };

    const config = createTestShellConfig(testDir.dir);
    config.plugins = [lifecyclePlugin];
    shell = Shell.createFresh(config, deps);
    await shell.initialize();

    expect(initOrder.indexOf("register")).toBeLessThan(
      initOrder.indexOf("plugins-ready"),
    );
    expect(initOrder.indexOf("plugins-ready")).toBeLessThan(
      initOrder.indexOf("ready"),
    );
    expect(initOrder.indexOf("ready")).toBeLessThan(
      initOrder.indexOf("daemon-started"),
    );
  });

  it("should complete initial-sync-completed handlers before ready hooks", async () => {
    const finishSyncHandler = deferred();
    const lifecyclePlugin: Plugin = {
      id: "sync-barrier-plugin",
      version: "1.0.0",
      type: "service",
      description: "Checks initial sync barrier ordering",
      packageName: "@test/sync-barrier",
      register: async (shellInstance) => {
        shellInstance
          .getMessageBus()
          .subscribe(SYSTEM_CHANNELS.initialSyncCompleted, async () => {
            initOrder.push("sync-completed-handler-started");
            await finishSyncHandler.promise;
            initOrder.push("sync-completed-handler-completed");
            return { success: true };
          });
        shellInstance
          .getMessageBus()
          .subscribe(SYSTEM_CHANNELS.pluginsRegistered, async () => {
            initOrder.push("plugins-ready");
            await shellInstance.getMessageBus().send({
              type: SYSTEM_CHANNELS.initialSyncCompleted,
              payload: { success: true },
              sender: "test",
              broadcast: true,
            });
            return { success: true };
          });
        return { tools: [], resources: [] };
      },
      ready: async () => {
        initOrder.push("ready");
      },
    };

    const config = createTestShellConfig(testDir.dir);
    config.plugins = [lifecyclePlugin];
    shell = Shell.createFresh(config, deps);
    const initializing = shell.initialize();

    // The barrier is the point: while this handler is held, `ready` must not
    // have run. A 20ms sleep left that to timing; holding it states it.
    await waitUntil(
      () => initOrder.includes("sync-completed-handler-started"),
      "the initial-sync-completed handler to start",
    );
    expect(initOrder).not.toContain("ready");

    finishSyncHandler.resolve();
    await initializing;

    expect(initOrder.indexOf("plugins-ready")).toBeLessThan(
      initOrder.indexOf("sync-completed-handler-started"),
    );
    expect(initOrder.indexOf("sync-completed-handler-completed")).toBeLessThan(
      initOrder.indexOf("ready"),
    );
  });

  describe("startup content", () => {
    /** Imports startup content the way directory-sync does: declared, started on plugins-registered. */
    function initialSyncPlugin(
      onRegistered: (
        bus: ReturnType<Shell["getMessageBus"]>,
      ) => void = () => {},
    ): Plugin {
      const plugin: Plugin = {
        id: "initial-sync-plugin",
        version: "1.0.0",
        type: "service",
        description: "Reports a pending initial sync",
        packageName: "@test/initial-sync",
        importsStartupContent: () => true,
        register: async (shellInstance) => {
          const bus = shellInstance.getMessageBus();
          bus.subscribe(SYSTEM_CHANNELS.pluginsRegistered, async () => {
            onRegistered(bus);
            return { success: true };
          });
          return { tools: [], resources: [] };
        },
      };
      return plugin;
    }

    function completeInitialSync(success: boolean): Promise<unknown> {
      return shell.getMessageBus().send({
        type: SYSTEM_CHANNELS.initialSyncCompleted,
        payload: success ? { success } : { success, error: "import failed" },
        sender: "test",
        broadcast: true,
      });
    }

    async function hasDefaultCharacter(): Promise<boolean> {
      const entity = await shell.getEntityService().getEntity({
        entityType: "brain-character",
        id: "brain-character",
        visibilityScope: internalFullScope("test reads the default character"),
      });
      return entity !== null;
    }

    function recordSettled(): { settled: boolean; withDefaults: boolean } {
      const record = { settled: false, withDefaults: false };
      shell
        .getMessageBus()
        .subscribe(SYSTEM_CHANNELS.startupContentSettled, async () => {
          record.withDefaults = await hasDefaultCharacter();
          record.settled = true;
          return { success: true };
        });
      return record;
    }

    it("reports ready while a pending initial sync imports and creates defaults after it", async () => {
      const config = createTestShellConfig(testDir.dir);
      config.plugins = [initialSyncPlugin()];
      shell = Shell.createFresh(config, deps);
      const record = recordSettled();

      await shell.initialize();

      expect(shell.isInitialized()).toBe(true);
      expect(await hasDefaultCharacter()).toBe(false);
      expect(record.settled).toBe(false);

      await completeInitialSync(true);
      await waitUntil(() => record.settled, "startup content to settle");

      expect(record.withDefaults).toBe(true);
    });

    it.each([true, false])(
      "only prepares local Chat after a successful import (success: %s)",
      async (success) => {
        const config = createTestShellConfig(testDir.dir, {
          plugins: [initialSyncPlugin()],
          ai: {
            model: "local:qwen3:8b",
            modelRuntimeUrl: "http://127.0.0.1:1",
            prepareAnchorChat: true,
          },
        });
        shell = Shell.createFresh(config, deps);
        // No search tool: stop before any request to a runtime.
        const tools = spyOn(
          shell.getMCPService(),
          "listAgentToolsForPermissionLevel",
        ).mockReturnValue([]);
        await shell.initialize();
        expect(tools).not.toHaveBeenCalled();
        await completeInitialSync(success);
        await waitUntil(
          () => shell.getEntityService().isIndexReady(),
          "the index monitor to run",
        );
        if (success)
          await waitUntil(
            () => tools.mock.calls.length > 0,
            "Chat preparation",
          );
        expect(tools).toHaveBeenCalledTimes(success ? 1 : 0);
      },
    );

    it("stops listening without waiting for an import that never completes", async () => {
      const config = createTestShellConfig(testDir.dir);
      config.plugins = [initialSyncPlugin()];
      shell = Shell.createFresh(config, deps);
      const rewrite = spyOn(shell.getEntityService(), "rewriteStoredForms");
      await shell.initialize();
      await shell.shutdown();
      await completeInitialSync(true);
      expect(rewrite).not.toHaveBeenCalled();
    });

    it("drains settlement before releasing plugins without starting the index monitor", async () => {
      const config = createTestShellConfig(testDir.dir);
      const importer = initialSyncPlugin();
      const order: string[] = [];
      importer.shutdown = async (): Promise<void> => {
        order.push("plugin closed");
      };
      config.plugins = [importer];
      shell = Shell.createFresh(config, deps);
      const entered = deferred();
      const release = deferred();
      const stopping = deferred();
      const entities = shell.getEntityService();
      const rewrite = entities.rewriteStoredForms.bind(entities);
      spyOn(entities, "rewriteStoredForms").mockImplementation(async () => {
        entered.resolve();
        await release.promise;
        return rewrite();
      });
      const monitor = spyOn(entities, "awaitIndexReady");
      shell.getMessageBus().subscribe(SYSTEM_CHANNELS.shuttingDown, () => {
        stopping.resolve();
        return { success: true };
      });
      shell
        .getMessageBus()
        .subscribe(SYSTEM_CHANNELS.startupContentSettled, () => {
          order.push("settled");
          return { success: true };
        });
      await shell.initialize();
      await completeInitialSync(true);
      await entered.promise;
      const shutdown = shell.shutdown();
      await stopping.promise;
      release.resolve();
      await shutdown;
      expect(order).toEqual(["settled", "plugin closed"]);
      expect(monitor).not.toHaveBeenCalled();
    });

    it("keeps the knowledge base gated until a pending initial sync completes", async () => {
      const config = createTestShellConfig(testDir.dir);
      config.plugins = [initialSyncPlugin()];
      shell = Shell.createFresh(config, deps);
      const record = recordSettled();
      // An empty index reads as ready, so the monitor must not start while
      // the import has yet to fill it.
      const monitor = spyOn(shell.getEntityService(), "awaitIndexReady");
      await shell.initialize();

      expect(monitor).not.toHaveBeenCalled();
      expect(shell.getEntityService().isIndexReady()).toBe(false);

      await completeInitialSync(true);
      await waitUntil(() => record.settled, "startup content to settle");
      await waitUntil(
        () => shell.getEntityService().isIndexReady(),
        "the knowledge base to open after the import",
      );
    });

    it("creates no defaults after a failed initial sync, and opens the knowledge base", async () => {
      // Content the sync never imported may still be on disk; a default
      // would be exported over it.
      const config = createTestShellConfig(testDir.dir);
      config.plugins = [initialSyncPlugin()];
      shell = Shell.createFresh(config, deps);
      const record = recordSettled();
      await shell.initialize();

      await completeInitialSync(false);
      await waitUntil(
        () => shell.getEntityService().isIndexReady(),
        "the knowledge base to open after the failed sync",
      );

      expect(record.settled).toBe(false);
      expect(await hasDefaultCharacter()).toBe(false);
    });

    it("creates defaults when the initial sync completes while plugins-registered is answered", async () => {
      const config = createTestShellConfig(testDir.dir);
      config.plugins = [
        initialSyncPlugin((bus) => {
          void Promise.resolve().then(() =>
            bus.send({
              type: SYSTEM_CHANNELS.initialSyncCompleted,
              payload: { success: true },
              sender: "test",
              broadcast: true,
            }),
          );
        }),
      ];
      shell = Shell.createFresh(config, deps);
      const record = recordSettled();
      await shell.initialize();

      await waitUntil(() => record.settled, "startup content to settle");

      expect(record.withDefaults).toBe(true);
    });

    /** Store an identity the way an earlier run's import left it. */
    async function storeIdentityFromEarlierRun(): Promise<void> {
      const config = createTestShellConfig(testDir.dir);
      // A pending sync keeps this boot from creating defaults to update.
      config.plugins = [initialSyncPlugin()];
      shell = Shell.createFresh(config, deps);
      await shell.initialize();
      const entityService = shell.getEntityService();
      const scope = internalFullScope("test stores an earlier identity");
      const stored = {
        "brain-character":
          "---\nname: Dynamic Sage\nrole: Knowledge Synthesis Agent\npurpose: Synthesize knowledge\nvalues:\n  - clarity\n---\n",
        "anchor-profile": "---\nname: Becca\n---\n",
      };
      for (const [entityType, content] of Object.entries(stored)) {
        await entityService.createEntity({
          entity: { id: entityType, entityType, content, metadata: {} },
        });
      }
      await waitUntil(async () => {
        const entities = await Promise.all(
          Object.keys(stored).map((entityType) =>
            entityService.getEntity({
              entityType,
              id: entityType,
              visibilityScope: scope,
            }),
          ),
        );
        return entities.every((entity) => entity !== null);
      }, "the earlier identity to be stored");
      await shell.shutdown();
    }

    it("serves the stored identity while a pending initial sync imports", async () => {
      await storeIdentityFromEarlierRun();
      const config = createTestShellConfig(testDir.dir);
      config.plugins = [initialSyncPlugin()];
      shell = Shell.createFresh(config, deps);

      await shell.initialize();

      expect(shell.getIdentity().name).toBe("Dynamic Sage");
      expect(shell.getProfile().name).toBe("Becca");
    });

    it("serves the stored identity after a failed initial sync", async () => {
      await storeIdentityFromEarlierRun();
      const config = createTestShellConfig(testDir.dir);
      config.plugins = [initialSyncPlugin()];
      shell = Shell.createFresh(config, deps);
      await shell.initialize();

      await completeInitialSync(false);
      await waitUntil(
        () => shell.getEntityService().isIndexReady(),
        "the knowledge base to open after the failed sync",
      );

      expect(shell.getIdentity().name).toBe("Dynamic Sage");
      expect(shell.getProfile().name).toBe("Becca");
    });

    it("creates no defaults when the plugin that imports startup content did not start", async () => {
      // A content sync that failed to start never says an import is pending;
      // its content may still be on disk, and a default would be exported
      // over it once it runs again.
      const importer: Plugin = {
        id: "content-importer",
        version: "1.0.0",
        type: "service",
        description: "Imports startup content, but cannot start",
        packageName: "@test/content-importer",
        importsStartupContent: () => true,
        register: async () => {
          throw new Error("not a git repository");
        },
      };
      const config = createTestShellConfig(testDir.dir);
      config.plugins = [importer];
      shell = Shell.createFresh(config, deps);
      const record = recordSettled();
      const outcomes: unknown[] = [];
      shell
        .getMessageBus()
        .subscribe(SYSTEM_CHANNELS.initialSyncCompleted, async (message) => {
          outcomes.push(message.payload);
          return { success: true };
        });

      await shell.initialize();
      await waitUntil(
        () => shell.getEntityService().isIndexReady(),
        "the knowledge base to open without the import",
      );

      expect(record.settled).toBe(false);
      expect(await hasDefaultCharacter()).toBe(false);
      expect(outcomes).toEqual([
        {
          success: false,
          error: "content-importer did not start: not a git repository",
        },
      ]);
    });

    // Plugins start their own work on the settled signal: upkeep that fails
    // on the way to it must not leave them waiting, with or without an import.
    function failStoredFormRewrite(): void {
      spyOn(shell.getEntityService(), "rewriteStoredForms").mockImplementation(
        async () => {
          throw new Error("database is locked");
        },
      );
    }

    it("settles with defaults after a pending initial sync when the stored-form rewrite fails", async () => {
      const config = createTestShellConfig(testDir.dir);
      config.plugins = [initialSyncPlugin()];
      const logger = createMockLogger();
      shell = Shell.createFresh(config, { ...deps, logger });
      failStoredFormRewrite();
      const record = recordSettled();
      await shell.initialize();

      await completeInitialSync(true);
      await waitUntil(() => record.settled, "startup content to settle");

      expect(record.withDefaults).toBe(true);
      expect(logger.error).toHaveBeenCalledWith(
        "Startup content settles without its stored-form rewrite",
        expect.objectContaining({ message: "database is locked" }),
      );
      await waitUntil(
        () => shell.getEntityService().isIndexReady(),
        "the knowledge base to open after the import",
      );
    });

    it("settles with defaults at boot when the stored-form rewrite fails", async () => {
      const logger = createMockLogger();
      shell = Shell.createFresh(createTestShellConfig(testDir.dir), {
        ...deps,
        logger,
      });
      failStoredFormRewrite();
      const record = recordSettled();

      await shell.initialize();

      expect(shell.isInitialized()).toBe(true);
      expect(record.settled).toBe(true);
      expect(record.withDefaults).toBe(true);
      expect(logger.error).toHaveBeenCalledWith(
        "Startup content settles without its stored-form rewrite",
        expect.objectContaining({ message: "database is locked" }),
      );
    });

    it("creates defaults at boot when no initial sync is pending", async () => {
      shell = Shell.createFresh(createTestShellConfig(testDir.dir), deps);
      const record = recordSettled();

      await shell.initialize();

      expect(record.settled).toBe(true);
      expect(record.withDefaults).toBe(true);
    });
  });

  it("should emit shell-ready only after ready hooks and guarded APIs are available", async () => {
    const lifecyclePlugin: Plugin = {
      id: "shell-ready-plugin",
      version: "1.0.0",
      type: "service",
      description: "Checks shell-ready ordering",
      packageName: "@test/shell-ready",
      register: async (shellInstance) => {
        shellInstance
          .getMessageBus()
          .subscribe("system:shell:ready", async () => {
            initOrder.push(
              shell.isInitialized()
                ? "shell-ready-initialized"
                : "shell-ready-uninitialized",
            );
            return { success: true };
          });
        return { tools: [], resources: [] };
      },
      ready: async () => {
        initOrder.push("ready");
      },
    };

    const config = createTestShellConfig(testDir.dir);
    config.plugins = [lifecyclePlugin];
    shell = Shell.createFresh(config, deps);
    await shell.initialize();

    expect(initOrder).toContain("shell-ready-initialized");
    expect(initOrder).not.toContain("shell-ready-uninitialized");
    expect(initOrder.indexOf("ready")).toBeLessThan(
      initOrder.indexOf("shell-ready-initialized"),
    );
  });

  it("should run ready hooks without signals, daemons, or jobs in startup-check mode", async () => {
    const daemon: Daemon = {
      start: async () => {
        initOrder.push("daemon-started");
      },
      stop: async () => {
        initOrder.push("daemon-stopped");
      },
    };

    const lifecyclePlugin: Plugin = {
      id: "startup-check-plugin",
      version: "1.0.0",
      type: "service",
      description: "Checks startup-check lifecycle",
      packageName: "@test/startup-check",
      register: async (shellInstance) => {
        initOrder.push("register");
        shellInstance
          .getMessageBus()
          .subscribe(SYSTEM_CHANNELS.pluginsRegistered, async () => {
            initOrder.push("plugins-ready");
            return { success: true };
          });
        shellInstance
          .getMessageBus()
          .subscribe(SYSTEM_CHANNELS.shellReady, async () => {
            initOrder.push("shell-ready");
            return { success: true };
          });
        shellInstance.registerDaemon(
          "startup-check-daemon",
          daemon,
          "startup-check-plugin",
        );
        return { tools: [], resources: [] };
      },
      ready: async () => {
        initOrder.push("ready");
      },
    };

    const config = createTestShellConfig(testDir.dir);
    config.plugins = [lifecyclePlugin];
    shell = Shell.createFresh(config, deps);
    await shell.initialize({ mode: "startup-check" });

    expect(initOrder).toContain("register");
    expect(initOrder).toContain("ready");
    expect(initOrder).not.toContain("plugins-ready");
    expect(initOrder).not.toContain("shell-ready");
    expect(initOrder).not.toContain("daemon-started");

    expect(shell.isJobQueueWorkerRunning()).toBe(false);
  });

  it("should not call ready hooks in register-only mode", async () => {
    const lifecyclePlugin: Plugin = {
      id: "register-only-plugin",
      version: "1.0.0",
      type: "service",
      description: "Checks register-only lifecycle",
      packageName: "@test/register-only",
      register: async () => {
        initOrder.push("register");
        return { tools: [], resources: [] };
      },
      ready: async () => {
        initOrder.push("ready");
      },
    };

    const config = createTestShellConfig(testDir.dir);
    config.plugins = [lifecyclePlugin];
    shell = Shell.createFresh(config, deps);
    await shell.initialize({ mode: "register-only" });

    expect(initOrder).toContain("register");
    expect(initOrder).not.toContain("ready");
    // One-shot CLI boots rely on this: a register-only shell must never take
    // the queue's stable worker slot from a running app.
    expect(shell.isJobQueueWorkerRunning()).toBe(false);
  });

  it("should emit plugins-registered signal before background services start", async () => {
    let jobQueueWorkerRunning = false;

    const orderCheckPlugin: Plugin = {
      id: "order-check-plugin",
      version: "1.0.0",
      type: "service",
      description: "Checks service state when plugins-registered signal fires",
      packageName: "@test/order-check",
      register: async (shellInstance) => {
        shellInstance
          .getMessageBus()
          .subscribe(SYSTEM_CHANNELS.pluginsRegistered, async () => {
            // Read through the accessor. This previously reached for a
            // top-level jobQueueWorker that does not exist, so the flag was
            // always false and the guard below could never fire.
            jobQueueWorkerRunning = shell.isJobQueueWorkerRunning();

            if (jobQueueWorkerRunning) {
              initOrder.push(
                "BUG:job-queue-worker-running-before-plugins-ready",
              );
            } else {
              initOrder.push(
                "OK:job-queue-worker-not-running-during-plugins-ready",
              );
            }

            return { success: true };
          });
        return { tools: [], resources: [] };
      },
    };

    const config = createTestShellConfig(testDir.dir);
    config.plugins = [orderCheckPlugin];
    shell = Shell.createFresh(config, deps);
    await shell.initialize();

    expect(jobQueueWorkerRunning).toBe(false);
    expect(initOrder).toContain(
      "OK:job-queue-worker-not-running-during-plugins-ready",
    );
    expect(initOrder).not.toContain(
      "BUG:job-queue-worker-running-before-plugins-ready",
    );
  });
});

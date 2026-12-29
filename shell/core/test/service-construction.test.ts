import { createMockJobQueueService } from "@brains/job-queue/test";
import { createMockShell } from "@brains/plugins/test";
import { describe, expect, it, mock, spyOn } from "bun:test";
import { MessageBus } from "@brains/messaging-service";
import type {
  IRuntimeStateStore,
  RuntimeStateRecordValue,
} from "@brains/runtime-state";
import { InboxRegistry, PluginManager } from "@brains/plugins";
import { Shell, type ShellDependencies } from "../src/shell";
import type { ShellConfigInput } from "../src/config";
import { createSilentLogger, createTestDirectory } from "@brains/test-utils";
import { BunSchedulerBackend } from "@brains/scheduler";
import { TestSchedulerBackend } from "@brains/scheduler/test";
import { deferred } from "@brains/utils/deferred";
import { DaemonRegistry } from "../src/daemon-registry";
import { migrateJobQueue } from "@brains/job-queue/migrate";
import { ENTITY_CHANNELS } from "@brains/contracts";
import type { PeerChannel, PeerEvent } from "../src/peer-event-relay";
import { createMockEmbeddingService } from "@brains/entity-service/test";

function createTestConfig(dir: string): ShellConfigInput {
  return {
    plugins: [],
    database: { url: `file:${dir}/test.db` },
    jobQueueDatabase: { url: `file:${dir}/jobs.db` },
    conversationDatabase: { url: `file:${dir}/conv.db` },
    runtimeStateDatabase: { url: `file:${dir}/runtime-state.db` },
    embeddingDatabase: { url: `file:${dir}/embeddings.db` },
    ai: {
      model: "claude-haiku-4-5",
      providerKeys: {
        anthropic: "test-key",
        openai: "test-key",
        google: "test-key",
      },
    },
  };
}

describe("Shell service construction", () => {
  it.each([
    { model: "gpt-5.6-luna", embeddings: false },
    { model: "gpt-5.6-luna", embeddings: true },
    { model: "claude-haiku-4-5", embeddings: false },
  ])(
    "makes guest chat ready once the search index is, for any model: %j",
    async ({ model, embeddings }) => {
      const testDir = await createTestDirectory();
      const network = spyOn(globalThis, "fetch").mockImplementation(
        Object.assign(
          async (): Promise<never> => {
            throw new Error("Construction must not call a provider");
          },
          { preconnect: (): void => {} },
        ),
      );
      try {
        const shell = Shell.createFresh(
          {
            ...createTestConfig(testDir.dir),
            ai: {
              model,
              providerKeys: {
                anthropic: "test-key",
                openai: "test-key",
                google: "test-key",
              },
            },
            embedding: { enabled: embeddings },
          },
          { logger: createSilentLogger() },
        );
        try {
          const readiness = spyOn(shell.getEntityService(), "isIndexReady");
          readiness.mockReturnValue(true);
          expect(shell.getAgentService().guestReady).toBe(true);
          readiness.mockReturnValue(false);
          // Only a semantic index has to be built before guests can search.
          expect(shell.getAgentService().guestReady).toBe(!embeddings);
          readiness.mockRestore();
          const request = shell
            .getAgentService()
            .chat("Check readiness", "not-started", {
              interfaceType: "web-chat-guest",
              userPermissionLevel: "public",
            });
          if (embeddings) {
            expect((await request).text).toContain("knowledge base ready");
          } else {
            // Lexical mode must reach normal request validation, not wait for
            // a semantic index that is intentionally never built. No policy
            // is supplied, so this probe cannot reach provider execution.
            await expect(request).rejects.toThrow(
              "Guest execution limits required",
            );
          }
          expect(network).not.toHaveBeenCalled();
        } finally {
          await shell.shutdown();
        }
      } finally {
        network.mockRestore();
        await testDir.cleanup();
      }
    },
  );

  it("registers dormant guest retention maintenance and drains it before closing conversation storage", async () => {
    const testDir = await createTestDirectory();
    const scheduler = new TestSchedulerBackend();
    const scheduled = spyOn(
      BunSchedulerBackend.prototype,
      "scheduleInterval",
    ).mockImplementation((interval, callback) =>
      scheduler.scheduleInterval(interval, callback),
    );
    const logger = createSilentLogger();
    const registry = DaemonRegistry.createFresh(logger);
    const conversations = createMockShell().getConversationService();
    const entered = deferred();
    const release = deferred();
    const clean = spyOn(
      conversations,
      "deleteExpiredGuestConversations",
    ).mockImplementation(async (limit) => {
      expect(limit).toBe(100);
      entered.resolve();
      await release.promise;
      return 0;
    });
    const closed = spyOn(conversations, "close");
    const shell = Shell.createFresh(createTestConfig(testDir.dir), {
      logger,
      daemonRegistry: registry,
      conversationService: conversations,
    });
    try {
      const info = registry.get("shell:guest-retention");
      if (!info) throw new Error("Expected retention daemon");
      expect(info.status).toBe("stopped");
      await scheduler.tickIntervals();
      expect(clean).not.toHaveBeenCalled();
      await registry.start("shell:guest-retention");
      const tick = scheduler.tickIntervals();
      await entered.promise;
      const stopEntered = deferred();
      const stop = info.daemon.stop;
      spyOn(info.daemon, "stop").mockImplementation(() => {
        stopEntered.resolve();
        return stop();
      });
      const shutdown = shell.shutdown();
      await stopEntered.promise;
      expect(closed).not.toHaveBeenCalled();
      release.resolve();
      await Promise.all([tick, shutdown]);
      expect(closed).toHaveBeenCalledTimes(1);
      await scheduler.tickIntervals();
      expect(clean).toHaveBeenCalledTimes(1);
    } finally {
      release.resolve();
      await shell.shutdown();
      scheduled.mockRestore();
      await testDir.cleanup();
    }
  });

  it("checks failed generations only on a scheduled serving cycle and stops on shutdown", async () => {
    const dir = await createTestDirectory();
    const scheduler = new TestSchedulerBackend();
    const scheduled = spyOn(
      BunSchedulerBackend.prototype,
      "scheduleInterval",
    ).mockImplementation((interval, callback) =>
      scheduler.scheduleInterval(interval, callback),
    );
    const logger = createSilentLogger();
    const registry = DaemonRegistry.createFresh(logger);
    const shell = Shell.createFresh(createTestConfig(dir.dir), {
      logger,
      daemonRegistry: registry,
    });
    try {
      const expire = spyOn(
        shell.getEntityService(),
        "expireGenerationStubs",
      ).mockResolvedValue(0);
      expect(registry.get("shell:generation-retention")?.status).toBe(
        "stopped",
      );
      await registry.start("shell:generation-retention");
      await scheduler.tickIntervals();
      expect(expire).toHaveBeenCalledTimes(1);
      await shell.shutdown();
      await scheduler.tickIntervals();
      expect(expire).toHaveBeenCalledTimes(1);
    } finally {
      await shell.shutdown();
      scheduled.mockRestore();
      await dir.cleanup();
    }
  });

  it("neither registers nor unregisters serving daemons in a worker", async () => {
    const testDir = await createTestDirectory();
    const logger = createSilentLogger();
    const registry = DaemonRegistry.createFresh(logger);
    const shell = Shell.createFresh(
      createTestConfig(testDir.dir),
      { logger, daemonRegistry: registry },
      { processRole: "worker" },
    );
    const unregister = spyOn(registry, "unregister");
    try {
      expect(registry.has("shell:guest-retention")).toBe(false);
      expect(registry.has("shell:generation-retention")).toBe(false);
      expect(registry.has("shell:recurring-checks")).toBe(false);
      await shell.shutdown();
      expect(unregister).not.toHaveBeenCalledWith("shell:guest-retention");
      expect(unregister).not.toHaveBeenCalledWith("shell:recurring-checks");
    } finally {
      await shell.shutdown();
      await testDir.cleanup();
    }
  });
  it("tells its peer process about entity changes until it shuts down", async () => {
    const testDir = await createTestDirectory();
    const sent: PeerEvent[] = [];
    const peerChannel: PeerChannel = {
      send: (event) => {
        sent.push(event);
      },
      onEvent: () => () => {},
    };
    const shell = Shell.createFresh(
      createTestConfig(testDir.dir),
      { logger: createSilentLogger() },
      { processRole: "worker", peerChannel },
    );
    const changed = (): Promise<unknown> =>
      shell.getMessageBus().send({
        type: ENTITY_CHANNELS.updated,
        payload: { entityType: "brain-character", entityId: "brain-character" },
        sender: "entity-service",
        broadcast: true,
      });
    try {
      await changed();
      expect(sent.map((event) => event.type)).toEqual([
        ENTITY_CHANNELS.updated,
      ]);
    } finally {
      await shell.shutdown();
      await testDir.cleanup();
    }
    await changed();
    expect(sent).toHaveLength(1);
  });

  it("detaches both directions of the relay on early construction failure", async () => {
    const testDir = await createTestDirectory();
    const logger = createSilentLogger();
    const messageBus = MessageBus.createFresh(logger);
    const deliver = spyOn(messageBus, "deliverPeer");
    const listeners = new Set<(event: PeerEvent) => void>();
    const peerChannel: PeerChannel = {
      send: mock(() => {}),
      onEvent: mock((listener) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      }),
    };
    try {
      expect(() =>
        Shell.createFresh(
          createTestConfig(testDir.dir),
          {
            logger,
            messageBus,
            get templateRegistry(): never {
              throw new Error("template registry failed");
            },
          },
          { peerChannel },
        ),
      ).toThrow("template registry failed");
      // Its events and its requests; a failed construction hears neither.
      expect(peerChannel.onEvent).toHaveBeenCalledTimes(2);
      expect(listeners.size).toBe(0);
      const event = {
        type: ENTITY_CHANNELS.updated,
        payload: { entityType: "note", entityId: "after-failure" },
      };
      for (const receive of listeners) receive(event);
      await messageBus.send({
        ...event,
        sender: "entity-service",
        broadcast: true,
      });
      expect(deliver).not.toHaveBeenCalled();
      expect(peerChannel.send).not.toHaveBeenCalled();
    } finally {
      await testDir.cleanup();
    }
  });

  it("closes acquired services when later construction fails", async () => {
    const testDir = await createTestDirectory();
    const constructionError = new Error("shell wiring failed");
    let runtimeStateCloseCalls = 0;
    let jobQueueCloseCalls = 0;
    const inboxRegistry = new InboxRegistry();

    const jobQueueService = createMockJobQueueService();
    spyOn(jobQueueService, "close").mockImplementation(() => {
      jobQueueCloseCalls++;
    });

    const pluginManager = PluginManager.createFresh(
      createSilentLogger("test"),
      createMockShell().getDaemonRegistry(),
    );
    spyOn(pluginManager, "setShell").mockImplementation((): never => {
      throw constructionError;
    });

    const dependencies: ShellDependencies = {
      logger: createSilentLogger("test"),
      embeddingService: createMockEmbeddingService(),
      runtimeStateService: {
        initialize: async (): Promise<void> => {},
        scoped: <T, TInput = T>(): IRuntimeStateStore<T, TInput> => ({
          get: async (): Promise<T | null> => null,
          has: async (): Promise<boolean> => false,
          set: async (): Promise<void> => {},
          setIfNotExists: async (): Promise<boolean> => true,
          compareAndSet: async (): Promise<boolean> => {
            throw new Error(
              "Unexpected compare-and-set in construction fixture",
            );
          },
          delete: async (): Promise<boolean> => false,
          list: async (): Promise<RuntimeStateRecordValue<T>[]> => [],
          clear: async (): Promise<number> => 0,
        }),
        close: (): void => {
          runtimeStateCloseCalls++;
        },
      },
      recurringCheckService: {
        start: async (): Promise<void> => {},
        stop: async (): Promise<void> => {},
        abandon: (): void => {},
        namespace: () => ({ register: () => () => {} }),
        unregisterPlugin: async (): Promise<void> => {},
        listOpenAlerts: async () => [],
        resolveOpenAlert: async (): Promise<void> => {},
      },
      inboxRegistry,
      // The shared factory rather than a four-method stand-in: IJobQueueService
      // has two dozen members, and the cast this replaces meant the fake could
      // drift from any of them.
      jobQueueService,
      // A real PluginManager with setShell made to throw: it is a class, so no
      // literal could ever satisfy it, and the failure this test needs is one
      // method's behaviour rather than a different object.
      pluginManager,
    };

    try {
      let receivedError: unknown;
      try {
        Shell.createFresh(createTestConfig(testDir.dir), dependencies);
      } catch (error) {
        receivedError = error;
      }

      expect(receivedError).toBe(constructionError);
      expect(runtimeStateCloseCalls).toBe(1);
      expect(jobQueueCloseCalls).toBe(1);
      inboxRegistry.finalize();
      expect(inboxRegistry.listSources()).toEqual([]);
    } finally {
      await testDir.cleanup();
    }
  });
});

describe("Shell job queue versioning", () => {
  it("records the brain version on every job it queues", async () => {
    const testDir = await createTestDirectory();
    const config = createTestConfig(testDir.dir);
    await migrateJobQueue({ url: `file:${testDir.dir}/jobs.db` });
    const shell = Shell.createFresh(
      { ...config, version: "0.2.0-alpha.613" },
      { logger: createSilentLogger() },
    );
    try {
      const queue = shell.getJobQueueService();
      queue.registerHandler("test:versioned", {
        validateAndParse: (data) => data,
        process: async () => undefined,
      });
      const jobId = await queue.enqueue({
        type: "test:versioned",
        data: {},
        options: {
          source: "test",
          metadata: { operationType: "data_processing" },
        },
      });

      expect(await queue.getStatus(jobId)).toMatchObject({
        brainVersion: "0.2.0-alpha.613",
      });
    } finally {
      await shell.shutdown();
      await testDir.cleanup();
    }
  });
});

import {
  defineBusContract,
  storedContentRestateContract,
} from "@brains/contracts";
import { afterEach, describe, expect, it, spyOn } from "bun:test";
import { migrateConversations } from "@brains/conversation-service/migrate";
import { migrateEntities } from "@brains/entity-service/migrate";
import {
  type IJobQueueWorker,
  type JobQueueWorkerStats,
} from "@brains/job-queue";
import { migrateJobQueue } from "@brains/job-queue/migrate";
import { MessageBus } from "@brains/messaging-service";
import {
  type ChannelDeliveryResult,
  type Daemon,
  defineChannel,
  defineInterface,
  defineServicePlugin,
  interfaceRuntime,
  instantiatePluginPackageDefinition,
  type Plugin,
  type PluginCapabilities,
  serviceRuntime,
  SYSTEM_CHANNELS,
  type ToolResponse,
  withAnswers,
  withChannels,
  withDaemon,
  withJobHandlers,
  withTools,
} from "@brains/plugins";
import { migrateRuntimeState } from "@brains/runtime-state/migrate";
import {
  createMockLogger,
  createSilentLogger,
  waitUntil,
} from "@brains/test-utils";
import { internalFullScope } from "@brains/entity-service";
import { BrainCharacterAdapter } from "@brains/identity-service";
import { z } from "@brains/utils/zod";
import { DaemonRegistry } from "../src/daemon-registry";
import { Shell } from "../src/shell";
import { createTestShellConfig } from "./helpers/test-config";
import { createTestDirectory } from "@brains/test-utils";

const ordinaryIngress = defineChannel("test:ordinary-ingress", z.unknown());
const executionDependency = defineChannel(
  "test:execution-dependency",
  z.unknown(),
);

/**
 * A declared service that hears an ordinary ingress and an execution
 * dependency, handles a job, serves a tool and runs once ready: the worker
 * keeps only its execution capabilities.
 */
function executionAudit(): { plugin: Plugin; ready: { called: boolean } } {
  const ready = { called: false };
  const [plugin] = instantiatePluginPackageDefinition(
    withTools(
      withJobHandlers(
        defineServicePlugin({
          id: "execution-audit",
          config: z.object({}),
          setup: (context) => {
            const runtime = serviceRuntime(context);
            runtime.listen(ordinaryIngress, () => {});
            runtime.listen(executionDependency, () => {}, {
              mode: "execution",
            });
            runtime.ready(() => {
              ready.called = true;
            });
            return {};
          },
        }),
        () => [
          {
            type: "execute",
            input: z.object({ value: z.string() }),
            process: async (): Promise<void> => {},
          },
        ],
      ),
      () => [
        {
          name: "execution_audit_tool",
          description: "Must not be exposed by the worker process",
          inputSchema: {},
          handler: async (): Promise<ToolResponse> => ({
            success: true,
            data: {},
          }),
        },
      ],
    ),
    {},
    { name: "@test/execution-audit", version: "1.0.0" },
  );
  if (!plugin) throw new Error("No execution audit service");
  return { plugin, ready };
}

function createInterfacePlugin(onRegister: () => void): Plugin {
  return {
    id: "execution-audit-interface",
    packageName: "@test/execution-audit-interface",
    version: "1.0.0",
    type: "interface",
    register: async (shell): Promise<PluginCapabilities> => {
      onRegister();
      const daemon: Daemon = {
        start: async (): Promise<void> => {},
        stop: async (): Promise<void> => {},
      };
      shell.registerDaemon("execution-audit-interface", daemon, "interface");
      return { tools: [], resources: [] };
    },
  };
}

/** What the channel interface answers for a job: whether it can be reached. */
const reachContract = defineBusContract({
  channel: "channel-interface:reach",
  request: z.object({}),
  response: z.object({ reached: z.boolean() }),
  delivery: "request",
});

/**
 * A declared interface that owns a channel and answers a contract for jobs,
 * and also sets up, serves a tool and runs a daemon: the worker registers
 * only its channel, its sender and its answer.
 */
function channelInterface(): { plugin: Plugin; setUp: { done: boolean } } {
  const setUp = { done: false };
  const [plugin] = instantiatePluginPackageDefinition(
    withTools(
      withDaemon(
        withAnswers(
          withChannels(
            defineInterface({
              id: "channel-interface",
              config: z.object({}),
              setup: () => {
                setUp.done = true;
                return {};
              },
            }),
            () => [
              {
                descriptor: {
                  type: "test-channel",
                  displayName: "Test channel",
                  subjectLabel: "Handle",
                },
                delivery: {
                  isAvailable: async (): Promise<boolean> => true,
                  send: async (): Promise<ChannelDeliveryResult> => ({
                    status: "sent",
                  }),
                },
              },
            ],
          ),
          (context) => {
            interfaceRuntime(context).answer(
              reachContract,
              () => ({ reached: true }),
              { everyProcess: true },
            );
          },
        ),
        () => ({
          id: "server",
          start: async (): Promise<void> => {},
          stop: async (): Promise<void> => {},
        }),
      ),
      () => [
        {
          name: "channel_interface_tool",
          description: "Served once the interface is fully registered",
          inputSchema: {},
          handler: async (): Promise<ToolResponse> => ({
            success: true,
            data: {},
          }),
        },
      ],
    ),
    {},
    { name: "@test/channel-interface", version: "1.0.0" },
  );
  if (!plugin) throw new Error("No channel interface");
  return { plugin, setUp };
}

function createTrackingWorker(onStart: () => void): IJobQueueWorker {
  return {
    start: async (): Promise<void> => {
      onStart();
    },
    stop: async (): Promise<void> => {},
    getStats: (): JobQueueWorkerStats => ({
      processedJobs: 0,
      failedJobs: 0,
      activeJobs: 0,
      uptime: 0,
      isRunning: false,
      isHealthy: true,
    }),
    isWorkerRunning: (): boolean => false,
  };
}

describe("supervised runtime process roles", () => {
  const shells: Shell[] = [];
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    for (const shell of shells.splice(0).reverse()) await shell.shutdown();
    for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
  });

  it("reaches web readiness while the embedding backfill is still queueing", async () => {
    const testDirectory = await createTestDirectory();
    cleanups.push(testDirectory.cleanup);
    await Promise.all([
      migrateEntities({ url: `file:${testDirectory.dir}/test.db` }),
      migrateJobQueue({ url: `file:${testDirectory.dir}/test-jobs.db` }),
      migrateConversations({ url: `file:${testDirectory.dir}/test-conv.db` }),
      migrateRuntimeState({
        url: `file:${testDirectory.dir}/test-runtime-state.db`,
      }),
    ]);
    const shell = Shell.createFresh(
      createTestShellConfig(testDirectory.dir),
      {
        logger: createSilentLogger("web-backfill-test"),
        jobQueueWorker: createTrackingWorker(() => undefined),
      },
      { processRole: "web" },
    );
    shells.push(shell);
    // A brain with thousands of entities to embed queues for a long time.
    let releaseBackfill = (): void => undefined;
    let backfillStarted = (): void => undefined;
    const started = new Promise<void>((resolve) => {
      backfillStarted = resolve;
    });
    spyOn(
      shell.getEntityService(),
      "backfillMissingEmbeddings",
    ).mockImplementation(() => {
      backfillStarted();
      return new Promise((resolve) => {
        releaseBackfill = (): void => resolve({ queued: 0, skipped: 0 });
      });
    });

    await shell.initialize();

    expect(shell.isInitialized()).toBe(true);
    // It still runs, in the background, once the runtime serves.
    await started;
    releaseBackfill();
  });

  it("reaches web readiness without starting a queue worker", async () => {
    const testDirectory = await createTestDirectory();
    cleanups.push(testDirectory.cleanup);
    await Promise.all([
      migrateEntities({ url: `file:${testDirectory.dir}/test.db` }),
      migrateJobQueue({ url: `file:${testDirectory.dir}/test-jobs.db` }),
      migrateConversations({ url: `file:${testDirectory.dir}/test-conv.db` }),
      migrateRuntimeState({
        url: `file:${testDirectory.dir}/test-runtime-state.db`,
      }),
    ]);

    const execution = executionAudit();
    let workerStarted = false;
    const shell = Shell.createFresh(
      createTestShellConfig(testDirectory.dir, {
        plugins: [execution.plugin],
      }),
      {
        logger: createSilentLogger("web-process-role-test"),
        jobQueueWorker: createTrackingWorker(() => {
          workerStarted = true;
        }),
      },
      { processRole: "web" },
    );
    shells.push(shell);
    const order: string[] = [];
    spyOn(
      shell.getEntityService(),
      "backfillMissingEmbeddings",
    ).mockImplementation(async () => {
      order.push("embeddings");
      return { queued: 0, skipped: 0 };
    });
    const original = shell
      .getEntityService()
      .reprojectRegisteredGroupings.bind(shell.getEntityService());
    spyOn(
      shell.getEntityService(),
      "reprojectRegisteredGroupings",
    ).mockImplementation(async () => {
      order.push("groupings");
      await original();
    });
    spyOn(shell.getEntityService(), "indexAttachments").mockImplementation(
      async () => {
        order.push("attachments");
      },
    );
    spyOn(shell.getEntityService(), "rewriteRetiredFields").mockImplementation(
      async () => {
        order.push("retired fields");
        return { changed: 0, skipped: 0 };
      },
    );
    spyOn(shell.getEntityService(), "applyFixedVisibility").mockImplementation(
      async () => {
        order.push("fixed visibility");
        return { changed: 0, skipped: 0 };
      },
    );
    spyOn(
      shell.getEntityService(),
      "holdFollowersToEntries",
    ).mockImplementation(async () => {
      order.push("followers held");
      return { changed: 0, skipped: 0 };
    });
    spyOn(
      shell.getEntityService(),
      "reconcileDeclaredMetadata",
    ).mockImplementation(async () => {
      order.push("declared metadata");
      return { reconciled: 0 };
    });
    spyOn(shell.getEntityService(), "rewriteStoredForms").mockImplementation(
      async () => {
        order.push("stored forms");
        return { rewritten: 0, restated: [] };
      },
    );
    shell
      .getMessageBus()
      .subscribe(SYSTEM_CHANNELS.pluginsRegistered, async () => {
        order.push("plugins registered");
        return { success: true };
      });
    await shell.initialize();

    // Reads go by which files belong to which entries, so that comes first.
    // Stored entities lose retired frontmatter once groupings are current,
    // then declared types' metadata is re-derived from what is stored, all
    // before pluginsRegistered: the initial sync it queues plans its import
    // against those rows. Stored forms are rewritten once startup content
    // settles, after that import, so a pending file edit lands first. The
    // embedding backfill runs off the boot path.
    expect(order.filter((step) => step !== "embeddings")).toEqual([
      "attachments",
      "groupings",
      "retired fields",
      "fixed visibility",
      "followers held",
      "declared metadata",
      "plugins registered",
      "stored forms",
    ]);
    expect(shell.getEntityService().areGroupingsReady()).toBe(true);
    expect(shell.isInitialized()).toBe(true);
    expect(workerStarted).toBe(false);
    expect(
      shell
        .getJobQueueService()
        .getHandler("@test/execution-audit:execution-audit:execute"),
    ).toBeUndefined();
    expect(
      shell.getJobQueueService().getExecutionRegistrations(),
    ).toContainEqual({
      type: "@test/execution-audit:execution-audit:execute",
      pluginId: "@test/execution-audit:execution-audit",
    });
    const jobId = await shell.getJobQueueService().enqueue({
      type: "@test/execution-audit:execution-audit:execute",
      data: { value: "queued-by-web" },
      options: {
        source: "test",
        metadata: { operationType: "data_processing" },
      },
    });
    expect(jobId).toBeString();
  });

  // One stored entity its type will not take back must not stop the brain.
  it("warns of entities the retired-field rewrite skipped, and boots", async () => {
    const testDirectory = await createTestDirectory();
    cleanups.push(testDirectory.cleanup);
    await Promise.all([
      migrateEntities({ url: `file:${testDirectory.dir}/test.db` }),
      migrateJobQueue({ url: `file:${testDirectory.dir}/test-jobs.db` }),
      migrateConversations({ url: `file:${testDirectory.dir}/test-conv.db` }),
      migrateRuntimeState({
        url: `file:${testDirectory.dir}/test-runtime-state.db`,
      }),
    ]);
    const logger = createMockLogger();
    const shell = Shell.createFresh(
      createTestShellConfig(testDirectory.dir, { plugins: [] }),
      { logger, jobQueueWorker: createTrackingWorker(() => {}) },
      { processRole: "web" },
    );
    shells.push(shell);
    spyOn(shell.getEntityService(), "rewriteRetiredFields").mockImplementation(
      async () => ({ changed: 3, skipped: 2 }),
    );

    await shell.initialize();

    expect(shell.isInitialized()).toBe(true);
    expect(logger.warn).toHaveBeenCalledWith(
      "Entities keep retired fields their types would not rewrite",
      { skipped: 2 },
    );
  });

  // What derives from a restated row's meaning, keyed by its content hash,
  // moves to its new hash before anything acts on startup content.
  it("announces the rows the rewrite restated before startup content settles", async () => {
    const testDirectory = await createTestDirectory();
    cleanups.push(testDirectory.cleanup);
    await Promise.all([
      migrateEntities({ url: `file:${testDirectory.dir}/test.db` }),
      migrateJobQueue({ url: `file:${testDirectory.dir}/test-jobs.db` }),
      migrateConversations({ url: `file:${testDirectory.dir}/test-conv.db` }),
      migrateRuntimeState({
        url: `file:${testDirectory.dir}/test-runtime-state.db`,
      }),
    ]);
    const shell = Shell.createFresh(
      createTestShellConfig(testDirectory.dir, { plugins: [] }),
      {
        logger: createSilentLogger("restated-rows-test"),
        jobQueueWorker: createTrackingWorker(() => {}),
      },
      { processRole: "web" },
    );
    shells.push(shell);
    const restated = {
      entityType: "post",
      entityId: "one",
      previousHash: "before",
      contentHash: "after",
    };
    spyOn(shell.getEntityService(), "rewriteStoredForms").mockImplementation(
      async () => ({ rewritten: 1, restated: [restated] }),
    );
    const heard: unknown[] = [];
    shell
      .getMessageBus()
      .subscribe(SYSTEM_CHANNELS.entitiesRestated, async (message) => {
        heard.push(message.payload);
        return { success: true };
      });
    shell
      .getMessageBus()
      .subscribe(SYSTEM_CHANNELS.startupContentSettled, async () => {
        heard.push("settled");
        return { success: true };
      });

    await shell.initialize();

    expect(heard).toEqual([{ entities: [restated] }, "settled"]);
  });

  // A body its type's codec passes through is laid out by a plugin (a site
  // section's template): the plugin restates it when asked, and its rows
  // join the shell's announcement.
  it("announces the rows a plugin restated with the rewrite's own", async () => {
    const testDirectory = await createTestDirectory();
    cleanups.push(testDirectory.cleanup);
    await Promise.all([
      migrateEntities({ url: `file:${testDirectory.dir}/test.db` }),
      migrateJobQueue({ url: `file:${testDirectory.dir}/test-jobs.db` }),
      migrateConversations({ url: `file:${testDirectory.dir}/test-conv.db` }),
      migrateRuntimeState({
        url: `file:${testDirectory.dir}/test-runtime-state.db`,
      }),
    ]);
    const shell = Shell.createFresh(
      createTestShellConfig(testDirectory.dir, { plugins: [] }),
      {
        logger: createSilentLogger("restated-by-plugin-test"),
        jobQueueWorker: createTrackingWorker(() => {}),
      },
      { processRole: "web" },
    );
    shells.push(shell);
    const fromSection = {
      entityType: "site-content",
      entityId: "home:hero",
      previousHash: "sectioned",
      contentHash: "compact",
    };
    spyOn(shell.getEntityService(), "rewriteStoredForms").mockImplementation(
      async () => ({ rewritten: 0, restated: [] }),
    );
    shell
      .getMessageBus()
      .subscribe(storedContentRestateContract.name, async () => ({
        success: true,
        data: { restated: [fromSection] },
      }));
    const heard: unknown[] = [];
    shell
      .getMessageBus()
      .subscribe(SYSTEM_CHANNELS.entitiesRestated, async (message) => {
        heard.push(message.payload);
        return { success: true };
      });

    await shell.initialize();

    expect(heard).toEqual([{ entities: [fromSection] }]);
  });

  it("boots only immutable execution capabilities in the worker", async () => {
    const testDirectory = await createTestDirectory();
    cleanups.push(testDirectory.cleanup);
    await Promise.all([
      migrateEntities({ url: `file:${testDirectory.dir}/test.db` }),
      migrateJobQueue({ url: `file:${testDirectory.dir}/test-jobs.db` }),
      migrateConversations({ url: `file:${testDirectory.dir}/test-conv.db` }),
      migrateRuntimeState({
        url: `file:${testDirectory.dir}/test-runtime-state.db`,
      }),
    ]);

    const logger = createSilentLogger("runtime-process-role-test");
    const messageBus = MessageBus.createFresh(logger);
    const daemonRegistry = DaemonRegistry.createFresh(logger);
    const execution = executionAudit();
    let interfaceRegistered = false;
    let workerStarted = false;
    const config = createTestShellConfig(testDirectory.dir, {
      plugins: [
        execution.plugin,
        createInterfacePlugin(() => {
          interfaceRegistered = true;
        }),
      ],
    });
    const shell = Shell.createFresh(
      config,
      {
        logger,
        messageBus,
        daemonRegistry,
        jobQueueWorker: createTrackingWorker(() => {
          workerStarted = true;
        }),
      },
      { processRole: "worker" },
    );
    shells.push(shell);
    const reproject = spyOn(
      shell.getEntityService(),
      "reprojectRegisteredGroupings",
    );
    const rewrite = spyOn(shell.getEntityService(), "rewriteRetiredFields");
    const reconcile = spyOn(
      shell.getEntityService(),
      "reconcileDeclaredMetadata",
    );
    const storedForms = spyOn(shell.getEntityService(), "rewriteStoredForms");
    const fixed = spyOn(shell.getEntityService(), "applyFixedVisibility");
    const held = spyOn(shell.getEntityService(), "holdFollowersToEntries");
    const indexed = spyOn(shell.getEntityService(), "indexAttachments");
    await shell.initialize();
    expect(reproject).not.toHaveBeenCalled();
    expect(rewrite).not.toHaveBeenCalled();
    expect(reconcile).not.toHaveBeenCalled();
    expect(storedForms).not.toHaveBeenCalled();
    expect(fixed).not.toHaveBeenCalled();
    expect(held).not.toHaveBeenCalled();
    expect(indexed).not.toHaveBeenCalled();

    const registrations = shell
      .getJobQueueService()
      .getExecutionRegistrations();
    expect(registrations).toContainEqual({
      type: "@test/execution-audit:execution-audit:execute",
      pluginId: "@test/execution-audit:execution-audit",
    });
    expect(
      shell
        .getJobQueueService()
        .getHandler("@test/execution-audit:execution-audit:execute"),
    ).toBeDefined();
    expect(messageBus.getHandlerCount("test:ordinary-ingress")).toBe(0);
    expect(messageBus.getHandlerCount("test:execution-dependency")).toBe(1);
    expect(shell.getMCPService().listTools()).toEqual([]);
    expect(daemonRegistry.getAll()).toEqual([]);
    expect(interfaceRegistered).toBe(false);
    expect(execution.ready.called).toBe(false);
    expect(workerStarted).toBe(true);
  });

  it("loads identity in the worker without creating defaults the import may still bring", async () => {
    const testDirectory = await createTestDirectory();
    cleanups.push(testDirectory.cleanup);
    await Promise.all([
      migrateEntities({ url: `file:${testDirectory.dir}/test.db` }),
      migrateJobQueue({ url: `file:${testDirectory.dir}/test-jobs.db` }),
      migrateConversations({ url: `file:${testDirectory.dir}/test-conv.db` }),
      migrateRuntimeState({
        url: `file:${testDirectory.dir}/test-runtime-state.db`,
      }),
    ]);
    const shell = Shell.createFresh(
      createTestShellConfig(testDirectory.dir),
      {
        logger: createSilentLogger("worker-identity-test"),
        jobQueueWorker: createTrackingWorker(() => {}),
      },
      { processRole: "worker" },
    );
    shells.push(shell);
    await shell.initialize();

    const entityService = shell.getEntityService();
    const readScope = internalFullScope("test reads the brain character");
    expect(
      await entityService.getEntity({
        entityType: "brain-character",
        id: "brain-character",
        visibilityScope: readScope,
      }),
    ).toBeNull();

    // The worker imports the content's own character while it runs.
    await entityService.createEntity({
      entity: {
        id: "brain-character",
        entityType: "brain-character",
        metadata: {},
        content: new BrainCharacterAdapter().createCharacterContent({
          name: "Friedrich",
          role: "Reader",
          purpose: "Answer from the collected works",
          values: ["fidelity"],
        }),
      },
    });

    await waitUntil(
      () => shell.getIdentity().name === "Friedrich",
      "the worker's identity to follow the imported character",
    );
  });

  // A background job that sends on a channel runs in the worker, so the
  // worker must know every channel's sender: an interface's channels, and
  // nothing else of it.
  it.each([
    { name: "worker", processRole: "worker", fullyRegistered: false },
    { name: "combined", processRole: undefined, fullyRegistered: true },
  ] as const)(
    "registers each interface's channels, senders and answers: $name",
    async ({ processRole, fullyRegistered }) => {
      const directory = await createTestDirectory();
      cleanups.push(directory.cleanup);
      await Promise.all([
        migrateEntities({ url: `file:${directory.dir}/test.db` }),
        migrateJobQueue({ url: `file:${directory.dir}/test-jobs.db` }),
        migrateConversations({ url: `file:${directory.dir}/test-conv.db` }),
        migrateRuntimeState({
          url: `file:${directory.dir}/test-runtime-state.db`,
        }),
      ]);
      const logger = createSilentLogger();
      const messageBus = MessageBus.createFresh(logger);
      const daemonRegistry = DaemonRegistry.createFresh(logger);
      const channels = channelInterface();
      const shell = Shell.createFresh(
        createTestShellConfig(directory.dir, { plugins: [channels.plugin] }),
        {
          logger,
          messageBus,
          daemonRegistry,
          jobQueueWorker: createTrackingWorker(() => {}),
        },
        processRole ? { processRole } : undefined,
      );
      shells.push(shell);
      await shell.initialize({ mode: "register-only" });

      const registry = shell.getChannelRegistry();
      expect(registry.getDescriptor("test-channel")?.displayName).toBe(
        "Test channel",
      );
      expect(
        await registry.getDeliveryProvider("test-channel")?.send({
          recipient: "someone",
          subject: "Alert",
          text: "A note arrived.",
          idempotencyKey: "alert-1",
          sensitivity: "normal",
        }),
      ).toEqual({ status: "sent" });
      // A job asks from the worker, so its answer is registered there too.
      expect(
        await messageBus.send({
          type: reachContract.name,
          payload: {},
          sender: "a-job",
        }),
      ).toEqual({ success: true, data: { reached: true } });
      expect(channels.setUp.done).toBe(fullyRegistered);
      expect(
        shell
          .getMCPService()
          .listTools()
          .some((tool) => tool.tool.name === "channel_interface_tool"),
      ).toBe(fullyRegistered);
      expect(daemonRegistry.getAll().length > 0).toBe(fullyRegistered);
    },
  );

  it.each([
    { name: "combined", mode: undefined, expected: 1 },
    { name: "registration only", mode: "register-only", expected: 0 },
    { name: "startup check", mode: "startup-check", expected: 0 },
  ] as const)(
    "runs grouping initialization only in normal serving boots: $name",
    async ({ mode, expected }) => {
      const directory = await createTestDirectory();
      cleanups.push(directory.cleanup);
      await Promise.all([
        migrateEntities({ url: `file:${directory.dir}/test.db` }),
        migrateJobQueue({ url: `file:${directory.dir}/test-jobs.db` }),
        migrateConversations({ url: `file:${directory.dir}/test-conv.db` }),
        migrateRuntimeState({
          url: `file:${directory.dir}/test-runtime-state.db`,
        }),
      ]);
      const shell = Shell.createFresh(
        createTestShellConfig(directory.dir, { plugins: [] }),
        {
          logger: createSilentLogger(),
          jobQueueWorker: createTrackingWorker(() => {}),
        },
      );
      shells.push(shell);
      const reproject = spyOn(
        shell.getEntityService(),
        "reprojectRegisteredGroupings",
      );
      await shell.initialize(mode ? { mode } : undefined);
      expect(reproject).toHaveBeenCalledTimes(expected);
      expect(shell.getEntityService().areGroupingsReady()).toBe(expected === 1);
    },
  );
});

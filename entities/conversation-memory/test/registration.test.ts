import { describe, expect, it } from "bun:test";
import {
  agentContextContract,
  spaceNoticeActionContract,
} from "@brains/contracts";
import {
  SYSTEM_CHANNELS,
  conversationMessageAddedChannel,
  dashboardWidgetRegisterContract,
  jobProgressChannel,
  studioWorkspaceRegisterContract,
  studioWorkspaceUnregisterContract,
  type Plugin,
  type PluginCapabilities,
} from "@brains/plugins";
import {
  createMockShell,
  type MockShell,
  registerAll,
  isDeclaredEntityType,
} from "@brains/plugins/test";
import { createConversationMemoryPlugins } from "./conversation-memory-plugins";

interface Installed {
  shell: MockShell;
  plugins: Plugin[];
  capabilities: PluginCapabilities[];
  evals: string[];
  widgets: string[];
}

async function installed(
  options: { executionOnly?: boolean } = {},
): Promise<Installed> {
  const shell = createMockShell();
  const evals: string[] = [];
  shell.registerEvalHandler = (pluginId: string, handlerId: string): void => {
    evals.push(`${pluginId}:${handlerId}`);
  };
  const widgets: string[] = [];
  shell
    .getMessageBus()
    .subscribe<{ id: string; pluginId: string }>(
      dashboardWidgetRegisterContract.name,
      async (message) => {
        widgets.push(`${message.payload.pluginId}:${message.payload.id}`);
        return { success: true };
      },
    );
  const plugins = createConversationMemoryPlugins();
  const capabilities = await registerAll(shell, plugins, options);
  await shell.getMessageBus().send({
    type: SYSTEM_CHANNELS.pluginsRegistered,
    payload: {},
    sender: "shell",
    broadcast: true,
  });
  return { shell, plugins, capabilities, evals, widgets };
}

/** How many handlers hear each channel the package listens on. */
function heard(shell: MockShell): Record<string, number> {
  const bus = shell.getMessageBus();
  return Object.fromEntries(
    [
      SYSTEM_CHANNELS.startupContentSettled,
      conversationMessageAddedChannel.name,
      jobProgressChannel.name,
      agentContextContract.name,
      spaceNoticeActionContract.name,
    ].map((channel) => [channel, bus.getHandlerCount(channel)]),
  );
}

const RETIRED = [
  "spaceId",
  "sourceSummaryId",
  "sourceMessageCount",
  "projectionVersion",
];

/**
 * What the conversation-memory package registers, pinned as the
 * conversation-memory entity plugin class registered it: brains read
 * summaries, decisions and action items by these types, action-board
 * writes action items through the action-item type, the pickup job runs
 * under conversation-memory:channel-action-items, the agent asks for
 * memory as context, and the Dashboard, the evals and chat notices reach
 * the package through what it registers.
 */
describe("the conversation-memory package's registered surface", () => {
  it("is the conversation-memory service beside its types, with no tools, resources or routes, and the decision's instructions", async () => {
    const { plugins, capabilities } = await installed();
    expect(
      plugins.map(({ id, type, packageName, dependencies }) => [
        id,
        type,
        packageName,
        dependencies ?? [],
      ]),
    ).toEqual([
      // The class registered its three types inside itself, under
      // conversation-memory; each now installs as its own plugin, apart from
      // the service.
      ["summary", "entity", "@brains/conversation-memory", []],
      ["decision", "entity", "@brains/conversation-memory", []],
      ["insight", "entity", "@brains/conversation-memory", []],
      ["action-item", "entity", "@brains/conversation-memory", []],
      ["conversation-memory", "service", "@brains/conversation-memory", []],
    ]);
    expect(capabilities.flatMap(({ tools }) => tools)).toEqual([]);
    expect(capabilities.flatMap(({ resources }) => resources)).toEqual([]);
    // A decision and an insight are recorded by hand, so they tell the agent how.
    expect(
      capabilities.flatMap(({ instructions }) =>
        instructions === undefined ? [] : [instructions],
      ),
    ).toEqual([
      expect.stringContaining("a decision is never public"),
      expect.stringContaining("an insight is never public"),
    ]);
    for (const plugin of plugins) {
      expect(plugin.getWebRoutes?.() ?? []).toEqual([]);
      expect(plugin.getApiRoutes?.() ?? []).toEqual([]);
    }
  });

  it("registers summary, decision and action-item with their stored-shape settings", async () => {
    const { shell, plugins } = await installed();
    // Nobody edits a summary by hand, in the brain's action policy.
    expect(
      plugins.flatMap((plugin) =>
        isDeclaredEntityType(plugin) && plugin.entityActionPolicy
          ? [plugin.entityActionPolicy]
          : [],
      ),
    ).toEqual([
      {
        summary: {
          create: "never",
          update: "never",
          delete: "never",
          extract: "never",
          publish: "never",
        },
      },
    ]);
    const registry = shell.getEntityRegistry();
    expect(registry.getAllEntityTypes()).toEqual([
      "summary",
      "decision",
      "insight",
      "action-item",
    ]);
    expect(registry.getEntityTypeConfig("summary")).toMatchObject({
      projectionSource: false,
      projectionSourceRole: "excluded",
      retiredFields: ["conversationId", "entryCount", "projectionVersion"],
    });
    expect(registry.getEntityTypeConfig("decision")).toMatchObject({
      retiredFields: RETIRED,
    });
    expect(registry.getEntityTypeConfig("action-item")).toMatchObject({
      retiredFields: RETIRED,
      translatedFields: ["timeRange"],
      actionPolicy: { create: "never" },
    });
  });

  it("registers its templates, data source and pickup job in every process", async () => {
    for (const executionOnly of [false, true]) {
      const { shell } = await installed({ executionOnly });
      expect([...shell.getTemplates().keys()].sort()).toEqual([
        "conversation-memory:channel-action-items",
        "conversation-memory:channel-decisions",
        "conversation-memory:summary-detail",
        "conversation-memory:summary-list",
      ]);
      expect(
        shell
          .getDataSourceRegistry()
          .list()
          .map(({ id }) => id),
      ).toEqual(["conversation-memory:entities"]);
      expect(shell.getJobQueueService().getRegisteredTypes()).toEqual([
        "conversation-memory:channel-action-items",
      ]);
    }
  });

  it("registers its evals and widgets in the main process only", async () => {
    const main = await installed();
    expect(main.evals).toEqual([
      "conversation-memory:extractChannelActionItems",
      "conversation-memory:extractChannelDecisions",
      "conversation-memory:retrieveMemory",
      "conversation-memory:buildAgentContext",
    ]);
    expect(main.widgets).toEqual([
      "conversation-memory:action-items",
      "conversation-memory:decisions",
      "conversation-memory:insights",
      "conversation-memory:recent",
    ]);
    const worker = await installed({ executionOnly: true });
    expect(worker.evals).toEqual([]);
    expect(worker.widgets).toEqual([]);
  });

  it("registers the daily channel catch-up, silent, in every process", async () => {
    for (const executionOnly of [false, true]) {
      const { shell } = await installed({ executionOnly });
      expect(
        shell.getRecurringCheck(
          "conversation-memory:channel-action-items-catch-up",
        ),
      ).toMatchObject({
        id: "channel-action-items-catch-up",
        cadence: "daily",
        deliverAlerts: false,
        includeInInbox: false,
      });
    }
  });

  it("hears the settled corpus, new messages, finished jobs, context requests and notice clicks in the main process only", async () => {
    expect(heard((await installed()).shell)).toEqual({
      [SYSTEM_CHANNELS.startupContentSettled]: 2,
      [conversationMessageAddedChannel.name]: 1,
      [jobProgressChannel.name]: 1,
      [agentContextContract.name]: 1,
      [spaceNoticeActionContract.name]: 1,
    });
    expect(heard((await installed({ executionOnly: true })).shell)).toEqual({
      [SYSTEM_CHANNELS.startupContentSettled]: 0,
      [conversationMessageAddedChannel.name]: 0,
      [jobProgressChannel.name]: 0,
      [agentContextContract.name]: 0,
      [spaceNoticeActionContract.name]: 0,
    });
  });
});

describe("notices a channel never got", () => {
  it("reach the Inbox, in the main process only", async () => {
    const shell = createMockShell();
    await registerAll(shell, createConversationMemoryPlugins());
    shell.getInboxRegistry().finalize();
    expect(
      shell.getInboxRegistry().getSource("channel-notices")?.displayName,
    ).toBe("Channel notices");

    const worker = createMockShell();
    await registerAll(worker, createConversationMemoryPlugins(), {
      executionOnly: true,
    });
    worker.getInboxRegistry().finalize();
    expect(worker.getInboxRegistry().getSource("channel-notices")).toBe(
      undefined,
    );
  });

  it("can be opened in Memory once Studio has the page", async () => {
    const shell = createMockShell();
    shell
      .getMessageBus()
      .subscribe<{ id: string }, { workspaceUrl: string }>(
        studioWorkspaceRegisterContract.name,
        async () => ({
          success: true,
          data: { workspaceUrl: "/studio/workspaces/memory" },
        }),
      );
    const plugins = createConversationMemoryPlugins();
    await registerAll(shell, plugins);
    const followUps = shell.getInboxFollowUpRegistry();
    followUps.finalize();
    const untold = {
      sourceId: "channel-notices",
      actor: { permissionLevel: "admin" as const },
      item: {
        id: "40-45@room",
        title: "#product was not told about 2 entries",
        receivedAt: "2026-11-28T14:03:00.000Z",
        urgency: "normal" as const,
        followUps: [
          {
            kind: "open-in-memory",
            context: { channel: "discord:guild:product", selected: "d-1" },
          },
        ],
        actions: [],
      },
    };

    // Studio has no Memory page yet, so there is nowhere to open.
    expect(await followUps.resolve(untold)).toEqual([]);

    for (const plugin of plugins) await plugin.ready?.();

    expect(await followUps.resolve(untold)).toEqual([
      {
        kind: "open-in-memory",
        label: "Open in Memory",
        href: "/studio/workspaces/memory?channel=discord%3Aguild%3Aproduct&selected=d-1",
      },
    ]);
  });
});

describe("the Memory page in Studio", () => {
  async function studio(options: { executionOnly?: boolean } = {}): Promise<{
    plugins: Plugin[];
    events: string[];
  }> {
    const shell = createMockShell();
    const events: string[] = [];
    const bus = shell.getMessageBus();
    bus.subscribe<{ id: string }, { workspaceUrl: string }>(
      studioWorkspaceRegisterContract.name,
      async (message) => {
        events.push(`workspace ${message.payload.id}`);
        return {
          success: true,
          data: { workspaceUrl: `/studio/workspaces/${message.payload.id}` },
        };
      },
    );
    bus.subscribe<{ workspaceId: string }>(
      studioWorkspaceUnregisterContract.name,
      async (message) => {
        events.push(`unregister ${message.payload.workspaceId}`);
        return { success: true };
      },
    );
    const plugins = createConversationMemoryPlugins();
    await registerAll(shell, plugins, options);
    return { plugins, events };
  }

  it("is shown once the brain is ready and taken off when it shuts down", async () => {
    const brain = await studio();
    expect(brain.events).toEqual([]);

    for (const plugin of brain.plugins) await plugin.ready?.();
    for (const plugin of brain.plugins) await plugin.shutdown?.();

    expect(brain.events).toEqual([
      "workspace conversation-memory:memory",
      "unregister conversation-memory:memory",
    ]);
  });

  it("is not registered by a worker, which serves no Studio", async () => {
    const worker = await studio({ executionOnly: true });

    for (const plugin of worker.plugins) await plugin.ready?.();
    for (const plugin of worker.plugins) await plugin.shutdown?.();

    expect(worker.events).toEqual([]);
  });
});

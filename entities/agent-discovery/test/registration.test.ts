import { describe, expect, it } from "bun:test";
import {
  atprotoBrainCardConflictChannel,
  atprotoBrainCardDiscoveredChannel,
  atprotoBrainCardUnavailableChannel,
  atprotoBrainDiscoveredChannel,
} from "@brains/atproto-contracts";
import {
  SYSTEM_CHANNELS,
  dashboardWidgetRegisterContract,
  type Plugin,
  type PluginCapabilities,
} from "@brains/plugins";
import {
  createMockShell,
  type MockShell,
  registerAll,
  isDeclaredEntityType,
} from "@brains/plugins/test";
import type { AgentDiscoveryCompositeConfigInput } from "../src";
import { getAgentDiscoveryInstructions } from "../src/lib/agent-instructions";
import { SHARED_COPY_INSTRUCTIONS } from "../src/schemas/shared-copy";
import { createAgentDiscoveryPlugins } from "./agent-discovery-plugins";

interface Installed {
  shell: MockShell;
  plugins: Plugin[];
  capabilities: PluginCapabilities[];
  evals: string[];
  widgets: string[];
}

async function installed(
  config: AgentDiscoveryCompositeConfigInput = {},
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
  const plugins = createAgentDiscoveryPlugins(config);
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
      atprotoBrainCardDiscoveredChannel.name,
      atprotoBrainCardUnavailableChannel.name,
      atprotoBrainDiscoveredChannel.name,
      atprotoBrainCardConflictChannel.name,
    ].map((channel) => [channel, bus.getHandlerCount(channel)]),
  );
}

/** A registered check's schedule, by its full id. */
function check(shell: MockShell, id: string): unknown {
  const found = shell.getRecurringCheck(id);
  return (
    found && {
      cadence: found.cadence,
      deliverAlerts: found.deliverAlerts,
      includeInInbox: found.includeInInbox,
    }
  );
}

/**
 * What the agents capability registers, pinned as its three classes
 * registered it: the agent type's plugin agent-discovery (which the
 * organization site depends on, and whose templates, data sources and
 * widgets sites and the Dashboard name), the agent tools service agent, and
 * the skill type's plugin skill. Brains read agents and skills by their
 * types, the agent:generation job creates an agent from its card, and the
 * atproto plugin's card events reach the directory through these channels.
 */
describe("the agents capability's registered surface", () => {
  it("is the agent-discovery and skill services beside their types and the agent service, with the agent tools", async () => {
    const { plugins, capabilities } = await installed();
    expect(
      plugins.map(({ id, type, packageName, dependencies }) => [
        id,
        type,
        packageName,
        dependencies ?? [],
      ]),
    ).toEqual([
      // The agent-discovery and skill classes registered their types inside
      // themselves; each type now installs as its own plugin, apart from its
      // service, which keeps the class's id.
      ["agent-entity", "entity", "@brains/agent-discovery", []],
      ["agent-discovery", "service", "@brains/agent-discovery", []],
      ["agent", "service", "@brains/agent-discovery", []],
      ["skill-entity", "entity", "@brains/agent-discovery", []],
      ["skill", "service", "@brains/agent-discovery", []],
      ["shared-copy", "entity", "@brains/agent-discovery", []],
      ["shared-copies", "service", "@brains/agent-discovery", []],
    ]);
    expect(
      capabilities.flatMap(({ tools }) =>
        tools.map(({ name, visibility }) => [name, visibility]),
      ),
    ).toEqual([
      ["agent_connect", "trusted"],
      ["agent_scan_directories", "trusted"],
      ["agent_set_standing", "admin"],
      ["agent_shared_entities", "admin"],
      ["network_ask", "public"],
    ]);
    expect(capabilities.flatMap(({ resources }) => resources)).toEqual([]);
    expect(
      capabilities.flatMap(({ instructions }) =>
        instructions === undefined ? [] : [instructions],
      ),
    ).toEqual([
      [
        getAgentDiscoveryInstructions(),
        "Agent approval/archive is agent_set_standing with contact approved or archived; an agent's status field shows it and does not decide it.",
      ].join("\n"),
      SHARED_COPY_INSTRUCTIONS,
    ]);
    for (const plugin of plugins) {
      expect(plugin.getWebRoutes?.() ?? []).toEqual([]);
      expect(plugin.getApiRoutes?.() ?? []).toEqual([]);
    }
  });

  it("registers the agent and skill types as system types, with no action policy of their own", async () => {
    const { shell, plugins } = await installed();
    const registry = shell.getEntityRegistry();
    expect(registry.getAllEntityTypes()).toEqual([
      "agent",
      "skill",
      "shared-copy",
    ]);
    // A copy of a peer's entity: content, kept in the database alone.
    expect(registry.getEntityTypeConfig("shared-copy")).toMatchObject({
      classification: "content",
      contentRepo: false,
      projectionSource: false,
    });
    expect(registry.getEntityTypeConfig("agent")).toMatchObject({
      classification: "system",
      projectionSourceRole: "supporting",
      retiredFields: [
        "cardObservedAt",
        "cardLastCheckedAt",
        "a2aEndpoint",
        "did",
        "anchorDid",
        "cardCid",
        "cardLastError",
        "cardFailureCount",
        "cardUnavailableAt",
        "cardStaleAfter",
      ],
    });
    expect(registry.getEntityTypeConfig("skill")).toMatchObject({
      classification: "system",
      projectionSource: false,
      projectionSourceRole: "excluded",
    });
    // A skill takes the visibility of what it was built from: one built from
    // shared content is shared, so skills have no pinned visibility.
    expect(registry.getEntityTypeConfig("skill").fixedVisibility).toBe(
      undefined,
    );
    // Neither type adds a rule to the brain's action policy.
    expect(
      plugins.flatMap((plugin) =>
        isDeclaredEntityType(plugin) && plugin.entityActionPolicy
          ? [plugin.entityActionPolicy]
          : [],
      ),
    ).toEqual([]);
  });

  it("registers its templates, data sources and generation job in every process", async () => {
    for (const executionOnly of [false, true]) {
      const { shell } = await installed({}, { executionOnly });
      expect([...shell.getTemplates().keys()].sort()).toEqual([
        "agent-discovery:agent-detail",
        "agent-discovery:agent-list",
        "agent-discovery:proximity-map",
        "skill:skill-derivation",
      ]);
      expect(
        shell
          .getDataSourceRegistry()
          .list()
          .map(({ id }) => id)
          .sort(),
      ).toEqual(["agent-discovery:entities", "agent-discovery:proximity-map"]);
      expect(shell.getJobQueueService().getRegisteredTypes()).toEqual([
        "agent:generation",
      ]);
    }
  });

  it("derives skills by the skill-derivation rule only with derivation on", async () => {
    expect(
      (await installed()).capabilities.flatMap(({ projectionRules }) =>
        (projectionRules ?? []).map(({ id }) => id),
      ),
    ).toEqual(["skill-derivation", "skill-derivation-shared"]);
    expect(
      (await installed({ enableSkillDerivation: false })).capabilities.flatMap(
        ({ projectionRules }) => (projectionRules ?? []).map(({ id }) => id),
      ),
    ).toEqual([]);
  });

  it("registers the skill eval and its three widgets in the main process only", async () => {
    const main = await installed();
    expect(main.evals).toEqual(["skill:deriveSkills"]);
    expect(main.widgets).toEqual([
      "agent-discovery:agent-network",
      "agent-discovery:agent-proximity",
      "skill:skills",
    ]);
    const worker = await installed({}, { executionOnly: true });
    expect(worker.evals).toEqual([]);
    expect(worker.widgets).toEqual([]);
  });

  it("refreshes cards and scans directories daily, alerting on new agents only when asked", async () => {
    for (const executionOnly of [false, true]) {
      const { shell } = await installed({}, { executionOnly });
      expect(check(shell, "agent-discovery:agent-card-refresh")).toEqual({
        cadence: "daily",
        deliverAlerts: false,
        includeInInbox: undefined,
      });
      expect(check(shell, "agent:directory-scan")).toEqual({
        cadence: "daily",
        deliverAlerts: false,
        includeInInbox: undefined,
      });
    }
    expect(
      check(
        (await installed({ notifyOnNewAgents: true })).shell,
        "agent:directory-scan",
      ),
    ).toEqual({
      cadence: "daily",
      deliverAlerts: true,
      includeInInbox: undefined,
    });
  });

  it("purges the retired network-piece type on every registration, in every process", async () => {
    for (const executionOnly of [false, true]) {
      const purged: string[] = [];
      // Each boot registers the package again.
      for (const boot of [1, 2]) {
        const shell = createMockShell();
        shell.getEntityService().purgeEntityType = async (
          entityType: string,
        ): Promise<number> => {
          purged.push(entityType);
          return 0;
        };
        for (const plugin of createAgentDiscoveryPlugins())
          await plugin.register(
            shell,
            executionOnly ? { executionOnly: true } : undefined,
          );
        expect(purged).toEqual(Array<string>(boot).fill("network-piece"));
      }
    }
  });

  it("offers the agent sightings Inbox source", async () => {
    const { shell } = await installed();
    const inbox = shell.getInboxRegistry();
    inbox.finalize();
    expect(inbox.listSources().map(({ sourceId }) => sourceId)).toEqual([
      "agent-sightings",
    ]);
  });

  it("hears the atproto card events in the main process only", async () => {
    expect(heard((await installed()).shell)).toEqual({
      [atprotoBrainCardDiscoveredChannel.name]: 1,
      [atprotoBrainCardUnavailableChannel.name]: 1,
      [atprotoBrainDiscoveredChannel.name]: 1,
      [atprotoBrainCardConflictChannel.name]: 1,
    });
    expect(heard((await installed({}, { executionOnly: true })).shell)).toEqual(
      {
        [atprotoBrainCardDiscoveredChannel.name]: 0,
        [atprotoBrainCardUnavailableChannel.name]: 0,
        [atprotoBrainDiscoveredChannel.name]: 0,
        [atprotoBrainCardConflictChannel.name]: 0,
      },
    );
  });
});

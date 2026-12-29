import {
  instantiatePluginPackageDefinition,
  type Plugin,
  type PluginCapabilities,
} from "@brains/plugins";
import {
  agentDiscoveryCompositeConfigSchema,
  createAgentDiscoveryPackages,
  type AgentDiscoveryCompositeConfigInput,
  type AgentNetwork,
  type AgentToolsConfigInput,
} from "../src";
import packageJson from "../package.json";

const metadata = { name: packageJson.name, version: packageJson.version };

/** A test's peers are in no DNS; each resolves to a public address. */
export const resolvePublicHost = async (): Promise<string[]> => [
  "93.184.215.14",
];

/** The network a test hands the packages, its host names resolved without DNS. */
function testNetwork(network: AgentNetwork): AgentNetwork {
  return { resolveHostname: resolvePublicHost, ...network };
}

/** The agent type and its agent-discovery service, as the brain installs them. */
export function agentDiscoveryPlugins(network: AgentNetwork = {}): Plugin[] {
  return instantiatePluginPackageDefinition(
    createAgentDiscoveryPackages(testNetwork(network)).agentDiscovery,
    {},
    metadata,
    { pluginId: "agent-discovery", ownedTypePluginId: "agent-entity" },
  );
}

/** The agent tools service, as the brain installs it. */
export function agentToolsPlugins(
  network: AgentNetwork = {},
  config: AgentToolsConfigInput = {},
): Plugin[] {
  return instantiatePluginPackageDefinition(
    createAgentDiscoveryPackages(testNetwork(network)).agentTools,
    config,
    metadata,
    { pluginId: "agent" },
  );
}

/** The skill type and its skill service, with derivation on or off. */
export function skillPlugins(options: { derived?: boolean } = {}): Plugin[] {
  const packages = createAgentDiscoveryPackages();
  return instantiatePluginPackageDefinition(
    options.derived === false ? packages.skill : packages.derivedSkill,
    {},
    metadata,
    { pluginId: "skill", ownedTypePluginId: "skill-entity" },
  );
}

/** The shared-copy type and its service, as the brain installs them. */
export function sharedCopyPlugins(): Plugin[] {
  return instantiatePluginPackageDefinition(
    createAgentDiscoveryPackages().sharedCopies,
    {},
    metadata,
    { pluginId: "shared-copies", ownedTypePluginId: "shared-copy" },
  );
}

/** The agents capability's plugins, as the canonical brain installs them. */
export function createAgentDiscoveryPlugins(
  config: AgentDiscoveryCompositeConfigInput = {},
  network: AgentNetwork = {},
): Plugin[] {
  const { enableSkillDerivation, notifyOnNewAgents } =
    agentDiscoveryCompositeConfigSchema.parse(config);
  return [
    ...agentDiscoveryPlugins(network),
    ...agentToolsPlugins(network, { notifyOnNewAgents }),
    ...skillPlugins({ derived: enableSkillDerivation }),
    ...sharedCopyPlugins(),
  ];
}

/** Install plugins on a test harness in order; the last one's capabilities. */
export async function installAll(
  harness: { installPlugin(plugin: Plugin): Promise<PluginCapabilities> },
  plugins: readonly Plugin[],
): Promise<PluginCapabilities> {
  const installed: PluginCapabilities[] = [];
  for (const plugin of plugins)
    installed.push(await harness.installPlugin(plugin));
  const last = installed.at(-1);
  if (!last) throw new Error("Nothing was installed");
  return last;
}

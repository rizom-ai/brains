import { instantiatePluginPackageDefinition } from "@brains/plugins";
import {
  isDeclaredEntityType,
  type DeclaredEntityTypePlugin,
} from "@brains/plugins/test";
import opportunityPackage, { type OpportunityConfigInput } from "../src";

/** The entity plugin the opportunity package installs, as the canonical brain composes it. */
export function opportunityPlugin(
  config: OpportunityConfigInput = {},
): DeclaredEntityTypePlugin {
  const [plugin] = instantiatePluginPackageDefinition(
    opportunityPackage,
    config,
    { name: "@brains/opportunity", version: "0.0.0-test" },
    { pluginId: "opportunity" },
  );
  if (!isDeclaredEntityType(plugin)) {
    throw new Error("The opportunity package installs no entity plugin");
  }
  return plugin;
}

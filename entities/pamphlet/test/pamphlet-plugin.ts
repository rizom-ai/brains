import { instantiatePluginPackageDefinition } from "@brains/plugins";
import { createPamphletPackage, type PamphletPackageDeps } from "../src";
import {
  isDeclaredEntityType,
  type DeclaredEntityTypePlugin,
} from "@brains/plugins/test";

export type PamphletEntityPlugin = DeclaredEntityTypePlugin;

/** The entity plugin the pamphlet package installs, as a brain composes it. */
export function pamphletPlugin(
  deps: PamphletPackageDeps = {},
): PamphletEntityPlugin {
  const [plugin] = instantiatePluginPackageDefinition(
    createPamphletPackage(deps),
    {},
    { name: "@brains/pamphlet", version: "0.0.0-test" },
    { pluginId: "pamphlet" },
  );
  if (!isDeclaredEntityType(plugin)) {
    throw new Error("The pamphlet package installs no entity plugin");
  }
  return plugin;
}

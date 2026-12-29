import {
  instantiatePluginPackageDefinition,
  type Plugin,
} from "@brains/plugins";
import publicSpendPackage from "../src";

/** The public-spend service plugin, as the canonical brain composes it. */
export function publicSpendPlugin(): Plugin {
  const [plugin] = instantiatePluginPackageDefinition(
    publicSpendPackage,
    {},
    { name: "@brains/public-spend", version: "0.0.0-test" },
    { pluginId: "public-spend" },
  );
  if (!plugin) throw new Error("Public spend installs no plugin");
  return plugin;
}

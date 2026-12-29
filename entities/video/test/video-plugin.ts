import { instantiatePluginPackageDefinition } from "@brains/plugins";
import {
  isDeclaredEntityType,
  type DeclaredEntityTypePlugin,
} from "@brains/plugins/test";
import videoPackage from "../src";

/** The entity plugin the videos install, as the canonical brain composes it. */
export function videoPlugin(): DeclaredEntityTypePlugin {
  const [plugin] = instantiatePluginPackageDefinition(
    videoPackage,
    {},
    { name: "@brains/video", version: "0.0.0-test" },
    { pluginId: "video" },
  );
  if (!isDeclaredEntityType(plugin)) {
    throw new Error("The videos install no entity plugin");
  }
  return plugin;
}

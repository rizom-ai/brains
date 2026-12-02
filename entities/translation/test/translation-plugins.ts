import {
  instantiatePluginPackageDefinition,
  type Plugin,
} from "@brains/plugins";
import { translationPackage } from "../src";
import packageJson from "../package.json";

/** The translation package's plugins, as the canonical brain installs them. */
export function createTranslationPlugins(): Plugin[] {
  return instantiatePluginPackageDefinition(
    translationPackage,
    {},
    { name: packageJson.name, version: packageJson.version },
    { pluginId: "translation" },
  );
}

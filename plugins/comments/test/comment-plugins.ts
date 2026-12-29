import {
  instantiatePluginPackageDefinition,
  type Plugin,
} from "@brains/plugins";
import {
  isDeclaredEntityType,
  type DeclaredEntityTypePlugin,
} from "@brains/plugins/test";
import commentsPackage from "../src";
import packageJson from "../package.json";

/**
 * The comments package's plugins, as the canonical brain installs them: the
 * comment type and, apart from it, the service that keeps threads.
 */
export function createCommentPlugins(): Plugin[] {
  return instantiatePluginPackageDefinition(
    commentsPackage,
    {},
    { name: packageJson.name, version: packageJson.version },
    { pluginId: "comments" },
  );
}

/** The comment type as the installed package declares it. */
export function commentType(): {
  schema: DeclaredEntityTypePlugin["schema"];
  adapter: DeclaredEntityTypePlugin["adapter"];
} {
  const plugin = createCommentPlugins().find(
    (candidate): candidate is DeclaredEntityTypePlugin =>
      isDeclaredEntityType(candidate),
  );
  if (!plugin) throw new Error("The comments package declares no type");
  return { schema: plugin.schema, adapter: plugin.adapter };
}

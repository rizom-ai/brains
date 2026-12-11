import {
  createBuiltInStudioWorkspaceRegistration,
  instantiatePluginPackageDefinition,
  type Plugin,
} from "@brains/plugins";
import type { ServicePluginContext } from "@brains/plugins/test";
import { opportunityBoardPackage, type BoardContext } from "../src";
import packageJson from "../package.json";

/** The board's plugins, as the canonical brain installs them beside the opportunity type. */
export function createOpportunityBoardPlugins(
  config: Record<string, unknown> = {},
): Plugin[] {
  return instantiatePluginPackageDefinition(
    opportunityBoardPackage,
    config,
    { name: packageJson.name, version: packageJson.version },
    { pluginId: "opportunity-board" },
  );
}

/** The board's context over a test plugin context, as the runtime builds it. */
export function boardContextFor(context: ServicePluginContext): BoardContext {
  return {
    entityService: context.entityService,
    studio: {
      isAvailable: () => !context.executionOnly && context.studio.isAvailable(),
      source: (input) =>
        createBuiltInStudioWorkspaceRegistration({ ...input, context }),
      register: async (registration): Promise<string | undefined> => {
        const result = await context.studio.registerWorkspace(registration);
        return result === false ? undefined : result.workspaceUrl;
      },
      unregister: (workspaceId) =>
        context.studio.unregisterWorkspace(workspaceId),
    },
  };
}

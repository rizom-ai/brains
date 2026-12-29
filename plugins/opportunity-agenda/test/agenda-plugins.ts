import {
  createBuiltInStudioWorkspaceRegistration,
  instantiatePluginPackageDefinition,
  type Plugin,
} from "@brains/plugins";
import type { ServicePluginContext } from "@brains/plugins/test";
import { opportunityAgendaPackage, type AgendaContext } from "../src";
import packageJson from "../package.json";

/** The agenda's plugins, as the canonical brain installs them beside the opportunity type. */
export function createOpportunityAgendaPlugins(
  config: Record<string, unknown> = {},
): Plugin[] {
  return instantiatePluginPackageDefinition(
    opportunityAgendaPackage,
    config,
    { name: packageJson.name, version: packageJson.version },
    { pluginId: "opportunity-agenda" },
  );
}

/** The agenda's context over a test plugin context, as the runtime builds it. */
export function agendaContextFor(context: ServicePluginContext): AgendaContext {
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

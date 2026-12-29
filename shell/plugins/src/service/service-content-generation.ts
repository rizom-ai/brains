import { unscopeTemplateName } from "@brains/content-service";
import { createServiceContentTarget } from "./content-generation-target";
import type { ServicePluginContext } from "./context";
import type { ServiceCalls } from "./service-calls";
import type {
  ServiceContentGeneration,
  ServiceContentGenerationResult,
} from "./service-definition-contract";
import type { ErasedServiceTemplate } from "./service-templates";

/**
 * The `content` a tool generates with: targets for the package's own
 * generation templates, generated within the tool call that asks.
 */
export function serviceContentGeneration(
  pluginId: string,
  context: ServicePluginContext,
  generationTemplates: ReadonlyMap<string, ErasedServiceTemplate>,
  calls: ServiceCalls,
): ServiceContentGeneration<string> {
  const canGenerate = (name: string): boolean =>
    generationTemplates.get(name)?.generation !== undefined;
  return {
    target: (input) => createServiceContentTarget(input, canGenerate),
    generate: async (input): Promise<ServiceContentGenerationResult> => {
      const toolContext = calls.toolContext.getStore();
      const result = await context.content.generate({
        targets: [...input.targets],
        toolContext,
        ...(input.force !== undefined && { force: input.force }),
        ...(input.dryRun !== undefined && { dryRun: input.dryRun }),
        ...(toolContext?.signal && { signal: toolContext.signal }),
      });
      // Authors see their local template keys; the result is built typed,
      // and the public schema validates tool output, not this producer.
      return {
        ...result,
        items: result.items.map(
          ({ destination, templateName, ...decision }) => ({
            // The stored ID travels with the path so authors read output
            // back through entity readers without rebuilding an identifier.
            destination: {
              entityType: destination.entityType,
              idPath: destination.idPath,
              entityId: destination.entityId,
            },
            template: unscopeTemplateName(templateName, pluginId),
            ...decision,
          }),
        ),
      };
    },
  };
}

import { PLUGIN_CHANNELS } from "@brains/contracts";
import {
  ToolContextRoutingSchema,
  type IMCPService,
  type Prompt,
  type Resource,
  type ResourceTemplate,
  type Tool,
  type ToolContext,
} from "@brains/mcp-service";
import type { IMessageBus } from "@brains/messaging-service";
import { type Logger } from "@brains/utils/logger";
import { z } from "@brains/utils/zod";
import type { SystemServices } from "./types";
import { createSystemTools } from "./tools";
import { createSystemResources } from "./resources";
import { createSystemResourceTemplates } from "./resource-templates";
import { createSystemPrompts } from "./prompts";
import { createSystemInstructions } from "./instructions";
import { answerGenerateFromSources } from "./generate-from-sources";

const SYSTEM_ID = "system";

const systemToolExecuteSchema = z.object({
  toolName: z.string(),
  args: z.unknown(),
  ...ToolContextRoutingSchema.partial().shape,
});

function registerSkippingDuplicates<T>(
  items: T[],
  register: (item: T) => void,
  getLabel: (item: T) => string,
  noun: string,
  logger: Logger,
): void {
  for (const item of items) {
    try {
      register(item);
    } catch {
      logger.debug(
        `System ${noun} ${getLabel(item)} already registered, skipping`,
      );
    }
  }
}

/**
 * Register system tools, resources, prompts, and instructions.
 * Called from shell initialization after all plugins are registered.
 */
export function registerSystemCapabilities(
  services: SystemServices,
  mcpService: IMCPService,
  messageBus: IMessageBus,
  logger: Logger,
): () => void {
  // ── Tools ──
  const tools = createSystemTools(services);
  // A routed operation has no dedicated agent fallback. Silently skipping a
  // collision would hand its name to the wrong plugin and strand the provider.
  const routes = services.agentCapabilities?.describe("admin") ?? [];
  if (routes.length) {
    const owners = new Map(
      mcpService.listTools().map(({ tool, pluginId }) => [tool.name, pluginId]),
    );
    for (const { tool, pluginId } of routes) {
      const owner = owners.get(tool);
      if (owner)
        throw new Error(
          `Agent capability ${tool} from ${pluginId} conflicts with a tool from ${owner}`,
        );
    }
  }
  registerSkippingDuplicates<Tool>(
    tools,
    (tool) => mcpService.registerTool(SYSTEM_ID, tool),
    (tool) => tool.name,
    "tool",
    logger,
  );

  // Subscribe to tool execution (same message bus pattern as plugins)
  const unsubscribeToolExecution = messageBus.subscribe(
    PLUGIN_CHANNELS.toolExecute(SYSTEM_ID),
    async (message) => {
      const parsed = systemToolExecuteSchema.safeParse(message.payload);
      if (!parsed.success) {
        return { success: false, error: "Invalid system tool execute payload" };
      }
      const {
        toolName,
        args,
        interfaceType,
        actor,
        conversationId,
        channelId,
        userPermissionLevel,
      } = parsed.data;

      const tool = tools.find((t) => t.name === toolName);
      if (!tool) {
        return {
          success: false,
          error: `System tool not found: ${toolName}`,
        };
      }

      const toolContext: ToolContext = {
        interfaceType: interfaceType ?? "system",
        actor: actor ?? { kind: "service", serviceId: "system" },
      };
      if (conversationId) toolContext.conversationId = conversationId;
      if (channelId) toolContext.channelId = channelId;
      if (userPermissionLevel)
        toolContext.userPermissionLevel = userPermissionLevel;
      const result = await tool.handler(args, toolContext);
      return { success: true, data: result };
    },
  );

  logger.debug(`Registered ${tools.length} system tools`);

  // ── Resources ──
  const resources = createSystemResources(services);
  registerSkippingDuplicates<Resource>(
    resources,
    (resource) => mcpService.registerResource(SYSTEM_ID, resource),
    (resource) => resource.uri,
    "resource",
    logger,
  );
  logger.debug(`Registered ${resources.length} system resources`);

  // ── Resource Templates ──
  const resourceTemplates = createSystemResourceTemplates(services);
  registerSkippingDuplicates<ResourceTemplate>(
    resourceTemplates,
    (template) => mcpService.registerResourceTemplate(SYSTEM_ID, template),
    (template) => template.uriTemplate,
    "resource template",
    logger,
  );
  logger.debug(
    `Registered ${resourceTemplates.length} system resource templates`,
  );

  // ── Prompts ──
  const prompts = createSystemPrompts(services);
  registerSkippingDuplicates<Prompt>(
    prompts,
    (prompt) => mcpService.registerPrompt(SYSTEM_ID, prompt),
    (prompt) => prompt.name,
    "prompt",
    logger,
  );
  logger.debug(`Registered ${prompts.length} system prompts`);

  // ── Instructions ──
  const instructions = createSystemInstructions(services);
  try {
    mcpService.registerInstructions(SYSTEM_ID, instructions);
  } catch {
    logger.debug("System instructions already registered, skipping");
  }
  logger.debug("Registered system instructions");

  // A package without the agent's tools asks for a generation from sources.
  const stopAnswering = answerGenerateFromSources(tools, messageBus, logger);

  return (): void => {
    unsubscribeToolExecution();
    stopAnswering();
  };
}

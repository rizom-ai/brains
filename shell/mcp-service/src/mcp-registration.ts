import {
  actorRefSchema,
  createExternalActorId,
  namedBrains,
  PLUGIN_CHANNELS,
  type ActorRef,
} from "@brains/contracts";
import type { IMessageBus } from "@brains/messaging-service";
import {
  peerContentReadHere,
  trackPeerContent,
} from "@brains/operation-context";
import {
  toolSuccessSchema,
  toolErrorSchema,
  toolConfirmationSchema,
  type ToolResponse,
} from "./types";
import { PermissionService, type UserPermissionLevel } from "@brains/templates";
import { type Logger } from "@brains/utils/logger";
import type { ProgressNotification } from "@brains/utils/progress";
import { z } from "@brains/utils/zod";
import {
  McpServer,
  ResourceTemplate as MCPResourceTemplate,
} from "@modelcontextprotocol/server";
import type {
  StandardSchemaV1,
  StandardSchemaWithJSON,
  ToolAnnotations,
} from "@modelcontextprotocol/server";
import { isPlainRecord } from "@brains/utils/predicates";
import { inputCheckOf } from "./input-check";
import type {
  DirectMcpExposure,
  MCPProtocolMode,
  Prompt,
  Resource,
  ResourceTemplate,
  Tool,
} from "./types";
import { normalizeToolExecutionMessageResponse } from "./tool-response-validation";

/** The declared CLI command may differ from the scoped MCP tool's suffix. */
export const CLI_NAME_META_KEY = "rizom.ai/cliName";

const MCP_SERVER_INFO = {
  name: "brain-mcp",
  version: "1.0.0",
};

const DEFAULT_TOOL_VISIBILITY: UserPermissionLevel = "admin";
const DEFAULT_PROMPT_VISIBILITY: UserPermissionLevel = "admin";

export interface RegisteredTool {
  pluginId: string;
  tool: Tool;
}

export interface RegisteredResource {
  pluginId: string;
  resource: Resource;
}

export interface RegisteredTemplate {
  pluginId: string;
  template: ResourceTemplate;
}

export interface RegisteredPrompt {
  pluginId: string;
  prompt: Prompt;
}

export function createMcpServerInstance(): McpServer {
  return new McpServer(MCP_SERVER_INFO, {
    cacheHints: {
      "tools/list": { ttlMs: 60_000, cacheScope: "private" },
      "prompts/list": { ttlMs: 60_000, cacheScope: "private" },
      "resources/list": { ttlMs: 60_000, cacheScope: "private" },
      "resources/templates/list": {
        ttlMs: 60_000,
        cacheScope: "private",
      },
    },
  });
}

export function canExposeTool(
  permissionLevel: UserPermissionLevel,
  tool: Tool,
): boolean {
  return toolForPermission(permissionLevel, tool) !== undefined;
}

/**
 * The tool as a caller at this permission is offered it: undefined below its
 * visibility or when it offers them no input, otherwise with the input
 * narrowed to what they may send.
 */
export function toolForPermission(
  permissionLevel: UserPermissionLevel,
  tool: Tool,
  agent = false,
): Tool | undefined {
  if (
    !PermissionService.hasPermission(
      permissionLevel,
      tool.visibility ?? DEFAULT_TOOL_VISIBILITY,
    )
  ) {
    return undefined;
  }
  if (!tool.agentVariant && !tool.inputSchemaFor && !tool.descriptionFor)
    return tool;
  // Only the selected view, including its model schema, leaves the registry.
  // A summary of the full catalogue may describe operations this view omits.
  const {
    agentVariant,
    inputSchemaFor,
    descriptionFor,
    localDescription: _summary,
    agentSpecialty,
    ...common
  } = tool;
  // A full-catalogue specialty may name actions a narrower schema omits.
  // Offer that caller the projected tool directly, not a broader summary.
  const base =
    agent && permissionLevel === "admin" && agentSpecialty
      ? { ...common, agentSpecialty }
      : common;
  const variant = agent ? agentVariant?.(permissionLevel) : undefined;
  if (variant === null) return undefined;
  if (variant) return { ...base, ...variant };
  const inputSchema = inputSchemaFor
    ? inputSchemaFor(permissionLevel)
    : base.inputSchema;
  if (!inputSchema) return undefined;
  return {
    ...base,
    inputSchema,
    description: descriptionFor?.(permissionLevel) ?? base.description,
  };
}

function narrowedFor(
  tools: RegisteredTool[],
  userLevel: UserPermissionLevel,
  offered: (tool: Tool, pluginId: string) => boolean,
  agent = false,
): RegisteredTool[] {
  return tools.flatMap((entry) => {
    const tool = toolForPermission(userLevel, entry.tool, agent);
    return tool && offered(tool, entry.pluginId) ? [{ ...entry, tool }] : [];
  });
}

function getDirectMcpExposure(tool: Tool): DirectMcpExposure {
  return tool.directMcpExposure ?? "debug";
}

export function canExposeToolToAgent(
  permissionLevel: UserPermissionLevel,
  tool: Tool,
): boolean {
  return (
    tool.agentTool !== false &&
    toolForPermission(permissionLevel, tool, true) !== undefined
  );
}

/** Debug is an operator option, not a permission granted to every OAuth caller. */
export function canUseDebug(
  permissionLevel: UserPermissionLevel,
  mode: MCPProtocolMode,
): boolean {
  return mode === "debug" && permissionLevel === "admin";
}

export function canExposeToolOnProtocol(
  permissionLevel: UserPermissionLevel,
  pluginId: string,
  tool: Tool,
  mode: MCPProtocolMode,
): boolean {
  const exposure = getDirectMcpExposure(tool);
  if (exposure === "none") return false;
  // A plugin cannot opt a raw operation into the conversational surface.
  const adapter =
    pluginId === "mcp" &&
    (tool.name === "chat" || tool.name === "confirm") &&
    exposure === "basic";
  return (
    (adapter || canUseDebug(permissionLevel, mode)) &&
    canExposeTool(permissionLevel, tool)
  );
}

/** Prompt bodies can reference restricted workflows or entity names. */
export function canExposePrompt(
  permissionLevel: UserPermissionLevel,
  prompt: Prompt,
): boolean {
  return PermissionService.hasPermission(
    permissionLevel,
    prompt.visibility ?? DEFAULT_PROMPT_VISIBILITY,
  );
}

export function filterToolsForPermission(
  tools: RegisteredTool[],
  userLevel: UserPermissionLevel,
): RegisteredTool[] {
  return narrowedFor(tools, userLevel, () => true);
}

/** A tool declared to change something; an undeclared one may be a read. */
function acts(tool: Tool): boolean {
  return tool.sideEffects === "writes" || tool.sideEffects === "external";
}

/**
 * The tools an agent turn is offered. In a shared place a tool that reads is
 * offered at the place's level and one that acts at the asker's own.
 */
export function filterAgentToolsForPermission(
  tools: RegisteredTool[],
  userLevel: UserPermissionLevel,
  actorLevel: UserPermissionLevel = userLevel,
): RegisteredTool[] {
  return tools.flatMap((entry) =>
    narrowedFor(
      [entry],
      acts(entry.tool) ? actorLevel : userLevel,
      (tool) => tool.agentTool !== false,
      true,
    ),
  );
}

export function filterProtocolToolsForPermission(
  tools: RegisteredTool[],
  userLevel: UserPermissionLevel,
  mode: MCPProtocolMode,
): RegisteredTool[] {
  return narrowedFor(tools, userLevel, (tool, pluginId) =>
    canExposeToolOnProtocol(userLevel, pluginId, tool, mode),
  );
}

export function getToolAnnotations(tool: Tool): ToolAnnotations | undefined {
  if (tool.annotations) {
    return tool.annotations;
  }

  if (tool.sideEffects === "none") {
    return {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    };
  }

  if (tool.sideEffects === "writes") {
    return {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
      openWorldHint: false,
    };
  }

  if (tool.sideEffects === "external") {
    return {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: true,
    };
  }

  return undefined;
}

/** What a result says of the other brains whose content the call read. */
const sharedContentShape = {
  fromBrains: z.array(z.string()).optional(),
  sharedContent: z.string().optional(),
};

const toldResponseSchema = z.union([
  toolSuccessSchema.extend(sharedContentShape),
  toolErrorSchema.extend(sharedContentShape),
  toolConfirmationSchema.extend(sharedContentShape),
]);

/** The rule for a caller that writes from what this call returned. */
const sharedContentRule = (brains: readonly string[]): string =>
  `This uses what ${namedBrains(brains)} shared with this brain only: pass these domains as writtenFrom when you save anything written from it.`;

/** A handler already parsed its data. Advertise the output side of its schema,
 * but validate only the envelope here: transforms must not run a second time. */
function protocolOutputSchema(tool: Tool): typeof toldResponseSchema {
  if (!tool.outputSchema) return toldResponseSchema.meta({ type: "object" });
  const declared = z.union([
    toolSuccessSchema.extend({
      ...sharedContentShape,
      data: tool.outputSchema,
    }),
    toolErrorSchema.extend(sharedContentShape),
    toolConfirmationSchema.extend(sharedContentShape),
  ]);
  return toldResponseSchema.meta({
    ...z.toJSONSchema(declared, { io: "output", unrepresentable: "any" }),
    type: "object",
  });
}

/**
 * The protocol checks a call against the tool's schema, but the tool parses
 * its own input: the call is checked without transforms and passed on as
 * sent. The listed schema is still the tool's own.
 */
function protocolInputSchema(
  tool: Tool,
): StandardSchemaWithJSON<Record<string, unknown>> {
  const schema = z.strictObject(tool.inputSchema);
  const check = inputCheckOf(schema)["~standard"];
  return {
    "~standard": {
      ...schema["~standard"],
      validate: async (
        value,
      ): Promise<StandardSchemaV1.Result<Record<string, unknown>>> => {
        const result = await check.validate(value);
        if (result.issues) return { issues: result.issues };
        return isPlainRecord(value)
          ? { value }
          : { issues: [{ message: "Expected an object" }] };
      },
    },
  };
}

export function registerToolOnServer(
  server: McpServer,
  pluginId: string,
  registered: Tool,
  messageBus: IMessageBus,
  logger: Logger,
  permissionLevel: UserPermissionLevel,
  configuredIsAnchor = false,
): void {
  const offered = toolForPermission(permissionLevel, registered);
  if (!offered) return;
  const tool = offered;
  server.registerTool(
    tool.name,
    {
      description: tool.description,
      inputSchema: protocolInputSchema(tool),
      outputSchema: protocolOutputSchema(tool),
      annotations: getToolAnnotations(tool) ?? {},
      ...(tool.cli && { _meta: { [CLI_NAME_META_KEY]: tool.cli.name } }),
    },
    async (params, ctx) => {
      const interfaceType = ctx.mcpReq._meta?.["interfaceType"] ?? "mcp";
      const verifiedSubject = ctx.http?.authInfo?.extra?.["subject"];
      const subject =
        typeof verifiedSubject === "string" && verifiedSubject.length > 0
          ? verifiedSubject
          : undefined;
      const actor = resolveMcpActor(
        ctx.http?.authInfo?.extra?.["actor"],
        subject,
      );
      const verifiedDisplayName = ctx.http?.authInfo?.extra?.["displayName"];
      const displayName =
        typeof verifiedDisplayName === "string" &&
        verifiedDisplayName.length > 0
          ? verifiedDisplayName
          : undefined;
      const verifiedIsAnchor = ctx.http?.authInfo?.extra?.["isAnchor"];
      const isAnchor =
        typeof verifiedIsAnchor === "boolean"
          ? verifiedIsAnchor
          : configuredIsAnchor;
      const conversationId = ctx.mcpReq._meta?.["conversationId"];
      const channelId = ctx.mcpReq._meta?.["channelId"];
      const channelName = ctx.mcpReq._meta?.["channelName"];
      const progressToken = ctx.mcpReq._meta?.progressToken;

      logger.debug("MCP client metadata", {
        tool: tool.name,
        pluginId,
        interfaceType,
        actor,
        conversationId,
        channelId,
        channelName,
        progressToken,
        userPermissionLevel: permissionLevel,
      });

      try {
        // One call is a turn of its own: what it writes is written from what
        // it read, as in a chat. Its caller is told of what it read, since
        // nobody here can see what they write from it next.
        const { response, fromBrains } = await trackPeerContent(
          async () => {
            const response = await messageBus.send({
              type: PLUGIN_CHANNELS.toolExecute(pluginId),
              payload: {
                toolName: tool.name,
                args: params,
                progressToken,
                // The bus is in-process, so the owning plugin reports progress
                // straight to the calling client.
                ...(progressToken !== undefined && {
                  sendProgress: (
                    notification: ProgressNotification,
                  ): Promise<void> =>
                    ctx.mcpReq.notify({
                      method: "notifications/progress",
                      params: { progressToken, ...notification },
                    }),
                }),
                interfaceType,
                actor,
                ...(displayName ? { displayName } : {}),
                conversationId,
                channelId,
                channelName,
                userPermissionLevel: permissionLevel,
                isAnchor,
                signal: ctx.mcpReq.signal,
              },
              sender: "MCPService",
            });
            return { response, fromBrains: peerContentReadHere() };
          },
          [],
          "input",
        );
        const normalizedResponse = normalizeToolExecutionMessageResponse(
          response,
          {
            pluginId,
            toolName: tool.name,
            logger,
          },
        );

        const reply: ToolResponse = normalizedResponse.success
          ? normalizedResponse.data
          : normalizedResponse;
        const told =
          fromBrains.length > 0
            ? {
                ...reply,
                fromBrains,
                sharedContent: sharedContentRule(fromBrains),
              }
            : reply;
        return {
          ...("success" in reply && !reply.success && { isError: true }),
          structuredContent: told,
          content: [
            { type: "text" as const, text: JSON.stringify(told, null, 2) },
          ],
        };
      } catch (error) {
        logger.error(`Tool execution error for ${tool.name}`, error);
        throw error;
      }
    },
  );
}

function resolveMcpActor(
  value: unknown,
  subject: string | undefined,
): ActorRef {
  const parsed = actorRefSchema.safeParse(value);
  if (parsed.success) return parsed.data;
  return {
    kind: "external",
    externalActorId: createExternalActorId("mcp", subject ?? "anonymous"),
  };
}

export function registerResourceOnServer(
  server: McpServer,
  resource: Resource,
): void {
  server.registerResource(
    resource.name,
    resource.uri,
    { description: resource.description, mimeType: resource.mimeType },
    async () => resource.handler(),
  );
}

export function registerResourceTemplateOnServer(
  server: McpServer,
  template: ResourceTemplate,
): void {
  const listFn = template.list;

  const sdkTemplate = new MCPResourceTemplate(template.uriTemplate, {
    list: listFn
      ? async (): Promise<{
          resources: Array<{ uri: string; name: string }>;
        }> => ({
          resources: (await listFn()).map((r) => ({
            uri: r.uri,
            name: r.name,
          })),
        })
      : undefined,
    ...(template.complete && {
      complete: Object.fromEntries(
        Object.entries(template.complete).map(([k, fn]) => [
          k,
          (
            value: string,
            context?: { arguments?: Record<string, string> },
          ): string[] | Promise<string[]> => fn(value, context),
        ]),
      ),
    }),
  });

  server.registerResource(
    template.name,
    sdkTemplate,
    { description: template.description, mimeType: template.mimeType },
    async (_uri, vars) => {
      const flatVars: Record<string, string> = {};
      for (const [k, v] of Object.entries(vars)) {
        flatVars[k] = Array.isArray(v) ? (v[0] ?? "") : v;
      }
      return template.handler(flatVars);
    },
  );
}

export function registerPromptOnServer(
  server: McpServer,
  prompt: Prompt,
): void {
  const argsSchema = Object.fromEntries(
    Object.entries(prompt.args).map(([key, arg]) => [
      key,
      arg.required
        ? z.string().describe(arg.description)
        : z.string().optional().describe(arg.description),
    ]),
  );

  server.registerPrompt(
    prompt.name,
    {
      description: prompt.description ?? "Prompt",
      argsSchema: z.object(argsSchema),
    },
    // Optional args arrive as undefined; drop them rather than declaring the
    // bag to be all-strings when it is not.
    async (args) =>
      prompt.handler(
        Object.fromEntries(
          Object.entries(args).filter(
            (entry): entry is [string, string] => typeof entry[1] === "string",
          ),
        ),
      ),
  );
}

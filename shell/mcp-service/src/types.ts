import type { McpServer } from "@modelcontextprotocol/server";
import { type ProgressNotification } from "@brains/utils/progress";
import { z, type ZodRawShape } from "@brains/utils/zod";
import {
  actorRefSchema,
  type ActorRef,
  type AnswerReaders,
} from "@brains/contracts";
import type { UserPermissionLevel } from "@brains/templates";
// Re-exported beside ToolVisibility so consumers can validate an untrusted
// permission level without reaching past mcp-service for the schema.
export { UserPermissionLevelSchema as ToolVisibilitySchema } from "@brains/templates";

/**
 * Tool visibility levels for permission control
 * Uses the same levels as UserPermissionLevel for consistency
 */
export type ToolVisibility = UserPermissionLevel;

/**
 * Tool execution context
 * Provides progress reporting and routing metadata
 */
export interface ToolContext {
  // Progress reporting
  progressToken?: string | number;
  sendProgress?: (notification: ProgressNotification) => Promise<void>;
  /** Cancellation for the active request; handlers may opt in. */
  signal?: AbortSignal;

  // Routing metadata for job creation (required for proper context propagation)
  interfaceType: string; // Which interface called the tool (e.g., "mcp", "cli", "matrix")
  /**
   * The installed interface the call came through, its plugin id, when the
   * caller says. Jobs the tool starts carry it so their progress goes back
   * to that interface even when another one shares its channel type.
   */
  interfaceId?: string;
  actor: ActorRef; // Verified user, external, agent, or service actor
  displayName?: string; // Authenticated user's display name when resolved
  conversationId?: string; // Durable conversation/session id for conversation-scoped tools when available
  channelId?: string; // Transport channel/room context (for Matrix, etc.)
  channelName?: string; // Human-readable channel name (for display)
  runId?: string; // Runtime workflow/playbook run context when available
  playbookStep?: string; // Host-bound step explicitly selected on an approval
  toolCallId?: string; // AI SDK tool call id when invoked by an agent
  /** In-process only: agent proposals and their replays must use the peer
   * message approval gate. Never supplied by a model or direct tool client. */
  peerMessageReview?: true;
  /** In-process only: a confirmed retry may replace only this exact failure. */
  reviewedFailure?: { entityType: string; id: string; proof: string };
  /** What the call may read and show: the caller's permission level, or a
   *  shared place's when that is lower. Tools that read/write entities use this
   *  to derive the content-visibility scope they are allowed to see. */
  userPermissionLevel?: UserPermissionLevel;
  /** The caller's own level when the answer appears in a shared place. Only
   *  leave to act goes by it, through actingPermissionLevel: never read or show
   *  content with it. */
  actorPermissionLevel?: UserPermissionLevel;
  /** The people group everyone who reads the answer is in. The brain's own
   *  read tools then also show what is shared with that group. */
  readerGroupId?: string;
  /** Nobody but the asker reads the answer, as the interface said. Absent
   *  means it may be read by others: only the brain's own read and update
   *  tools go by it, to reach what is kept for the asker's groups. */
  onlyAskerReads?: true;
  /** Who reads what the turn says, as far as the interface said. Kept with
   *  the jobs a tool starts, so a late result reaches nobody else. */
  readers?: AnswerReaders;
  /** In-process only, beside onlyAskerReads: told the groups whose own
   *  records a tool read, so that what the turn says stays with them. */
  noteGroupRecords?: (groupIds: readonly string[]) => void;
  /** In-process only: prefer linkable pages among already public search hits
   * when a visitor asks for a source. Never an input or an access check. */
  isGuestPage?: (entity: unknown) => boolean;
  /** Whether the authenticated caller is the brain's configured Anchor. */
  isAnchor?: boolean;
}

interface ToolContextRoutingFields {
  interfaceType: z.ZodString;
  interfaceId: z.ZodOptional<z.ZodString>;
  actor: typeof actorRefSchema;
  displayName: z.ZodOptional<z.ZodString>;
  conversationId: z.ZodOptional<z.ZodString>;
  channelId: z.ZodOptional<z.ZodString>;
  channelName: z.ZodOptional<z.ZodString>;
  runId: z.ZodOptional<z.ZodString>;
  toolCallId: z.ZodOptional<z.ZodString>;
  userPermissionLevel: z.ZodOptional<
    z.ZodEnum<{
      admin: "admin";
      trusted: "trusted";
      public: "public";
    }>
  >;
  isAnchor: z.ZodOptional<z.ZodBoolean>;
}

interface ToolContextRoutingSchemaShape
  extends ZodRawShape, ToolContextRoutingFields {}

/**
 * Schema for ToolContext routing metadata
 * Used to validate routing information in tool execution requests
 */
export const ToolContextRoutingSchema: z.ZodObject<ToolContextRoutingSchemaShape> =
  z.object({
    interfaceType: z.string(),
    interfaceId: z.string().optional(),
    actor: actorRefSchema,
    displayName: z.string().optional(),
    conversationId: z.string().optional(),
    channelId: z.string().optional(),
    channelName: z.string().optional(),
    runId: z.string().optional(),
    toolCallId: z.string().optional(),
    userPermissionLevel: z.enum(["admin", "trusted", "public"]).optional(),
    isAnchor: z.boolean().optional(),
  });

type SendProgress = (notification: ProgressNotification) => Promise<void>;

interface ToolExecuteFields {
  toolName: z.ZodString;
  args: z.ZodUnknown;
  progressToken: z.ZodOptional<z.ZodUnion<readonly [z.ZodString, z.ZodNumber]>>;
  sendProgress: z.ZodOptional<z.ZodCustom<SendProgress, SendProgress>>;
  signal: z.ZodOptional<z.ZodCustom<AbortSignal, AbortSignal>>;
}

/** The fields as a plain shape: an interface's index signature would erase them. */
type ToolExecuteRequestSchemaShape = {
  [
    K in keyof (ToolContextRoutingFields & ToolExecuteFields)
  ]: (ToolContextRoutingFields & ToolExecuteFields)[K];
};

/**
 * What the bus carries to the plugin that owns a tool: the tool and its
 * arguments, who is calling from where, and how the call reports progress
 * and is cancelled. The one shape both senders build and every plugin parses.
 */
export const toolExecuteRequestSchema: z.ZodObject<ToolExecuteRequestSchemaShape> =
  z.object({
    ...ToolContextRoutingSchema.shape,
    toolName: z.string(),
    args: z.unknown(),
    progressToken: z.union([z.string(), z.number()]).optional(),
    sendProgress: z
      .custom<SendProgress>((value) => typeof value === "function")
      .optional(),
    signal: z
      .custom<AbortSignal>((value) => value instanceof AbortSignal)
      .optional(),
  });

export type ToolExecuteRequest = z.input<typeof toolExecuteRequestSchema>;

/**
 * Success response schema
 */
export const toolSuccessSchema: z.ZodObject<
  {
    success: z.ZodLiteral<true>;
    data: z.ZodOptional<z.ZodUnknown>;
    message: z.ZodOptional<z.ZodString>;
    completionDetail: z.ZodOptional<z.ZodString>;
    cached: z.ZodOptional<z.ZodLiteral<true>>;
  },
  z.core.$strict
> = z.strictObject({
  success: z.literal(true),
  data: z.unknown().optional(),
  message: z.string().optional(),
  /** What a confirmed action verified, shown after its completion summary. */
  completionDetail: z.string().optional(),
  cached: z.literal(true).optional(),
});

export type ToolSuccessResponse = z.output<typeof toolSuccessSchema>;

/**
 * Error response schema
 */
export const toolErrorSchema: z.ZodObject<
  {
    success: z.ZodLiteral<false>;
    error: z.ZodString;
    code: z.ZodOptional<z.ZodString>;
  },
  z.core.$strict
> = z.strictObject({
  success: z.literal(false),
  error: z.string(),
  code: z.string().optional(),
});

export type ToolErrorResponse = z.output<typeof toolErrorSchema>;

/**
 * Confirmation response schema
 * Tools return this when an operation needs user approval.
 * The agent service detects this shape and enters the confirmation flow.
 */
const confirmationRequestSchema: z.ZodObject<
  {
    needsConfirmation: z.ZodLiteral<true>;
    toolName: z.ZodString;
    summary: z.ZodString;
    completionSummary: z.ZodOptional<z.ZodString>;
    preview: z.ZodOptional<z.ZodString>;
    text: z.ZodOptional<z.ZodString>;
    args: z.ZodUnknown;
  },
  z.core.$strict
> = z.strictObject({
  needsConfirmation: z.literal(true),
  toolName: z.string(),
  summary: z.string(),
  completionSummary: z.string().optional(),
  preview: z.string().optional(),
  /** The reply a chat turn wrote alongside the request it awaits. */
  text: z.string().optional(),
  args: z.unknown(),
});

/** A conversational turn may request several independent decisions, including
 *  follow-ups to a decision that was just resolved. Direct tools ask once. */
export const toolConfirmationSchema: z.ZodObject<
  typeof confirmationRequestSchema.shape & {
    additionalConfirmations: z.ZodOptional<
      z.ZodArray<typeof confirmationRequestSchema>
    >;
    approvalState: z.ZodOptional<
      z.ZodEnum<{ approved: "approved"; cancelled: "cancelled" }>
    >;
  },
  z.core.$strict
> = confirmationRequestSchema.extend({
  additionalConfirmations: z.array(confirmationRequestSchema).min(1).optional(),
  approvalState: z.enum(["approved", "cancelled"]).optional(),
});

export type ToolConfirmation = z.output<typeof toolConfirmationSchema>;

/**
 * Standardized tool response schema
 * All tools return one of: success, error, or confirmation request.
 */
export const toolResponseSchema: z.ZodUnion<
  readonly [
    typeof toolSuccessSchema,
    typeof toolErrorSchema,
    typeof toolConfirmationSchema,
  ]
> = z.union([toolSuccessSchema, toolErrorSchema, toolConfirmationSchema]);

export type ToolResponse = z.output<typeof toolResponseSchema>;

export type ToolSideEffects = "none" | "writes" | "external";
export type DirectMcpExposure = "none" | "basic" | "debug";
export type ToolInputSchema = ZodRawShape;
export type ToolOutputSchema = z.ZodType;
export type MCPProtocolMode = "basic" | "debug";

/**
 * MCP protocol hints a tool advertises to external clients. Restated from
 * the MCP SDK so a tool's public type does not import the server SDK, whose
 * declarations need Node; test/tool-annotations-soundness.ts keeps the two
 * assignable both ways.
 */
export interface ToolAnnotations {
  title?: string | undefined;
  readOnlyHint?: boolean | undefined;
  destructiveHint?: boolean | undefined;
  idempotentHint?: boolean | undefined;
  openWorldHint?: boolean | undefined;
}

/**
 * Tool definition
 * @template TOutput - The output type, defaults to ToolResponse for backward compatibility
 */
export interface Tool<TOutput = ToolResponse> {
  name: string;
  description: string;
  /** Shorter guidance for local member models, for this exact tool view only. */
  localDescription?: string;
  inputSchema: ToolInputSchema;
  /**
   * The input a caller at this permission is offered, where it is narrower
   * than inputSchema, such as only the actions they may run; undefined when
   * there is nothing they may run, so the tool is not offered. Offering is
   * not leave to run: the handler checks the caller again.
   */
  inputSchemaFor?: (level: UserPermissionLevel) => ToolInputSchema | undefined;
  /** Keep a catalogue in the description aligned with the caller's input choices. */
  descriptionFor?: (level: UserPermissionLevel) => string;
  outputSchema?: ToolOutputSchema; // Optional: Zod schema for type-safe outputs
  handler: (input: unknown, context: ToolContext) => Promise<TOutput>;
  visibility?: ToolVisibility; // Default: "admin" for safety - only explicitly marked tools are public
  /** Declares whether this tool is safe to repeat/cache within one model turn. Undefined defaults to not cacheable. */
  sideEffects?: ToolSideEffects;
  /**
   * What the tool reads goes on without a write in the turn, such as the
   * progress of a job. A repeated call in one turn reads it again, and so does
   * any other read after it.
   */
  changesByItself?: true;
  /**
   * The tool reads and shows at userPermissionLevel and authorizes with
   * actingPermissionLevel, so in a shared place it runs as it is. Without this,
   * a call that needs more than the place may see reports only whether it ran.
   */
  keepsToPlace?: true;
  /** Whether the LLM agent may receive this tool in its callable tool set. Defaults to true. */
  agentTool?: boolean;
  /** Short purpose shown in place of the full schema until the model requests it. */
  agentSpecialty?: string;
  /** A model may request a short final reply on this outcome of a standalone task. */
  agentReceipt?: "success" | "denial";
  /** Optional request check for the chat agent, evaluated on the original
   * turn independently of the tool choice. Not a permission or confirmation. */
  agentRequest?: (input: Record<string, unknown>) => string | undefined;
  /** A different catalogue for the agent. Undefined keeps the direct view;
   * null hides the tool when all permitted operations have other routes. */
  agentVariant?: (
    level: UserPermissionLevel,
  ) =>
    | Pick<
        Tool<TOutput>,
        | "inputSchema"
        | "description"
        | "handler"
        | "modelInput"
        | "agentRequest"
      >
    | null
    | undefined;
  /**
   * Whether the tool can serve a call by a caller of this level now, such as
   * asking peers when the caller may see some to ask; checked as each agent turn starts, and the agent
   * is not offered the tool while it resolves false. Absent: always.
   */
  isAvailable?: (callerLevel: UserPermissionLevel) => Promise<boolean>;
  /**
   * What the agent is offered in this conversation as a turn starts, where
   * that is narrower than the tool, such as no way to advance a guide that is
   * not open. Undefined, or a failed read, offers the tool as it is. Offering
   * is not leave to run: the handler validates the full input again.
   */
  turnView?: (turn: {
    conversationId: string;
    callerLevel: UserPermissionLevel;
  }) => Promise<Pick<Tool, "description" | "inputSchema"> | undefined>;
  /** Defaults to Admin debug. Only the MCP chat and confirm adapters may use basic exposure. */
  directMcpExposure?: DirectMcpExposure;
  /** MCP protocol annotations advertised to external clients. Derived from sideEffects when omitted. */
  annotations?: ToolAnnotations;
  /**
   * The input a model held to strict tools writes, when strict mode cannot
   * hold inputSchema: a shape read from the brain's state as the tool list
   * is sent, and how a call in it becomes this tool's input, which
   * inputSchema then validates. Other models, and an absent modelInput,
   * write inputSchema.
   */
  modelInput?: {
    /**
     * Reads what inputSchema is built from, such as groupings the brain
     * loads only when asked, before the tool list is sent.
     */
    prepare?: () => Promise<void>;
    /** A projection of handler-owned schemas: check the wire shape without
     * applying their defaults, refinements or transforms before execution. */
    preserveInput?: true;
    inputSchema: () => ToolInputSchema;
    toToolInput: (input: Record<string, unknown>) => Record<string, unknown>;
  };
  /** Optional CLI metadata — makes this tool invocable as a brain CLI command */
  cli?: {
    /** CLI command name (e.g. "list", "sync", "build") */
    name: string;
  };
}

/**
 * Resource definition
 */
export interface Resource {
  uri: string;
  name: string;
  description?: string;
  mimeType?: string;
  handler: () => Promise<{
    contents: Array<{
      text: string;
      uri: string;
      mimeType?: string;
    }>;
  }>;
}

/**
 * Variables extracted from a URI template.
 * Generic parameter ensures handlers receive typed vars, not loose index signatures.
 */
export type ResourceVars<K extends string = string> = { [P in K]: string };

/**
 * A parameterized resource with URI template (e.g. "entity://{type}/{id}")
 */
export interface ResourceTemplate<K extends string = string> {
  name: string;
  uriTemplate: string;
  description?: string;
  mimeType?: string;
  /** List all concrete resources matching this template (for resources/list) */
  list?: () => Promise<Array<{ uri: string; name: string }>>;
  /** Autocomplete values for template variables (populates client selectors) */
  complete?: Record<
    K,
    (
      value: string,
      context?: { arguments?: Partial<ResourceVars<K>> },
    ) => string[] | Promise<string[]>
  >;
  /** Read a single resource by resolved template variables */
  handler: (vars: ResourceVars<K>) => Promise<{
    contents: Array<{ text: string; uri: string; mimeType?: string }>;
  }>;
}

/**
 * An MCP prompt — parameterized message template for client prompt pickers
 */
export interface Prompt {
  name: string;
  description?: string;
  args: Record<string, { description: string; required?: boolean }>;
  handler: (args: Record<string, string>) => Promise<{
    messages: Array<{
      role: "user" | "assistant";
      content: { type: "text"; text: string };
    }>;
  }>;
  /** Minimum visibility within the Admin debug surface. */
  visibility?: ToolVisibility;
}

/**
 * Minimal interface exposed to transport layers
 * Only provides what's needed to connect transports to the MCP server
 */
export interface IMCPTransport {
  /**
   * Get the underlying MCP server for transport layers to connect to
   * Transport layers should import McpServer from @modelcontextprotocol/server directly
   */
  getMcpServer(): McpServer;

  /**
   * Create a fresh MCP server instance with all registered tools/resources.
   * Stateless HTTP invokes this for every authenticated request.
   */
  createMcpServer(permissionLevel?: UserPermissionLevel): McpServer;

  /**
   * Set the permission level for this transport
   */
  setPermissionLevel(level: UserPermissionLevel): void;

  /** Set whether the transport's configured caller is the brain Anchor. */
  setAnchorStatus?(isAnchor: boolean): void;

  /** Select which registered tools are exposed on the external MCP protocol server. */
  setProtocolMode(mode: MCPProtocolMode): void;
}

/**
 * Full MCP Service interface for managing tool and resource registration
 * Extends the transport interface with registration capabilities
 */
export interface IMCPService extends IMCPTransport {
  /**
   * Register a tool with the MCP server
   */
  registerTool(pluginId: string, tool: Tool): void;

  /**
   * Register a resource with the MCP server
   */
  registerResource(pluginId: string, resource: Resource): void;

  /**
   * Register a resource template with parameterized URI
   */
  registerResourceTemplate<K extends string = string>(
    pluginId: string,
    template: ResourceTemplate<K>,
  ): void;

  /**
   * Register an MCP prompt
   */
  registerPrompt(pluginId: string, prompt: Prompt): void;

  /**
   * List all registered tools
   */
  listTools(): Array<{ pluginId: string; tool: Tool }>;

  /**
   * List tools that have CLI metadata (invocable as brain CLI commands)
   */
  getCliTools(): Array<{ pluginId: string; tool: Tool }>;

  /**
   * List tools filtered by user permission level
   */
  listToolsForPermissionLevel(
    userLevel: UserPermissionLevel,
  ): Array<{ pluginId: string; tool: Tool }>;

  /**
   * List agent-visible tools filtered by user permission level. In a shared
   * place that is what the place may read, and `actorLevel` is the asker's
   * own: the tools that act are offered at it.
   */
  listAgentToolsForPermissionLevel(
    userLevel: UserPermissionLevel,
    actorLevel?: UserPermissionLevel,
  ): Array<{ pluginId: string; tool: Tool }>;

  /**
   * List protocol-visible tools filtered by user permission level and protocol mode
   */
  listProtocolToolsForPermissionLevel(
    userLevel: UserPermissionLevel,
    mode: MCPProtocolMode,
  ): Array<{ pluginId: string; tool: Tool }>;

  /**
   * List all registered resources
   */
  listResources(): Array<{ pluginId: string; resource: Resource }>;

  /**
   * Register behavioral instructions from a plugin for the agent system prompt
   */
  registerInstructions(pluginId: string, instructions: string): void;

  /** Remove every tool, resource, prompt, and instruction owned by a plugin. */
  unregisterPlugin?(pluginId: string): void;

  /**
   * Get all registered plugin instructions
   */
  getInstructions(): string[];
}

/**
 * Tool registration info
 */
export interface ToolInfo {
  name: string;
  description: string;
  pluginId: string;
}

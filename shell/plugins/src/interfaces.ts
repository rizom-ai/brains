import { z } from "@brains/utils/zod";
import type {
  EntityActionPolicyConfig,
  UserPermissionLevel,
} from "@brains/templates";
import type { CapacityReport, DefaultQueryResponse } from "@brains/contracts";
import type { IMessageBus } from "@brains/messaging-service";
import type { Daemon } from "./manager/daemon-types";
import type {
  CallerAuthorizer,
  IContentService,
} from "@brains/content-service";
import type { Template } from "@brains/templates";
import type { Logger } from "@brains/utils/logger";
import type {
  IEntityService,
  IEntityRegistry,
  ProjectionRuleStanding,
} from "@brains/entity-service";
import type {
  Tool,
  Resource,
  ResourceTemplate,
  Prompt,
  ToolInfo,
} from "@brains/mcp-service";
export type {
  ToolVisibility,
  DirectMcpExposure,
  ToolContext,
  ToolResponse,
  ToolConfirmation,
  Tool,
  Resource,
  ResourceTemplate,
  Prompt,
  ToolInfo,
} from "@brains/mcp-service";
export {
  toolResponseSchema,
  ToolContextRoutingSchema,
} from "@brains/mcp-service";
import type { IJobQueueService, IJobsNamespace } from "@brains/job-queue";
import type { ViewTemplateRegistry } from "@brains/templates";
import type { IConversationService } from "@brains/conversation-service";
import type { IMCPTransport } from "@brains/mcp-service";
import type { PermissionService } from "@brains/templates";
import type { DataSourceRegistry } from "@brains/entity-service";
import type { IChannelRegistry } from "./channel-registry";
import type { IInboxRegistry } from "./inbox-registry";
import type { IInboxFollowUpRegistry } from "./inbox-follow-up-registry";
import type { IOperationalHealthRegistry } from "./operational-health-registry";
import type { AccountSettingsRegistry } from "./operator/account-settings-registry";
import type { StudioWorkspaceRegistry } from "./operator/studio-workspace-registry";
import type { AuthRegistry } from "./auth-registry";
import type { AtprotoProjectionRegistry } from "@brains/atproto-contracts";
import type {
  AnchorProfile,
  BrainCharacter,
  IProfileKindRegistry,
} from "@brains/identity-service";
import type { IAgentService } from "@brains/ai-service";
import type { IAnalyticsRegistry } from "./analytics-registry";
import type { AgentCapabilityRegistry } from "./agent-capability-registry";
import type { IAttachmentsNamespace } from "./service/attachment-registry";
import type { IRecurringChecksNamespace } from "@brains/recurring-checks";
import type { IRuntimeStateNamespace } from "@brains/runtime-state";
import type { ISealingNamespace } from "./contracts/sealing";
import type { IRuntimeUploadsNamespace } from "./service/upload-registry";
import type { RuntimeReadiness } from "./contracts/runtime-health";
import type { StaticSiteOutput } from "./internal/http-host";
import type {
  ProjectionRule,
  ProjectionWaveInput,
  ProjectionWriteIntent,
} from "./entity/projection-rule";
import type {
  AIGenerationSchema,
  ImageBytes,
  ImageEditOptions,
  ImageGenerationOptions,
  ImageGenerationResult,
} from "@brains/ai-service";
import type {
  ApiRouteDefinition,
  RegisteredApiRoute,
} from "./types/api-routes";
import type {
  RegisteredWebRoute,
  WebRouteDefinition,
} from "./types/web-routes";
import type { EntityDisplayEntry } from "@brains/site-composition";
import {
  appInfoSchema,
  backgroundWorkInfoSchema,
  endpointInfoSchema,
  entityCountSchema,
  interactionInfoSchema,
  interactionKindSchema,
  interactionStatusSchema,
} from "./contracts/runtime-app-info";
import type {
  BackgroundWorkInfo,
  EndpointInfo,
  EndpointInfoInput,
  EntityCount,
  InteractionInfo,
  InteractionInfoInput,
  RuntimeAppInfo,
} from "./contracts/runtime-app-info";
import type { EvalHandler } from "./contracts/handlers";
import type {
  ContentGenerationConfig,
  GenerateContentFunction,
  GenerationStyleGuide,
} from "./contracts/generation";

export {
  appInfoSchema,
  backgroundWorkInfoSchema,
  endpointInfoSchema,
  entityCountSchema,
  interactionInfoSchema,
  interactionKindSchema,
  interactionStatusSchema,
};
export type {
  BackgroundWorkInfo,
  ContentGenerationConfig,
  EndpointInfo,
  EndpointInfoInput,
  EntityCount,
  EvalHandler,
  GenerateContentFunction,
  GenerationStyleGuide,
  InteractionInfo,
  InteractionInfoInput,
  RuntimeAppInfo,
};

/**
 * Registry interface for plugin eval handlers
 * Abstraction that allows dependency inversion - implementation lives in ai-evaluation
 */
export interface IEvalHandlerRegistry {
  register(pluginId: string, handlerId: string, handler: EvalHandler): void;
  get(pluginId: string, handlerId: string): EvalHandler | undefined;
  has(pluginId: string, handlerId: string): boolean;
  list(): Array<{ pluginId: string; handlerId: string }>;
  unregister(pluginId: string, handlerId: string): boolean;
}

/**
 * Plugin info for status display
 */
export const pluginInfoSchema: z.ZodObject<{
  id: z.ZodString;
  type: z.ZodString;
  version: z.ZodString;
  status: z.ZodString;
}> = z.object({
  id: z.string(),
  type: z.string(),
  version: z.string(),
  status: z.string(),
});

/**
 * Tool info for status display
 */
export const toolInfoSchema: z.ZodObject<{
  name: z.ZodString;
  description: z.ZodString;
}> = z.object({
  name: z.string(),
  description: z.string(),
});

/**
 * Query context for shell queries
 */
export interface QueryContext {
  userId?: string;
  conversationHistory?: string;
  messageId?: string;
  threadId?: string;
  timestamp?: string;
  [key: string]: unknown; // Allow additional properties
}

/**
 * Bounded model-as-judge request exposed to plugins.
 * Kept structural here so public plugin declarations do not import ai-service internals.
 */
export interface JudgeInput<T> {
  instruction: string;
  material: string;
  schema: AIGenerationSchema<T>;
}

/**
 * Shell interface that plugins use to access core services
 * This avoids circular dependencies between core and plugin-context
 */

export interface PluginRegistrationContext {
  /** Site/entity display metadata derived from the active site package. */
  readonly entityDisplay?: Record<string, EntityDisplayEntry>;
  /** Internal registration boundary for the supervised worker process. */
  readonly executionOnly?: boolean;
}

export interface IShell {
  // Core service accessors
  getMessageBus(): IMessageBus;
  getContentService(): IContentService;
  /** Requester authority for durable work, shared with generation. */
  getCallerAuthorizer(): CallerAuthorizer;
  getLogger(): Logger;
  getEntityService(): IEntityService;
  getEntityRegistry(): IEntityRegistry;
  getJobQueueService(): IJobQueueService;
  getRenderService(): ViewTemplateRegistry;
  getConversationService(): IConversationService;
  getMCPService(): IMCPTransport;
  listToolsForPermissionLevel(level: UserPermissionLevel): ToolInfo[];
  getPermissionService(): PermissionService;
  getDataSourceRegistry(): DataSourceRegistry;
  getAgentService(): IAgentService;
  getAttachmentRegistry(): IAttachmentsNamespace;
  getRuntimeUploadRegistry(): IRuntimeUploadsNamespace;
  getRuntimeState(): IRuntimeStateNamespace;
  /** Seals the secrets the brain stores, per purpose, with its key. */
  getSealing(): ISealingNamespace;
  getRecurringChecks(pluginId: string): IRecurringChecksNamespace;

  // Identity and Profile
  getIdentity(): BrainCharacter;
  getProfile(): AnchorProfile;
  getProfileKindRegistry(): IProfileKindRegistry;
  getChannelRegistry(): IChannelRegistry;
  getInboxRegistry(): IInboxRegistry;
  getInboxFollowUpRegistry(): IInboxFollowUpRegistry;
  getOperationalHealthRegistry(): IOperationalHealthRegistry;
  getAccountSettingsRegistry(): AccountSettingsRegistry;
  /** The brain's Studio workspaces, Studio or not. */
  getStudioWorkspaceRegistry(): StudioWorkspaceRegistry;
  getAuthRegistry(): AuthRegistry;
  getAtprotoProjectionRegistry(): AtprotoProjectionRegistry;

  // Domain — bare domain string (e.g. "yeehaa.io"), undefined for local dev
  getDomain(): string | undefined;
  getLocalSiteUrl(): string | undefined;
  shouldPreferLocalUrls(): boolean;
  isProduction(): boolean;
  /** Whether this process serves the brain's HTTP surface. */
  servesHttp(): boolean;
  /** Whether the listener explicitly binds a loopback address, not a public interface. */
  servesHttpOnLoopbackOnly(): boolean;
  /** Whether the preview, which includes drafts, opens only after a login. */
  previewRequiresLogin(): boolean;
  getThemeCSS(): string;

  // Shared conversation spaces for this brain/team
  getSpaces(): string[];

  // Data directory - where plugins should store entity files
  // Default: ./brain-data, can be overridden for evals or custom deployments
  getDataDir(): string;

  // Where the Git checkout owner listens, when this Brain has one.
  // Assigned by the supervisor; undefined for a Brain without Git.
  getGitBrokerSocket(): string | undefined;
  getGitBrokerCheckout(): string | undefined;

  // App metadata and runtime health
  getAppInfo(): Promise<RuntimeAppInfo>;
  getRuntimeReadiness(): Promise<RuntimeReadiness>;
  /** Every limit the brain runs under, with current use: for operators. */
  getCapacity(): Promise<CapacityReport>;

  // High-level operations
  generateContent(
    config: ContentGenerationConfig,
    signal?: AbortSignal,
  ): Promise<unknown>;
  generateObject<T>(
    prompt: string,
    schema: AIGenerationSchema<T>,
    signal?: AbortSignal,
  ): Promise<{ object: T }>;
  judge<T>(input: JudgeInput<T>): Promise<{
    verdict: T;
    usage: {
      promptTokens: number;
      completionTokens: number;
      totalTokens: number;
    };
  }>;
  query(prompt: string, context?: QueryContext): Promise<DefaultQueryResponse>;

  // Image generation (requires the image model's provider key)
  generateImage(
    prompt: string,
    options?: ImageGenerationOptions,
  ): Promise<ImageGenerationResult>;
  canGenerateImages(): boolean;
  // Image editing: redraw a picture following a prompt (an OpenAI GPT Image model)
  editImage(
    image: ImageBytes,
    prompt: string,
    options?: ImageEditOptions,
  ): Promise<ImageGenerationResult>;
  canEditImages(): boolean;
  // Image description (the vision model, or a cloud model that reads images)
  canDescribeImages(): boolean;
  describeImage(
    image: ImageBytes,
    instruction: string,
  ): Promise<string | undefined>;

  registerTemplates(
    templates: Record<string, Template>,
    pluginId?: string,
  ): void;
  getTemplate(name: string): Template | undefined;

  // Plugin capability registration
  registerTools(pluginId: string, tools: Tool[]): void;
  registerResources(pluginId: string, resources: Resource[]): void;
  registerResourceTemplate<K extends string = string>(
    pluginId: string,
    template: ResourceTemplate<K>,
  ): void;
  registerPrompt(pluginId: string, prompt: Prompt): void;
  registerInstructions(pluginId: string, instructions: string): void;
  /** @internal Release capabilities owned by a terminally stopped plugin. */
  unregisterPluginCapabilities?(pluginId: string): void | Promise<void>;

  // Plugin information
  hasPlugin(id: string): boolean;

  // Job operations namespace
  readonly jobs: IJobsNamespace;

  // Daemon registration
  registerDaemon(name: string, daemon: Daemon, pluginId: string): void;

  // Endpoint advertisement — plugins advertise user-facing URLs
  registerEndpoint(endpoint: EndpointInfoInput): void;
  listEndpoints(): EndpointInfo[];

  // Interaction advertisement — plugins advertise user/agent entry points
  registerInteraction(interaction: InteractionInfoInput): void;
  listInteractions(): InteractionInfo[];

  // Eval handler registration for plugin testing
  registerEvalHandler(
    pluginId: string,
    handlerId: string,
    handler: EvalHandler,
  ): void;

  /**
   * A registered projection rule's select and derive, run against the brain
   * as it stands with no wave, memo or write: what the rule would write, as
   * an eval measures it. An unknown rule id is refused.
   */
  runProjectionRule(
    ruleId: string,
    options?: { readonly inputs?: readonly ProjectionWaveInput[] },
  ): Promise<readonly ProjectionWriteIntent[]>;

  /** Whether a projection rule is at work, failed, or has nothing to do. */
  getProjectionRuleStanding(ruleId: string): Promise<ProjectionRuleStanding>;

  // The system_analytics reports, core's and plugins'
  getAnalyticsRegistry(): IAnalyticsRegistry;
  getAgentCapabilityRegistry(): AgentCapabilityRegistry;

  // API routes from plugins
  getPluginApiRoutes(): RegisteredApiRoute[];

  // Web routes from plugins
  getPluginWebRoutes(): RegisteredWebRoute[];
}

// Re-export MCP transport interface
export type { IMCPTransport } from "@brains/mcp-service";

/**
 * Plugin type enumeration
 */
export type PluginType = "core" | "entity" | "service" | "interface";

/**
 * Plugin metadata schema - validates the data portion of a plugin
 */
export const pluginMetadataSchema: z.ZodObject<{
  id: z.ZodString;
  version: z.ZodString;
  type: z.ZodEnum<{
    core: "core";
    entity: "entity";
    service: "service";
    interface: "interface";
  }>;
  description: z.ZodOptional<z.ZodString>;
  dependencies: z.ZodOptional<z.ZodArray<z.ZodString>>;
  packageName: z.ZodString;
}> = z.object({
  id: z.string(),
  version: z.string(),
  type: z.enum(["core", "entity", "service", "interface"] as const), // Required field for plugin type
  description: z.string().optional(),
  dependencies: z.array(z.string()).optional(),
  packageName: z.string(), // Package name for import resolution (e.g., "@brains/site-builder-plugin")
});

/**
 * Plugin capabilities that can be exposed
 */
export interface PluginCapabilities {
  tools: Tool[];
  resources: Resource[];
  instructions?: string;
  /** Immutable scheduler-owned executable projection capabilities. */
  projectionRules?: ProjectionRule[];
}

/**
 * An interface that can register its protocol independently of a transport host.
 * The returned plugin is fresh, preserves the provider's identity, shares its
 * protocol handlers, and registers no listener daemon or host routes. The
 * embedding owns connections, trusted caller context, and connection cleanup.
 */
export interface ProtocolPluginProvider {
  createProtocolPlugin(): Plugin;
}

/**
 * Plugin interface - combines validated metadata with the register function
 */
export type Plugin = z.output<typeof pluginMetadataSchema> & {
  entityActionPolicy?: EntityActionPolicyConfig;
  register(
    shell: IShell,
    context?: PluginRegistrationContext,
  ): Promise<PluginCapabilities>;
  /**
   * Worker registration for an interface: only the channels it owns and their
   * senders, so background jobs can send on them.
   */
  registerChannelsForExecution?(
    shell: IShell,
    context?: PluginRegistrationContext,
  ): Promise<void>;
  finalizeRegistration?(): Promise<void>;
  ready?(): Promise<void>;
  shutdown?(): Promise<void>;
  requiresDaemonStartup?(): boolean;
  /**
   * Whether this plugin brings the brain's content in at startup. When it
   * does not start, the startup import counts as failed: content it never
   * imported may still be on disk, and no default is written over it.
   */
  importsStartupContent?(): boolean;
  getApiRoutes?(): ApiRouteDefinition[];
  getWebRoutes?(): WebRouteDefinition[];
  /**
   * Where this plugin writes the site the runtime's HTTP host serves. Read
   * once, when the host starts.
   */
  getStaticSiteOutput?(): StaticSiteOutput | undefined;
};

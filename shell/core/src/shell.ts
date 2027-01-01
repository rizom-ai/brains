import { createCapacityReport, type CapacityReport } from "./capacity";
import { entityPageUrl } from "@brains/site-composition";
import type { AtprotoProjectionRegistry } from "@brains/atproto-contracts";
// Plugin framework types
import type {
  RuntimeAppInfo,
  RuntimeReadiness,
  ContentGenerationConfig,
  EndpointInfo,
  EndpointInfoInput,
  EvalHandler,
  InteractionInfo,
  InteractionInfoInput,
  IShell,
  Plugin,
  Resource,
  ResourceTemplate,
  Prompt,
  Tool,
  QueryContext,
  RegisteredApiRoute,
  RegisteredWebRoute,
  ProjectionExecutionContext,
  ProjectionInputContext,
  ProjectionJsonObject,
  ProjectionWaveInput,
  ProjectionWriteIntent,
} from "@brains/plugins";
import { bindHttpRouteSnapshot } from "@brains/plugins/internal/http-route-snapshot";

// Plugin manager
import {
  createAINamespace,
  createAttachmentsNamespace,
  createRuntimeUploadsNamespace,
  ProjectionJsonObjectSchema,
  resolvePrompt,
  toPublicAppInfo,
  toOperatorHealthInfo,
  type IAttachmentsNamespace,
  type IChannelRegistry,
  type IInboxFollowUpRegistry,
  type IInboxRegistry,
  type IOperationalHealthRegistry,
  type AccountSettingsRegistry,
  type StudioWorkspaceRegistry,
  type AuthRegistry,
  type IRuntimeStateNamespace,
  type IRuntimeUploadsNamespace,
  type PluginManager,
  shellReadyChannel,
} from "@brains/plugins";

// Entity service types
import { readForOthers } from "@brains/entity-service";
import type {
  DataSourceRegistry,
  IEntityRegistry,
  IEntityService,
  ProjectionRuleStanding,
} from "@brains/entity-service";

// Content service
import type {
  CallerAuthorizer,
  IContentService,
} from "@brains/content-service";

// Messaging
import { broadcastChannel, type IMessageBus } from "@brains/messaging-service";
import type { IRecurringChecksNamespace } from "@brains/recurring-checks";

// Identity
import type {
  AnchorProfile,
  BrainCharacter,
  IProfileKindRegistry,
} from "@brains/identity-service";
import type {
  IAIService,
  IAgentService,
  AIGenerationSchema,
  ImageBytes,
  ImageEditOptions,
  ImageGenerationOptions,
  ImageGenerationResult,
  JudgeInput,
} from "@brains/ai-service";
import { ImageEditUnavailableError } from "@brains/ai-service";
import type { Daemon, ISealingNamespace } from "@brains/plugins";
import { createSealing } from "@brains/plugins/internal/sealing";
import type { IJobsNamespace, IJobQueueService } from "@brains/job-queue";
import type { IConversationService } from "@brains/conversation-service";
import type {
  PermissionService,
  RenderService,
  UserPermissionLevel,
} from "@brains/templates";
import type { IMCPService, ToolInfo } from "@brains/mcp-service";
import type { Template } from "@brains/templates";
import { ConsoleLogger, type Logger } from "@brains/utils/logger";
import type { DefaultQueryResponse } from "@brains/contracts";
import { defaultQueryResponseSchema } from "@brains/contracts";

import { getRuntimeAppInfo } from "./app-info";
import { getRuntimeReadiness } from "./runtime-health";
import type { ShellConfig, ShellConfigInput } from "./config";
import { createShellConfig } from "./config";
import { resolveOwnerModels } from "./owner-models";
import { ownerModelRoutes } from "./owner-model-routes";
import { SHELL_TEMPLATE_NAMES } from "./constants";
import { registerCoreDataSources } from "./core-data-sources";
import { generateShellContent } from "./shell-content";
import { ShellInitializer } from "./initialization/shellInitializer";
import {
  ShellBootloader,
  type BootMode,
} from "./initialization/shellBootloader";
import { createAnalyticsRegistry } from "./system/analytics";
import {
  AgentCapabilityRegistry,
  type IAnalyticsRegistry,
} from "@brains/plugins";
import type { HttpRouteManifestEntry } from "@brains/plugins/internal/http-routes";
import { EndpointRegistry } from "./endpoint-registry";
import { InteractionRegistry } from "./interaction-registry";
import { createJobsNamespace } from "./jobs-namespace";
import {
  collectHttpRouteContributors,
  HttpRouteRegistry,
} from "./http-route-registry";
import { shellMachine, type ShellState } from "./shell-machine";
import { registerShellRuntimeFinalizers } from "./shell-shutdown";
import { registerShellSystemCapabilities } from "./shell-system-capabilities";
import type { ShellDependencies, ShellServices } from "./types/shell-types";
import { ShellLifecycle } from "./initialization/shell-lifecycle";
import { Exit } from "@brains/utils/effect";
import type { ShellRuntimeOptions } from "./runtime-process-role";
import { runtimeRoleProfile } from "./runtime-process-role";
import {
  createHttpHostDaemon,
  HTTP_HOST_DAEMON,
  HTTP_HOST_ID,
  httpHostAdvertisements,
} from "./http-host";

export type { ShellDependencies };

export class Shell implements IShell {
  private config: ShellConfig;
  private readonly services: ShellServices;
  private sealing: ISealingNamespace | undefined;
  private readonly lifecycle: ShellLifecycle;
  private readonly bootloader: ShellBootloader;
  private state: ShellState = "constructed";
  private bootMode: BootMode | undefined;
  private bootPromise: Promise<void> | null = null;
  private shutdownPromise: Promise<void> | null = null;
  private readonly analyticsRegistry: IAnalyticsRegistry;
  private readonly agentCapabilities = new AgentCapabilityRegistry();
  private readonly bootTime = Date.now();
  private readonly endpointRegistry = new EndpointRegistry();
  private readonly interactionRegistry = new InteractionRegistry();
  private readonly httpRouteRegistry = HttpRouteRegistry.createFresh();
  /** Whether this process serves the brain's HTTP surface. */
  private readonly httpServed: boolean;

  public readonly jobs: IJobsNamespace;

  public static createFresh(
    config?: ShellConfigInput,
    dependencies?: ShellDependencies,
    runtimeOptions?: ShellRuntimeOptions,
  ): Shell {
    return new Shell(createShellConfig(config), dependencies, runtimeOptions);
  }

  /** Resolve the pinned assignment before creating any clients or opening the index. */
  public static async prepareModels(
    input: ShellConfigInput,
    activate: boolean,
  ): Promise<(runtime?: ShellRuntimeOptions) => Shell> {
    const deployment = createShellConfig(input);
    const config = await resolveOwnerModels(deployment, activate);
    return (runtime) => new Shell(config, undefined, runtime, deployment);
  }

  private constructor(
    config: ShellConfig,
    dependencies?: ShellDependencies,
    runtimeOptions?: ShellRuntimeOptions,
    deployment?: ShellConfig,
  ) {
    this.config = config;
    this.httpServed =
      config.http.enabled &&
      runtimeRoleProfile(runtimeOptions?.processRole).serves;
    this.lifecycle = new ShellLifecycle();
    bindHttpRouteSnapshot(this, () => this.httpRouteRegistry.getSnapshot());
    const constructionLogger =
      dependencies?.logger ?? ConsoleLogger.getInstance();
    const shellInitializer = ShellInitializer.createFresh(
      constructionLogger,
      this.config,
      runtimeOptions?.processRole,
      runtimeOptions?.peerChannel,
    );

    try {
      this.services = shellInitializer.initializeServices(
        this.lifecycle,
        dependencies,
      );

      this.jobs = createJobsNamespace(
        this.services.batchJobManager,
        this.services.jobQueueService,
      );

      this.analyticsRegistry = createAnalyticsRegistry(
        this.services.entityRegistry,
      );
      this.bootloader = new ShellBootloader(
        this.config,
        this.services,
        this.lifecycle,
        shellInitializer,
        runtimeOptions?.processRole,
        {
          registerCoreDataSources: (): void =>
            registerCoreDataSources(this.services, this.config),
          finalizeHttpRoutes: (): void => {
            const contributors = collectHttpRouteContributors(
              this.services.pluginManager,
            );
            if (deployment?.ownerModels && this.httpServed)
              contributors.push({
                pluginId: "shell-models",
                webRoutes: ownerModelRoutes(
                  deployment,
                  this.services,
                  fetch,
                  runtimeOptions?.processRole === "web" &&
                    runtimeOptions.requestModelRestart
                    ? {
                        restart: runtimeOptions.requestModelRestart,
                        busy: async (): Promise<boolean> =>
                          (await this.services.jobQueueService.getStats())
                            .processing > 0,
                      }
                    : undefined,
                ),
                apiRoutes: [],
              });
            this.httpRouteRegistry.finalize(contributors);
          },
          registerSystemCapabilities: (): void =>
            registerShellSystemCapabilities({
              services: this.services,
              jobs: this.jobs,
              analytics: this.analyticsRegistry,
              agentCapabilities: this.agentCapabilities,
              query: (prompt, context) => this.query(prompt, context),
              getAppInfo: () => this.getAppInfo(),
              getReadiness: () => this.getRuntimeReadiness(),
              getCapacity: () => this.getCapacity(),
              pageUrlOf: (entry) =>
                entityPageUrl(
                  this.config.entityDisplay,
                  // The deployment's domain, with or without a scheme.
                  this.config.siteBaseUrl
                    ? `https://${this.config.siteBaseUrl.replace(/^https?:\/\//, "").replace(/\/+$/, "")}`
                    : undefined,
                  entry,
                ),
            }),
          createProjectionInputContext: (): ProjectionInputContext =>
            this.createProjectionInputContext(),
          createProjectionExecutionContext: (): ProjectionExecutionContext =>
            this.createProjectionExecutionContext(),
          ...(dependencies?.projectionRuntime && {
            projectionRuntime: dependencies.projectionRuntime,
          }),
        },
      );

      shellInitializer.wireShell(this.services, this);
      if (this.httpServed) this.registerHttpHost();
      registerShellRuntimeFinalizers(this.lifecycle, this.services);
    } catch (error) {
      try {
        this.lifecycle.closeSync(Exit.fail(error));
      } catch (cleanupError) {
        constructionLogger.error(
          "Failed to roll back Shell service construction",
          cleanupError,
        );
      }
      throw error;
    }
  }

  // Lifecycle

  /** What a projection rule selects its input with: the brain's reads, prompts and identity. */
  private createProjectionInputContext(): ProjectionInputContext {
    return {
      entities: this.services.entityService,
      resolvePrompt: (reference, fallback): Promise<string> =>
        resolvePrompt(this.services.entityService, reference, fallback),
      appInfo: (): Promise<RuntimeAppInfo> => this.getAppInfo(),
      identityInput: (): ProjectionJsonObject => {
        const identity = this.getIdentity();
        const profile = this.getProfile();
        return ProjectionJsonObjectSchema.parse({
          brainName: identity.name,
          role: identity.role,
          purpose: identity.purpose,
          values: identity.values,
          profileName: profile.name,
          ...(profile.description !== undefined
            ? { profileDescription: profile.description }
            : {}),
          ...(profile.organization !== undefined
            ? { profileOrganization: profile.organization }
            : {}),
        });
      },
    };
  }

  /** What a projection rule derives with: the brain's AI and a logger. */
  private createProjectionExecutionContext(): ProjectionExecutionContext {
    return {
      ai: createAINamespace(this),
      logger: this.services.logger.child("ProjectionRuntime"),
    };
  }

  /**
   * Run a registered projection rule's select and derive against the
   * brain as it stands, and hand back what it would write: no wave, no
   * memo and no write, as an eval measures the rule production runs. An
   * unknown rule id is refused.
   */
  public async runProjectionRule(
    ruleId: string,
    options: { readonly inputs?: readonly ProjectionWaveInput[] } = {},
    signal: AbortSignal = new AbortController().signal,
  ): Promise<readonly ProjectionWriteIntent[]> {
    const rule = this.services.pluginManager
      .getProjectionRulesSnapshot()
      .find(({ id }) => id === ruleId);
    if (!rule) throw new Error(`Unknown projection rule "${ruleId}"`);
    const input = await readForOthers(() =>
      rule.selectInput(
        { waveId: "eval", inputs: options.inputs ?? [] },
        this.createProjectionInputContext(),
        signal,
      ),
    );
    const derived = await rule.derive(
      input,
      this.createProjectionExecutionContext(),
      signal,
    );
    // A rule that abstains writes nothing.
    return Array.isArray(derived) ? derived : [];
  }

  public getProjectionRuleStanding(
    ruleId: string,
  ): Promise<ProjectionRuleStanding> {
    const { entityService } = this.services;
    return entityService.getProjectionStore().getRuleStanding(ruleId);
  }

  public getAgentCapabilityRegistry(): AgentCapabilityRegistry {
    return this.agentCapabilities;
  }

  public getAnalyticsRegistry(): IAnalyticsRegistry {
    return this.analyticsRegistry;
  }

  /**
   * Initialize the shell. See `BootMode` for the supported boot variants;
   * omit `mode` for normal boot (everything runs).
   */
  public async initialize(options?: { mode?: BootMode }): Promise<void> {
    this.services.logger.debug("Shell.initialize() called");
    const requestedMode = options?.mode;

    if (this.state === "running") {
      this.services.logger.warn("Shell already initialized");
      return Promise.resolve();
    }
    if (this.state === "booting") {
      if (this.bootMode !== requestedMode) {
        return Promise.reject(
          new Error(
            `Shell is already initializing in ${this.bootMode ?? "normal"} mode; cannot join ${requestedMode ?? "normal"} mode`,
          ),
        );
      }
      return this.bootPromise ?? Promise.resolve();
    }
    if (!shellMachine.can(this.state, "boot")) {
      return Promise.reject(
        new Error(
          this.state === "failed"
            ? "Cannot initialize a shell after boot failure"
            : "Cannot initialize a closing shell",
        ),
      );
    }

    this.state = shellMachine.take(this.state, "boot");
    this.bootMode = requestedMode;
    this.bootPromise = this.boot(options);
    return this.bootPromise;
  }

  private async boot(options?: { mode?: BootMode }): Promise<void> {
    try {
      await this.bootloader.boot(options);
      if (shellMachine.can(this.state, "run")) {
        this.state = shellMachine.take(this.state, "run");
        if (options?.mode === undefined) {
          await broadcastChannel(
            this.services.messageBus,
            shellReadyChannel,
            { timestamp: new Date().toISOString() },
            "shell",
          );
          this.services.logger.debug("Emitted shell ready event");
        }
      }
    } catch (error) {
      this.services.logger.error("Failed to initialize Shell", error);
      // A shutdown that began meanwhile keeps the shell closing.
      this.state = shellMachine.next(this.state, "fail") ?? this.state;
      try {
        await this.lifecycle.close(Exit.fail(error));
      } catch (cleanupError) {
        this.services.logger.error(
          "Failed to clean up Shell after initialization failure",
          cleanupError,
        );
      }
      throw error;
    }
  }

  public registerTemplates(
    templates: Record<string, Template>,
    pluginId?: string,
  ): void {
    this.services.logger.debug("Registering templates", {
      pluginId,
      count: Object.keys(templates).length,
    });

    for (const [name, template] of Object.entries(templates)) {
      this.registerTemplate(name, template, pluginId);
    }
  }

  public shutdown(): Promise<void> {
    this.shutdownPromise ??= this.shutdownShell();
    return this.shutdownPromise;
  }

  private async shutdownShell(): Promise<void> {
    this.services.logger.debug("Shutting down Shell");
    const admittedBoot = this.bootPromise;
    this.state = shellMachine.take(this.state, "close");
    if (admittedBoot) {
      try {
        await admittedBoot;
      } catch {
        // Boot reports its original failure and closes the same lifecycle.
      }
    }

    await this.lifecycle.close();
    this.state = shellMachine.take(this.state, "finishClosing");
    this.services.logger.debug("Shell shutdown complete");
  }

  // Content generation and query

  /**
   * Generate content from a template. Returns unknown: the value is validated
   * against the template's schema, and callers parse the shape they need —
   * the plugin surface does this via ai.generate(config, schema).
   */
  public async generateContent(
    config: ContentGenerationConfig,
    signal?: AbortSignal,
  ): Promise<unknown> {
    this.requireInitialized("Shell content generation");
    return generateShellContent(this.services, config, signal);
  }

  public async query(
    prompt: string,
    context?: QueryContext,
  ): Promise<DefaultQueryResponse> {
    this.requireInitialized("Shell query");

    const appInfo = await this.getAppInfo();
    const queryContext = {
      ...context,
      appInfo,
      timestamp: new Date().toISOString(),
    };

    const { conversationHistory, ...contextData } = queryContext;

    return defaultQueryResponseSchema.parse(
      await this.generateContent({
        prompt,
        templateName: SHELL_TEMPLATE_NAMES.KNOWLEDGE_QUERY,
        ...(conversationHistory && { conversationHistory }),
        data: contextData,
        interfacePermissionGrant: "public",
      }),
    );
  }

  public registerPlugin(plugin: Plugin): void {
    this.requireInitialized("Plugin registration");
    this.services.pluginManager.registerPlugin(plugin);
  }

  public isInitialized(): boolean {
    return this.state === "running";
  }

  private requireInitialized(operation: string): void {
    if (!this.isInitialized()) {
      throw new Error(`${operation} attempted before initialization`);
    }
  }

  // Service accessors

  public getEntityService(): IEntityService {
    return this.services.entityService;
  }

  public getConversationService(): IConversationService {
    return this.services.conversationService;
  }

  public getEntityRegistry(): IEntityRegistry {
    return this.services.entityRegistry;
  }

  public async generateObject<T>(
    prompt: string,
    schema: AIGenerationSchema<T>,
    signal?: AbortSignal,
  ): Promise<{ object: T }> {
    this.requireInitialized("Shell generateObject");
    const { object } = await this.services.aiService.generateObject(
      "You are a helpful assistant. Respond with the requested structured data.",
      prompt,
      schema,
      signal,
    );
    return { object };
  }

  public async judge<T>(input: JudgeInput<T>): Promise<{
    verdict: T;
    usage: {
      promptTokens: number;
      completionTokens: number;
      totalTokens: number;
    };
  }> {
    this.requireInitialized("Shell judge");
    return this.services.aiService.judge(input);
  }

  public getAIService(): IAIService {
    return this.services.aiService;
  }

  public generateImage(
    prompt: string,
    options?: ImageGenerationOptions,
  ): Promise<ImageGenerationResult> {
    return this.services.aiService.generateImage(prompt, options);
  }

  public canGenerateImages(): boolean {
    return this.services.aiService.canGenerateImages();
  }

  public editImage(
    image: ImageBytes,
    prompt: string,
    options?: ImageEditOptions,
  ): Promise<ImageGenerationResult> {
    const ai = this.services.aiService;
    if (!ai.editImage) throw new ImageEditUnavailableError("this brain's AI");
    return ai.editImage(image, prompt, options);
  }

  public canEditImages(): boolean {
    return this.services.aiService.canEditImages?.() ?? false;
  }

  public canDescribeImages(): boolean {
    return this.services.aiService.canDescribeImages?.() ?? false;
  }

  public async describeImage(
    image: ImageBytes,
    instruction: string,
  ): Promise<string | undefined> {
    return this.services.aiService.describeImage?.(image, instruction);
  }

  public getPluginManager(): PluginManager {
    return this.services.pluginManager;
  }

  public getContentService(): IContentService {
    return this.services.contentService;
  }

  public getCallerAuthorizer(): CallerAuthorizer {
    return this.services.callerAuthorizer;
  }

  public getRenderService(): RenderService {
    return this.services.renderService;
  }

  public getAttachmentRegistry(): IAttachmentsNamespace {
    return createAttachmentsNamespace(this.services.attachmentRegistry);
  }

  public getRuntimeUploadRegistry(): IRuntimeUploadsNamespace {
    return createRuntimeUploadsNamespace(this.services.runtimeUploadRegistry);
  }

  public getRuntimeState(): IRuntimeStateNamespace {
    return this.services.runtimeStateService;
  }

  public getRecurringChecks(pluginId: string): IRecurringChecksNamespace {
    return this.services.recurringCheckService.namespace(pluginId);
  }

  /**
   * Whether the job queue worker is currently running.
   *
   * Startup ordering tests need this — the worker must not be processing
   * before plugins are ready — and no other public method reports it, so they
   * were reaching into services. One of them reached for a top-level
   * jobQueueWorker that does not exist, so its guard could never fail.
   */
  public isJobQueueWorkerRunning(): boolean {
    return this.services.jobQueueWorker.isWorkerRunning();
  }

  public getMessageBus(): IMessageBus {
    return this.services.messageBus;
  }

  public getLogger(): Logger {
    return this.services.logger;
  }

  public getJobQueueService(): IJobQueueService {
    return this.services.jobQueueService;
  }

  public getMCPService(): IMCPService {
    return this.services.mcpService;
  }

  public listToolsForPermissionLevel(level: UserPermissionLevel): ToolInfo[] {
    return this.services.mcpService
      .listToolsForPermissionLevel(level)
      .map(({ pluginId, tool }) => ({
        name: tool.name,
        description: tool.description,
        pluginId,
      }));
  }

  public getPermissionService(): PermissionService {
    return this.services.permissionService;
  }

  public getAgentService(): IAgentService {
    return this.services.agentService;
  }

  // Capability registration

  public registerTools(pluginId: string, tools: Tool[]): void {
    for (const tool of tools) {
      this.services.mcpService.registerTool(pluginId, tool);
    }
  }

  public registerResources(pluginId: string, resources: Resource[]): void {
    for (const resource of resources) {
      this.services.mcpService.registerResource(pluginId, resource);
    }
  }

  public registerResourceTemplate<K extends string = string>(
    pluginId: string,
    template: ResourceTemplate<K>,
  ): void {
    this.services.mcpService.registerResourceTemplate(pluginId, template);
  }

  public registerPrompt(pluginId: string, prompt: Prompt): void {
    this.services.mcpService.registerPrompt(pluginId, prompt);
  }

  public registerInstructions(pluginId: string, instructions: string): void {
    this.services.mcpService.registerInstructions(pluginId, instructions);
    if (this.isInitialized()) {
      this.services.agentService.invalidateAgent();
    }
  }

  public async unregisterPluginCapabilities(pluginId: string): Promise<void> {
    this.services.mcpService.unregisterPlugin?.(pluginId);
    this.services.jobQueueService.unregisterPluginHandlers(pluginId);
    this.endpointRegistry.unregister(pluginId);
    this.interactionRegistry.unregister(pluginId);

    for (const name of this.services.templateRegistry.getNames()) {
      if (name.startsWith(`${pluginId}:`)) {
        this.services.templateRegistry.unregister(name);
      }
    }

    const evalRegistry = this.config.evalHandlerRegistry;
    if (evalRegistry) {
      for (const handler of evalRegistry.list()) {
        if (handler.pluginId === pluginId) {
          evalRegistry.unregister(pluginId, handler.handlerId);
        }
      }
    }

    this.services.agentService.invalidateAgent();
    await this.services.recurringCheckService.unregisterPlugin(pluginId);
  }

  // Plugin, daemon, and endpoint registration

  public hasPlugin(id: string): boolean {
    return this.services.pluginManager.hasPlugin(id);
  }

  public getPluginHttpRouteManifest(): readonly HttpRouteManifestEntry[] {
    return this.httpRouteRegistry.getManifest();
  }

  public getPluginApiRoutes(): RegisteredApiRoute[] {
    return this.httpRouteRegistry.getApiRoutes();
  }

  public getPluginWebRoutes(): RegisteredWebRoute[] {
    return this.httpRouteRegistry.getWebRoutes();
  }

  public registerDaemon(name: string, daemon: Daemon, pluginId: string): void {
    this.services.daemonRegistry.register(name, daemon, pluginId);
  }

  public registerEndpoint(endpoint: EndpointInfoInput): void {
    this.endpointRegistry.register(endpoint);
  }

  public listEndpoints(): EndpointInfo[] {
    return this.endpointRegistry.list();
  }

  public registerInteraction(interaction: InteractionInfoInput): void {
    this.interactionRegistry.register(interaction);
  }

  public listInteractions(): InteractionInfo[] {
    return this.interactionRegistry.list();
  }

  // Templates, data, identity, and app metadata

  public registerTemplate(
    name: string,
    template: Template,
    pluginId?: string,
  ): void {
    const scopedName = pluginId ? `${pluginId}:${name}` : `shell:${name}`;

    this.services.templateRegistry.register(scopedName, template);
    this.services.logger.debug(`Registered template: ${scopedName}`);
  }

  public getTemplate(name: string): Template | undefined {
    return this.services.templateRegistry.get(name);
  }

  public getDataSourceRegistry(): DataSourceRegistry {
    return this.services.dataSourceRegistry;
  }

  public getIdentity(): BrainCharacter {
    return this.services.identityService.getCharacter();
  }

  public getProfile(): AnchorProfile {
    return this.services.profileService.getProfile();
  }

  public getProfileKindRegistry(): IProfileKindRegistry {
    return this.services.profileKindRegistry;
  }

  public getChannelRegistry(): IChannelRegistry {
    return this.services.channelRegistry;
  }

  public getInboxRegistry(): IInboxRegistry {
    return this.services.inboxRegistry;
  }

  public getInboxFollowUpRegistry(): IInboxFollowUpRegistry {
    return this.services.inboxFollowUpRegistry;
  }

  public getOperationalHealthRegistry(): IOperationalHealthRegistry {
    return this.services.operationalHealthRegistry;
  }

  public getAccountSettingsRegistry(): AccountSettingsRegistry {
    return this.services.accountSettingsRegistry;
  }

  public getStudioWorkspaceRegistry(): StudioWorkspaceRegistry {
    return this.services.studioWorkspaceRegistry;
  }

  public getAuthRegistry(): AuthRegistry {
    return this.services.authRegistry;
  }

  public getAtprotoProjectionRegistry(): AtprotoProjectionRegistry {
    return this.services.atprotoProjectionRegistry;
  }

  public getDomain(): string | undefined {
    return this.config.siteBaseUrl;
  }

  public getLocalSiteUrl(): string | undefined {
    return this.config.localSiteUrl;
  }

  public shouldPreferLocalUrls(): boolean {
    return this.config.preferLocalUrls;
  }

  public isProduction(): boolean {
    return this.config.production;
  }

  public servesHttp(): boolean {
    return this.httpServed;
  }

  public servesHttpOnLoopbackOnly(): boolean {
    const { enabled, hostname } = this.config.http;
    return enabled && (hostname === "127.0.0.1" || hostname === "::1");
  }

  public previewRequiresLogin(): boolean {
    return this.config.http.previewRequiresLogin;
  }

  /**
   * The brain's one HTTP listener, under the webserver's name: its daemon,
   * registered after the shell's own and started before initial sync, and
   * the Site and Preview it serves.
   */
  private registerHttpHost(): void {
    const { daemonRegistry, logger, messageBus, pluginManager } = this.services;
    daemonRegistry.register(
      HTTP_HOST_DAEMON,
      createHttpHostDaemon({
        config: this.config.http,
        domain: this.config.siteBaseUrl,
        logger: logger.child(HTTP_HOST_ID),
        messageBus,
        operationalHealth: this.services.operationalHealthRegistry,
        auth: () => this.services.authRegistry.get(),
        getRoutes: () => this.httpRouteRegistry.getSnapshot(),
        getPlugins: () =>
          [...pluginManager.getAllPlugins().values()].map(
            ({ plugin }) => plugin,
          ),
        getOperationalInfo: async () =>
          toOperatorHealthInfo(toPublicAppInfo(await this.getAppInfo())),
        getReadinessData: () => this.getRuntimeReadiness(),
      }),
      HTTP_HOST_ID,
    );
    this.lifecycle.addSyncFinalizer(() =>
      daemonRegistry.abandon(HTTP_HOST_DAEMON),
    );
    const { endpoints, interactions } = httpHostAdvertisements(
      this.config.http,
      this.config.siteBaseUrl,
    );
    for (const endpoint of endpoints) this.endpointRegistry.register(endpoint);
    for (const interaction of interactions) {
      this.interactionRegistry.register(interaction);
    }
  }

  public getThemeCSS(): string {
    return this.config.themeCSS;
  }

  public getSpaces(): string[] {
    return this.config.spaces;
  }

  public getDataDir(): string {
    return this.config.dataDir;
  }

  public getSealing(): ISealingNamespace {
    this.sealing ??= createSealing(this.config.encryptionKey);
    return this.sealing;
  }

  public getGitBrokerSocket(): string | undefined {
    return this.config.gitBrokerSocket;
  }

  public getGitBrokerCheckout(): string | undefined {
    return this.config.gitBrokerCheckout;
  }

  public registerEvalHandler(
    pluginId: string,
    handlerId: string,
    handler: EvalHandler,
  ): void {
    this.config.evalHandlerRegistry?.register(pluginId, handlerId, handler);
  }

  public async getAppInfo(): Promise<RuntimeAppInfo> {
    return getRuntimeAppInfo({
      config: this.config,
      services: this.services,
      bootTime: this.bootTime,
      endpoints: () => this.listEndpoints(),
      interactions: () => this.listInteractions(),
    });
  }

  public getRuntimeReadiness(): Promise<RuntimeReadiness> {
    return getRuntimeReadiness(this.services);
  }

  public getCapacity(): Promise<CapacityReport> {
    return createCapacityReport({
      workerConcurrency: this.config.jobQueue.workerConcurrency,
      configuredSlots: this.config.jobQueue.slots,
      ...(this.config.http.edgeCacheSeconds
        ? { edgeCacheSeconds: this.config.http.edgeCacheSeconds }
        : {}),
      jobQueue: this.services.jobQueueService,
      messageBus: this.services.messageBus,
    })();
  }
}

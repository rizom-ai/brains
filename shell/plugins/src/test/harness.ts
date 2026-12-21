import type {
  Plugin,
  PluginCapabilities,
  PluginType,
  ToolResponse,
  ToolConfirmation,
  ToolContext,
} from "../interfaces";
import { z } from "@brains/utils/zod";
import type { toolSuccessSchema, toolErrorSchema } from "@brains/mcp-service";

type ToolSuccess = z.output<typeof toolSuccessSchema>;
type ToolError = z.output<typeof toolErrorSchema>;
import type { Logger } from "@brains/utils/logger";
import { createSilentLogger } from "@brains/test-utils";
import type { Template } from "@brains/templates";
import type { MessageHandler } from "@brains/messaging-service";
import type {
  DataSource,
  IEntityService,
  IEntityRegistry,
} from "@brains/entity-service";
import type { PrincipalResolver } from "@brains/content-service";
import { createMockShell, type MockShell } from "./mock-shell";
import {
  createServicePluginContext,
  type ServicePluginContext,
} from "../service/context";
import {
  createEntityPluginContext,
  type EntityPluginContext,
} from "../entity/context";

export interface HarnessOptions {
  logger?: Logger;
  logContext?: string;
  dataDir?: string;
  /** Bare domain for context.domain/siteUrl/previewUrl */
  domain?: string;
  /** Local runtime site URL for context.localSiteUrl */
  localSiteUrl?: string;
  /** Prefer local runtime URLs over public domain URLs */
  preferLocalUrls?: boolean;
  /** Run as a production brain rather than local development */
  production?: boolean;
  /** Serve the brain's HTTP surface, as a web brain's serving process does */
  servesHttp?: boolean;
  /** Open the preview only after a login (default true, as the HTTP host) */
  previewRequiresLogin?: boolean;
  /** Optional composition-selected semantic profile kind */
  profileKind?: string;
  /** Broker endpoint supplied to service-plugin contexts in integration tests. */
  gitBrokerSocket?: string;
  /** Absolute broker-owned checkout supplied with that endpoint. */
  gitBrokerCheckout?: string;
  /** Who an account-bound caller is now, for jobs that run as their requester. */
  resolvePrincipal?: PrincipalResolver;
  /** The deployment's encryption key, which the shell seals secrets with. */
  encryptionKey?: string;
}

/**
 * Unified test harness for all plugin types
 * Provides a simple way to test plugins with automatic type detection
 */
export class PluginTestHarness<TPlugin extends Plugin = Plugin> {
  private mockShell: MockShell;
  private plugin: TPlugin | undefined;
  private capabilities: PluginCapabilities | undefined;
  /** Every plugin installed since the last reset, so reset can shut them down. */
  private installedPlugins: Plugin[] = [];
  private readonly options: HarnessOptions;

  constructor(options: HarnessOptions = {}) {
    this.options = options;
    const logger =
      options.logger ?? createSilentLogger(options.logContext ?? "plugin-test");
    const mockShellOptions: {
      logger: Logger;
      dataDir?: string;
      domain?: string;
      localSiteUrl?: string;
      preferLocalUrls?: boolean;
      production?: boolean;
      servesHttp?: boolean;
      previewRequiresLogin?: boolean;
      profileKind?: string;
      gitBrokerSocket?: string;
      gitBrokerCheckout?: string;
      resolvePrincipal?: PrincipalResolver;
      encryptionKey?: string;
    } = { logger };
    if (options.encryptionKey !== undefined) {
      mockShellOptions.encryptionKey = options.encryptionKey;
    }
    if (options.dataDir !== undefined) {
      mockShellOptions.dataDir = options.dataDir;
    }
    if (options.domain !== undefined) {
      mockShellOptions.domain = options.domain;
    }
    if (options.localSiteUrl !== undefined) {
      mockShellOptions.localSiteUrl = options.localSiteUrl;
    }
    if (options.preferLocalUrls !== undefined) {
      mockShellOptions.preferLocalUrls = options.preferLocalUrls;
    }
    if (options.production !== undefined) {
      mockShellOptions.production = options.production;
    }
    if (options.servesHttp !== undefined) {
      mockShellOptions.servesHttp = options.servesHttp;
    }
    if (options.previewRequiresLogin !== undefined) {
      mockShellOptions.previewRequiresLogin = options.previewRequiresLogin;
    }
    if (options.profileKind !== undefined) {
      mockShellOptions.profileKind = options.profileKind;
    }
    if (options.gitBrokerSocket !== undefined) {
      mockShellOptions.gitBrokerSocket = options.gitBrokerSocket;
    }
    if (options.gitBrokerCheckout !== undefined) {
      mockShellOptions.gitBrokerCheckout = options.gitBrokerCheckout;
    }
    if (options.resolvePrincipal !== undefined) {
      mockShellOptions.resolvePrincipal = options.resolvePrincipal;
    }
    this.mockShell = createMockShell(mockShellOptions);
  }

  /**
   * Install a plugin for testing
   * The plugin will create its own typed context from the mock shell
   */
  async installPlugin(plugin: TPlugin): Promise<PluginCapabilities> {
    this.plugin = plugin;
    this.installedPlugins.push(plugin);

    // Update logger context based on plugin type if not explicitly set
    // If no custom logger was provided in options, create one with the plugin type context
    if (!this.options.logger && !this.options.logContext) {
      const pluginType = this.getPluginType(plugin);
      const context = `${pluginType}-plugin-test`;
      const mockShellOptions: {
        logger: Logger;
        dataDir?: string;
        domain?: string;
        localSiteUrl?: string;
        preferLocalUrls?: boolean;
        production?: boolean;
        servesHttp?: boolean;
        profileKind?: string;
        gitBrokerSocket?: string;
        gitBrokerCheckout?: string;
        resolvePrincipal?: PrincipalResolver;
      } = {
        logger: createSilentLogger(context),
      };
      if (this.options.dataDir !== undefined) {
        mockShellOptions.dataDir = this.options.dataDir;
      }
      if (this.options.domain !== undefined) {
        mockShellOptions.domain = this.options.domain;
      }
      if (this.options.localSiteUrl !== undefined) {
        mockShellOptions.localSiteUrl = this.options.localSiteUrl;
      }
      if (this.options.preferLocalUrls !== undefined) {
        mockShellOptions.preferLocalUrls = this.options.preferLocalUrls;
      }
      if (this.options.production !== undefined) {
        mockShellOptions.production = this.options.production;
      }
      if (this.options.servesHttp !== undefined) {
        mockShellOptions.servesHttp = this.options.servesHttp;
      }
      if (this.options.profileKind !== undefined) {
        mockShellOptions.profileKind = this.options.profileKind;
      }
      if (this.options.gitBrokerSocket !== undefined) {
        mockShellOptions.gitBrokerSocket = this.options.gitBrokerSocket;
      }
      if (this.options.gitBrokerCheckout !== undefined) {
        mockShellOptions.gitBrokerCheckout = this.options.gitBrokerCheckout;
      }
      if (this.options.resolvePrincipal !== undefined) {
        mockShellOptions.resolvePrincipal = this.options.resolvePrincipal;
      }
      this.mockShell = createMockShell(mockShellOptions);
    }

    this.capabilities = await plugin.register(this.mockShell);
    this.mockShell.addPlugin(plugin);
    return this.capabilities;
  }

  /** Finalize app-scoped registries and the installed plugin before sync. */
  async finalizeRegistration(): Promise<void> {
    if (!this.plugin) {
      throw new Error("No plugin installed. Call installPlugin() first.");
    }
    this.mockShell.getProfileKindRegistry().finalize();
    this.mockShell.getChannelRegistry().finalize();
    this.mockShell.getInboxRegistry().finalize();
    this.mockShell.getInboxFollowUpRegistry().finalize();
    await this.plugin.finalizeRegistration?.();
  }

  /**
   * Get the installed plugin for direct testing
   */
  getPlugin(): TPlugin {
    if (!this.plugin) {
      throw new Error("No plugin installed. Call installPlugin() first.");
    }
    return this.plugin;
  }

  /**
   * Get the plugin capabilities
   */
  getCapabilities(): PluginCapabilities {
    if (!this.capabilities) {
      throw new Error("No plugin installed. Call installPlugin() first.");
    }
    return this.capabilities;
  }

  /**
   * Get the entity service for creating/querying test entities
   */
  getEntityService(): IEntityService {
    return this.mockShell.getEntityService();
  }

  /**
   * Get the underlying mock shell for direct access in tests
   */
  getMockShell(): MockShell {
    return this.mockShell;
  }

  /**
   * Get the entity registry for registering entity types in tests
   */
  getEntityRegistry(): IEntityRegistry {
    return this.mockShell.getEntityRegistry();
  }

  /**
   * Create a ServicePluginContext for testing tools/handlers/datasources in isolation
   */
  getServiceContext(pluginId: string): ServicePluginContext {
    return createServicePluginContext(this.mockShell, pluginId);
  }

  /**
   * Create an EntityPluginContext for testing entity plugin handlers/datasources
   */
  getEntityContext(pluginId: string): EntityPluginContext {
    return createEntityPluginContext(this.mockShell, pluginId);
  }

  /**
   * Override the agent service (for interface plugin tests that mock AI responses)
   */
  setAgentService(
    agentService: Parameters<MockShell["setAgentService"]>[0],
  ): void {
    this.mockShell.setAgentService(agentService);
  }

  /**
   * Get the permission service for reading permission levels
   */
  getPermissionService(): ReturnType<MockShell["getPermissionService"]> {
    return this.mockShell.getPermissionService();
  }

  /**
   * Override the permission service (for interface tests that need custom permission config)
   */
  setPermissionService(
    service: ReturnType<MockShell["getPermissionService"]>,
  ): void {
    this.mockShell.getPermissionService = (): ReturnType<
      MockShell["getPermissionService"]
    > => service;
  }

  /**
   * Bulk-add test entities (registers entity types automatically)
   */
  addEntities(
    entities: Array<{
      id: string;
      entityType: string;
      content: string;
      metadata: Record<string, unknown>;
      contentHash?: string;
      visibility?: "public" | "shared" | "restricted";
      created?: string;
      updated?: string;
    }>,
  ): void {
    this.mockShell.addEntities(
      entities.map((e) => ({
        contentHash: "test",
        visibility: "public",
        created: new Date().toISOString(),
        updated: new Date().toISOString(),
        ...e,
      })),
    );
  }

  /**
   * Register a template for testing
   */
  registerTemplate(name: string, template: Template): void {
    this.mockShell.registerTemplates({ [name]: template });
  }

  /**
   * Get registered templates
   */
  getTemplates(): Map<string, Template> {
    return this.mockShell.getTemplates();
  }

  /**
   * Register a DataSource for testing
   */
  registerDataSource(dataSource: DataSource): void {
    // Just register the DataSource directly - the register method handles prefixing
    this.mockShell.getDataSourceRegistry().register(dataSource);
  }

  /**
   * Get registered DataSources
   */
  getDataSources(): Map<string, DataSource> {
    const registry = this.mockShell.getDataSourceRegistry();
    const dataSources = new Map<string, DataSource>();

    // Get all DataSource IDs and their corresponding DataSources
    registry.getIds().forEach((id) => {
      const dataSource = registry.get(id);
      if (dataSource) {
        dataSources.set(id, dataSource);
      }
    });

    return dataSources;
  }

  /**
   * Send a message through the message bus. The reply's data comes back
   * unchecked; a test reading a contract's answer parses it with the
   * contract's response schema.
   */
  async sendMessage<T = unknown>(
    channel: string,
    payload: T,
    source = "test",
    broadcast?: boolean,
  ): Promise<unknown> {
    const response = await this.mockShell.getMessageBus().send<T>({
      type: channel,
      payload,
      sender: source,
      ...(broadcast !== undefined && { broadcast }),
    });
    if ("data" in response) {
      return response.data;
    }
    return undefined;
  }

  /**
   * Subscribe to messages
   */
  subscribe<T = unknown, R = unknown>(
    channel: string,
    handler: MessageHandler<T, R>,
  ): () => void {
    return this.mockShell.getMessageBus().subscribe(channel, handler);
  }

  /**
   * Get the plugin's session ID (for an interface)
   */
  getSessionId(): string {
    const plugin = this.getPlugin();
    if ("sessionId" in plugin && typeof plugin.sessionId === "string") {
      return plugin.sessionId;
    }
    throw new Error("Plugin does not have a sessionId property");
  }

  /**
   * Execute a tool by name
   * @param toolName - Full tool name (e.g., "system_search")
   * @param input - Tool input parameters
   * @param context - Optional tool context override
   * @returns Tool result with success/error status
   */
  async executeTool(
    toolName: string,
    input: Record<string, unknown> = {},
    context?: {
      interfaceType?: string;
      actor?: ToolContext["actor"];
      conversationId?: string;
      channelId?: string;
      userPermissionLevel?: "admin" | "trusted" | "public";
    },
  ): Promise<ToolResponse> {
    if (!this.capabilities) {
      throw new Error("No plugin installed. Call installPlugin() first.");
    }

    const tool = this.capabilities.tools.find((t) => t.name === toolName);
    if (!tool) {
      const availableTools = this.capabilities.tools.map((t) => t.name);
      throw new Error(
        `Tool not found: ${toolName}. Available tools: ${availableTools.join(", ")}`,
      );
    }

    // Default test context to anchor so existing plugin tests can see
    // entities across all visibility levels unless they opt into a lower scope.
    const toolContext: ToolContext = {
      interfaceType: context?.interfaceType ?? "test",
      actor: context?.actor ?? {
        kind: "service",
        serviceId: "plugin-test-harness",
      },
      userPermissionLevel: context?.userPermissionLevel ?? "admin",
    };
    if (context?.conversationId) {
      toolContext.conversationId = context.conversationId;
    }
    if (context?.channelId) {
      toolContext.channelId = context.channelId;
    }

    return tool.handler(input, toolContext);
  }

  /**
   * Reset the harness: shut every installed plugin down, then start from a
   * fresh MockShell.
   *
   * A plugin's shutdown is what clears module-level state it registered —
   * the auth-service plugin's active-service singleton, for one — and bun
   * runs every test file in one process, so a plugin left running leaks
   * into the next file. The shutdown hooks run synchronously up to their
   * first await, so even an un-awaited reset() leaves no such state behind;
   * await it when a plugin's shutdown does async work the next test relies
   * on.
   */
  async reset(): Promise<void> {
    const plugins = this.installedPlugins.splice(0).reverse();
    this.plugin = undefined;
    this.capabilities = undefined;
    // Create a fresh MockShell
    this.mockShell = createMockShell({
      logger: this.mockShell.getLogger(),
    });
    for (const plugin of plugins) {
      await plugin.shutdown?.();
    }
  }

  /**
   * Detect plugin type from plugin instance
   */
  private getPluginType(plugin: Plugin): PluginType {
    return plugin.type;
  }
}

/**
 * Create a test harness for any plugin type
 */
export function createPluginHarness<T extends Plugin = Plugin>(
  options?: HarnessOptions,
): PluginTestHarness<T> {
  return new PluginTestHarness<T>({
    logContext: "plugin-test",
    ...options,
  });
}

// ── Test assertion helpers ──

/**
 * Assert a tool result is the success variant.
 * Throws if not — narrows the type for subsequent access.
 */
export function expectSuccess(
  result: ToolResponse,
): asserts result is ToolSuccess {
  if (!("success" in result) || !result.success) {
    throw new Error(`Expected tool success but got: ${JSON.stringify(result)}`);
  }
}

/**
 * Assert a tool result is the error variant.
 * Throws if not — narrows the type for subsequent access.
 */
export function expectError(result: ToolResponse): asserts result is ToolError {
  if (!("success" in result) || result.success !== false) {
    throw new Error(`Expected tool error but got: ${JSON.stringify(result)}`);
  }
}

/**
 * Assert a tool result is a confirmation request.
 * Throws if not — narrows the type for subsequent access.
 */
export function expectConfirmation(
  result: ToolResponse,
): asserts result is ToolConfirmation {
  if (!("needsConfirmation" in result)) {
    throw new Error(`Expected confirmation but got: ${JSON.stringify(result)}`);
  }
}

/**
 * The arguments a confirmation carries back, as a record.
 *
 * `ToolConfirmation.args` is `unknown` — whatever the tool was called with —
 * and tests re-submit it to complete the flow. Parsing is what proves the
 * confirmation carried the arguments through; asserting a record onto it would
 * keep passing against a confirmation that carried nothing at all.
 */
export function confirmationArgs(
  confirmation: ToolConfirmation,
): Record<string, unknown> {
  return z.record(z.string(), z.unknown()).parse(confirmation.args);
}

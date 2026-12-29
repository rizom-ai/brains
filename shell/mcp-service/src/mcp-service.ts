import type { IMessageBus } from "@brains/messaging-service";
import { type UserPermissionLevel } from "@brains/templates";
import type { Logger } from "@brains/utils/logger";
import type { McpServer } from "@modelcontextprotocol/server";
import {
  canExposePrompt,
  canExposeToolOnProtocol,
  canUseDebug,
  createMcpServerInstance,
  filterAgentToolsForPermission,
  filterProtocolToolsForPermission,
  filterToolsForPermission,
  registerPromptOnServer,
  registerResourceOnServer,
  registerResourceTemplateOnServer,
  registerToolOnServer,
  type RegisteredPrompt,
  type RegisteredResource,
  type RegisteredTemplate,
  type RegisteredTool,
} from "./mcp-registration";
import type {
  IMCPService,
  MCPProtocolMode,
  Prompt,
  Resource,
  ResourceTemplate,
  Tool,
} from "./types";
import { wrapToolWithResponseValidation } from "./tool-response-validation";

/**
 * MCP Service for managing tool and resource registration
 * Provides the core MCP server instance that interfaces can use
 */
export class MCPService implements IMCPService {
  private readonly logger: Logger;
  private readonly messageBus: IMessageBus;
  private mcpServer: McpServer;

  // Track registered tools and resources
  private readonly registeredTools = new Map<string, RegisteredTool>();
  private readonly registeredResources = new Map<string, RegisteredResource>();
  private readonly registeredTemplates: RegisteredTemplate[] = [];
  private readonly registeredPrompts: RegisteredPrompt[] = [];

  // Track plugin instructions for agent system prompt
  private readonly pluginInstructions = new Map<string, string>();

  // Default permission level and external protocol mode for the service
  private permissionLevel: UserPermissionLevel = "admin";
  private isAnchor = false;
  private protocolMode: MCPProtocolMode = "basic";

  public static createFresh(
    messageBus: IMessageBus,
    logger: Logger,
  ): MCPService {
    return new MCPService(messageBus, logger);
  }

  private constructor(messageBus: IMessageBus, logger: Logger) {
    this.messageBus = messageBus;
    this.logger = logger.child("MCPService");
    this.mcpServer = createMcpServerInstance();

    this.logger.debug("MCPService initialized");
  }

  /**
   * Get the MCP server instance for transport layers
   */
  public getMcpServer(): McpServer {
    return this.mcpServer;
  }

  /**
   * Create a fresh MCP server instance with all registered tools/resources.
   * Stateless HTTP invokes this for every authenticated request.
   */
  public createMcpServer(permissionLevel?: UserPermissionLevel): McpServer {
    const server = createMcpServerInstance();
    this.registerEntriesOnServer(
      server,
      permissionLevel ?? this.permissionLevel,
      this.protocolMode,
    );
    return server;
  }

  /**
   * Set the permission level for this service
   */
  public setPermissionLevel(level: UserPermissionLevel): void {
    this.permissionLevel = level;
    this.mcpServer = createMcpServerInstance();
    this.registerEntriesOnServer(
      this.mcpServer,
      this.permissionLevel,
      this.protocolMode,
    );
    this.logger.debug(`Permission level set to ${level}`);
  }

  /**
   * Set whether the configured transport caller is the brain Anchor.
   */
  public setAnchorStatus(isAnchor: boolean): void {
    this.isAnchor = isAnchor;
    this.mcpServer = createMcpServerInstance();
    this.registerEntriesOnServer(
      this.mcpServer,
      this.permissionLevel,
      this.protocolMode,
    );
    this.logger.debug(`Anchor status set to ${isAnchor}`);
  }

  /**
   * Select which tools are exposed on the external MCP protocol server.
   */
  public setProtocolMode(mode: MCPProtocolMode): void {
    this.protocolMode = mode;
    this.mcpServer = createMcpServerInstance();
    this.registerEntriesOnServer(
      this.mcpServer,
      this.permissionLevel,
      this.protocolMode,
    );
    this.logger.debug(`MCP protocol mode set to ${mode}`);
  }

  /**
   * Register a tool with the MCP server
   */
  public registerTool(pluginId: string, tool: Tool): void {
    if (this.registeredTools.has(tool.name)) {
      throw new Error(`Tool ${tool.name} is already registered`);
    }
    const validatedTool = wrapToolWithResponseValidation(
      pluginId,
      tool,
      this.logger,
    );

    // Commit ownership only after protocol registration succeeds. Hidden tools
    // still enter the registry so permission changes can expose them later.
    // Only expose on the MCP protocol server if transport permission allows.
    if (
      canExposeToolOnProtocol(
        this.permissionLevel,
        pluginId,
        validatedTool,
        this.protocolMode,
      )
    ) {
      this.registerToolOnServer(
        this.mcpServer,
        pluginId,
        validatedTool,
        this.permissionLevel,
      );
    }

    this.registeredTools.set(validatedTool.name, {
      pluginId,
      tool: validatedTool,
    });
    this.logger.debug(`Registered tool ${validatedTool.name} from ${pluginId}`);
  }

  /**
   * Register a resource with the MCP server
   */
  public registerResource(pluginId: string, resource: Resource): void {
    if (this.registeredResources.has(resource.uri)) {
      throw new Error(`Resource ${resource.uri} is already registered`);
    }

    // Only expose on MCP protocol server if transport permission allows.
    if (canUseDebug(this.permissionLevel, this.protocolMode)) {
      registerResourceOnServer(this.mcpServer, resource);
    }

    this.registeredResources.set(resource.uri, { pluginId, resource });
    this.logger.debug(`Registered resource ${resource.uri} from ${pluginId}`);
  }

  /**
   * Register a resource template with parameterized URI.
   *
   * Always stores in the internal registry so that per-request servers
   * (createMcpServer(admin)) can re-expose the template even when the
   * default service permission is lower. The protocol server only sees the
   * template if the current permission allows it, matching plain resources.
   */
  public registerResourceTemplate<K extends string = string>(
    pluginId: string,
    template: ResourceTemplate<K>,
  ): void {
    if (
      this.registeredTemplates.some(
        (entry) => entry.template.name === template.name,
      )
    ) {
      throw new Error(
        `Resource template ${template.name} is already registered`,
      );
    }

    if (canUseDebug(this.permissionLevel, this.protocolMode)) {
      registerResourceTemplateOnServer(this.mcpServer, template);
    }

    this.registeredTemplates.push({ pluginId, template });
    this.logger.debug(
      `Registered resource template ${template.uriTemplate} from ${pluginId}`,
    );
  }

  /**
   * Register an MCP prompt.
   *
   * Mirrors registerTool: always store in the internal registry so per-request
   * servers (createMcpServer(admin)) can re-expose the prompt even when the
   * default service permission is lower. The protocol server only sees the
   * prompt if the current permission allows it.
   */
  public registerPrompt(pluginId: string, prompt: Prompt): void {
    if (
      this.registeredPrompts.some((entry) => entry.prompt.name === prompt.name)
    ) {
      throw new Error(`Prompt ${prompt.name} is already registered`);
    }

    if (
      canUseDebug(this.permissionLevel, this.protocolMode) &&
      canExposePrompt(this.permissionLevel, prompt)
    ) {
      registerPromptOnServer(this.mcpServer, prompt);
    }

    this.registeredPrompts.push({ pluginId, prompt });
    this.logger.debug(`Registered prompt ${prompt.name} from ${pluginId}`);
  }

  /**
   * List all registered tools
   */
  public listTools(): RegisteredTool[] {
    return Array.from(this.registeredTools.values());
  }

  public getCliTools(): RegisteredTool[] {
    return this.listTools().filter(({ tool }) => tool.cli !== undefined);
  }

  /**
   * List tools filtered by user permission level
   * Used for per-message filtering in multi-user contexts (e.g., Matrix rooms)
   * @param userLevel The user's permission level for this message
   * @returns Tools the user is allowed to use
   */
  public listToolsForPermissionLevel(
    userLevel: UserPermissionLevel,
  ): RegisteredTool[] {
    return filterToolsForPermission(this.listTools(), userLevel);
  }

  public listAgentToolsForPermissionLevel(
    userLevel: UserPermissionLevel,
    actorLevel?: UserPermissionLevel,
  ): RegisteredTool[] {
    return filterAgentToolsForPermission(
      this.listTools(),
      userLevel,
      actorLevel,
    );
  }

  public listProtocolToolsForPermissionLevel(
    userLevel: UserPermissionLevel,
    mode: MCPProtocolMode,
  ): RegisteredTool[] {
    return filterProtocolToolsForPermission(this.listTools(), userLevel, mode);
  }

  /**
   * List all registered resources
   */
  public listResources(): RegisteredResource[] {
    return Array.from(this.registeredResources.values());
  }

  public registerInstructions(pluginId: string, instructions: string): void {
    this.pluginInstructions.set(pluginId, instructions);
    this.logger.debug(`Registered instructions from plugin: ${pluginId}`);
  }

  public unregisterPlugin(pluginId: string): void {
    for (const [name, entry] of this.registeredTools) {
      if (entry.pluginId === pluginId) this.registeredTools.delete(name);
    }
    for (const [uri, entry] of this.registeredResources) {
      if (entry.pluginId === pluginId) this.registeredResources.delete(uri);
    }
    for (let index = this.registeredTemplates.length - 1; index >= 0; index--) {
      if (this.registeredTemplates[index]?.pluginId === pluginId) {
        this.registeredTemplates.splice(index, 1);
      }
    }
    for (let index = this.registeredPrompts.length - 1; index >= 0; index--) {
      if (this.registeredPrompts[index]?.pluginId === pluginId) {
        this.registeredPrompts.splice(index, 1);
      }
    }
    this.pluginInstructions.delete(pluginId);

    this.mcpServer = createMcpServerInstance();
    this.registerEntriesOnServer(
      this.mcpServer,
      this.permissionLevel,
      this.protocolMode,
    );
    this.logger.debug(`Unregistered MCP capabilities from plugin: ${pluginId}`);
  }

  public getInstructions(): string[] {
    return Array.from(this.pluginInstructions.values());
  }

  private registerEntriesOnServer(
    server: McpServer,
    permissionLevel: UserPermissionLevel,
    protocolMode: MCPProtocolMode,
  ): void {
    for (const { pluginId, tool } of this.registeredTools.values()) {
      if (
        canExposeToolOnProtocol(permissionLevel, pluginId, tool, protocolMode)
      ) {
        this.registerToolOnServer(server, pluginId, tool, permissionLevel);
      }
    }

    // Resources, their list/completion callbacks and prompts all run outside chat.
    if (!canUseDebug(permissionLevel, protocolMode)) return;

    for (const { resource } of this.registeredResources.values()) {
      registerResourceOnServer(server, resource);
    }
    for (const { template } of this.registeredTemplates) {
      registerResourceTemplateOnServer(server, template);
    }

    for (const { prompt } of this.registeredPrompts) {
      if (canExposePrompt(permissionLevel, prompt)) {
        registerPromptOnServer(server, prompt);
      }
    }
  }

  private registerToolOnServer(
    server: McpServer,
    pluginId: string,
    tool: Tool,
    permissionLevel: UserPermissionLevel,
  ): void {
    registerToolOnServer(
      server,
      pluginId,
      tool,
      this.messageBus,
      this.logger,
      permissionLevel,
      this.isAnchor,
    );
  }
}

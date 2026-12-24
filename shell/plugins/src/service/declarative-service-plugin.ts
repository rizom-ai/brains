import {
  bindServiceSlot,
  type PackageBinding,
} from "./service-runtime-bindings";
import type { JsonObject } from "@brains/contracts";
import type { Resource, Tool } from "@brains/mcp-service";
import { type ComponentType } from "@brains/templates";
import { getErrorMessage } from "@brains/utils/error";
import type { Logger } from "@brains/utils/logger";
import type { z } from "@brains/utils/zod";
import { emptyPluginState } from "../base/empty-state";
import { SYSTEM_CHANNELS } from "../system-channels";
import type {
  Plugin,
  PluginCapabilities,
  PluginRegistrationContext,
  IShell,
} from "../interfaces";
import type { AnyAccountSettingsDefinition } from "../operator/account-settings-definition-contract";
import type { AccountSettingsRegistration } from "../operator/account-settings-registry";
import { createActTool } from "./action-tool";
import {
  accountSettingsRegistryFor,
  authAuthorityFor,
  claimSystemTypeFor,
  studioGroupingsFor,
  studioWorkspaceRegistryFor,
  type CapabilityHolder,
} from "./first-party-capabilities";
import {
  runtimeServiceTemplates,
  serviceTemplateFormatter,
  type ErasedServiceTemplate,
} from "./service-templates";
import { serveServiceDataSource } from "./service-data-sources";
import type { ActionOperation, ReadOperation } from "../contracts/operation";
import {
  identityConfigSchema,
  type InstalledPluginPackageMetadata,
} from "../package-definition";
import type { AnyEntityDefinition } from "../entity/entity-definition-contract";
import { runPluginCleanups } from "../internal/plugin-cleanup";
import { packageRuntimeState } from "../internal/state-namespace";
import type { ServiceRuntimeBinding } from "./service-runtime";
import type { ServiceToolCall } from "./service-runtime-namespaces";
import { PluginCore } from "../plugin-core";
import {
  noFirstPartyServiceDeclarations,
  type FirstPartyServiceDeclarations,
} from "./first-party-service";

import {
  createServicePluginContext,
  type ServicePluginContext,
} from "./context";
import type {
  NormalizedServiceDefinitionInput,
  ServiceEntityAccess,
  ServiceMessaging,
  ServiceSchemaMap,
  ServiceTemplateShapeMap,
} from "./service-definition-contract";
import { anonymousCaller } from "./job-authority";
import {
  isReturnToRoute,
  type AnyDeclaredRouteDefinition,
} from "../interface/route-definition-contract";
import { createDeclaredRoute } from "../internal/declared-route";
import type { WebRouteDefinition } from "../types/web-routes";
import type { StaticSiteOutput } from "../internal/http-host";
import type { ApiRouteDefinition } from "../types/api-routes";
import { ServiceCalls } from "./service-calls";
import { ServiceAccountSettingsWriter } from "./service-account-settings";
import { createServiceEntityAccess } from "./service-entity-access";
import { ServiceJobRegistry } from "./service-job-registry";
import { serviceContentGeneration } from "./service-content-generation";
import {
  registerServicePrompts,
  runtimeServiceResource,
} from "./service-prompts-and-resources";
import {
  runtimeServiceTool,
  serviceReadTool,
  serviceToolAsWritten,
  type ToolOwner,
} from "./service-tools";
import { registerServiceSubscriptions } from "./service-subscriptions";
import type { ServiceOperatorHost } from "./service-operator-host";
import { ServiceOperations } from "./service-operations";
import { ServiceOperatorSurfaces } from "./service-operator-surfaces";

export type BoundServiceOperation = { readonly pluginId: string } & (
  | { readonly kind: "read"; readonly operation: ReadOperation }
  | { readonly kind: "action"; readonly operation: ActionOperation }
);

/** Access the already checked operations, never the raw bindings or MCP handlers. */
export function serviceOperationsOf(plugin: Plugin): BoundServiceOperation[] {
  return plugin instanceof DeclarativeServicePlugin
    ? plugin.boundOperations()
    : [];
}

class DeclarativeServicePlugin<
  TConfigSchema extends z.ZodType<object, object>,
  TState extends object,
  TPromptSchemas extends ServiceSchemaMap,
  TTemplateSchemas extends ServiceSchemaMap,
  TAccountSettings extends AnyAccountSettingsDefinition | undefined,
  TTemplateDefinitions extends ServiceTemplateShapeMap,
  TEntities extends readonly AnyEntityDefinition[],
> extends PluginCore<
  z.output<TConfigSchema>,
  z.output<TConfigSchema>,
  ServicePluginContext
> {
  public readonly type = "service" as const;

  private readonly definition: NormalizedServiceDefinitionInput<
    TConfigSchema,
    TState,
    TPromptSchemas,
    TTemplateSchemas,
    TAccountSettings,
    TTemplateDefinitions,
    TEntities
  >;
  /** The caller a slot's `entities` acts as inside a tool or a running job. */
  private readonly calls: ServiceCalls;
  private entityAccessCache: ServiceEntityAccess<TEntities[number]> | undefined;
  private readonly publicId: string;
  /** What a first-party class declared beside the definition, as written. */
  private readonly declarations: FirstPartyServiceDeclarations;
  /** Registered before this plugin; a first-party class's, named by the composer. */
  public readonly dependencies: string[];
  private readonly cleanups: Array<() => void | Promise<void>> = [];
  private readonly jobRegistry: ServiceJobRegistry;
  /** Releases the contracts this package answers. */
  private readonly answered: Array<() => void> = [];
  /** What a first-party package runs once the brain is ready. */
  private readonly readyHandlers: Array<() => Promise<void>> = [];
  /** What a first-party package runs once every plugin has registered. */
  private readonly registeredHandlers: Array<() => Promise<void>> = [];
  private initialSyncAnswered = false;
  private readonly registeringHandlers: Array<() => Promise<void>> = [];
  private routes: WebRouteDefinition[] = [];
  private readonly operatorAbortController = new AbortController();
  /** The package's reads and actions, and what callers confirmed of them. */
  private readonly operations = new ServiceOperations<
    TConfigSchema,
    TState,
    TAccountSettings,
    TEntities[number]
  >();
  /** The Studio workspaces and Dashboard widgets this package registered. */
  private readonly surfaces = new ServiceOperatorSurfaces<
    TConfigSchema,
    TState,
    TAccountSettings,
    TEntities[number]
  >();
  private accountSettingsRegistration:
    AccountSettingsRegistration<NonNullable<TAccountSettings>> | undefined;
  private readonly accountSettingsWriter: ServiceAccountSettingsWriter<TAccountSettings>;
  private scopedShell: IShell | undefined;
  private state: TState | undefined;
  private tools: Tool[] | undefined;
  private resources: Resource[] | undefined;

  constructor(
    definition: NormalizedServiceDefinitionInput<
      TConfigSchema,
      TState,
      TPromptSchemas,
      TTemplateSchemas,
      TAccountSettings,
      TTemplateDefinitions,
      TEntities
    >,
    config: z.output<TConfigSchema>,
    metadata: InstalledPluginPackageMetadata,
    id: string,
    dependencies: readonly string[],
    declarations: FirstPartyServiceDeclarations,
  ) {
    super(id, metadata, config, identityConfigSchema());
    this.definition = definition;
    this.declarations = declarations;
    this.publicId = definition.id;
    this.dependencies = [...dependencies];
    this.calls = new ServiceCalls(id, () => this.getContext());
    this.jobRegistry = new ServiceJobRegistry({
      id,
      publicId: this.publicId,
      calls: this.calls,
      logger: (): Logger => this.logger,
      context: (): ServicePluginContext => this.getContext(),
    });
    this.accountSettingsWriter = new ServiceAccountSettingsWriter({
      publicId: this.publicId,
      calls: this.calls,
      context: (): ServicePluginContext => this.getContext(),
      registration: ():
        | AccountSettingsRegistration<NonNullable<TAccountSettings>>
        | undefined => this.accountSettingsRegistration,
    });
  }

  /** The ids of the projection rules the package's own types declare. */
  private ownProjectionRuleIds(): ReadonlySet<string> {
    return new Set(
      this.definition.entities.flatMap(({ projectionRules }) =>
        (typeof projectionRules === "function"
          ? // Only the ids are read; a rule's template names are not used.
            projectionRules({ template: (localName) => localName })
          : (projectionRules ?? [])
        ).map(({ id }) => id),
      ),
    );
  }

  public override async register(
    shell: IShell,
    registrationContext?: PluginRegistrationContext,
  ): Promise<PluginCapabilities> {
    this.scopedShell = shell;
    const context = createServicePluginContext(
      shell,
      this.id,
      registrationContext,
    );
    this.context = context;
    this.setupMessageHandlers(context);
    await this.onRegister();
    try {
      this.operations.bind(this.operatorHost());
    } catch (error) {
      throw new Error(
        `Service "${this.publicId}" package "${this.packageName}" could not bind operations: ${getErrorMessage(error)}`,
        { cause: error },
      );
    }
    return this.getCapabilities();
  }

  protected override async onRegister(): Promise<void> {
    const context = this.getContext();
    if (this.definition.accountSettings && !context.executionOnly) {
      this.accountSettingsRegistration = context.accountSettings.register({
        ownerPluginId: this.id,
        packageName: this.packageName,
        definitionId: this.definition.id,
        definition: this.definition.accountSettings,
      });
    }
    this.state = this.definition.setup
      ? await this.definition.setup(
          this.withRuntime({
            config: this.config,
            lifecycle: {
              onCleanup: (cleanup): void => {
                this.cleanups.push(cleanup);
              },
            },
            runtimeState: packageRuntimeState(
              context.runtimeState,
              this.packageName,
            ),
          }),
        )
      : emptyPluginState<TState>();

    const templates = serviceTemplateFormatter(this.erasedTemplates());
    context.templates.register(
      runtimeServiceTemplates(this.publicId, this.erasedTemplates()),
      this.id,
    );
    registerServicePrompts(
      this.requireShell(),
      this.id,
      this.publicId,
      this.definition.prompts ?? {},
    );

    const bindings =
      this.definition.jobs?.(
        this.withRuntime({
          config: this.config,
          state: this.state,
          entities: this.entityAccess(),
          messaging: this.messaging(),
          templates,
        }),
      ) ?? [];
    this.jobRegistry.register(
      context,
      bindings,
      () =>
        this.declarations.jobHandlers?.run(
          this.withRuntime({ config: this.config, state: this.state }),
        ) ?? [],
    );
    this.registerSubscriptions();
    this.routes = (
      this.definition.routes?.(
        this.withRuntime({
          config: this.config,
          state: this.state,
          entities: this.entityAccess(),
          jobs: this.jobRegistry.jobs(),
          messaging: this.messaging(),
          accountSettings: this.accountSettingsWriter.writer(),
        }),
      ) ?? []
    ).map((route) => this.runtimeRoute(route));
    // As its class served them, after the routes the definition declares.
    this.routes.push(
      ...(this.declarations.webRoutes?.run(
        this.withRuntime({ config: this.config, state: this.state }),
      ) ?? []),
    );
    // Where the rest of its class's onRegister ran, as the package.
    for (const handler of this.registeringHandlers.splice(0)) {
      await this.calls.run(this.calls.packageCall(), handler);
    }
  }

  importsStartupContent(): boolean {
    return (
      this.declarations.startupImport?.run({ config: this.config }) === true
    );
  }

  getWebRoutes(): WebRouteDefinition[] {
    return [...this.routes];
  }

  /** The tool-backed API routes its class served, as written. */
  getApiRoutes(): ApiRouteDefinition[] {
    return [
      ...(this.declarations.apiRoutes?.run({
        config: this.config,
        state: this.state,
      }) ?? []),
    ];
  }

  /** Where its class wrote the site the runtime's HTTP host serves, if it did. */
  public getStaticSiteOutput(): StaticSiteOutput | undefined {
    return this.declarations.staticSiteOutput?.run({ config: this.config });
  }

  /** A declared route, served as its caller. */
  private runtimeRoute(route: AnyDeclaredRouteDefinition): WebRouteDefinition {
    if (isReturnToRoute(route)) {
      this.surfaces.returnTargets.push({ route, workspace: route.returnTo });
    }
    const permissions = this.requireShell().getPermissionService();
    return createDeclaredRoute(route, {
      declarationId: this.publicId,
      permissions: {
        getUserLevel: (declarationId, actorId) =>
          permissions.determineUserLevel(declarationId, actorId),
        isAnchor: (declarationId, actorId) =>
          permissions.isAnchor(declarationId, actorId),
      },
      anonymous: anonymousCaller(this.id),
      runAs: (caller, request, run) =>
        this.calls.run(this.calls.routeCall(caller, request), run),
      logger: this.logger,
      workspaceUrl: (workspace) => this.surfaces.workspaceUrls.get(workspace),
    });
  }

  protected override async onRegistrationComplete(): Promise<void> {
    const context = this.getContext();
    if (
      this.definition.accountSettings &&
      !context.executionOnly &&
      !context.accountSettings.hasBackend()
    ) {
      throw new Error(
        `Service "${this.publicId}" account settings require auth-service and an account settings encryption key`,
      );
    }
    // In every process, as the class's onRegistrationComplete ran.
    for (const handler of this.registeredHandlers) await handler();
    if (context.executionOnly) return;
    await this.surfaces.register(this.operatorHost());
  }

  public boundOperations(): BoundServiceOperation[] {
    if (
      !this.context ||
      this.operatorAbortController.signal.aborted ||
      this.context.executionOnly
    )
      return [];
    const pluginId = this.publicId;
    return [
      ...this.operations.reads.map((operation): BoundServiceOperation => ({
        pluginId,
        kind: "read",
        operation,
      })),
      ...this.operations.actions.map((operation): BoundServiceOperation => ({
        pluginId,
        kind: "action",
        operation,
      })),
    ];
  }

  protected override async getTools(): Promise<Tool[]> {
    if (this.tools) return this.tools;
    const state = this.requireState();
    const definitions =
      this.definition.tools?.(
        this.withRuntime({
          config: this.config,
          state,
          entities: this.entityAccess(),
          jobs: this.jobRegistry.jobs(),
          messaging: this.messaging(),
          accountSettings: this.accountSettingsWriter.writer(),
          templates: serviceTemplateFormatter(this.erasedTemplates()),
          content: serviceContentGeneration(
            this.id,
            this.getContext(),
            this.erasedTemplates(),
            this.calls,
          ),
        }),
      ) ?? [];
    const owner: ToolOwner = {
      publicId: this.publicId,
      calls: this.calls,
      logger: (): Logger => this.logger,
    };
    const declared = definitions.map((definition) =>
      runtimeServiceTool(owner, definition),
    );
    // As its class registered them, each run as its caller.
    const asWritten = (
      this.declarations.tools?.run(
        this.withRuntime({ config: this.config, state }),
      ) ?? []
    ).map((tool) => serviceToolAsWritten(tool, this.calls));
    const tools = [
      ...declared,
      ...asWritten,
      ...this.operations.reads.map((operation) =>
        serviceReadTool(this.publicId, operation),
      ),
    ];
    const actTool = createActTool(
      `${this.publicId}_act`,
      this.operations.actions,
      this.operations.actions.filter((operation) => !operation.agentRoute),
    );
    if (actTool) tools.push(actTool);
    const names = new Set<string>();
    for (const { name } of tools) {
      if (names.has(name)) {
        throw new Error(
          `Service "${this.publicId}" defines tool "${name}" more than once`,
        );
      }
      names.add(name);
    }
    this.tools = tools.map((tool) => {
      const agentSpecialty = this.definition.agentSpecialties?.[tool.name];
      return agentSpecialty ? { ...tool, agentSpecialty } : tool;
    });
    return this.tools;
  }

  protected override async getResources(): Promise<Resource[]> {
    if (this.resources) return this.resources;
    const definitions =
      this.definition.resources?.({
        config: this.config,
        state: this.requireState(),
      }) ?? {};
    this.resources = Object.entries(definitions).map(([name, definition]) =>
      runtimeServiceResource(name, definition),
    );
    return this.resources;
  }

  protected override async getInstructions(): Promise<string | undefined> {
    return this.definition.instructions?.({
      config: this.config,
      state: this.requireState(),
    });
  }

  protected override async onReady(): Promise<void> {
    for (const handler of this.readyHandlers) await handler();
  }

  protected override async onShutdown(): Promise<void> {
    this.operatorAbortController.abort(
      new Error(`Service "${this.publicId}" is shutting down`),
    );
    this.operations.actionConfirmations.clear();
    await this.surfaces.shutdown(this.operatorHost());
    this.tools = undefined;
    this.operations.reads = [];
    this.operations.actions = [];
    this.resources = undefined;
    this.routes = [];
    this.jobRegistry.release();
    this.readyHandlers.splice(0);
    this.registeredHandlers.splice(0);
    this.initialSyncAnswered = false;
    await runPluginCleanups([
      ...this.answered.splice(0).reverse(),
      ...this.cleanups.splice(0).reverse(),
    ]);
  }

  private requireState(): TState {
    if (this.state === undefined) {
      throw new Error(`Service "${this.publicId}" has not completed setup`);
    }
    return this.state;
  }

  /** Asking other packages over the bus, as this package. */
  private messaging(): ServiceMessaging {
    const context = this.getContext();
    const messaging: ServiceMessaging = {
      request: (contract, request) =>
        context.messaging.request(contract, request),
      command: (contract, request) =>
        context.messaging.command(contract, request),
      // A published message is an event: every subscriber hears it.
      publish: (channel, payload) =>
        context.messaging.broadcast(channel, payload),
    };
    return Object.freeze(messaging);
  }
  /**
   * Start the startup import once every plugin has registered, as the
   * package, in the main process only and once.
   */
  private answerInitialSync(handler: () => Promise<void>): void {
    const context = this.getContext();
    if (this.initialSyncAnswered) {
      throw new Error(
        `Service "${this.publicId}" answers its initial sync more than once`,
      );
    }
    this.initialSyncAnswered = true;
    if (context.executionOnly) return;
    this.answered.push(
      context.messaging.subscribe(
        SYSTEM_CHANNELS.pluginsRegistered,
        async () => {
          await this.calls.run(this.calls.packageCall(), handler);
          return { success: true };
        },
      ),
    );
  }

  /** Answer the contracts the `subscriptions` slot binds, as the package. */
  private registerSubscriptions(): void {
    if (!this.definition.subscriptions) return;
    registerServiceSubscriptions(
      this.capabilityHolder(),
      this.calls,
      (answer) =>
        this.definition.subscriptions?.(
          this.withRuntime({
            config: this.config,
            state: this.requireState(),
            entities: this.entityAccess(),
            jobs: this.jobRegistry.jobs(),
            messaging: this.messaging(),
            answer,
          }),
        ) ?? [],
    );
  }

  /**
   * A slot context with the first-party runtime attached: answers and
   * channels heard through it act as the package, and are released when it
   * shuts down. The binding is built one capability group at a time.
   */
  private withRuntime<TContext extends object>(
    slotContext: TContext,
  ): TContext {
    return bindServiceSlot(
      slotContext,
      this.getContext(),
      this.packageBinding(),
      {
        authAuthority: () =>
          this.declarations.authAuthority
            ? authAuthorityFor(this.capabilityHolder())
            : undefined,
        accountSettings: () =>
          accountSettingsRegistryFor(this.capabilityHolder()),
        groupings: () => studioGroupingsFor(this.capabilityHolder()),
        workspaceRegistry: () =>
          studioWorkspaceRegistryFor(this.capabilityHolder()),
        claim: (type) => claimSystemTypeFor(this.capabilityHolder(), type),
        runProjectionRule: async (
          ruleId,
          options,
        ): ReturnType<ServiceRuntimeBinding["runProjectionRule"]> => {
          const shell = this.scopedShell;
          if (!shell || !this.ownProjectionRuleIds().has(ruleId)) {
            throw new Error(
              `Unknown projection rule "${ruleId}" for ${this.id}`,
            );
          }
          return shell.runProjectionRule(ruleId, options);
        },
        dataSource: (declaration, options = {}) =>
          serveServiceDataSource(
            this.capabilityHolder(),
            this.definition.entities,
            declaration,
            options,
          ),
        workspaceUrl: (workspace) => this.surfaces.workspaceUrls.get(workspace),
        dashboardWidget: (widget) =>
          this.surfaces.registerDashboardWidget(this.operatorHost(), widget),
      },
    );
  }

  /**
   * The package itself: who it is, and the hooks its handlers, answers and
   * registration run through, each kept until it shuts down.
   */
  private packageBinding(): PackageBinding {
    return {
      logger: this.logger,
      pluginId: this.id,
      asPackage: (run) => this.calls.run(this.calls.packageCall(), run),
      onRelease: (release): void => {
        this.answered.push(release);
      },
      onReady: (handler): void => {
        this.readyHandlers.push(handler);
      },
      onRegistered: (handler): void => {
        this.registeredHandlers.push(handler);
      },
      registering: (handler): void => {
        this.registeringHandlers.push(handler);
      },
      initialSync: (handler): void => {
        this.answerInitialSync(handler);
      },
      retries: this.retries,
      toolCall: (): ServiceToolCall | undefined => {
        const call = this.calls.toolContext.getStore();
        return call
          ? Object.freeze({
              ...(call.conversationId !== undefined && {
                conversationId: call.conversationId,
              }),
              ...(call.userPermissionLevel !== undefined && {
                userPermissionLevel: call.userPermissionLevel,
              }),
            })
          : undefined;
      },
    };
  }

  /**
   * The one `entities` a slot is given: definition-typed reads and writes to
   * the header's types, each as the current caller.
   */
  private entityAccess(): ServiceEntityAccess<TEntities[number]> {
    this.entityAccessCache ??= createServiceEntityAccess({
      publicId: this.publicId,
      entities: this.definition.entities,
      calls: this.calls,
      context: this.getContext(),
      shell: () => this.requireShell(),
    });
    return this.entityAccessCache;
  }

  /**
   * Erase each template's schema type where it is still known, binding format
   * to the schema it belongs to. Reading the definition's mapped type as a
   * plain record is not assignable — ServiceTemplateDefinition is
   * contravariant in its schema through `format` — so the erasure happens here
   * rather than being asserted away at the read site.
   */
  private erasedTemplateCache: Map<string, ErasedServiceTemplate> | undefined;

  /** Built once per plugin instance; the definition never changes after construction. */
  private erasedTemplates(): Map<string, ErasedServiceTemplate> {
    this.erasedTemplateCache ??= new Map(
      Object.entries(this.definition.templates ?? {}).map(
        ([name, template]) => {
          const { format, renderers } = template;
          if (!format && !renderers) {
            throw new Error(
              `Service "${this.publicId}" template "${name}" neither formats nor renders`,
            );
          }
          return [
            name,
            {
              schema: template.schema,
              description: template.description,
              generation: template.generation,
              format:
                format &&
                ((value: unknown): string =>
                  format({ value: template.schema.parse(value) })),
              component:
                renderers &&
                ((props: JsonObject): ReturnType<ComponentType<JsonObject>> =>
                  renderers.web(template.schema.parse(props))),
            },
          ];
        },
      ),
    );
    return this.erasedTemplateCache;
  }

  /** This service as the holder of a first-party capability. */
  private capabilityHolder(): CapabilityHolder {
    return {
      pluginId: this.id,
      publicId: this.publicId,
      packageName: this.packageName,
      context: this.getContext(),
      shell: () => this.requireShell(),
      release: (undo): void => {
        this.answered.push(undo);
      },
    };
  }

  /** This service as the host of its operations and operator surfaces. */
  private operatorHost(): ServiceOperatorHost<
    TConfigSchema,
    TState,
    TAccountSettings,
    TEntities[number]
  > {
    return {
      pluginId: this.id,
      publicId: this.publicId,
      packageName: this.packageName,
      config: this.config,
      logger: this.logger,
      context: () => this.getContext(),
      shell: () => this.requireShell(),
      state: () => this.requireState(),
      calls: this.calls,
      definition: this.definition,
      accountSettingsRegistration: this.accountSettingsRegistration,
      entities: () => this.entityAccess(),
      accountSettings: () => this.accountSettingsWriter.writer(),
      withRuntime: (slotContext) => this.withRuntime(slotContext),
      runtimeSignal: this.operatorAbortController.signal,
      release: (undo): void => {
        this.answered.push(undo);
      },
    };
  }

  private requireShell(): IShell {
    const shell = this.scopedShell;
    if (!shell) throw new Error(`Service "${this.publicId}" has no shell`);
    return shell;
  }
}

export function createDeclarativeServicePlugin<
  TConfigSchema extends z.ZodType<object, object>,
  TState extends object,
  TPromptSchemas extends ServiceSchemaMap,
  TTemplateSchemas extends ServiceSchemaMap,
  TAccountSettings extends AnyAccountSettingsDefinition | undefined,
  TTemplateDefinitions extends ServiceTemplateShapeMap,
  TEntities extends readonly AnyEntityDefinition[],
>(
  definition: NormalizedServiceDefinitionInput<
    TConfigSchema,
    TState,
    TPromptSchemas,
    TTemplateSchemas,
    TAccountSettings,
    TTemplateDefinitions,
    TEntities
  >,
  config: z.output<TConfigSchema>,
  metadata: InstalledPluginPackageMetadata,
  id: string,
  /** The plugins a first-party class declared it depends on; none otherwise. */
  dependencies: readonly string[] = [],
  /** What a first-party class declared beside the definition, as written. */
  declarations: FirstPartyServiceDeclarations = noFirstPartyServiceDeclarations,
): DeclarativeServicePlugin<
  TConfigSchema,
  TState,
  TPromptSchemas,
  TTemplateSchemas,
  TAccountSettings,
  TTemplateDefinitions,
  TEntities
> {
  return new DeclarativeServicePlugin(
    definition,
    config,
    metadata,
    id,
    dependencies,
    declarations,
  );
}

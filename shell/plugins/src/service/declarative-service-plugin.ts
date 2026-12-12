import { AsyncLocalStorage } from "node:async_hooks";
import { unscopeTemplateName } from "@brains/content-service";
import { entityMirrorOf } from "./entity-mirror";
import {
  createDeclaredDataSource,
  sharedStateReader,
} from "../public/entity-data-source";
import {
  SDK_ERROR_MESSAGE_MAX_LENGTH,
  SdkError,
  jsonObjectSchema,
  toSdkError,
  type ActorRef,
  type JsonObject,
  type RuntimeInterfacePrincipalState,
  type SdkErrorCode,
} from "@brains/contracts";
import type { AuthBackend } from "../contracts/auth";
import type { Caller, CallerAccess } from "@brains/content-service";
import { formatZodIssues } from "@brains/utils/zod-issues";
import { createServiceContentTarget } from "./content-generation-target";
import type {
  BaseDataSourceContext,
  BaseEntity,
  CountEntitiesRequest,
  DataSource,
  DataSourceSchema,
  EntityMutationResult,
  GetEntityRequest,
  ListEntitiesRequest,
  NearestEntity,
  NearestToEntityRequest,
  ProjectSemanticSpaceRequest,
  ReadOnlyEntityService,
  SemanticSpaceProjection,
} from "@brains/entity-service";
import { isGroupingContributor, stableJson } from "@brains/entity-service";
import { entityDisplayTitle } from "../entity/display-title";
import { deriveConsoleSurfaces } from "../console-surfaces";
import type { JobHandler } from "@brains/job-queue";
import type { ProgressReporter } from "@brains/utils/progress";
import {
  createConfirmationGate,
  type Prompt,
  type Resource,
  type Tool,
  type ToolContext,
  type ToolResponse,
} from "@brains/mcp-service";
import {
  createTemplate,
  type ComponentType,
  type Template,
} from "@brains/templates";
import { getErrorMessage } from "@brains/utils/error";
import {
  CONSENT_STATE_LIFETIME,
  SingleUseStore,
} from "@brains/utils/single-use-store";
import { z } from "@brains/utils/zod";
import { getArrayElement, unwrapField } from "@brains/utils/zod-introspect";
import { emptyPluginState } from "../base/empty-state";
import { SYSTEM_CHANNELS } from "../system-channels";
import type {
  PluginCapabilities,
  PluginRegistrationContext,
  IShell,
} from "../interfaces";
import {
  sealAccountSettings,
  type AccountSettingsValue,
  type AnyAccountSettingsDefinition,
  type SealedAccountSettingsValue,
} from "../operator/account-settings-definition-contract";
import type {
  AccountSettingsBackend,
  AccountSettingsRegistration,
  RegisterAccountSettingsInput,
} from "../operator/account-settings-registry";
import {
  createDeclarativeStudioWorkspaceRegistration,
  firstPartyStudioOf,
} from "../operator/studio-workspace-runtime";
import {
  createDeclarativeDashboardWidgetRegistration,
  registerBuiltInDashboardWidget,
} from "../operator/dashboard-widget-runtime";
import type {
  OperatorCallScope,
  OperatorRunAs,
} from "../operator/operator-context-runtime";
import type {
  AnyStudioWorkspaceDefinition,
  AnyDashboardWidgetDefinition,
  BoundStudioWorkspace,
  BoundDashboardWidget,
} from "../operator/operator-definition-contract";
import {
  identityConfigSchema,
  type InstalledPluginPackageMetadata,
} from "../package-definition";
import type {
  AnyEntityDefinition,
  DataSourceReadContext,
} from "../entity/entity-definition-contract";
import {
  assertOwnedWriteAllowed,
  createOwnedEntityWriter,
} from "../entity/owned-entity-writer-runtime";
import { runPluginCleanups } from "../internal/plugin-cleanup";
import { packageRuntimeState } from "../internal/state-namespace";
import {
  classRuntimeStateOf,
  eraseResponseType,
  narrowIdentity,
  publicSkillsOf,
  sharedUploadsOf,
} from "../internal/first-party-runtime";
import {
  claimableSystemTypes,
  isBareNamedTool,
  withServiceRuntime,
  type ClaimedSystemType,
  type ServiceCorpusReads,
  type ServiceDashboardWidget,
  type ServiceDataSourceDeclaration,
  type ServiceDataSourceOptions,
  type ServiceConversations,
  type ServiceEntityMutations,
  type ServiceEntityReads,
  type ServiceEntityShapes,
  type ServiceEntityWrites,
  type ServiceGroupings,
  type ServiceGroupingReads,
  type ServiceAccountSettingsRegistry,
  type ServiceAI,
  type ServiceAuthAuthority,
  type ServiceRuntimeBinding,
  type ServiceToolCall,
  type StoredBodyFields,
  type TemplateFields,
} from "./service-runtime";
import { isPlainRecord } from "@brains/utils/predicates";
import { PluginCore } from "../plugin-core";
import {
  firstPartyJobHandlerOf,
  noFirstPartyServiceDeclarations,
  type FirstPartyServiceDeclarations,
} from "./first-party-service";

import {
  createServicePluginContext,
  type ServicePluginContext,
} from "./context";
import type {
  AnyServiceJobDefinition,
  AnyServiceToolDefinition,
  NormalizedServiceDefinitionInput,
  ServiceContentGeneration,
  ServiceContentGenerationResult,
  ServiceEntityAccess,
  ServiceAccountSettings,
  ServiceAnswer,
  ServiceJobBinding,
  ServiceJobReference,
  ServiceJobStatus,
  ServiceJobs,
  ServiceMessaging,
  ServiceResourceDefinition,
  ServiceSchema,
  ServiceSchemaMap,
  ServiceTemplateFormatter,
  ServiceTemplateGenerationDefinition,
  ServiceTemplateShapeMap,
  ServiceSubscriptionBinding,
} from "./service-definition-contract";
import {
  getServiceJobHandler,
  parseServiceDeadline,
} from "./service-definition-contract";
import {
  bindServiceJobRuntimeType,
  unbindServiceJobRuntimeType,
} from "./job-definition-runtime";
import { serviceJobStatus } from "./job-status";
import {
  admitPackageJob,
  anonymousCaller,
  createPackageEntityReader,
  packageReadScope,
  packageSelfCall,
  queuedJobCall,
  serviceJobDataSchema,
  toolCaller,
  type PackageCall,
  type ServiceJobData,
} from "./job-authority";
import {
  isReturnToRoute,
  type AnyDeclaredRouteDefinition,
  type ReturnToWorkspace,
} from "../interface/route-definition-contract";
import { createDeclaredRoute } from "../internal/declared-route";
import { onEvent } from "../internal/on-event";
import type { WebRouteDefinition } from "../types/web-routes";
import type { StaticSiteOutput } from "../internal/http-host";
import type { ApiRouteDefinition } from "../types/api-routes";

const confirmationTokenField = "_rizomConfirmationToken";

/**
 * Who a slot's `entities` acts as right now: the access it reads and writes
 * at, and whom a write is attributed to.
 */
interface ServiceCall extends PackageCall {
  /** Who a job started now is admitted as; unset, the package itself. */
  readonly caller?: Caller | undefined;
  /** The account the caller signed in as, when it has one. */
  account?(): Promise<AccountHolder | undefined>;
  readonly eventContext: {
    readonly actor: ActorRef;
    readonly interfaceType?: string;
  };
}

/** An account the runtime vouches for, and the browser session it came through. */
interface AccountHolder {
  readonly userId: string;
  /** Set when the caller came through a browser session of this account. */
  readonly sessionUserId?: string | undefined;
}

/** What a claim names: the account, and the session it was made in. */
type AccountClaim = AccountHolder;

const schemaRefusalShape = z.object({
  issues: z.array(
    z.object({ path: z.array(z.union([z.string(), z.number()])) }),
  ),
});

/** A schema's refusal of account settings, named by its fields alone. */
function refusedSettingsFields(error: unknown): string[] | undefined {
  if (!(error instanceof Error) || error.name !== "ZodError") return undefined;
  const parsed = schemaRefusalShape.safeParse(error);
  if (!parsed.success) return undefined;
  return [
    ...new Set(
      parsed.data.issues.map((issue) => issue.path.join(".") || "(root)"),
    ),
  ];
}

/**
 * A template with its schema type erased: `format` and the component bound
 * to that schema, so a value is parsed before either runs.
 */
interface ErasedServiceTemplate {
  readonly schema: ServiceSchema;
  readonly description?: string | undefined;
  readonly generation?: ServiceTemplateGenerationDefinition | undefined;
  readonly format?: ((value: unknown) => string) | undefined;
  readonly component?: ComponentType<JsonObject> | undefined;
}

function toolConfirmationToken(input: unknown): string | undefined {
  if (input === null || typeof input !== "object") return undefined;
  const token = Reflect.get(input, confirmationTokenField);
  return typeof token === "string" ? token : undefined;
}

function promptInput(value: string | undefined): unknown {
  if (value === undefined) return {};
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

function runtimeJobHandler(
  binding: ServiceJobBinding,
  context: ServicePluginContext,
  withCall: <T>(call: ServiceCall, run: () => Promise<T>) => Promise<T>,
): JobHandler<string, ServiceJobData, unknown> {
  const definition = binding.definition;
  const handler = getServiceJobHandler(binding);
  // Queued data names who started the job; data without it is invalid.
  const dataSchema = serviceJobDataSchema(definition.input);
  return {
    ...(definition.deadline
      ? { executionTimeoutMs: parseServiceDeadline(definition.deadline) }
      : {}),
    validateAndParse(data): ServiceJobData | null {
      const parsed = dataSchema.safeParse(data);
      return parsed.success ? parsed.data : null;
    },
    async process(
      job: ServiceJobData,
      _jobId: string,
      progress: ProgressReporter,
      signal: AbortSignal,
    ): Promise<unknown> {
      // The job reads and writes with its requester's current access, never
      // more than it was admitted at; a revoked requester's job is refused here.
      // A job the package queued for itself runs as the package.
      const call: ServiceCall = await queuedJobCall(context.jobAuthority, job);
      const { input } = job;
      const output = await withCall(call, () =>
        handler({ input, signal, progress }),
      );
      const parsed = definition.output.safeParse(output);
      if (!parsed.success) {
        throw new SdkError("invalid_response", {
          message: `Job "${definition.name}" answered outside its output schema`,
          cause: parsed.error,
        });
      }
      // Stored as the handler answered; a status read parses it, once.
      return output;
    },
  };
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
  private readonly calls = new AsyncLocalStorage<ServiceCall>();
  private entityAccessCache: ServiceEntityAccess<TEntities[number]> | undefined;
  private readonly publicId: string;
  /** What a first-party class declared beside the definition, as written. */
  private readonly declarations: FirstPartyServiceDeclarations;
  /** Registered before this plugin; a first-party class's, named by the composer. */
  public readonly dependencies: string[];
  private readonly toolContext = new AsyncLocalStorage<ToolContext>();
  private readonly cleanups: Array<() => void | Promise<void>> = [];
  private readonly registeredJobs = new Set<AnyServiceJobDefinition>();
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
  private readonly registeredStudioWorkspaceIds: string[] = [];
  /** Where Studio serves each workspace this package registered. */
  private readonly workspaceUrls = new Map<ReturnToWorkspace, string>();
  /** The routes that return the browser to one of this package's workspaces. */
  private readonly returnTargets: {
    readonly route: AnyDeclaredRouteDefinition;
    readonly workspace: ReturnToWorkspace;
  }[] = [];
  private readonly registeredDashboardWidgetIds: string[] = [];
  private accountSettingsRegistration:
    AccountSettingsRegistration<NonNullable<TAccountSettings>> | undefined;
  private studioWorkspaceBindings: readonly BoundStudioWorkspace<
    AnyStudioWorkspaceDefinition,
    z.output<TConfigSchema>,
    TState,
    TAccountSettings,
    TEntities[number]
  >[] = [];
  private dashboardWidgetBindings: readonly BoundDashboardWidget<
    AnyDashboardWidgetDefinition,
    z.output<TConfigSchema>,
    TState,
    TAccountSettings
  >[] = [];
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

    const templates = this.templateFormatter();
    context.templates.register(this.runtimeTemplates(), this.id);
    this.registerPrompts();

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
    const names = new Set<string>();
    for (const binding of bindings) {
      const job = binding.definition;
      if (names.has(job.name)) {
        throw new Error(
          `Service "${this.publicId}" registers job "${job.name}" more than once`,
        );
      }
      names.add(job.name);
      this.registeredJobs.add(job);
      bindServiceJobRuntimeType(job, `${this.id}:${job.name}`);
      context.jobs.registerHandler(
        job.name,
        runtimeJobHandler(binding, context, (call, run) =>
          this.calls.run(call, run),
        ),
      );
    }
    // As its class registered them, each run as the package.
    const asWritten =
      this.declarations.jobHandlers?.run(
        this.withRuntime({ config: this.config, state: this.state }),
      ) ?? [];
    for (const job of asWritten) {
      if (names.has(job.type)) {
        throw new Error(
          `Service "${this.publicId}" registers job "${job.type}" more than once`,
        );
      }
      names.add(job.type);
      context.jobs.registerHandler(
        job.type,
        firstPartyJobHandlerOf(job, {
          logger: this.logger,
          // As its class's handler ran: as the package.
          run: (process) => this.calls.run(this.packageCall(), process),
        }),
      );
    }
    this.registerSubscriptions();
    this.routes = (
      this.definition.routes?.(
        this.withRuntime({
          config: this.config,
          state: this.state,
          entities: this.entityAccess(),
          jobs: this.jobs(),
          messaging: this.messaging(),
          accountSettings: this.accountSettingsWriter(),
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
      await this.calls.run(this.packageCall(), handler);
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
      ...(this.declarations.apiRoutes?.run({ config: this.config }) ?? []),
    ];
  }

  /** Where its class wrote the site the runtime's HTTP host serves, if it did. */
  public getStaticSiteOutput(): StaticSiteOutput | undefined {
    return this.declarations.staticSiteOutput?.run({ config: this.config });
  }

  /** A declared route, served as its caller. */
  private runtimeRoute(route: AnyDeclaredRouteDefinition): WebRouteDefinition {
    if (isReturnToRoute(route)) {
      this.returnTargets.push({ route, workspace: route.returnTo });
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
        this.calls.run(this.routeCall(caller, request), run),
      logger: this.logger,
      workspaceUrl: (workspace) => this.workspaceUrls.get(workspace),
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
    this.bindOperatorDefinitions();

    const acquiredStudio: string[] = [];
    const acquiredDashboard: string[] = [];
    try {
      for (const binding of this.studioWorkspaceBindings) {
        const runtimeWorkspaceId = `${this.id}:${binding.definition.id}`;
        const registration = createDeclarativeStudioWorkspaceRegistration({
          publicServiceId: this.publicId,
          packageName: this.packageName,
          runtimeWorkspaceId,
          config: this.config,
          state: this.requireState(),
          ...(this.accountSettingsRegistration
            ? {
                accountSettingsRegistration: this.accountSettingsRegistration,
              }
            : {}),
          binding,
          context,
          runtimeSignal: this.operatorAbortController.signal,
          entities: this.entityAccess(),
          accountSettings: this.accountSettingsWriter(),
          runAs: this.asOperator,
        });
        try {
          const result = await context.studio.registerWorkspace(registration);
          if (result === false) {
            await this.rollbackStudioWorkspaces(acquiredStudio);
            acquiredStudio.splice(0);
            this.workspaceUrls.clear();
            break;
          }
          this.workspaceUrls.set(binding.definition, result.workspaceUrl);
        } catch (error) {
          throw new Error(
            `Service "${this.publicId}" package "${this.packageName}" Studio workspace "${binding.definition.id}" host registration failed; correct the declaration or Studio configuration: ${getErrorMessage(error)}`,
            { cause: error },
          );
        }
        acquiredStudio.push(runtimeWorkspaceId);
      }
      this.registeredStudioWorkspaceIds.push(...acquiredStudio);

      for (const binding of this.dashboardWidgetBindings) {
        const registration = createDeclarativeDashboardWidgetRegistration({
          publicServiceId: this.publicId,
          packageName: this.packageName,
          config: this.config,
          state: this.requireState(),
          ...(this.accountSettingsRegistration
            ? {
                accountSettingsRegistration: this.accountSettingsRegistration,
              }
            : {}),
          binding,
          context,
          runtimeSignal: this.operatorAbortController.signal,
          entities: this.entityAccess(),
          accountSettings: this.accountSettingsWriter(),
          runAs: this.asOperator,
        });
        try {
          const registered =
            await context.dashboard.registerWidget(registration);
          if (!registered) {
            await this.rollbackDashboardWidgets(acquiredDashboard);
            acquiredDashboard.splice(0);
            break;
          }
        } catch (error) {
          throw new Error(
            `Service "${this.publicId}" package "${this.packageName}" dashboard widget "${binding.definition.id}" host registration failed; correct the declaration or Dashboard configuration: ${getErrorMessage(error)}`,
            { cause: error },
          );
        }
        acquiredDashboard.push(binding.definition.id);
      }
      this.registeredDashboardWidgetIds.push(...acquiredDashboard);
    } catch (error) {
      await this.rollbackDashboardWidgets(acquiredDashboard);
      await this.rollbackStudioWorkspaces(acquiredStudio);
      throw error;
    }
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
          jobs: this.jobs(),
          messaging: this.messaging(),
          accountSettings: this.accountSettingsWriter(),
          templates: this.templateFormatter(),
          content: this.content(),
        }),
      ) ?? [];
    const declared = definitions.map((definition) =>
      this.runtimeTool(definition),
    );
    // As its class registered them, each run as its caller.
    const asWritten = (
      this.declarations.tools?.run(
        this.withRuntime({ config: this.config, state }),
      ) ?? []
    ).map((tool) => this.toolAsWritten(tool));
    const names = new Set<string>();
    for (const { name } of [...declared, ...asWritten]) {
      if (names.has(name)) {
        throw new Error(
          `Service "${this.publicId}" defines tool "${name}" more than once`,
        );
      }
      names.add(name);
    }
    this.tools = [...declared, ...asWritten];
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
      this.runtimeResource(name, definition),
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
    await this.rollbackDashboardWidgets(
      this.registeredDashboardWidgetIds.splice(0),
    );
    await this.rollbackStudioWorkspaces(
      this.registeredStudioWorkspaceIds.splice(0),
    );
    this.studioWorkspaceBindings = [];
    this.dashboardWidgetBindings = [];
    this.workspaceUrls.clear();
    this.returnTargets.splice(0);
    this.tools = undefined;
    this.resources = undefined;
    this.routes = [];
    for (const job of this.registeredJobs) {
      unbindServiceJobRuntimeType(job, `${this.id}:${job.name}`);
    }
    this.registeredJobs.clear();
    this.readyHandlers.splice(0);
    this.registeredHandlers.splice(0);
    this.initialSyncAnswered = false;
    await runPluginCleanups([
      ...this.answered.splice(0).reverse(),
      ...this.cleanups.splice(0).reverse(),
    ]);
  }

  /**
   * A route may return the browser only to a workspace this package binds;
   * any other, another package's included, is refused here.
   */
  private assertReturnTargets(): void {
    const bound = new Set<ReturnToWorkspace>(
      this.studioWorkspaceBindings.map((binding) => binding.definition),
    );
    for (const { route, workspace } of this.returnTargets) {
      if (!bound.has(workspace)) {
        throw new Error(
          `Service "${this.publicId}" route ${route.method} ${route.path} returns to Studio workspace "${workspace.id}", which this package does not declare`,
        );
      }
    }
  }

  private bindOperatorDefinitions(): void {
    const context = this.getContext();
    if (this.definition.dashboardWidgets && context.dashboard.isAvailable()) {
      const bindings = this.definition.dashboardWidgets(
        this.withRuntime({
          config: this.config,
          state: this.requireState(),
          accountSettings: this.definition.accountSettings,
        }),
      );
      const ids = new Set<string>();
      for (const binding of bindings) {
        const id = binding.definition.id;
        if (ids.has(id)) {
          throw new Error(
            `Service "${this.publicId}" package "${this.packageName}" registers dashboard widget "${id}" more than once; return each local widget definition once`,
          );
        }
        ids.add(id);
      }
      this.dashboardWidgetBindings = Object.freeze([...bindings]);
    }

    if (this.definition.studioWorkspaces && context.studio.isAvailable()) {
      const bindings = this.definition.studioWorkspaces(
        this.withRuntime({
          config: this.config,
          state: this.requireState(),
          accountSettings: this.definition.accountSettings,
        }),
      );
      const ids = new Set<string>();
      for (const binding of bindings) {
        const id = binding.definition.id;
        if (ids.has(id)) {
          throw new Error(
            `Service "${this.publicId}" package "${this.packageName}" registers Studio workspace "${id}" more than once; return each local workspace definition once`,
          );
        }
        ids.add(id);
      }
      this.studioWorkspaceBindings = Object.freeze([...bindings]);
      this.assertReturnTargets();
    }
  }

  private async rollbackStudioWorkspaces(
    workspaceIds: readonly string[],
  ): Promise<void> {
    const context = this.getContext();
    for (const workspaceId of [...workspaceIds].reverse()) {
      try {
        await context.studio.unregisterWorkspace(workspaceId);
      } catch (error) {
        this.logger.error("Failed to unregister declarative Studio workspace", {
          serviceId: this.publicId,
          packageName: this.packageName,
          workspaceId,
          error: getErrorMessage(error),
        });
      }
      const index = this.registeredStudioWorkspaceIds.lastIndexOf(workspaceId);
      if (index >= 0) this.registeredStudioWorkspaceIds.splice(index, 1);
    }
  }

  private async rollbackDashboardWidgets(
    widgetIds: readonly string[],
  ): Promise<void> {
    const context = this.getContext();
    for (const widgetId of [...widgetIds].reverse()) {
      try {
        await context.dashboard.unregisterWidget(widgetId);
      } catch (error) {
        this.logger.error("Failed to unregister declarative dashboard widget", {
          serviceId: this.publicId,
          packageName: this.packageName,
          widgetId,
          error: getErrorMessage(error),
        });
      }
      const index = this.registeredDashboardWidgetIds.lastIndexOf(widgetId);
      if (index >= 0) this.registeredDashboardWidgetIds.splice(index, 1);
    }
  }

  private requireState(): TState {
    if (this.state === undefined) {
      throw new Error(`Service "${this.publicId}" has not completed setup`);
    }
    return this.state;
  }

  /** A call as `caller`; its access is admitted once, when first used. */
  private serviceCall(
    caller: Caller,
    call: Pick<ServiceCall, "account" | "eventContext">,
  ): ServiceCall {
    const context = this.getContext();
    let admitted: Promise<CallerAccess> | undefined;
    return {
      access: () => (admitted ??= context.jobAuthority.access(caller)),
      caller,
      ...call,
    };
  }

  /** A tool call acts as its caller. */
  private toolCall(toolContext: ToolContext): ServiceCall {
    const { actor } = toolContext;
    return this.serviceCall(toolCaller(toolContext), {
      // A tool call carries no browser session, so its account is unbound.
      account: async () =>
        actor.kind === "user" ? { userId: actor.userId } : undefined,
      eventContext: {
        actor: toolContext.actor,
        interfaceType: toolContext.interfaceType,
      },
    });
  }

  /**
   * An operator callback runs as the operator who called it, so every
   * capability the package holds, its slots' `entities` included, acts as
   * them; a Dashboard viewer nobody signed in is held to public.
   */
  private readonly asOperator: OperatorRunAs = (scope, run) =>
    this.calls.run(this.operatorCall(scope), run);

  /** An operator's call. */
  private operatorCall(scope: OperatorCallScope): ServiceCall {
    const caller: Caller = scope.caller
      ? {
          actor: scope.actor ?? { kind: "user", userId: scope.caller.actor.id },
          permissionLevel: scope.caller.permission,
        }
      : anonymousCaller(this.id);
    const userId = scope.caller?.actor.id;
    return this.serviceCall(caller, {
      // A Studio operator acts through a browser session of their own
      // account, so a claim they make binds that session; a Dashboard
      // viewer's account is theirs to read, with no session bound.
      account: async () =>
        userId === undefined
          ? undefined
          : scope.browserSession
            ? { userId, sessionUserId: userId }
            : { userId },
      eventContext: { actor: caller.actor, interfaceType: scope.interfaceType },
    });
  }

  /** A route call acts as its caller. */
  private routeCall(caller: Caller, request: Request): ServiceCall {
    const context = this.getContext();
    let session: Promise<AccountHolder | undefined> | undefined;
    return this.serviceCall(caller, {
      // The browser session the request came with, resolved by the runtime;
      // the package never sees sessions.
      account: () =>
        (session ??= (async (): Promise<AccountHolder | undefined> => {
          const principal = await context.auth.get()?.resolveSession(request);
          return principal
            ? { userId: principal.userId, sessionUserId: principal.userId }
            : undefined;
        })()),
      eventContext: { actor: caller.actor },
    });
  }

  /** Single-use claims on this package's account settings. */
  private readonly accountClaims = new SingleUseStore<AccountClaim>(
    CONSENT_STATE_LIFETIME,
  );

  /**
   * This package's own account settings, written for an account the runtime
   * vouches for: the current caller's, or the one a claim names.
   */
  private accountSettingsWriter(): ServiceAccountSettings<
    NonNullable<TAccountSettings>
  > {
    const holder = async (): Promise<AccountHolder> => {
      const account = await this.calls.getStore()?.account?.();
      if (!account) {
        throw new SdkError("permission_denied", {
          publicMessage: "Account settings need a signed-in account",
        });
      }
      return account;
    };
    const write = async (userId: string, values: unknown): Promise<void> => {
      const registration = this.accountSettingsRegistration;
      if (!registration) {
        throw new SdkError("permission_denied", {
          message: `Service "${this.publicId}" keeps no account settings here`,
        });
      }
      const input = z.record(z.string(), z.unknown()).safeParse(values);
      if (!input.success) {
        throw new SdkError("invalid_input", {
          publicMessage: "Account settings must be an object",
        });
      }
      try {
        await this.getContext().accountSettings.save(
          registration.id,
          userId,
          input.data,
        );
      } catch (error) {
        // A refused value is named by its field; the value itself, which may
        // be a secret, reaches neither the caller nor the log.
        const fields = refusedSettingsFields(error);
        if (!fields) throw error;
        const refusal = `Invalid account settings: ${fields.join(", ")}`;
        throw new SdkError("invalid_input", {
          message: refusal,
          publicMessage: refusal,
        });
      }
    };
    return {
      read: async (): Promise<SealedAccountSettingsValue<
        NonNullable<TAccountSettings>
      > | null> => {
        const account = await this.calls.getStore()?.account?.();
        const registration = this.accountSettingsRegistration;
        if (!account || !registration) return null;
        // The caller's own account only; the package never names one.
        const values = await this.getContext().accountSettings.getForActor(
          registration,
          account.userId,
        );
        return values
          ? sealAccountSettings(registration.definition, values)
          : null;
      },
      save: async (values) => write((await holder()).userId, values),
      claim: async (): Promise<string> => {
        const account = await holder();
        return this.accountClaims.issue(account);
      },
      redeem: async (state, produce): Promise<void> => {
        const redeemer = await this.calls.getStore()?.account?.();
        // A claim made in a browser session is taken only by the same
        // account's session; a refused one stays for its own.
        const claim = this.accountClaims.take(
          state,
          (pending) =>
            pending.sessionUserId === undefined ||
            pending.sessionUserId === redeemer?.sessionUserId,
        );
        if (!claim) {
          throw new SdkError("permission_denied", {
            publicMessage: "This link has expired or was already used",
          });
        }
        await write(claim.userId, await produce());
      },
    };
  }

  /** Inside a tool or a running job, its caller; anywhere else, this package. */
  private currentCall(): ServiceCall {
    return this.calls.getStore() ?? this.packageCall();
  }

  /** The package itself, at its own grant. */
  private packageCall(): ServiceCall {
    const context = this.getContext();
    return {
      ...packageSelfCall(context.jobAuthority),
      eventContext: { actor: { kind: "service", serviceId: this.id } },
    };
  }

  /** Whether the package declares this type in its header. */
  private ownsType(entityType: string): boolean {
    return this.definition.entities.some(({ type }) => type === entityType);
  }

  /**
   * Where a read of a type looks: the package acting as itself sees its own
   * types at every visibility, and everything else at the caller's.
   */
  private readScope(
    call: ServiceCall,
    entityType: string,
    access: CallerAccess,
  ): CallerAccess["visibilityScope"] {
    return packageReadScope(call, this.ownsType(entityType), access);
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
   * The package's own account settings, as its class kept them: registered
   * under its plugin id, and only the registrations it made reached.
   */
  private classAccountSettingsOf(): ServiceAccountSettingsRegistry {
    const registry = this.getContext().accountSettings;
    const owned = new Set<string>();
    const refusal = (): Error =>
      new Error(
        `Service "${this.id}" reaches only the account settings it registered`,
      );
    const own = (registrationId: string): void => {
      if (!owned.has(registrationId)) throw refusal();
    };
    const pluginId = this.id;
    function register<TDefinition extends AnyAccountSettingsDefinition>(
      input: RegisterAccountSettingsInput<TDefinition>,
    ): AccountSettingsRegistration<TDefinition> {
      if (input.ownerPluginId !== pluginId) {
        throw new Error(
          `Service "${pluginId}" registers account settings only under its own plugin id`,
        );
      }
      const registration = registry.register(input);
      owned.add(registration.id);
      return registration;
    }
    async function getForActor<
      TDefinition extends AnyAccountSettingsDefinition,
    >(
      registration: AccountSettingsRegistration<TDefinition>,
      actorId: string,
    ): Promise<AccountSettingsValue<TDefinition> | null> {
      own(registration.id);
      return registry.getForActor(registration, actorId);
    }
    return Object.freeze({
      register,
      getForActor,
      save: async (registrationId, actorId, values): Promise<void> => {
        own(registrationId);
        await registry.save(registrationId, actorId, values);
      },
      delete: async (registrationId, actorId): Promise<boolean> => {
        own(registrationId);
        return registry.delete(registrationId, actorId);
      },
    } satisfies ServiceAccountSettingsRegistry);
  }

  /** The brain's groupings, which Studio owns; refused to any other package. */
  private groupingsOf(): ServiceGroupings {
    if (this.id !== "studio") {
      throw new Error(
        `Service "${this.id}" cannot reach the brain's groupings: Studio owns them`,
      );
    }
    const { entities, entityService } = this.getContext();
    const sourceTypes = new Set<string>();
    return Object.freeze({
      validateGroupings: (groupings) => entities.validateGroupings(groupings),
      replaceGroupings: (groupings, options) =>
        entities.replaceGroupings(groupings, options),
      registerGroupingSource: (source): void => {
        entities.registerGroupingSource(source);
        sourceTypes.add(source.entityType);
      },
      registerPersistValidator: (type, validator): void => {
        if (
          !sourceTypes.has(type) &&
          !isGroupingContributor(
            entities.getAdapter(type),
            entityService.getEntityTypeConfig(type),
          )
        ) {
          throw new Error(
            `Studio enforces groupings only on a contributing type or its grouping source: ${type} is neither`,
          );
        }
        entities.registerPersistValidator(type, validator);
      },
      getGroupings: () => entities.getGroupings(),
      ensureGroupingsCurrent: () => entities.ensureGroupingsCurrent(),
      ensureGroupingsReady: () => entityService.ensureGroupingsReady(),
      queryGroupingUsage: (request) =>
        entityService.queryGroupingUsage(request),
      queryGroupingMembers: (request) =>
        entityService.queryGroupingMembers(request),
      queryGroupingCatalog: (request) =>
        entityService.queryGroupingCatalog(request),
    } satisfies ServiceGroupings);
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
          await this.calls.run(this.packageCall(), handler);
          return { success: true };
        },
      ),
    );
  }

  /**
   * Answer the contracts the `subscriptions` slot binds. Each answer acts as
   * the package, whoever asked, and is released when the package shuts down.
   */
  private registerSubscriptions(): void {
    if (!this.definition.subscriptions) return;
    const context = this.getContext();
    const registrations = new WeakMap<
      ServiceSubscriptionBinding,
      () => () => void
    >();
    const answer: ServiceAnswer = (contract, handler) => {
      const delivery: string = contract.delivery;
      if (delivery !== "request" && delivery !== "command") {
        throw new Error(
          `Service "${this.publicId}" cannot answer "${contract.name}": a package answers requests and commands only`,
        );
      }
      // A package answers only what its owner names, the same owner its
      // runtime state is kept under; asking any owner's contract is open.
      const owned = `${this.packageName}:`;
      if (
        !contract.name.startsWith(owned) ||
        contract.name.length === owned.length
      ) {
        throw new Error(
          `Service "${this.publicId}" answers only channels named "${owned}<name>", and "${contract.name}" is not one`,
        );
      }
      const erased = eraseResponseType(contract);
      const binding: ServiceSubscriptionBinding = Object.freeze({
        kind: "rizom-service-subscription-binding",
        contract: erased,
      });
      registrations.set(binding, () =>
        context.messaging.answer(erased, (request, { sender }) =>
          this.calls.run(this.packageCall(), async () =>
            handler({ request, sender }),
          ),
        ),
      );
      return binding;
    };
    const bindings = this.definition.subscriptions(
      this.withRuntime({
        config: this.config,
        state: this.requireState(),
        entities: this.entityAccess(),
        jobs: this.jobs(),
        messaging: this.messaging(),
        answer,
      }),
    );
    const channels = new Set<string>();
    for (const binding of bindings) {
      const register = registrations.get(binding);
      if (!register) {
        throw new Error(
          `Service "${this.publicId}" returns a subscription its own answer did not bind`,
        );
      }
      if (channels.has(binding.contract.name)) {
        throw new Error(
          `Service "${this.publicId}" answers "${binding.contract.name}" more than once`,
        );
      }
      channels.add(binding.contract.name);
      this.answered.push(register());
    }
  }

  /**
   * A slot context with the first-party runtime attached: answers and
   * channels heard through it act as the package, and are released when it
   * shuts down. The binding is built one capability group at a time.
   */
  private withRuntime<TContext extends object>(
    slotContext: TContext,
  ): TContext {
    const context = this.getContext();
    return withServiceRuntime(slotContext, {
      ...this.packageBinding(),
      ...brainFactsOf(context),
      ...this.identityBinding(),
      ...busBindingOf(context),
      ...this.recordsBinding(),
      ...storesBindingOf(context),
      ...this.contentBinding(),
      ...this.workBinding(),
      ...this.operatorBinding(),
    });
  }

  /**
   * The package itself: who it is, and the hooks its handlers, answers and
   * registration run through, each kept until it shuts down.
   */
  private packageBinding(): Pick<
    ServiceRuntimeBinding,
    | "logger"
    | "pluginId"
    | "asPackage"
    | "onRelease"
    | "onReady"
    | "onRegistered"
    | "registering"
    | "initialSync"
    | "retries"
    | "toolCall"
  > {
    return {
      logger: this.logger,
      pluginId: this.id,
      asPackage: (run) => this.calls.run(this.packageCall(), run),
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
        const call = this.toolContext.getStore();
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
   * Who the brain is, whom it represents, and who may act: identity, the
   * auth backend, and the account settings and entity policy that follow.
   */
  private identityBinding(): Pick<
    ServiceRuntimeBinding,
    | "identity"
    | "publicSkills"
    | "profileKinds"
    | "auth"
    | "sealer"
    | "authAuthority"
    | "assignableMembers"
    | "accountSettings"
    | "permissions"
  > {
    const context = this.getContext();
    return {
      identity: narrowIdentity(context.identity),
      publicSkills: publicSkillsOf(context.publicSkills),
      profileKinds: context.profileKinds,
      auth: () => context.auth.get(),
      sealer: (purpose) => context.sealing.forPurpose(purpose),
      authAuthority: this.declarations.authAuthority
        ? this.authAuthorityOf()
        : undefined,
      assignableMembers: () => context.auth.listAssignableMembers(),
      accountSettings: this.classAccountSettingsOf(),
      permissions: Object.freeze({
        assertEntityActionAllowed: (entityType, action, caller): void => {
          context.permissions.assertEntityActionAllowed(
            entityType,
            action,
            caller,
          );
        },
      }),
    };
  }

  /**
   * The brain's records: their shapes, reads and writes, the groupings over
   * them, the system types and projection rules the package owns, and what
   * other packages attach to or project from them.
   */
  private recordsBinding(): Pick<
    ServiceRuntimeBinding,
    | "entityShapes"
    | "entityReads"
    | "entityWrites"
    | "entityMutations"
    | "entityMirror"
    | "reportEntityService"
    | "groupings"
    | "groupingReads"
    | "claim"
    | "runProjectionRule"
    | "attachments"
    | "atprotoProjections"
  > {
    const context = this.getContext();
    return {
      entityShapes: entityShapesOf(context),
      entityReads: entityReadsOf(context),
      entityWrites: entityWritesOf(context),
      entityMutations: entityMutationsOf(context),
      entityMirror: entityMirrorOf(context),
      reportEntityService: readOnlyEntityServiceOf(context),
      groupings: () => this.groupingsOf(),
      groupingReads: Object.freeze({
        getGroupings: () => context.entities.getGroupings(),
        ensureGroupingsCurrent: () => context.entities.ensureGroupingsCurrent(),
        queryGroupingMembers: (request) =>
          context.entityService.queryGroupingMembers(request),
        queryGroupingCatalog: (request) =>
          context.entityService.queryGroupingCatalog(request),
      } satisfies ServiceGroupingReads),
      claim: (type) => this.claimSystemType(type),
      runProjectionRule: async (
        ruleId,
        options,
      ): ReturnType<ServiceRuntimeBinding["runProjectionRule"]> => {
        const shell = this.scopedShell;
        if (!shell || !this.ownProjectionRuleIds().has(ruleId)) {
          throw new Error(`Unknown projection rule "${ruleId}" for ${this.id}`);
        }
        return shell.runProjectionRule(ruleId, options);
      },
      attachments: Object.freeze({
        resolve: (request) => context.attachments.resolve(request),
        hasProvider: (sourceEntityType: string, attachmentType: string) =>
          context.attachments.hasProvider(sourceEntityType, attachmentType),
      }),
      // The registry itself, read through its own get and its post overload.
      atprotoProjections: context.atprotoProjections,
    };
  }

  /**
   * What the package says and makes: view and site templates, prompts, its
   * agent instructions, content generation, the brain's AI, and the data
   * sources a build reads.
   */
  private contentBinding(): Pick<
    ServiceRuntimeBinding,
    | "views"
    | "resolveTemplate"
    | "layOutTemplate"
    | "templateText"
    | "templateFields"
    | "template"
    | "prompts"
    | "instructions"
    | "generateContent"
    | "ai"
    | "dataSource"
  > {
    const context = this.getContext();
    return {
      views: Object.freeze({
        get: (name: string) => context.views.get(name),
        list: () => context.views.list(),
      }),
      resolveTemplate: (templateName, options) =>
        context.templates.resolve(templateName, options),
      layOutTemplate: (templateName, content) =>
        context.templates.layOut(templateName, content),
      templateText: (templateName, content): string => {
        const text = context.templates.format(templateName, content);
        if (
          stableJson(context.templates.parse(templateName, text)) !==
          stableJson(content)
        )
          throw new Error(
            `Content of ${templateName} would not read back as it is`,
          );
        return text;
      },
      templateFields: (templateName): TemplateFields | undefined => {
        const schema = context.templates.textSchema(templateName);
        if (!(schema instanceof z.ZodObject)) return undefined;
        const read = (stored: string): Record<string, unknown> =>
          schema.parse(context.templates.parse(templateName, stored));
        return Object.freeze({
          schema,
          read,
          write: (content: Record<string, unknown>): string => {
            const filled = schema.parse(content);
            const written = context.templates.format(templateName, filled);
            // A default the text leaves out reads back as that default.
            if (stableJson(read(written)) !== stableJson(filled))
              throw new Error(
                `Content of ${templateName} would not read back as it is`,
              );
            return written;
          },
        });
      },
      template: (name, template, options = {}): void => {
        context.templates.register(
          { [name]: template },
          options.namespace ?? this.id,
        );
      },
      prompts: Object.freeze({
        resolve: (target: string, fallback: string) =>
          context.prompts.resolve(target, fallback),
      }),
      instructions: (instructions: string): void => {
        context.registerInstructions(instructions);
      },
      generateContent: (request) => context.content.generate(request),
      ai: Object.freeze<ServiceAI>({
        generateObject: (prompt, schema, signal) =>
          context.ai.generateObject(prompt, schema, signal),
        // Through a template named in full, as the class generated.
        generate: (config, schema, signal) =>
          context.ai.generate(config, schema, signal),
        judge: (input) => context.judge(input),
        canDescribeImages: () => context.ai.canDescribeImages(),
      }),
      dataSource: (declaration, options = {}): void => {
        this.serveDataSource(declaration, options);
      },
    };
  }

  /** Work the package queues, and the checks and evals the brain runs for it. */
  private workBinding(): Pick<
    ServiceRuntimeBinding,
    "jobs" | "recurringCheck" | "evalHandler"
  > {
    const context = this.getContext();
    return {
      jobs: Object.freeze({
        enqueue: context.jobs.enqueue,
        getStatus: (jobId: string) => context.jobs.getStatus(jobId),
        getRecentJobs: (types?: string[], limit?: number) =>
          context.jobs.getRecentJobs(types, limit),
        getActiveJobs: (types?: string[]) => context.jobs.getActiveJobs(types),
        enqueueBatch: context.jobs.enqueueBatch,
        getBatchStatus: (batchId: string) =>
          context.jobs.getBatchStatus(batchId),
      }),
      recurringCheck: (check): void => {
        // In every process, taken off when the package shuts down, as every
        // runtime registration is.
        this.answered.push(context.recurringChecks.register(check));
      },
      evalHandler: (handlerId, handler): void => {
        context.eval.registerHandler(handlerId, handler);
      },
    };
  }

  /**
   * Where operators meet the package: Studio and its workspaces, Dashboard
   * widgets and reports, the Inbox, web routes and console surfaces, and
   * the endpoints, interactions and health checks the brain advertises.
   */
  private operatorBinding(): Pick<
    ServiceRuntimeBinding,
    | "studio"
    | "workspaceUrl"
    | "dashboardWidget"
    | "analyticsReport"
    | "inbox"
    | "inboxSource"
    | "inboxFollowUps"
    | "inboxFollowUpKind"
    | "routeByRole"
    | "consoleSurfaces"
    | "endpoint"
    | "interaction"
    | "operationalHealth"
  > {
    const context = this.getContext();
    return {
      studio: firstPartyStudioOf(context),
      workspaceUrl: (workspace) => this.workspaceUrls.get(workspace),
      dashboardWidget: (widget): void => {
        this.registerDashboardWidget(widget);
      },
      analyticsReport: (report): void => {
        context.analytics.register(report);
      },
      inbox: Object.freeze({
        listSources: () => context.inbox.listSources(),
        getSource: (sourceId: string) => context.inbox.getSource(sourceId),
      }),
      inboxSource: (source): void => {
        context.inbox.registerSource(source);
      },
      inboxFollowUps: Object.freeze({
        resolve: (
          input: Parameters<typeof context.inboxFollowUps.resolve>[0],
        ) => context.inboxFollowUps.resolve(input),
      }),
      inboxFollowUpKind: (kind): void => {
        context.inboxFollowUps.registerKind(kind);
      },
      routeByRole: (role) => context.webRoutes.findByRole(role),
      consoleSurfaces: (options) =>
        deriveConsoleSurfaces(context.webRoutes.getRoutes(), options),
      endpoint: (endpoint): void => {
        context.endpoints.register(endpoint);
      },
      interaction: (interaction): void => {
        context.interactions.register(interaction);
      },
      operationalHealth: context.operationalHealth,
    };
  }

  /**
   * Serve a data source under `<plugin id>:<id>`, or its id as written: one
   * declared over a type the package declares with the runtime's own
   * reads, any other through the fetch it declares.
   */
  private serveDataSource(
    declaration: Parameters<ServiceRuntimeBinding["dataSource"]>[0],
    options: ServiceDataSourceOptions,
  ): void {
    const context = this.getContext();
    const id =
      options.asWritten === true
        ? declaration.id
        : `${this.id}:${declaration.id}`;
    if ("kind" in declaration) {
      const type = declaration.entity.type;
      if (!this.definition.entities.some((entity) => entity.type === type))
        throw new Error(
          `Data source "${declaration.id}" reads "${type}", which the package does not declare`,
        );
      context.entities.registerDataSource(
        createDeclaredDataSource(declaration, id, {
          publicId: `${this.packageName}:${declaration.id}`,
          runtimeState: context.runtimeState,
          dataSources: this.requireShell().getDataSourceRegistry(),
        }),
      );
      return;
    }
    context.entities.registerDataSource(
      firstPartyDataSource(
        id,
        `${this.packageName}:${declaration.id}`,
        declaration,
        sharedStateReader(context.runtimeState),
      ),
    );
  }

  /** A built-in Dashboard widget, once the Dashboard host has mounted, as the class registered it. */
  private registerDashboardWidget<
    TDefinition extends AnyDashboardWidgetDefinition,
  >(widget: ServiceDashboardWidget<TDefinition>): void {
    const context = this.getContext();
    this.answered.push(
      onEvent(context.messaging, SYSTEM_CHANNELS.pluginsRegistered, () =>
        registerBuiltInDashboardWidget({
          context,
          definition: widget.definition,
          render: widget.render,
          load: ({ caller, visibilityScope, signal }) =>
            widget.load({
              corpus: corpusReadsOf(context.entityService),
              visibilityScope,
              caller,
              signal,
            }),
          runtimeSignal: this.operatorAbortController.signal,
        }),
      ),
    );
  }

  /**
   * What the brain's auth authority binds through this service, which holds
   * the authority for its shell: one service per brain, released with it.
   */
  private authAuthorityOf(): ServiceAuthAuthority {
    const context = this.getContext();
    const shell = this.requireShell();
    const holder = `${this.packageName}:${this.publicId}`;
    const held = authAuthorities.get(shell);
    if (held !== undefined && held !== holder) {
      throw new Error(
        `Service "${holder}" claims the auth authority, which "${held}" holds`,
      );
    }
    if (held === undefined) {
      authAuthorities.set(shell, holder);
      this.answered.push(() => {
        if (authAuthorities.get(shell) === holder)
          authAuthorities.delete(shell);
      });
    }
    return Object.freeze({
      bind: (backend: AuthBackend): void => {
        this.answered.push(context.auth.bindBackend(backend));
      },
      accountSettings: Object.freeze({
        registry: context.accountSettings,
        bindBackend: (backend: AccountSettingsBackend): void => {
          this.answered.push(context.accountSettings.bindBackend(backend));
        },
        accountDeleted: (actorId: string): void => {
          context.accountSettings.accountDeleted(actorId);
        },
      }),
      principals: Object.freeze({
        configuredSeeds: () =>
          context.permissions.getConfiguredPrincipalSeeds(),
        replaceRuntimeState: (state: RuntimeInterfacePrincipalState): void => {
          context.permissions.replaceRuntimePrincipalState(state);
        },
      }),
    });
  }

  /**
   * Claim a shell system type for this package, as the class kept it: one
   * package per type, released when it shuts down.
   */
  private claimSystemType(type: string): ClaimedSystemType {
    const context = this.getContext();
    if (!claimableSystemTypes.has(type)) {
      throw new Error(
        `Service "${this.publicId}" cannot claim entity type "${type}": it is not a shell system type`,
      );
    }
    const { entityService } = context;
    if (!entityService.hasEntityType(type)) {
      throw new Error(
        `Service "${this.publicId}" cannot claim shell system type "${type}": it is not registered`,
      );
    }
    const claims = claimsOf(this.requireShell());
    const owner = claims.get(type);
    if (owner !== undefined && owner !== this.id) {
      throw new Error(
        `Service "${this.publicId}" cannot claim shell system type "${type}": it is already claimed by "${owner}"`,
      );
    }
    claims.set(type, this.id);
    this.answered.push(() => {
      if (claims.get(type) === this.id) claims.delete(type);
    });
    const claimed = (requested: string): void => {
      if (requested !== type) {
        throw new SdkError("permission_denied", {
          message: `Service "${this.publicId}" claimed "${type}", not "${requested}"`,
        });
      }
    };
    return Object.freeze({
      type,
      getEntity: async (request): Promise<BaseEntity | null> => {
        claimed(request.entityType);
        return entityService.getEntity(request);
      },
      listEntities: async (request): Promise<BaseEntity[]> => {
        claimed(request.entityType);
        return entityService.listEntities(request);
      },
      createEntity: async (request): Promise<EntityMutationResult> => {
        claimed(request.entity.entityType);
        return entityService.createEntity(request);
      },
      updateEntity: async (request): Promise<EntityMutationResult> => {
        claimed(request.entity.entityType);
        return entityService.updateEntity(request);
      },
      extendFrontmatterSchema: (extension): void => {
        context.entities.extendFrontmatterSchema(type, extension);
      },
      registerPersistValidator: (validator): void => {
        context.entities.registerPersistValidator(type, validator);
      },
    } satisfies ClaimedSystemType);
  }

  /** The declaration that grants a write, or a refusal. */
  private ownedDefinition(
    definition: AnyEntityDefinition,
  ): AnyEntityDefinition {
    const declared = this.definition.entities.find(
      (entity) => entity === definition,
    );
    if (!declared) {
      throw new SdkError("permission_denied", {
        message: `Service "${this.publicId}" may only write the entity types its header declares, and "${definition.type}" is not one of them`,
      });
    }
    return declared;
  }

  /**
   * Held to the type's action policy at the caller's permission level. The
   * policy governs callers: the package acting as itself writes its own
   * types as a class plugin does, and a `never` rule closes a type to system
   * tools, not to the package that owns it.
   */
  private async assertWriteAllowed(
    entityType: string,
    action: "create" | "update" | "delete",
    call: ServiceCall,
  ): Promise<void> {
    await assertOwnedWriteAllowed(
      this.requireShell()
        .getPermissionService()
        .getEntityActionRequiredLevel(entityType, action),
      entityType,
      action,
      call,
    );
  }

  /**
   * The one `entities` a slot is given: definition-typed reads and writes to
   * the header's types, each as the current caller.
   */
  private entityAccess(): ServiceEntityAccess<TEntities[number]> {
    if (this.entityAccessCache) return this.entityAccessCache;
    const context = this.getContext();
    const access: ServiceEntityAccess<AnyEntityDefinition> = {
      ...createPackageEntityReader(
        context.entityService,
        () => this.currentCall(),
        (entityType) => this.ownsType(entityType),
      ),
      ...createOwnedEntityWriter({
        entityService: context.entityService,
        owned: (definition) => this.ownedDefinition(definition),
        currentCall: () => this.currentCall(),
        assertWriteAllowed: (entityType, action, call) =>
          this.assertWriteAllowed(entityType, action, call),
        readScope: (call, entityType, callerAccess) =>
          this.readScope(call, entityType, callerAccess),
      }),
    };
    this.entityAccessCache = Object.freeze(access);
    return this.entityAccessCache;
  }

  private jobs(): ServiceJobs {
    const context = this.getContext();
    // Only this service's own job of that name; another job's result, even
    // one the definition's output schema happens to parse, is not the package's.
    const ownStatus = async <TDefinition extends AnyServiceJobDefinition>(
      definition: TDefinition,
      id: string,
    ): Promise<ServiceJobStatus<z.output<TDefinition["output"]>> | null> => {
      const job = await context.jobs.getStatus(id);
      return job?.type === `${this.id}:${definition.name}`
        ? serviceJobStatus(definition, job)
        : null;
    };
    return {
      enqueue: async <TDefinition extends AnyServiceJobDefinition>(
        definition: TDefinition,
        input: z.input<TDefinition["input"]>,
      ): Promise<ServiceJobReference<TDefinition>> => {
        if (!this.registeredJobs.has(definition)) {
          throw new Error(
            `Service "${this.publicId}" cannot enqueue unregistered job "${definition.name}"`,
          );
        }
        // Refused here, but queued as written: the worker parses it, once.
        definition.input.parse(input);
        const toolContext = this.toolContext.getStore();
        // A tool's or a route's caller starts the job; outside one, this
        // service, and queued by the package acting as itself, the job runs
        // as the package.
        const data = await admitPackageJob(
          context.jobAuthority,
          this.calls.getStore()?.caller,
          input,
        );
        const maxRetries = definition.retry
          ? definition.retry.attempts - 1
          : undefined;
        const id = await context.jobs.enqueue({
          type: definition.name,
          data,
          ...(toolContext ? { toolContext } : {}),
          options: {
            source: this.id,
            metadata: {
              operationType: "data_processing",
              pluginId: this.id,
            },
            ...(maxRetries !== undefined ? { maxRetries } : {}),
          },
        });
        return Object.freeze({
          id,
          status: () => ownStatus(definition, id),
        });
      },
      status: ownStatus,
    };
  }

  private content(): ServiceContentGeneration<string> {
    const context = this.getContext();
    const generationTemplates = this.erasedTemplates();
    const canGenerate = (name: string): boolean =>
      generationTemplates.get(name)?.generation !== undefined;
    return {
      target: (input) => createServiceContentTarget(input, canGenerate),
      generate: async (input): Promise<ServiceContentGenerationResult> => {
        const toolContext = this.toolContext.getStore();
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
              template: unscopeTemplateName(templateName, this.id),
              ...decision,
            }),
          ),
        };
      },
    };
  }

  private templateFormatter(): ServiceTemplateFormatter {
    const formatters = this.erasedTemplates();
    return {
      format(name, value): string {
        const format = formatters.get(name)?.format;
        if (!format) throw new Error(`No template formats as ${name}`);
        return format(value);
      },
    };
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

  private runtimeTemplates(): Record<string, Template> {
    const result: Record<string, Template> = {};
    for (const [name, template] of this.erasedTemplates()) {
      const { format, component, generation } = template;
      if (generation && !generation.prompt.trim()) {
        throw new Error(
          `Service "${this.publicId}" generation template "${name}" requires a non-empty prompt`,
        );
      }
      if (generation && !format) {
        throw new Error(
          `Service "${this.publicId}" generation template "${name}" must format what it generates`,
        );
      }
      const base = {
        name,
        description: template.description ?? `${this.publicId} ${name}`,
        schema: template.schema,
        requiredPermission: "admin" as const,
        ...(format
          ? {
              formatter: {
                format,
                parse: (): never => {
                  throw new Error(`Template "${name}" is format-only`);
                },
              },
              ...(generation
                ? {
                    basePrompt: generation.prompt,
                    dataSourceId: "shell:ai-content",
                    ...(generation.useKnowledgeContext !== undefined
                      ? { useKnowledgeContext: generation.useKnowledgeContext }
                      : {}),
                  }
                : {}),
            }
          : {}),
      };
      result[name] = component
        ? createTemplate<JsonObject>({
            ...base,
            // The registry stores and serializes what renders, so it is held
            // to JSON; the author's schema stays on the input side, which is
            // what a generation's structured output is derived from.
            schema: template.schema.pipe(jsonObjectSchema),
            layout: { component },
          })
        : createTemplate(base);
    }
    return result;
  }

  private requireShell(): IShell {
    const shell = this.scopedShell;
    if (!shell) throw new Error(`Service "${this.publicId}" has no shell`);
    return shell;
  }

  private registerPrompts(): void {
    const shell = this.requireShell();
    for (const [name, definition] of Object.entries(
      this.definition.prompts ?? {},
    )) {
      const prompt: Prompt = {
        name: `${this.publicId}_${name}`,
        ...(definition.description
          ? { description: definition.description }
          : {}),
        args: {
          input: {
            description: "JSON input",
            required: true,
          },
        },
        handler: async (args) => {
          const input = definition.input.parse(promptInput(args["input"]));
          return {
            messages: [
              {
                role: "user",
                content: {
                  type: "text",
                  text: definition.render({ input }),
                },
              },
            ],
          };
        },
      };
      shell.registerPrompt(this.id, prompt);
    }
  }

  private runtimeResource(
    name: string,
    definition: ServiceResourceDefinition,
  ): Resource {
    return {
      uri: definition.uri,
      name,
      ...(definition.description
        ? { description: definition.description }
        : {}),
      mimeType: definition.mimeType ?? "text/plain",
      handler: async () => ({
        contents: [
          {
            uri: definition.uri,
            mimeType: definition.mimeType ?? "text/plain",
            text: await definition.read(),
          },
        ],
      }),
    };
  }

  /** A tool its class built, run with the call the brain hands it, as its caller. */
  private toolAsWritten(tool: Tool): Tool {
    return {
      ...tool,
      handler: (input, toolContext): Promise<ToolResponse> =>
        this.toolContext.run(toolContext, () =>
          this.calls.run(this.toolCall(toolContext), () =>
            Promise.resolve(tool.handler(input, toolContext)),
          ),
        ),
    };
  }

  private runtimeTool(definition: AnyServiceToolDefinition): Tool {
    const name = isBareNamedTool(definition)
      ? definition.name
      : `${this.publicId}_${definition.name}`;
    const confirmations = createConfirmationGate({
      label: definition.name,
      requestNoun: "the operation",
    });
    return {
      name,
      description: definition.description,
      inputSchema: definition.input.shape,
      outputSchema: definition.output,
      visibility: definition.permission ?? "admin",
      sideEffects:
        definition.sideEffects ?? (definition.confirmation ? "writes" : "none"),
      handler: async (rawInput, toolContext): Promise<ToolResponse> => {
        // What a failure is, if nothing more specific says: refused input
        // until the tool runs, a failed handler while it does, and an
        // invalid response once it has answered.
        let stage: SdkErrorCode = "invalid_input";
        try {
          if (toolContext.signal?.aborted) throw new SdkError("cancelled");
          const token = toolConfirmationToken(rawInput);
          if (token !== undefined) {
            const gateError = confirmations.validateConfirmed(token, rawInput);
            if (gateError) return gateError;
            const record = {
              ...z.record(z.string(), z.unknown()).parse(rawInput),
            };
            delete record[confirmationTokenField];
            rawInput = record;
          }
          // Refused input says what to fix: the issues describe the caller's
          // own call against the tool's published schema.
          const parsedInput = definition.input.safeParse(rawInput);
          if (!parsedInput.success) {
            throw new SdkError("invalid_input", {
              cause: parsedInput.error,
              publicMessage: formatZodIssues(parsedInput.error, {
                maxLength: SDK_ERROR_MESSAGE_MAX_LENGTH,
              }),
            });
          }
          const input = parsedInput.data;
          if (token === undefined && definition.confirmation) {
            return {
              needsConfirmation: true,
              toolName: name,
              summary:
                typeof definition.confirmation === "function"
                  ? definition.confirmation(input)
                  : definition.confirmation,
              args: confirmations.buildArgs((confirmationToken) => ({
                ...z.record(z.string(), z.unknown()).parse(input),
                [confirmationTokenField]: confirmationToken,
              })),
            };
          }

          stage = "handler_failed";
          const output = await this.toolContext.run(toolContext, () =>
            this.calls.run(this.toolCall(toolContext), () =>
              Promise.resolve(
                definition.execute({
                  input,
                  signal: toolContext.signal ?? new AbortController().signal,
                }),
              ),
            ),
          );
          stage = "invalid_response";
          return {
            success: true,
            data: definition.output.parse(output),
          };
        } catch (error) {
          // The caller is told the failure's public form, as an SdkError
          // publishes it; the diagnostic stays with the brain.
          const failure = toSdkError(
            error,
            toolContext.signal?.aborted ? "cancelled" : stage,
          ).toJSON();
          this.logger.debug("Declared tool failed", {
            tool: name,
            code: failure.code,
            error: getErrorMessage(error),
          });
          return { success: false, error: failure.message, code: failure.code };
        }
      },
    };
  }
}

/** The corpus reads a map draws from, each bound on its own so no write rides along. */
function corpusReadsOf(
  entityService: ServicePluginContext["entityService"],
): ServiceCorpusReads {
  return Object.freeze({
    listEntities: (request: ListEntitiesRequest): Promise<BaseEntity[]> =>
      entityService.listEntities(request),
    getEntity: (request: GetEntityRequest): Promise<BaseEntity | null> =>
      entityService.getEntity(request),
    countEntities: (request: CountEntitiesRequest): Promise<number> =>
      entityService.countEntities(request),
    nearestToEntity: (
      request: NearestToEntityRequest,
    ): Promise<NearestEntity[]> => entityService.nearestToEntity(request),
    projectSemanticSpace: (
      request: ProjectSemanticSpaceRequest,
    ): Promise<SemanticSpaceProjection> =>
      entityService.projectSemanticSpace(request),
  });
}

/**
 * A first-party data source as the registry serves it: reading the corpus
 * through the entity service the build hands it, validated against the
 * caller's schema.
 */
function firstPartyDataSource(
  id: string,
  publicId: string,
  declaration: ServiceDataSourceDeclaration,
  sharedState: DataSourceReadContext["sharedState"],
): DataSource {
  return {
    id,
    publicId,
    name: declaration.name,
    description: declaration.description,
    fetch: async <T>(
      query: unknown,
      outputSchema: DataSourceSchema<T>,
      context: BaseDataSourceContext,
    ): Promise<T> =>
      outputSchema.parse(
        await declaration.fetch(query, {
          corpus: corpusReadsOf(context.entityService),
          publishedOnly: context.publishedOnly === true,
          sharedState,
        }),
      ),
  };
}

/** Which service holds each shell's auth authority. */
const authAuthorities = new WeakMap<IShell, string>();

/** Which package claimed each shell system type, per shell. */
const systemTypeClaims = new WeakMap<IShell, Map<string, string>>();

function claimsOf(shell: IShell): Map<string, string> {
  const existing = systemTypeClaims.get(shell);
  if (existing) return existing;
  const claims = new Map<string, string>();
  systemTypeClaims.set(shell, claims);
  return claims;
}

/** The entity service's reads, each bound on its own so no write rides along. */
function entityReadsOf(context: ServicePluginContext): ServiceEntityReads {
  const { entityService } = context;
  return Object.freeze({
    getEntityTypes: () => entityService.getEntityTypes(),
    hasEntityType: (entityType) => entityService.hasEntityType(entityType),
    countEntities: (request) => entityService.countEntities(request),
    getEntityCounts: (scope) => entityService.getEntityCounts(scope),
    listEntities: (request) => entityService.listEntities(request),
    getEntity: (request) => entityService.getEntity(request),
    getEntityRaw: (request) => entityService.getEntityRaw(request),
    search: (request) => entityService.search(request),
    embedSearchQuery: (query) => entityService.embedSearchQuery(query),
    searchWithDistances: (request) =>
      entityService.searchWithDistances(request),
    nearestToEntity: (request) => entityService.nearestToEntity(request),
    projectSemanticSpace: (request) =>
      entityService.projectSemanticSpace(request),
    queryEntityHierarchy: (request) =>
      entityService.queryEntityHierarchy(request),
    getEntityTypeConfig: (type) => entityService.getEntityTypeConfig(type),
    fileExtension: (type) => entityService.fileExtension(type),
    deserializeEntity: (markdown, entityType) =>
      entityService.deserializeEntity(markdown, entityType),
    // A reference is not access: a service serves bytes only for a record
    // it read at the caller's scope.
    openAsset: (ref) => entityService.openAsset(ref),
    readAsset: (ref) => entityService.readAsset(ref),
    statAsset: (ref) => entityService.statAsset(ref),
    fileTextOf: (entity) => entityService.fileTextOf(entity),
  } satisfies ServiceEntityReads);
}

/** The conditional and once-only writes a class made, each bound on its own. */
function entityMutationsOf(
  context: ServicePluginContext,
): ServiceEntityMutations {
  const { entityService } = context;
  return Object.freeze({
    getEntityWriteSnapshot: (request) =>
      entityService.getEntityWriteSnapshot(request),
    getEntityMutationReceipt: (key) =>
      entityService.getEntityMutationReceipt(key),
    applyEntityMutationOnce: (request) =>
      entityService.applyEntityMutationOnce(request),
    foldEntity: (request) => entityService.foldEntity(request),
    releaseProjectionOwnership: (request) =>
      entityService.releaseProjectionOwnership(request),
    purgeEntityType: (entityType) => entityService.purgeEntityType(entityType),
    restateEntity: (request) => entityService.restateEntity(request),
  } satisfies ServiceEntityMutations);
}

/** The read-only projection of the entity service, each read bound on its own. */
function readOnlyEntityServiceOf(
  context: ServicePluginContext,
): ReadOnlyEntityService {
  const { entityService } = context;
  return Object.freeze({
    getEntity: entityService.getEntity.bind(entityService),
    getEntityRaw: entityService.getEntityRaw.bind(entityService),
    listEntities: entityService.listEntities.bind(entityService),
    search: entityService.search.bind(entityService),
    searchWithDistances: entityService.searchWithDistances.bind(entityService),
    getEntityTypes: entityService.getEntityTypes.bind(entityService),
    hasEntityType: entityService.hasEntityType.bind(entityService),
    countEntities: entityService.countEntities.bind(entityService),
    getEntityCounts: entityService.getEntityCounts.bind(entityService),
    getEntityTypeConfig: entityService.getEntityTypeConfig.bind(entityService),
    // Bytes only through a record read first, as EntityReader.readBytes does.
    readAsset: entityService.readAsset.bind(entityService),
  } satisfies ReadOnlyEntityService);
}

/** The entity service's writes a class made, each bound on its own. */
function entityWritesOf(context: ServicePluginContext): ServiceEntityWrites {
  const { entityService } = context;
  return Object.freeze({
    createEntity: (request) => entityService.createEntity(request),
    updateEntity: (request) => entityService.updateEntity(request),
    upsertEntity: (request) => entityService.upsertEntity(request),
    deleteEntity: (request) => entityService.deleteEntity(request),
    renameEntity: (request) => entityService.renameEntity(request),
    stageAsset: (source, options) => entityService.stageAsset(source, options),
    discardStagedAsset: (asset) => entityService.discardStagedAsset(asset),
  } satisfies ServiceEntityWrites);
}

/**
 * What the brain is configured with and where it runs, as plain values and
 * reads: nothing here registers or writes.
 */
function brainFactsOf(
  context: ServicePluginContext,
): Pick<
  ServiceRuntimeBinding,
  | "dataDir"
  | "domain"
  | "servesHttp"
  | "executionOnly"
  | "themeCSS"
  | "spaces"
  | "siteUrl"
  | "previewUrl"
  | "localSiteUrl"
  | "preferLocalUrls"
  | "entityDisplay"
  | "gitBroker"
  | "hasPlugin"
  | "readiness"
> {
  return {
    dataDir: context.dataDir,
    domain: context.domain,
    servesHttp: context.servesHttp,
    executionOnly: context.executionOnly,
    themeCSS: context.themeCSS,
    spaces: context.spaces,
    siteUrl: context.siteUrl,
    previewUrl: context.previewUrl,
    localSiteUrl: context.localSiteUrl,
    preferLocalUrls: context.preferLocalUrls,
    entityDisplay: context.entityDisplay,
    gitBroker: Object.freeze({
      socket: context.gitBrokerSocket,
      checkout: context.gitBrokerCheckout,
    }),
    hasPlugin: (pluginId: string) => context.plugins.has(pluginId),
    readiness: () => context.readiness(),
  };
}

/** The plugin's bus, and the channels other packages deliver through. */
function busBindingOf(
  context: ServicePluginContext,
): Pick<
  ServiceRuntimeBinding,
  "messaging" | "deliveryProvider" | "channelDescriptors" | "channelDescriptor"
> {
  return {
    messaging: context.messaging,
    deliveryProvider: (channelType) =>
      context.channels.getDeliveryProvider(channelType),
    channelDescriptors: () => context.channels.listDescriptors(),
    channelDescriptor: (channelType) =>
      context.channels.getDescriptor(channelType),
  };
}

/**
 * The stores beside the records: conversations, the runtime state a class
 * kept, and the shared upload store and what promotes a file from it.
 */
function storesBindingOf(
  context: ServicePluginContext,
): Pick<
  ServiceRuntimeBinding,
  "conversations" | "classRuntimeState" | "sharedUploads" | "uploadSaveHandler"
> {
  return {
    conversations: Object.freeze({
      get: (conversationId) => context.conversations.get(conversationId),
      list: (options) => context.conversations.list(options),
      getMessages: (conversationId, options) =>
        context.conversations.getMessages(conversationId, options),
      countMessages: (conversationId) =>
        context.conversations.countMessages(conversationId),
    } satisfies ServiceConversations),
    classRuntimeState: classRuntimeStateOf(context.runtimeState),
    sharedUploads: sharedUploadsOf(context.uploads),
    uploadSaveHandler: (mediaType: string) =>
      context.entities.getUploadSaveHandler(mediaType),
  };
}

/**
 * The body fields a type presents beside its header, read and written
 * through its own adapter: a document is read into its metadata, and the
 * metadata with the new values is written back as the type writes it.
 */
function storedBodyFieldsOf(
  context: ServicePluginContext,
  type: string,
): StoredBodyFields | undefined {
  const adapter = context.entities.getAdapter(type);
  const schema = adapter?.bodyFieldsSchema;
  if (!adapter || !schema) return undefined;
  const keys = Object.keys(schema.shape);
  const metadataOf = (document: string): Record<string, unknown> => {
    const metadata = adapter.fromMarkdown(document).metadata;
    return isPlainRecord(metadata) ? metadata : {};
  };
  return Object.freeze({
    schema,
    read: (document: string) => {
      const metadata = metadataOf(document);
      return Object.fromEntries(
        keys.flatMap((key) =>
          metadata[key] === undefined ? [] : [[key, metadata[key]]],
        ),
      );
    },
    write: (document: string, values: Record<string, unknown>) => {
      const read = adapter.fromMarkdown(document);
      const metadata = { ...metadataOf(document) };
      for (const key of keys) {
        if (values[key] === undefined) delete metadata[key];
        else metadata[key] = values[key];
      }
      return adapter.toMarkdown({
        id: type,
        entityType: type,
        contentHash: "",
        visibility: "public",
        created: "",
        updated: "",
        ...read,
        content: read.content ?? "",
        metadata,
      });
    },
  });
}

/** What every registered entity type looks like, read through the plugin's context. */
function entityShapesOf(context: ServicePluginContext): ServiceEntityShapes {
  return Object.freeze({
    types: () => context.entityService.getEntityTypes(),
    frontmatterSchema: (type: string) =>
      context.entities.getEffectiveFrontmatterSchema(type),
    isSingleton: (type: string) =>
      context.entities.getAdapter(type)?.isSingleton === true,
    bodyTemplate: (type: string) =>
      context.entities.getAdapter(type)?.getBodyTemplate() ?? "",
    fileExtension: (type: string) =>
      context.entityService.hasEntityType(type)
        ? context.entityService.fileExtension(type)
        : ".md",
    hasBody: (type: string) =>
      context.entities.getAdapter(type)?.hasBody !== false,
    hasCoverImage: (type: string) =>
      context.entities.getAdapter(type)?.supportsCoverImage === true,
    declaresNameList: (type: string, field: string) => {
      const declared =
        context.entities.getAdapter(type)?.frontmatterSchema?.shape[field];
      if (declared === undefined) return false;
      const element = getArrayElement(unwrapField(declared).inner);
      return unwrapField(element).inner instanceof z.ZodString;
    },
    metadataFromFrontmatter: (type: string) =>
      context.entities.getAdapter(type)?.metadataFromFrontmatter === true,
    bodyFields: (type: string) => storedBodyFieldsOf(context, type),
    folderTitles: (type: string) => {
      const adapter = context.entities.getAdapter(type);
      return adapter?.getFolderTitles?.bind(adapter);
    },
    isGroupingContributor: (type: string) =>
      context.entities.isGroupingContributor(type),
    displayTitle: (entity: BaseEntity) =>
      entityDisplayTitle(context.entities, entity),
  });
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

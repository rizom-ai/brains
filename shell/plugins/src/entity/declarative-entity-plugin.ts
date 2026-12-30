import { agentContextContract } from "@brains/contracts";
import {
  permissionToVisibilityScope,
  type DataSource,
  type EntityAdapter,
  type EntityTypeConfig,
  type ProjectionWriteIntent,
} from "@brains/entity-service";
import {
  entityActionPolicyRuleSchema,
  type EntityActionPolicyConfig,
  type EntityActionRequiredLevel,
  type PermissionService,
  type Template,
} from "@brains/templates";
import type {
  IShell,
  PluginCapabilities,
  PluginRegistrationContext,
} from "../interfaces";
import type { Logger } from "@brains/utils/logger";
import type { RetryScope } from "@brains/utils/retry-backoff";
import { definedFields } from "@brains/utils/strip-undefined";
import { z } from "@brains/utils/zod";
import { PluginCore } from "../plugin-core";
import { entityAdapter } from "./declared-entity-adapter";
import {
  boundProjectionExecution,
  boundProjectionInput,
  projectionRule,
} from "./declared-entity-projections";
import { mediaAttachmentContext } from "./media-attachment-context";
import { declaredInboxSource } from "./declared-entity-inbox";
import { declaredAtprotoProjection } from "./declared-atproto-projection";
import { createEntityPluginContext, type EntityPluginContext } from "./context";
import { entityTypeConfigFor } from "./entity-definition-config";
import { createEntityReader } from "./entity-reader";
import { contractJobOf, entityAnswersOf } from "./entity-contract-answers";
import { urlRouteOf } from "./entity-definition-marks";
import {
  withEntityRuntime,
  type AnyEntityBinding,
  type EntityRuntimeBinding,
  type EvalGenerationOptions,
  type EvalGenerationResult,
} from "./entity-runtime";
import { CallbackProgressReporter } from "@brains/utils/progress";
import { EntityCreateRouter, deepFrozen } from "./entity-create-routing";
import {
  admitPackageJob,
  createPackageEntityReader,
  packageSelfCall,
  toolCaller,
} from "../service/job-authority";
import { readPlaceholder } from "../service/generation-placeholder";
import {
  DeclarativeGenerationHandler,
  generationSource,
} from "./declarative-jobs";
import { createEvalFixtures } from "./entity-eval-fixtures";
import { createGenerationAI } from "./entity-job-context";
import { contractJobHandler, entityJobHandler } from "./entity-job-handlers";
import {
  packageEntityWrites,
  type EntityJobWrites,
  type EntityRunAuthority,
} from "./entity-run-authority";
import type { JobHandler } from "@brains/job-queue";
import { entitySchema } from "./entity-schema";
import {
  type ProjectionExecutionContext,
  type ProjectionInputContext,
  type ProjectionRule,
  type ProjectionWaveInput,
} from "./projection-rule";
import type { InstalledPluginPackageMetadata } from "../package-definition";
import { createDeclaredDataSource } from "../public/entity-data-source";
import type {
  AnyEntityDefinition,
  AnyEntityJobDeclaration,
  EntityCreateRouting,
  EntityReader,
  EntityOf,
} from "./entity-definition-contract";
import type { EntitySeedDefinition } from "./entity-storage-contract";
import type { EntityFeedDeclaration } from "./entity-publishing-contract";
import type { AnyDataSourceDeclaration } from "./entity-data-source-contract";
import type { ProjectionDefinition } from "./projection-definition-contract";
import type { DeclaredEntityHost, Release } from "./declared-entity-host";
import { answerFeedStaging, feedPathSchema } from "./declared-entity-feed";
import { subscribeSeed } from "./declared-entity-seed";
import {
  publishProvider,
  subscribePublishRegistration,
} from "./declared-entity-publishing";
import { answerScheduledGeneration } from "./declared-scheduled-generation";
import { DeclaredEntityWidgets } from "./declared-entity-widgets";
import { registerPersistValidators } from "./declared-persist-validators";

export { parseDefinitionEntity } from "./entity-schema";

/** A declared entity type takes no config of its own. */
const noEntityConfigSchema: z.ZodObject<Record<string, never>> = z.object({});

class DeclarativeEntityPlugin extends PluginCore<
  Record<string, never>,
  Record<string, never>,
  EntityPluginContext
> {
  public readonly type = "entity" as const;
  /** The default action policy this type declares, keyed by its bare type. */
  public readonly entityActionPolicy?: EntityActionPolicyConfig;
  private readonly entityTypeConfig: EntityTypeConfig;
  private readonly projections: readonly ProjectionDefinition[];
  private readonly scope: (localId: string) => string;
  private readonly validatePersist: AnyEntityDefinition["validatePersist"];
  private readonly seed:
    EntitySeedDefinition<AnyEntityDefinition["metadata"]> | undefined;
  private readonly templates: AnyEntityDefinition["templates"];
  private readonly dataSources: readonly AnyDataSourceDeclaration[];
  private readonly packageDataSourceIds: ReadonlySet<string>;
  private readonly feed:
    EntityFeedDeclaration<EntityOf<AnyEntityDefinition>> | undefined;
  private readonly definition: AnyEntityDefinition;
  private readonly create: EntityCreateRouting | undefined;
  private readonly attachments: AnyEntityDefinition["attachments"];
  private readonly jobs: Readonly<Record<string, AnyEntityJobDeclaration>>;
  private readonly generation: AnyEntityDefinition["generation"];
  private readonly projectionRules: readonly ProjectionRule[];
  /** The types the declaring package owns: its own, when it acts as itself. */
  private readonly packageTypes: ReadonlySet<string>;
  private permissions: PermissionService | undefined;
  /** The shell this plugin registered on, which runs its rules for an eval. */
  private scopedShell: IShell | undefined;
  private releases: readonly Release[] = [];
  /** The Dashboard widgets this type binds. */
  private readonly widgets = new DeclaredEntityWidgets();
  /** This type, as each registration it makes reads it. */
  private readonly host: DeclaredEntityHost;
  public readonly entityType: string;
  public readonly schema: z.ZodType<EntityOf<AnyEntityDefinition>, unknown>;
  public readonly adapter: EntityAdapter<
    EntityOf<AnyEntityDefinition>,
    Record<string, unknown>
  >;

  constructor(
    definition: AnyEntityDefinition,
    projections: readonly ProjectionDefinition[],
    metadata: InstalledPluginPackageMetadata,
    scope: (localId: string) => string,
    dataSources: readonly AnyDataSourceDeclaration[],
    packageDataSourceIds: ReadonlySet<string>,
    packageTypes: ReadonlySet<string>,
  ) {
    super(scope(definition.type), metadata, {}, noEntityConfigSchema);
    // Keyed by the bare entity type: the policy is about what may be done
    // to entities of this type, not about which package declared them.
    if (definition.actions) {
      this.entityActionPolicy = {
        [definition.type]: entityActionPolicyRuleSchema.parse(
          definition.actions,
        ),
      };
    }
    this.entityTypeConfig = entityTypeConfigFor(
      definition.classification,
      definition.config,
    );
    this.projections = projections;
    this.scope = scope;
    this.validatePersist = definition.validatePersist;
    this.seed = definition.seed;
    this.templates = definition.templates;
    this.dataSources = dataSources;
    this.packageDataSourceIds = packageDataSourceIds;
    this.packageTypes = packageTypes;
    if (definition.feed) feedPathSchema.parse(definition.feed.path);
    this.feed = definition.feed;
    this.definition = definition;
    this.create = definition.create;
    this.attachments = definition.attachments;
    this.jobs = definition.jobs ?? {};
    // A create route names the type's own generation "generation"; a job
    // of that name would shadow it. A type without a generation may answer
    // that job name with a contract job, as an entity plugin class that ran
    // another handler under its generation job did.
    const namedGeneration = this.jobs["generation"];
    if (
      namedGeneration !== undefined &&
      (definition.generation !== undefined ||
        contractJobOf(namedGeneration) === undefined)
    ) {
      throw new Error(
        `${definition.type} declares a job named "generation", the name a create route gives its own generation`,
      );
    }
    this.generation = definition.generation;
    this.entityType = definition.type;
    this.schema = entitySchema(definition);
    this.adapter = entityAdapter(definition);
    const declared = definition.projectionRules;
    this.projectionRules = (
      typeof declared === "function"
        ? declared({ template: (localName) => this.templateName(localName) })
        : (declared ?? [])
    ).map((rule) => this.declaredProjectionRule(rule));
    this.host = {
      id: this.id,
      entityType: this.entityType,
      packageName: this.packageName,
      definition,
      context: (): EntityPluginContext => this.getContext(),
      logger: (): Logger => this.logger,
      retries: (): RetryScope => this.retries,
      ownsType: (entityType): boolean => this.ownsType(entityType),
    };
  }

  /**
   * A declared rule as the runtime runs it: it writes this type only, and it
   * is handed bound reads and generation, never the services behind them.
   */
  private declaredProjectionRule(rule: ProjectionRule): ProjectionRule {
    if (rule.targetType !== this.entityType) {
      throw new Error(
        `Projection rule "${rule.id}" on ${this.entityType} writes ${rule.targetType}`,
      );
    }
    return Object.freeze({
      ...rule,
      selectInput: (
        trigger: Parameters<ProjectionRule["selectInput"]>[0],
        context: ProjectionInputContext,
        signal: AbortSignal,
      ): ReturnType<ProjectionRule["selectInput"]> =>
        rule.selectInput(trigger, boundProjectionInput(context), signal),
      derive: (
        input: Parameters<ProjectionRule["derive"]>[0],
        context: ProjectionExecutionContext,
        signal: AbortSignal,
      ): ReturnType<ProjectionRule["derive"]> =>
        rule.derive(input, boundProjectionExecution(context, signal), signal),
    });
  }

  private getEntityTypeConfig(): EntityTypeConfig {
    return this.entityTypeConfig;
  }

  /** The registered name of a template this type declares. */
  private templateName(localName: string): string {
    if (!Object.hasOwn(this.templates ?? {}, localName)) {
      throw new Error(
        `${this.entityType} declares no template named "${localName}"`,
      );
    }
    return `${this.id}:${localName}`;
  }

  /** Whether a type is one the declaring package owns. */
  private ownsType(entityType: string): boolean {
    return this.packageTypes.has(entityType);
  }

  /**
   * Reads for the package acting as itself, with no caller behind it: its
   * own types at every visibility, other types at its grant, which is public
   * unless the brain grants this plugin more.
   */
  private asPackage(): EntityReader {
    const context = this.getContext();
    const self = packageSelfCall(context.jobAuthority);
    return createPackageEntityReader(
      context.entityService,
      () => self,
      (entityType) => this.ownsType(entityType),
    );
  }

  private generationHandler(
    declaration: NonNullable<AnyEntityDefinition["generation"]>,
    jobTypeName: string,
    reportsToPipeline = false,
    readsLegacyRawData = false,
  ): DeclarativeGenerationHandler {
    const context = this.getContext();
    return new DeclarativeGenerationHandler(this.logger, context, declaration, {
      entityType: this.entityType,
      jobTypeName,
      template: (localName) => this.templateName(localName),
      ownsType: (entityType) => this.ownsType(entityType),
      retries: this.retries,
      reportsToPipeline,
      readsLegacyRawData,
      pluginId: this.id,
      runtime: (authority) => this.runBinding(authority, "a generation"),
    });
  }

  protected override async getInstructions(): Promise<string | undefined> {
    return this.definition.instructions;
  }

  private createGenerationHandler(): JobHandler | null {
    return this.generation
      ? this.generationHandler(
          this.generation,
          `${this.entityType}:generation`,
          this.definition.scheduledGeneration !== undefined,
          true,
        )
      : null;
  }

  private getTemplates(): Record<string, Template> | null {
    const templates = this.templates;
    if (!templates) return null;
    // A template naming one of its package's data sources follows it to the
    // scoped id it registers under; any other id is left as written.
    const local = this.packageDataSourceIds;
    return Object.fromEntries(
      Object.entries(templates).map(([name, template]) => [
        name,
        template.dataSourceId && local.has(template.dataSourceId)
          ? { ...template, dataSourceId: this.scope(template.dataSourceId) }
          : template,
      ]),
    );
  }

  private getDataSources(): DataSource[] {
    if (this.dataSources.length === 0) return [];
    const shell = this.scopedShell;
    if (!shell) {
      throw new Error(
        `Entity type "${this.entityType}" binds its data sources once it is registered`,
      );
    }
    // Scoped to the package, so two packages may each declare "entities";
    // read by other packages under the package's name, whatever the scope.
    return this.dataSources.map((declaration) =>
      createDeclaredDataSource(declaration, this.scope(declaration.id), {
        publicId: `${this.packageName}:${declaration.id}`,
        runtimeState: shell.getRuntimeState(),
        dataSources: shell.getDataSourceRegistry(),
      }),
    );
  }

  /** The brain's action policy, read when a job writes. */
  private requiredLevel(
    entityType: string,
    action: "create" | "update" | "delete",
  ): EntityActionRequiredLevel | undefined {
    if (!this.permissions) {
      throw new Error(`Entity type "${this.entityType}" is not registered`);
    }
    return this.permissions.getEntityActionRequiredLevel(entityType, action);
  }

  override async register(
    shell: IShell,
    registrationContext?: PluginRegistrationContext,
  ): Promise<PluginCapabilities> {
    this.permissions = shell.getPermissionService();
    this.scopedShell = shell;
    const context = createEntityPluginContext(
      shell,
      this.id,
      registrationContext,
    );
    this.context = context;
    // Tool and resource execution over the message bus.
    this.setupMessageHandlers(context);

    // The type's rules are resolved before it registers, so a type that
    // writes itself fails closed as a projection source unless it opts in.
    const projectionRules = this.getProjectionRules();
    const entityTypeConfig = this.getEntityTypeConfig();
    const producesOwnEntityType = projectionRules.some(
      (rule) => rule.targetType === this.entityType,
    );
    const hasExplicitProjectionSourceOptIn =
      entityTypeConfig.projectionSource !== false &&
      entityTypeConfig.projectionSourceRole !== "excluded" &&
      (entityTypeConfig.projectionSource === true ||
        entityTypeConfig.projectionSourceRole !== undefined);
    context.entities.register(
      this.entityType,
      this.schema,
      this.adapter,
      producesOwnEntityType && !hasExplicitProjectionSourceOptIn
        ? {
            ...entityTypeConfig,
            projectionSource: false,
            projectionSourceRole: "excluded" as const,
          }
        : entityTypeConfig,
    );

    const handler = this.createGenerationHandler();
    if (handler) {
      context.jobs.registerHandler(`${this.entityType}:generation`, handler);
    }
    const templates = this.getTemplates();
    if (templates && Object.keys(templates).length > 0) {
      shell.registerTemplates(templates, this.id);
    }
    for (const dataSource of this.getDataSources()) {
      context.entities.registerDataSource(dataSource);
    }

    await this.onRegister();

    const instructions = await this.getInstructions();
    return {
      tools: [],
      resources: [],
      ...(instructions && { instructions }),
      ...(projectionRules.length > 0 && { projectionRules }),
    };
  }

  /**
   * Each step registers one thing this type declares, in this order; the
   * releases the later steps hand back are taken off when it shuts down.
   */
  protected override async onRegister(): Promise<void> {
    registerPersistValidators(
      this.host,
      this.validatePersist,
      this.entityTypeConfig,
    );
    this.registerJobs();
    this.registerGenerationEnqueuer();
    this.registerCreateRouting();
    this.registerEvals();
    // Built once, with the plugin's logger and messaging, when the runtime builds it.
    const provider = publishProvider(this.host);
    this.registerAnalyticsReports();
    const widgets = this.widgets.boundWidgets(this.host, async (ruleId) =>
      this.shellForOwnRule(ruleId).getProjectionRuleStanding(ruleId),
    );
    this.registerInboxSource();
    this.releases = [
      ...this.answerEntityContracts(),
      ...this.answerAgentContext(),
      ...answerScheduledGeneration(this.host),
      ...this.registerAttachments(),
      ...subscribeSeed(this.host, this.seed),
      ...answerFeedStaging(this.host, this.feed),
      ...this.registerChecks(),
      ...this.registerAtprotoProjection(),
      ...this.widgets.subscribeDashboardWidgets(this.host, widgets),
      ...subscribePublishRegistration(this.host, provider),
    ];
  }

  /**
   * What a job or an answer writes: the declaring type, under the brain's
   * policy.
   */
  private get writes(): EntityJobWrites {
    return {
      declaring: this.definition,
      requiredLevel: (entityType, action) =>
        this.requiredLevel(entityType, action),
    };
  }

  private registerJobs(): void {
    const context = this.getContext();
    const ownsType = (entityType: string): boolean => this.ownsType(entityType);
    // Local names: the jobs namespace scopes each to this type's plugin.
    Object.entries(this.jobs).forEach(([name, declaration]) => {
      const contract = contractJobOf(declaration);
      if (contract) {
        // Other packages queue it by its contract's type, so the name it
        // is registered under must scope to exactly that.
        if (contract.type !== `${this.id}:${name}`) {
          throw new Error(
            `Job "${name}" of ${this.entityType} answers "${contract.type}" but is declared as "${this.id}:${name}"`,
          );
        }
        if ("generate" in declaration) {
          throw new Error(
            `Contract job "${contract.type}" handles its own work`,
          );
        }
        context.jobs.registerHandler(
          name,
          contractJobHandler(
            declaration,
            context,
            ownsType,
            this.writes,
            this.id,
            (localName) => this.templateName(localName),
            async (id) =>
              (await this.scopedShell
                ?.getConversationService()
                .mentionsArtifact?.(id)) ?? true,
          ),
        );
        return;
      }
      context.jobs.registerHandler(
        name,
        "generate" in declaration
          ? this.generationHandler(declaration, name)
          : entityJobHandler(
              declaration,
              context,
              ownsType,
              this.writes,
              (authority) => this.runBinding(authority, "a job"),
            ),
      );
    });
  }

  /**
   * system_generate queues this type's generation through here, so the job
   * carries the authority of the caller who asked for it.
   */
  private registerGenerationEnqueuer(): void {
    if (!this.generation) return;
    const context = this.getContext();
    const generationType = `${this.entityType}:generation`;
    context.entities.registerGenerationEnqueuer(
      this.entityType,
      async (data, toolContext): Promise<string> => {
        const { entityId, ...input } = data;
        const queued = await admitPackageJob(
          context.jobAuthority,
          toolCaller(toolContext),
          input,
        );
        return context.jobs.enqueue({
          type: generationType,
          data: {
            ...queued,
            ...(typeof entityId === "string" && { entityId }),
            ...definedFields({
              placeholder:
                typeof entityId === "string"
                  ? await readPlaceholder(
                      context.entityService,
                      this.entityType,
                      entityId,
                    )
                  : undefined,
              source: generationSource(data),
            }),
          },
          toolContext,
        });
      },
    );
  }

  private registerCreateRouting(): void {
    const urlRoute = urlRouteOf(this.definition);
    if (!this.create && !urlRoute) return;
    new EntityCreateRouter({
      context: this.getContext(),
      definition: this.definition,
      pluginId: this.id,
      routing: this.create ?? {},
      urlRoute,
      runtime: (reader, where, anyEntities): EntityRuntimeBinding =>
        this.runtimeBinding(reader, where, anyEntities),
    }).register();
  }

  /**
   * Evals run with no caller, so as the package, with fixtures scoped to
   * this type.
   */
  private registerEvals(): void {
    const context = this.getContext();
    Object.entries(this.definition.evals ?? {}).forEach(([id, handler]) => {
      context.eval.registerHandler(id, (input) =>
        handler(
          input,
          withEntityRuntime(
            {
              ai: createGenerationAI(context, (localName) =>
                this.templateName(localName),
              ),
              entities: this.asPackage(),
              fixtures: createEvalFixtures(context, this.entityType),
            },
            // An eval runs with no caller, so its searches read as the
            // package, and so does a generation it runs.
            {
              ...this.runtimeBinding(this.asPackage(), "an eval"),
              runGeneration: (input, options) =>
                this.runGenerationForEval(input, options),
              runProjectionRule: (ruleId, options) =>
                this.runOwnProjectionRule(ruleId, options),
            },
          ),
        ),
      );
    });
  }

  /**
   * Registered through the plugin's scoped analytics, which removes them
   * when the plugin goes.
   */
  private registerAnalyticsReports(): void {
    const context = this.getContext();
    for (const declared of this.definition.analyticsReports ?? []) {
      context.analytics.register({
        type: declared.type,
        description: declared.description,
        params: declared.params,
        ...definedFields({ minVisibility: declared.minVisibility }),
        handler: (params, { entityService, visibilityScope }) =>
          declared.report(
            params,
            Object.freeze({
              entities: createEntityReader(entityService, visibilityScope),
              visibility: visibilityScope,
            }),
          ),
      });
    }
  }

  /**
   * The shell removes a plugin's Inbox sources with the plugin. The Inbox is
   * read in the main process; a worker registers none.
   */
  private registerInboxSource(): void {
    const inbox = this.definition.inbox;
    const context = this.getContext();
    if (inbox && !context.executionOnly)
      context.inbox.registerSource(
        declaredInboxSource(inbox, {
          definition: this.definition,
          context,
          packageReader: () => this.asPackage(),
        }),
      );
  }

  /**
   * First-party answers, under the channels their contracts already have,
   * as the package acting as itself.
   */
  private answerEntityContracts(): Release[] {
    const context = this.getContext();
    return entityAnswersOf(this.definition).map((declared) =>
      context.messaging.answer(
        declared.contract,
        async (request, { sender }) =>
          declared.handle({
            request,
            sender,
            entities: await packageEntityWrites(
              context,
              this.id,
              (entityType) => this.ownsType(entityType),
              this.writes,
            ),
          }),
        declared.everyProcess === true ? { everyProcess: true } : {},
      ),
    );
  }

  /**
   * Reads are scoped to the asker, so a provider cannot surface restricted
   * records into a public conversation.
   */
  private answerAgentContext(): Release[] {
    const agentContext = this.definition.agentContext;
    if (!agentContext) return [];
    const context = this.getContext();
    return [
      context.messaging.answer(agentContextContract, async (request) => ({
        items: [
          ...(await agentContext(
            Object.freeze({
              request: deepFrozen(structuredClone(request)),
              entities: createEntityReader(
                context.entityService,
                permissionToVisibilityScope(request.userPermissionLevel),
              ),
            }),
          )),
        ],
      })),
    ];
  }

  /** The runtime keeps the unregister handles, so an author never does. */
  private registerAttachments(): Release[] {
    const attachments = this.attachments ?? [];
    if (attachments.length === 0) return [];
    const context = this.getContext();
    const media = mediaAttachmentContext(context);
    return attachments.map((attachment) =>
      context.attachments.register(
        this.entityType,
        attachment.type,
        attachment.provider(media),
      ),
    );
  }

  /**
   * The service scopes each check id to this plugin and hands back the
   * release.
   */
  private registerChecks(): Release[] {
    const context = this.getContext();
    return (this.definition.checks ?? []).map((check) =>
      context.recurringChecks.register({
        id: check.id,
        cadence: check.cadence,
        ...definedFields({
          deliverAlerts: check.deliverAlerts,
          includeInInbox: check.includeInInbox,
        }),
        run: ({ signal }) =>
          check.run(
            Object.freeze({
              // A scheduled run has no caller: it reads as the package.
              entities: this.asPackage(),
              siteUrl: context.siteUrl,
              signal,
            }),
          ),
      }),
    );
  }

  private registerAtprotoProjection(): Release[] {
    const atproto = this.definition.atproto;
    if (!atproto) return [];
    return [
      this.getContext().atprotoProjections.register(
        declaredAtprotoProjection(atproto, this.definition, this.getContext()),
      ),
    ];
  }

  /**
   * The internal runtime a first-party definition reaches through
   * entityRuntime(context): searches at the call's visibility, reads of the
   * package's own types as the package, and free-form structured AI.
   */
  private runtimeBinding(
    reader: EntityReader,
    where: string,
    anyEntities?: AnyEntityBinding,
  ): EntityRuntimeBinding {
    const context = this.getContext();
    return {
      where,
      reader,
      ...(anyEntities && { anyEntities }),
      packageReader: this.asPackage(),
      ownsType: (entityType) => this.ownsType(entityType),
      searchWithDistances: (request) =>
        context.entityService.searchWithDistances(request),
      generateObject: (prompt, schema) =>
        context.ai.generateObject(prompt, schema),
      generate: createGenerationAI(context, (localName) =>
        this.templateName(localName),
      ).generate,
      logger: context.logger,
      identity: Object.freeze({
        getProfile: () => context.identity.getProfile(),
      }),
    };
  }

  /**
   * One of this type's own declared projection rules, run by the shell as
   * production runs it, with no wave, memo or write; any other rule refused.
   */
  private async runOwnProjectionRule(
    ruleId: string,
    options?: { readonly inputs?: readonly ProjectionWaveInput[] },
  ): Promise<readonly ProjectionWriteIntent[]> {
    return this.shellForOwnRule(ruleId).runProjectionRule(ruleId, options);
  }

  private shellForOwnRule(ruleId: string): IShell {
    const shell = this.scopedShell;
    if (!shell || !this.projectionRules.some(({ id }) => id === ruleId)) {
      throw new Error(`Unknown projection rule "${ruleId}" for ${this.id}`);
    }
    return shell;
  }

  /**
   * Run this type's generation in process for an eval, queued as the
   * package, as an entity plugin class's eval ran its generation handler.
   */
  private async runGenerationForEval(
    input: unknown,
    options: EvalGenerationOptions = {},
  ): Promise<EvalGenerationResult> {
    const generation = this.generation;
    if (!generation) {
      throw new Error(`Entity "${this.entityType}" declares no generation`);
    }
    const handler = this.generationHandler(
      generation,
      `${this.entityType}:generation`,
      this.definition.scheduledGeneration !== undefined,
    );
    const data = handler.validateAndParse(
      await admitPackageJob(this.getContext().jobAuthority, undefined, input),
    );
    if (data === null) {
      return { success: false, error: "Invalid generation input" };
    }
    const onProgress = options.onProgress;
    const reporter = onProgress
      ? CallbackProgressReporter.from(async ({ progress, message }) => {
          await onProgress({ progress, ...definedFields({ message }) });
        })
      : undefined;
    const result = await handler.process(
      data,
      `eval-${Date.now()}`,
      reporter ?? CallbackProgressReporter.noop(),
    );
    return { ...result };
  }

  /**
   * The internal runtime a declared job or generation reaches: reads at the
   * run's authority, untyped ones at the scope the run reads each type at.
   */
  private runBinding(
    authority: EntityRunAuthority,
    where: string,
  ): EntityRuntimeBinding {
    return this.runtimeBinding(authority.entities, where, {
      service: this.getContext().entityService,
      scope: (entityType) => authority.scope(entityType),
    });
  }

  protected override async onShutdown(): Promise<void> {
    this.releases.forEach((release) => release());
    this.releases = [];
    await this.widgets.shutdown(this.host);
  }

  private getProjectionRules(): ProjectionRule[] {
    return [
      ...this.projections.map((projection) =>
        projectionRule(projection, this.version, this.scope),
      ),
      ...this.projectionRules,
    ];
  }
}

/**
 * The plugin that registers a package data source: an entity data source
 * with the type it reads, a fetching one with the package's first type.
 */
function installsDataSource(
  source: AnyDataSourceDeclaration,
  definition: AnyEntityDefinition,
  entities: readonly AnyEntityDefinition[],
): boolean {
  return source.kind === "rizom-entity-data-source"
    ? source.entity === definition
    : entities[0] === definition;
}

export function createEntityPackagePlugins(
  entities: readonly AnyEntityDefinition[],
  projections: readonly ProjectionDefinition[],
  metadata: InstalledPluginPackageMetadata,
  scope: (localId: string) => string,
  dataSources: readonly AnyDataSourceDeclaration[] = [],
  // Each entity with the slots its package's `configure` bound, keyed by
  // the declared definition, which projections and data sources name.
  bound: ReadonlyMap<AnyEntityDefinition, AnyEntityDefinition> = new Map(),
): DeclarativeEntityPlugin[] {
  const packageDataSourceIds = new Set(dataSources.map(({ id }) => id));
  const packageTypes = new Set(entities.map(({ type }) => type));
  return entities.map(
    (definition) =>
      new DeclarativeEntityPlugin(
        bound.get(definition) ?? definition,
        projections.filter(({ source }) => source === definition),
        metadata,
        scope,
        dataSources.filter((source) =>
          installsDataSource(source, definition, entities),
        ),
        packageDataSourceIds,
        packageTypes,
      ),
  );
}

/** Whether a value is an entity type a declared package installed. */
export function isDeclarativeEntityPlugin(value: unknown): boolean {
  return value instanceof DeclarativeEntityPlugin;
}

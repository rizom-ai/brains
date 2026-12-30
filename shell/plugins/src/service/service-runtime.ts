import type { BusContract, Channel, WebRouteRole } from "@brains/contracts";
import type {
  ServiceEntitySharing,
  ServiceGroupRecords,
} from "./entity-sharing";
import type { ServicePeopleGroup } from "./people-group";
import type { Logger } from "@brains/utils/logger";
import type { z } from "@brains/utils/zod";
import type { RecurringCheckDefinition } from "@brains/recurring-checks";
import type { EvalHandler } from "../contracts/handlers";
import type { RegisteredWebRoute } from "../types/web-routes";
import type {
  ConsoleSurface,
  deriveConsoleSurfaces,
} from "../console-surfaces";
import type {
  IEndpointsNamespace,
  IInboxFollowUpsNamespace,
  IInboxNamespace,
  IMessagingNamespace,
  IOperationalHealthNamespace,
  IProfileKindsNamespace,
} from "../base/context-types";
import type { RetryScope } from "@brains/utils/retry-backoff";
import type {
  ProjectionWaveInput,
  ProjectionWriteIntent,
} from "../entity/projection-rule";
import type { AnyEntityDataSourceDefinition } from "../entity/entity-data-source-contract";
import type { IServiceContentNamespace } from "./context";
import type { IPromptsNamespace } from "../entity/namespaces";
import type { InboxSource } from "../inbox-registry";
import type { OperationalHealthProvider } from "../operational-health-registry";
import type { RuntimeReadiness } from "../contracts/runtime-health";
import type { ScopedRuntimeUploadStore } from "./upload-registry";
import type { UploadSaveHandlerRegistration } from "@brains/entity-service";
import type { ServiceEntityMirror } from "./entity-mirror";
import type { AnalyticsReportDefinition } from "../contracts/analytics";
import type { ResolutionOptions } from "@brains/content-service";
import type { IPublicSkillsNamespace } from "../a2a/public-skills";
import type {
  ChannelDeliveryProvider,
  ChannelDescriptor,
} from "../channel-registry";
import type { AuthBackend } from "../contracts/auth";
import type { Sealer } from "../contracts/sealing";
import type { OwnerSurface } from "@brains/contracts/owner-connection";
import type { OpenOwnerSetting } from "../internal/owner-setting";
import type { AssignableMember, CapacityReport } from "@brains/contracts";
import type { StudioWorkspaceRegistry } from "../operator/studio-workspace-registry";
import type { ReadOnlyEntityService } from "@brains/entity-service";
import type { ServicePluginContext } from "./context";
import {
  PermissionService,
  type Template,
  type UserPermissionLevel,
} from "@brains/templates";
import type { EntityDisplayEntry } from "@brains/site-composition";
import type { SystemChannelName } from "../system-channels";
import type {
  AnyDashboardWidgetDefinition,
  AnyStudioWorkspaceDefinition,
} from "../operator/operator-definition-contract";
import type { SchemaValue } from "../internal/schema-value";
import {
  attachFirstPartyRuntime,
  eraseResponseType,
  firstPartyRuntimeOf,
  releasingOperationalHealth,
} from "../internal/first-party-runtime";

import type {
  TemplateFields,
  ServiceEntityShapes,
} from "./service-entity-shapes";
import type {
  ServiceTemplateOptions,
  ClassRuntimeState,
  ServiceToolCall,
  ServiceInteraction,
  ServiceStudio,
  ServiceDataSourceOptions,
  ServiceDataSourceDeclaration,
  ServiceDashboardWidget,
  ServiceEntityReads,
  ServiceAtprotoProjections,
  ServicePermissions,
  ServiceAttachments,
  ServiceEntityMutations,
  ServiceConversations,
  ServiceViews,
  ServiceClassMessaging,
  ServiceClassJobs,
  ServiceEntityWrites,
  ServiceGroupings,
  ServiceAuthAuthority,
  ServiceAccountSettingsRegistry,
  ServiceGroupingReads,
  ServiceGitBroker,
  ServiceAI,
  ServiceIdentity,
} from "./service-runtime-namespaces";
import type { ClaimedSystemType } from "./claimed-system-types";
/** Who a console surface strip is for, as deriveConsoleSurfaces reads it. */
export type ConsoleSurfaceOptions = Parameters<typeof deriveConsoleSurfaces>[1];

/**
 * Internal, first-party only: what a first-party service converted from a
 * class needs and the public service contract does not offer. No public entry
 * exports it; a first-party package reaches the runtime with
 * `serviceRuntime(context)` on a slot context the brain built.
 *
 * Tracked in docs/legacy-code-inventory.json (first-party-service-runtime).
 */

/**
 * Where a channel is heard, as a class subscribed to it: `subscribe` in the
 * main process only, `observe` from the main process for what every process
 * raises, and `execution` in every process, each hearing its own.
 */
export type ServiceListenMode = "subscribe" | "observe" | "execution";

/**
 * What hearing a channel is handed: its payload, and the sender the bus
 * stamped on it, which a listener checks before it trusts what it heard.
 */
export type ServiceListenHandler<TPayload> = (context: {
  readonly payload: TPayload;
  readonly sender: string;
}) => void | Promise<void>;

export interface ServiceListenOptions {
  readonly mode?: ServiceListenMode | undefined;
}

/** The internal capabilities a first-party service's slot context carries. */
export interface ServiceRuntime {
  /** The package's logger, as its class logged. */
  readonly logger: Logger;
  /**
   * The plugin id the package installed under, as its class read `this.id`:
   * the legacy id the composer names, or the package-scoped one.
   */
  readonly pluginId: string;
  /**
   * Answer a first-party contract under the channel it already has, such as
   * `notifications:send`, as the package; with `everyProcess`, in job
   * workers too, as the class answered it. A request, a command, or a
   * contract every owner answers and the asker gathers
   * (`agent:context:request`), beside the others that answer it. The
   * public `answer` answers only channels its package names and never a
   * gathered one. Released when the package shuts down.
   */
  answer<const TRequest extends z.ZodType, const TResponse extends z.ZodType>(
    contract: BusContract<TRequest, TResponse>,
    handler: (context: {
      readonly request: z.output<TRequest>;
      readonly sender: string;
    }) => SchemaValue<TResponse> | Promise<SchemaValue<TResponse>>,
    options?: { readonly everyProcess?: boolean | undefined },
  ): void;
  /**
   * Hear a broadcast channel, as the package: through its typed channel the
   * payload is validated and a malformed one is never handed on. A system
   * lifecycle channel (`SYSTEM_CHANNELS`) may also be heard by name, for a
   * handler that reads no payload; it is handed on as sent. Returns what
   * stops it, as the class unsubscribed with what context.messaging
   * returned; released when the package shuts down if never stopped.
   */
  listen<TPayload>(
    channel: Channel<TPayload>,
    handler: ServiceListenHandler<TPayload>,
    options?: ServiceListenOptions,
  ): () => void;
  listen(
    channel: SystemChannelName,
    handler: ServiceListenHandler<unknown>,
    options?: ServiceListenOptions,
  ): () => void;
  /**
   * Ask the bus as the class asked through `context.messaging`, as the
   * package, from wherever it builds what it serves: a request's one owner,
   * a command every hearer takes, every owner of a collect contract, and an
   * event broadcast on its typed channel to every hearer.
   */
  readonly messaging: ServiceClassMessaging;
  /**
   * Register the package's agent instructions again, under the plugin's
   * id, as the class did through `context.registerInstructions` when what
   * they say changed.
   */
  instructions(instructions: string): void;
  /** The transport registered for a recipient's channel type, if any. */
  deliveryProvider(channelType: string): ChannelDeliveryProvider | undefined;
  /**
   * Run once the brain is ready, as the package: after every plugin has
   * registered and the shell has prepared its ready state, where the class's
   * onReady ran. Handlers run in the order they were given.
   */
  ready(handler: () => void | Promise<void>): void;
  /**
   * Run once every plugin has registered, as the package, in every process,
   * where the class's onRegistrationComplete ran: before the initial sync,
   * after every package has registered what it contributes. A handler that
   * fails fails the brain's registration. Handlers run in order.
   */
  registered(handler: () => void | Promise<void>): void;
  /** The shape of every registered entity type, read-only. */
  readonly entityShapes: ServiceEntityShapes;
  /**
   * The brain's view templates, as the class read them through
   * `context.views`: one by its full name, and every one registered.
   */
  readonly views: ServiceViews;
  /**
   * A template's content, as the class resolved it through
   * `context.templates.resolve`: by its full name, or one local to the
   * plugin under its id, with the options the caller names (saved content,
   * a data query, a fallback, the scope it reads at); none for a template
   * nobody registered.
   */
  resolveTemplate(
    templateName: string,
    options?: ResolutionOptions,
  ): Promise<unknown>;
  /**
   * A template's stored copy as its formatter writes it now; none for a
   * template without a formatter. Throws when the formatter cannot read it.
   */
  layOutTemplate(templateName: string, content: string): string | undefined;
  /**
   * The text a template stores for its content. Throws for a template without
   * a formatter, and when the text would not read back as the same content.
   */
  templateText(templateName: string, content: unknown): string;
  /**
   * A template's content as fields, for a template that stores its content
   * as text and whose content is a record: its schema, the content a stored
   * text holds, and the text it stores for content. None for any other.
   */
  templateFields(templateName: string): TemplateFields | undefined;
  /**
   * Queue a job as the class queued it through `context.jobs`: the type
   * scoped to the plugin unless it names a scope, sourced to the plugin,
   * attributed to the call the request names and to nobody when it names
   * none; and read a job's status and the recent jobs of its types, as the
   * class read them.
   */
  readonly jobs: ServiceClassJobs;
  /**
   * Writes of any type, handed to the entity service as written, as the
   * class wrote them through `context.entityService`: with the attribution
   * and options the request names, and no action policy beyond the store's.
   */
  readonly entityWrites: ServiceEntityWrites;
  /** Where the brain keeps its data on disk. */
  readonly dataDir: string;
  /**
   * The brain's character and its anchor's profile, as the shell's identity
   * caches hold them now, read-only.
   */
  readonly identity: ServiceIdentity;
  /** The brain's bare domain, when it has one. */
  readonly domain: string | undefined;
  /** Whether this process serves the brain's HTTP surface, as the class read it. */
  readonly servesHttp: boolean;
  /** Whether the preview, which includes drafts, opens only after a login. */
  readonly previewRequiresLogin: boolean;
  /**
   * The public skills the brain advertises, as the class read them through
   * `context.publicSkills`: its public skill entities, or its public tools.
   */
  readonly publicSkills: Pick<IPublicSkillsNamespace, "list">;
  /**
   * The AT Protocol projections entity packages registered, as the class
   * read them through `context.atprotoProjections`: a type's newest one.
   */
  readonly atprotoProjections: ServiceAtprotoProjections;
  /**
   * The auth backend the brain bound, read when asked, as the class read
   * `context.auth.get()`: none while the brain runs without auth-service.
   */
  auth(): AuthBackend | undefined;
  /** Only Studio's authenticated browser routes can use the sharing bridge. */
  entitySharing(): ServiceEntitySharing;
  /** Studio's checked cleanup inventory. */
  readonly reviewArtifact: ServicePluginContext["reviewArtifact"];
  /** Which of these entries a scope reads now, in one read, for Studio's History. */
  readonly readableEntries: ServicePluginContext["entityService"]["readableEntries"];
  /**
   * The records kept for a signed-in person's groups, for the drive, which
   * authenticates each request itself, the Board, whose cards a group may
   * keep, and the Calendar, which shows when those are due; any other package
   * is refused. Ask for the person a request was
   * resolved to, and once per request.
   */
  groupRecords(): ServiceGroupRecords;
  /** A people group to keep records for alone: none once it is deleted. */
  peopleGroup(groupId: string): Promise<ServicePeopleGroup | undefined>;
  /**
   * A sealer for secrets the package stores, for one purpose, keyed by the
   * shell from the deployment's encryption key: none when it has no key.
   */
  sealer(purpose: string): Sealer | undefined;
  readonly ownerSetting: OpenOwnerSetting;
  /**
   * What the brain's auth authority binds, for the one service that declared
   * `withAuthAuthority`; any other is refused. Bindings are released when
   * the package shuts down.
   */
  readonly authAuthority: ServiceAuthAuthority;
  /**
   * Studio, for a workspace the package composes from declared ones, as
   * admin composes its Administration tabs. Call it once every plugin has
   * registered, where the class registered its workspaces.
   */
  readonly studio: ServiceStudio;
  /**
   * The brain's workspace registry as its host reaches it: mounted, read in
   * full and holding the host's own workspaces. Studio owns it; any other
   * package is refused and registers through `studio`.
   */
  workspaceRegistry(): StudioWorkspaceRegistry;
  /**
   * The Inbox sources other plugins registered, as the class read them
   * through `context.inbox`; a reader registers none.
   */
  readonly inbox: Pick<IInboxNamespace, "listSources" | "getSource">;
  /**
   * Offer an Inbox source under the plugin's id, as the class registered
   * one through `context.inbox.registerSource`.
   */
  inboxSource(source: InboxSource): void;
  /**
   * An editable prompt by its target, or the default when no prompt entity
   * names it, as the class resolved it through `context.prompts`.
   */
  readonly prompts: Pick<IPromptsNamespace, "resolve">;
  /** Whether this process is a job worker, as the class read `executionOnly`. */
  readonly executionOnly: boolean;
  /**
   * The people work can be assigned to, as the class read
   * `context.auth.listAssignableMembers()`: none without an auth backend.
   */
  assignableMembers(): Promise<AssignableMember[]>;
  /**
   * The brain's groupings, as Studio's class reached them through
   * `context.entities` and `context.entityService`: Studio owns them, and
   * any other package is refused.
   */
  groupings(): ServiceGroupings;
  /**
   * The brain's groupings read by any first-party service, as the action
   * board's class read them through context.entities and
   * context.entityService: the definitions brought current and read, a
   * grouping's catalog and a value's members at the scope each read names.
   * Bringing the definitions current runs the grouping source Studio
   * registered, as every entity read does: when the stored definitions
   * changed, it replaces them and may mark existing records for grouping
   * reprojection. Nothing else here writes; definitions, sources and
   * validators stay Studio's, through `groupings()`.
   */
  readonly groupingReads: ServiceGroupingReads;
  /**
   * The package's own account settings, as its class kept them through
   * context.accountSettings: registered under its plugin id and the
   * definition id the class named, and read, written and forgotten for the
   * account its own code names, such as the one an OAuth callback's session
   * proved. Only the registrations it made: another package's settings, or
   * a registration under another plugin id, are refused.
   */
  readonly accountSettings: ServiceAccountSettingsRegistry;
  /**
   * The runtime's shared upload store (`upload`), which create requests,
   * attachment restore and entity promotion read, served at `routePath`:
   * the store Studio's class saved an upload to through `context.uploads`.
   */
  sharedUploads(options?: {
    readonly routePath?: string | undefined;
  }): ScopedRuntimeUploadStore;
  /**
   * The handler a file's media type is promoted through, as the class read
   * `context.entities.getUploadSaveHandler`; none for a type nothing takes.
   */
  uploadSaveHandler(
    mediaType: string,
  ): UploadSaveHandlerRegistration | undefined;
  /**
   * The channel descriptors other packages registered, as the class read
   * `context.channels.listDescriptors()`.
   */
  channelDescriptors(): ChannelDescriptor[];
  /** A registered channel type's descriptor, as the channel registry reads it. */
  channelDescriptor(channelType: string): ChannelDescriptor | undefined;
  /** The brain's readiness, as the class read `context.readiness()`. */
  readiness(): Promise<RuntimeReadiness>;
  /** Every limit the brain runs under, with current use: for operators. */
  capacity(): Promise<CapacityReport>;
  /**
   * Offer an Inbox follow-up kind under the plugin id, as the class
   * registered one through `context.inboxFollowUps.registerKind`.
   */
  inboxFollowUpKind(
    kind: Parameters<IInboxFollowUpsNamespace["registerKind"]>[0],
  ): void;
  /**
   * Finish the package's registration where the rest of the class's
   * onRegister ran: after the job handlers, subscriptions and routes it
   * declares are registered, so work it does there can queue its own jobs.
   * Awaited as the package, in every process; a failure fails its
   * registration.
   */
  registering(handler: () => Promise<void>): void;
  /**
   * The brain's records as a mirror keeps them, across every type, as the
   * class reached them through `context.entityService` and
   * `context.bulkMutations`: read as stored, written as the file says, the
   * export ledger and the bulk coordination its sweeps run under.
   */
  readonly entityMirror: ServiceEntityMirror;
  /**
   * Where the brain's git broker listens and keeps its checkout, as the
   * class read `context.gitBrokerSocket` and `context.gitBrokerCheckout`.
   */
  readonly gitBroker: ServiceGitBroker;
  /**
   * Start importing the startup content once every plugin has registered,
   * for a package declared `withStartupImport`: the shell waits for the
   * `initialSyncCompleted` the import sends when it settles. In the main
   * process only, once per package, released when it shuts down.
   */
  initialSync(handler: () => Promise<void>): void;
  /**
   * Report a health check under the plugin id, as the class registered it
   * through `context.operationalHealth`; taken off when the package shuts
   * down.
   */
  operationalHealth(name: string, provider: OperationalHealthProvider): void;
  /**
   * Advertise a URL of the package under its plugin id, as the class
   * registered one through `context.endpoints`; a worker advertises none.
   */
  endpoint(endpoint: Parameters<IEndpointsNamespace["register"]>[0]): void;
  /**
   * Whether the brain has a plugin installed, as the class read
   * `context.plugins.has`: the same answer in a job worker, which runs no
   * interfaces.
   */
  hasPlugin(pluginId: string): boolean;
  /** The brain's theme stylesheet, for a page the package serves, as the class read `context.themeCSS`. */
  readonly themeCSS: string;
  /**
   * Register a report the system_analytics tool answers, as the class did
   * through `context.analytics.register`; a job worker registers none.
   */
  analyticsReport<TParams extends z.ZodObject>(
    report: AnalyticsReportDefinition<TParams>,
  ): void;
  /**
   * The read-only entity service a report reads with, as the class handed
   * its own reports `context.entityService` when its widget and workspace
   * ran them: reads alone, at the scope each read names.
   */
  readonly reportEntityService: ReadOnlyEntityService;
  /**
   * The follow-ups the Inbox's destinations resolve for an item, as the
   * class read them through `context.inboxFollowUps`.
   */
  readonly inboxFollowUps: Pick<IInboxFollowUpsNamespace, "resolve">;
  /**
   * Register a recurring check under the plugin's id, in every process, as
   * the class registered it through `context.recurringChecks`; taken off
   * when the package shuts down.
   */
  recurringCheck(check: RecurringCheckDefinition): void;
  /**
   * Offer a way into the brain, as the class registered one through
   * `context.interactions`; a worker offers none.
   */
  interaction(interaction: ServiceInteraction): void;
  /**
   * The URL Studio serves one of this package's workspaces at, once Studio
   * took it; none before, or without a Studio.
   */
  workspaceUrl(workspace: AnyStudioWorkspaceDefinition): string | undefined;
  /**
   * The shared conversation spaces the brain is configured with
   * (`discord:<channel id>`), as the class read `context.spaces`.
   */
  readonly spaces: readonly string[];
  /** The brain's site URL, when it has a domain. */
  readonly siteUrl: string | undefined;
  /** The preview site's URL, when the brain has a domain. */
  readonly previewUrl: string | undefined;
  /**
   * The site's local URL, and whether links prefer it over the public one,
   * as the class read them.
   */
  readonly localSiteUrl: string | undefined;
  readonly preferLocalUrls: boolean;
  /**
   * The site's entity display, as registration hands it: each type's
   * label and the page its records live on, which routes and links follow.
   */
  readonly entityDisplay:
    Readonly<Record<string, EntityDisplayEntry>> | undefined;
  /** The route another plugin mounts for a well-known role, if any. */
  routeByRole(role: WebRouteRole): RegisteredWebRoute | undefined;
  ownerSurfaces(): OwnerSurface[];
  /**
   * The console surface strip for a caller, as Dashboard's class derived it
   * from every registered web route: read when asked, so a surface whose
   * plugin registered later is offered; the routes are never handed out.
   */
  consoleSurfaces(options: ConsoleSurfaceOptions): ConsoleSurface[];
  /**
   * The tool call that is running, as the class's handler was handed it:
   * the conversation it was called in and the caller's permission level.
   * None outside a tool call.
   */
  toolCall(): ServiceToolCall | undefined;
  /**
   * The runtime state the class stored, under the namespace the class named
   * (`playbooks.runs`) rather than one qualified by the package's name, so
   * the records stored before the conversion are the ones it reads after.
   */
  readonly classRuntimeState: ClassRuntimeState;
  /**
   * Register an eval handler under the plugin's id (`playbooks:goalCheck`),
   * as the class registered it through `context.eval`; a worker registers
   * none.
   */
  evalHandler(handlerId: string, handler: EvalHandler): void;
  /**
   * One of the package's own types' projection rules, run as production
   * runs it, with no wave, memo or write: what it would write, as an eval
   * measures the rule. A rule none of the package's types declares is
   * refused.
   */
  runProjectionRule(
    ruleId: string,
    options?: { readonly inputs?: readonly ProjectionWaveInput[] },
  ): Promise<readonly ProjectionWriteIntent[]>;
  /**
   * The entity service's conditional and once-only writes, as the class
   * made them through `context.entityService`: the snapshot a guarded write
   * reads, a mutation's receipt, a mutation applied once under its receipt,
   * a fold of one record into another, a retired projection rule's
   * ownership of a record released, its content kept, and a retired type's
   * records purged, rows and files. Each request is handed on as
   * written, attributed to whoever it names and to nobody otherwise, with no
   * check beyond the store's own.
   */
  readonly entityMutations: ServiceEntityMutations;
  /**
   * The brain's conversations, as the class read them through
   * `context.conversations`: a conversation, the conversations a listing
   * names, a conversation's messages in the range a read names, and how
   * many it has. Nothing that searches or writes.
   */
  readonly conversations: ServiceConversations;
  /**
   * Read-only reads of the brain's entities, passed through to the entity
   * service at the scope each call names, as the class read them: the
   * registered types, counts by type, a page of a type and one record. It
   * writes nothing.
   */
  readonly entityReads: ServiceEntityReads;
  /**
   * The brain's entity action policy, checked for a caller as the class
   * checked it through `context.permissions.assertEntityActionAllowed`:
   * a caller below the level a type's action needs is refused.
   */
  readonly permissions: ServicePermissions;
  /**
   * The attachments other packages provide for their records, as the class
   * read them through `context.attachments`: whether a source type
   * provides one, and the attachment, resolved by its provider.
   */
  readonly attachments: ServiceAttachments;
  /**
   * Background retries the package owns, as its class's `this.retries`:
   * work a refusal must not lose, retried with backoff, every retry stopped
   * when the package shuts down.
   */
  readonly retries: RetryScope;
  /**
   * Claim a shell system type for this package: it alone keeps the type's
   * records, as the class kept them. A type that is not one of the shell's
   * own, one nobody registered, and one another package claimed are
   * refused. Released when the package shuts down.
   */
  claim(type: string): ClaimedSystemType;
  /**
   * The brain's profile-kind catalog, as the class registered kinds into
   * it and read the selected one once registration completed.
   */
  readonly profileKinds: IProfileKindsNamespace;
  /**
   * One structured answer from the brain's AI, and a bounded verdict from
   * its judge, as the class asked them.
   */
  readonly ai: ServiceAI;
  /**
   * Serve a data source under `<plugin id>:<id>`, as an entity plugin class
   * registered one: `fetch` reads the corpus at the build's scope, through
   * the entity service the build hands the data source, and the runtime
   * validates what it returns against the caller's schema. With
   * `asWritten`, under its id as written, as a service class registered one
   * it named in full (`site:navigation`). An entity data source built with
   * defineDataSource over one of the package's own types is served with
   * the runtime's own list, filter, sort, limit, lookup and navigation,
   * under the service's id as its entity plugin class served it
   * (`agent-discovery:entities`); one over any other type is refused.
   */
  dataSource(
    declaration: ServiceDataSourceDeclaration | AnyEntityDataSourceDefinition,
    options?: ServiceDataSourceOptions,
  ): void;
  /**
   * Register a template built with the internal template builder under
   * `<plugin id>:<name>`, such as a site section that names a data source
   * and keeps its own overlay formatter; with a namespace, under
   * `<namespace>:<name>`, as a class registered the section templates its
   * config defines (`landing-page:hero`).
   */
  template(
    name: string,
    template: Template,
    options?: ServiceTemplateOptions,
  ): void;
  /**
   * Ask the content service to generate, as the class asked through
   * `context.content.generate`: the targets as written, a template name
   * local to the plugin or in full, with the tool call's caller the request
   * names, or the package's own configured grant without one.
   */
  generateContent(
    request: Parameters<IServiceContentNamespace["generate"]>[0],
  ): ReturnType<IServiceContentNamespace["generate"]>;
  /**
   * A Dashboard widget as the class's built-in widget was, drawing itself
   * or its declared view: registered once every plugin has registered, never
   * in a worker, its `load` reading the corpus at the viewer's scope.
   */
  dashboardWidget<TDefinition extends AnyDashboardWidgetDefinition>(
    widget: ServiceDashboardWidget<TDefinition>,
  ): void;
}

/**
 * The members `bindServiceRuntime` writes itself rather than hands through
 * as bound: each wraps the package's hooks or the raw bus.
 */
type DerivedServiceRuntimeKeys =
  | "messaging"
  | "authAuthority"
  | "operationalHealth"
  | "spaces"
  | "ready"
  | "registered"
  | "answer"
  | "listen";

/**
 * What the runtime binds a first-party service's runtime to: every member
 * the runtime hands through as bound, and what its derived members are
 * built from.
 */
export type ServiceRuntimeBinding = Omit<
  ServiceRuntime,
  DerivedServiceRuntimeKeys
> & {
  /** Runs a handler as the package acting as itself. */
  readonly asPackage: <T>(run: () => Promise<T>) => Promise<T>;
  /** Keeps a release to run when the package shuts down. */
  readonly onRelease: (release: () => void) => void;
  /** Keeps a handler to run once the brain is ready. */
  readonly onReady: (handler: () => Promise<void>) => void;
  /** Keeps a handler to run once every plugin has registered. */
  readonly onRegistered: (handler: () => Promise<void>) => void;
  /** The plugin's own bus, which `messaging`, `answer` and `listen` narrow. */
  readonly messaging: IMessagingNamespace;
  /** None for a service that did not declare `withAuthAuthority`. */
  readonly authAuthority: ServiceAuthAuthority | undefined;
  readonly operationalHealth: Pick<IOperationalHealthNamespace, "register">;
  readonly spaces: readonly string[];
};

const serviceRuntimeKey = Symbol("rizom.first-party-service-runtime");

/** Every runtime the brain bound, so one read back is known to be one. */
const boundServiceRuntimes = new WeakSet<object>();

function bindServiceRuntime(binding: ServiceRuntimeBinding): ServiceRuntime {
  const {
    asPackage,
    onRelease,
    onReady,
    onRegistered,
    messaging,
    authAuthority,
    operationalHealth,
    spaces,
    ...passthrough
  } = binding;
  const runtime: ServiceRuntime = {
    ...passthrough,
    // Asking only: answering and hearing go through `answer` and `listen`,
    // which act as the package and are released with it.
    messaging: Object.freeze({
      request: (contract, payload) => messaging.request(contract, payload),
      command: (contract, payload) => messaging.command(contract, payload),
      gather: (contract, payload) => messaging.gather(contract, payload),
      broadcast: (channel, payload) => messaging.broadcast(channel, payload),
    } satisfies ServiceClassMessaging),
    // Read when asked, so a service that never binds auth is never refused.
    get authAuthority(): ServiceAuthAuthority {
      if (!authAuthority) {
        throw new Error(
          `Service "${passthrough.pluginId}" did not declare withAuthAuthority, so it binds no auth backend`,
        );
      }
      return authAuthority;
    },
    // Taken off when the package shuts down.
    operationalHealth: releasingOperationalHealth(operationalHealth, onRelease),
    // Frozen, so the package cannot change the spaces the brain keeps.
    spaces: Object.freeze([...spaces]),
    // The lifecycle handlers run as the package.
    ready(handler): void {
      onReady(() => asPackage(async () => handler()));
    },
    registered(handler): void {
      onRegistered(() => asPackage(async () => handler()));
    },
    // Answered as the package, released when it shuts down.
    answer(contract, handler, options = {}): void {
      onRelease(
        messaging.answer(
          eraseResponseType(contract),
          (request, { sender }) =>
            asPackage(async () => handler({ request, sender })),
          options.everyProcess === true ? { everyProcess: true } : {},
        ),
      );
    },
    // Heard as the package, stopped by it or released when it shuts down.
    listen(
      channel: Channel<unknown> | string,
      handler: ServiceListenHandler<unknown>,
      options: ServiceListenOptions = {},
    ): () => void {
      const mode = options.mode ?? "subscribe";
      const hear = async (
        payload: unknown,
        sender: string,
      ): Promise<{ success: true }> => {
        await asPackage(async () => handler({ payload, sender }));
        return { success: true };
      };
      const unsubscribe =
        typeof channel === "string"
          ? // By name, the payload is handed on as sent.
            subscribeByName(messaging, mode, channel, (message) =>
              hear(message.payload, message.source),
            )
          : subscribeTyped(messaging, mode, channel, (payload, message) =>
              hear(payload, message.source),
            );
      // Stopped by the package, as the class unsubscribed, or released
      // when it shuts down; never twice.
      let stopped = false;
      const stop = (): void => {
        if (stopped) return;
        stopped = true;
        unsubscribe();
      };
      onRelease(stop);
      return stop;
    },
  };
  return Object.freeze(runtime);
}

function subscribeTyped<TPayload>(
  messaging: IMessagingNamespace,
  mode: ServiceListenMode,
  channel: Channel<TPayload>,
  handler: (
    payload: TPayload,
    message: { readonly source: string },
  ) => Promise<{ success: true }>,
): () => void {
  switch (mode) {
    case "observe":
      return messaging.observe(channel, handler);
    case "execution":
      return messaging.subscribeExecution(channel, handler);
    case "subscribe":
      return messaging.subscribe(channel, handler);
  }
}

function subscribeByName(
  messaging: IMessagingNamespace,
  mode: ServiceListenMode,
  channel: string,
  handler: (message: {
    readonly payload: unknown;
    readonly source: string;
  }) => Promise<{
    success: true;
  }>,
): () => void {
  switch (mode) {
    case "observe":
      return messaging.observe(channel, handler);
    case "execution":
      return messaging.subscribeExecution(channel, handler);
    case "subscribe":
      return messaging.subscribe(channel, handler);
  }
}

/**
 * A slot context the runtime hands a first-party service, with its internal
 * runtime attached under a key no public type names.
 */
export function withServiceRuntime<TContext extends object>(
  context: TContext,
  binding: ServiceRuntimeBinding,
): TContext {
  const runtime = bindServiceRuntime(binding);
  boundServiceRuntimes.add(runtime);
  return attachFirstPartyRuntime(context, serviceRuntimeKey, runtime);
}

function isServiceRuntime(value: object | undefined): value is ServiceRuntime {
  return value !== undefined && boundServiceRuntimes.has(value);
}

/**
 * The internal runtime a first-party service's slot context carries.
 * First-party packages only: a context the brain's runtime did not build,
 * such as a test double, has none, and is refused.
 */
export function serviceRuntime(context: object): ServiceRuntime {
  const runtime = firstPartyRuntimeOf(context, serviceRuntimeKey);
  if (!isServiceRuntime(runtime)) {
    throw new Error(
      "This context carries no service runtime: serviceRuntime() reaches internal capabilities of a slot context the brain's runtime built, for first-party packages only",
    );
  }
  return runtime;
}

/**
 * Whether a caller's level reaches the level a surface needs, as a
 * converted service's class read PermissionService.hasPermission: the
 * shell's one rule, as a function, so no service holds the class.
 */
export function hasPermission(
  grantedLevel: UserPermissionLevel,
  requiredLevel: UserPermissionLevel,
): boolean {
  return PermissionService.hasPermission(grantedLevel, requiredLevel);
}

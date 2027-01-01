import type { z } from "@brains/utils/zod";
import type { ToolContext } from "@brains/mcp-service";
import type {
  BatchJobStatus,
  EnqueueBatchFn,
  EnqueueJobFn,
  JobInfo,
} from "@brains/job-queue";
import type {
  IRuntimeStateNamespace,
  IRuntimeStateStore,
} from "@brains/runtime-state";
import type { IShell } from "../interfaces";
import type {
  IConversationsNamespace,
  IInteractionsNamespace,
  IMessagingNamespace,
  IPermissionsNamespace,
} from "../base/context-types";
import type { IAttachmentsNamespace } from "./attachment-registry";
import type { DataSourceReadContext } from "../entity/entity-data-source-contract";
import type { IEntityAINamespace } from "../entity/ai-types";
import type { OperatorCaller } from "../operator/operator-context-contract";
import type { IViewsNamespace } from "../entity/namespaces";
import type { AnchorProfile, BrainCharacter } from "../contracts/identity";
import type { AppInfo } from "../contracts/app-info";
import type {
  AtprotoProjectedPostRecord,
  AtprotoProjection,
} from "@brains/atproto-contracts";
import type { AuthBackend } from "../contracts/auth";
import type {
  AccountSettingsBackend,
  AccountSettingsRegistry,
} from "../operator/account-settings-registry";
import type { RuntimeInterfacePrincipalState } from "@brains/contracts";
import type { ConfiguredPrincipalSeeds } from "@brains/templates";
import type { FirstPartyStudio } from "../operator/built-in-studio-workspace";
import type {
  AccountSettingsValue,
  AnyAccountSettingsDefinition,
} from "../operator/account-settings-definition-contract";
import type {
  AccountSettingsRegistration,
  RegisterAccountSettingsInput,
} from "../operator/account-settings-registry";
import type {
  BaseEntity,
  ContentVisibility,
  CountEntitiesRequest,
  EntitySchema,
  GetEntityRawRequest,
  GetEntityRequest,
  IEntityService,
  IEntitiesNamespace,
  ListEntitiesRequest,
  EntitySearchRequest,
  SearchResult,
  NearestEntity,
  NearestToEntityRequest,
  PersistValidator,
  ProjectSemanticSpaceRequest,
  SemanticSpaceProjection,
} from "@brains/entity-service";
import type { DashboardWidgetRenderer } from "../contracts/dashboard-widget-contracts";
import type { AnyDashboardWidgetDefinition } from "../operator/operator-definition-contract";

/**
 * The narrowed namespaces a first-party service's runtime hands it: each
 * the part of a shell namespace its class reached, and nothing more.
 *
 * Tracked in docs/legacy-code-inventory.json (first-party-service-runtime).
 */

/** Where a template registers: under the plugin's id unless it names a namespace. */
export interface ServiceTemplateOptions {
  readonly namespace?: string | undefined;
}

/**
 * The runtime state a first-party package's class stored, under the
 * namespace the class named, as `classRuntimeState` reaches it.
 */
export type ClassRuntimeState = Pick<IRuntimeStateNamespace, "scoped">;

/** One store of that state, as `classRuntimeState.scoped(...)` opens it. */
export type ClassRuntimeStateStore<T, TInput = T> = IRuntimeStateStore<
  T,
  TInput
>;

/** What a running tool call says about itself, as a class's handler read it. */
export type ServiceToolCall = Pick<
  ToolContext,
  "conversationId" | "userPermissionLevel"
>;

/** A way into the brain, as `context.interactions` registers one. */
export type ServiceInteraction = Parameters<
  IInteractionsNamespace["register"]
>[0];

/**
 * The Studio a first-party service composes a workspace for, as its class
 * registered one.
 */
export type ServiceStudio = FirstPartyStudio;

/**
 * The corpus reads a map draws from, passed through to an entity service;
 * a schema given parses what they return, as the entity service's do.
 */
export interface ServiceCorpusReads {
  listEntities(request: ListEntitiesRequest): Promise<BaseEntity[]>;
  listEntities<T extends BaseEntity>(
    request: ListEntitiesRequest,
    schema: EntitySchema<T>,
  ): Promise<T[]>;
  getEntity(request: GetEntityRequest): Promise<BaseEntity | null>;
  getEntity<T extends BaseEntity>(
    request: GetEntityRequest,
    schema: EntitySchema<T>,
  ): Promise<T | null>;
  countEntities(request: CountEntitiesRequest): Promise<number>;
  nearestToEntity(request: NearestToEntityRequest): Promise<NearestEntity[]>;
  projectSemanticSpace(
    request: ProjectSemanticSpaceRequest,
  ): Promise<SemanticSpaceProjection>;
  /** The content form of an ordinary read, independent of its opening text. */
  getEntityReadForm: IEntityService["getEntityReadForm"];
}

export interface ServiceDataSourceOptions {
  /** Register under the id as written rather than `<plugin id>:<id>`. */
  readonly asWritten?: boolean | undefined;
}

export interface ServiceDataSourceDeclaration {
  /** Local id; the runtime scopes it to the plugin. */
  readonly id: string;
  readonly name: string;
  readonly description: string;
  fetch(
    query: unknown,
    context: {
      readonly corpus: ServiceCorpusReads;
      /** True for a production build, which shows only published records. */
      readonly publishedOnly: boolean;
      /**
       * Reads a record another package declared shared with
       * `defineSharedState`, by that declaration, as a declared data
       * source's `context.sharedState` does.
       */
      readonly sharedState: DataSourceReadContext["sharedState"];
    },
  ): Promise<unknown>;
}

export interface ServiceDashboardWidget<
  TDefinition extends AnyDashboardWidgetDefinition,
> {
  readonly definition: TDefinition;
  /**
   * The widget's own component and styles, in place of the declarative body;
   * unset, the widget draws its declared view, as a declarative one does.
   */
  readonly render?: DashboardWidgetRenderer | undefined;
  load(provider: {
    /**
     * What the viewer may read, and all a widget reads through: a viewer
     * nobody signed in reads only what the production site publishes.
     */
    readonly corpus: ServiceCorpusReads;
    /** What the viewer may read: pass it to every read. */
    readonly visibilityScope: ContentVisibility;
    /**
     * Who is viewing, as the class's widget was handed it: what the widget
     * offers them (an admin's invite) follows; none without a caller.
     */
    readonly caller: OperatorCaller | null;
    readonly signal: AbortSignal;
  }): z.input<TDefinition["data"]> | Promise<z.input<TDefinition["data"]>>;
}

/** The entity service's reads a first-party class made, and nothing that writes. */
export interface ServiceEntityReads {
  getEntityTypes(): string[];
  /** Whether a type is registered. */
  hasEntityType(entityType: string): boolean;
  /** How many records of a type the request's scope sees. */
  countEntities(request: CountEntitiesRequest): Promise<number>;
  getEntityCounts: IEntityService["getEntityCounts"];
  listEntities(request: ListEntitiesRequest): Promise<BaseEntity[]>;
  getEntity(request: GetEntityRequest): Promise<BaseEntity | null>;
  /**
   * One record as stored, its references left unresolved, at the scope the
   * request names: what an identifier lookup reads by id.
   */
  getEntityRaw(request: GetEntityRawRequest): Promise<BaseEntity | null>;
  /** A search of the brain at the scope the request names. */
  search(request: EntitySearchRequest): Promise<SearchResult<BaseEntity>[]>;
  /**
   * A query's vector as this brain's search embeds it, with the model that
   * made it, to send beside the query to another brain; none when the brain
   * indexes no meaning.
   */
  embedSearchQuery: IEntityService["embedSearchQuery"];
  /**
   * The records nearest a query by embedding distance, at the scope the
   * request names: ids and raw cosine distances, closest first.
   */
  searchWithDistances: IEntityService["searchWithDistances"];
  /**
   * The records nearest one record by their stored embeddings, at the scope
   * the request names: no query is embedded.
   */
  nearestToEntity: IEntityService["nearestToEntity"];
  /**
   * The brain's semantic space, projected around an origin, at the scope
   * the request names, as the class read it through context.semantic.
   */
  projectSemanticSpace: IEntityService["projectSemanticSpace"];
  /** A type's records as their containment hierarchy, at the request's scope. */
  queryEntityHierarchy: IEntityService["queryEntityHierarchy"];
  /** A registered type's config. */
  getEntityTypeConfig: IEntityService["getEntityTypeConfig"];
  /** The content form of an ordinary read, independent of its opening text. */
  getEntityReadForm: IEntityService["getEntityReadForm"];
  /** The extension a text type's files take in the form the store writes. */
  fileExtension: IEntityService["fileExtension"];
  /** A document parsed as its type's adapter reads it, written nowhere. */
  deserializeEntity: IEntityService["deserializeEntity"];
  /** Why text a document holds would not be in its stored form. */
  unkeptText: IEntityService["unkeptText"];
  /**
   * A published asset's bytes. A reference is not access: serve them only
   * for a record read at the caller's scope, never for a bare reference.
   */
  openAsset: IEntityService["openAsset"];
  readAsset: IEntityService["readAsset"];
  statAsset: IEntityService["statAsset"];
  /** The text read from a record's file, under the same rule: read the record first. */
  fileTextOf: IEntityService["fileTextOf"];
}

/** The AT Protocol projections a class read, and nothing that registers one. */
export interface ServiceAtprotoProjections {
  get(
    entityType: "post",
  ): AtprotoProjection<AtprotoProjectedPostRecord> | undefined;
  get(entityType: string): AtprotoProjection | undefined;
  /** Every type's newest projection. */
  list(): AtprotoProjection[];
}

/** The entity action policy check a class made, and nothing that sets one. */
export type ServicePermissions = Pick<
  IPermissionsNamespace,
  "assertEntityActionAllowed"
>;

/** The attachment reads a class made, and nothing that registers one. */
export type ServiceAttachments = Pick<
  IAttachmentsNamespace,
  "resolve" | "hasProvider"
>;

/** The conditional and once-only writes a class made through its entity service. */
export type ServiceEntityMutations = Pick<
  IEntityService,
  | "getEntityWriteSnapshot"
  | "getEntityMutationReceipt"
  | "applyEntityMutationOnce"
  | "foldEntity"
  | "releaseProjectionOwnership"
  | "purgeEntityType"
  | "restateEntity"
>;

/** The conversation reads a class made, and nothing that searches or writes. */
export type ServiceConversations = Pick<
  IConversationsNamespace,
  "get" | "list" | "getMessages" | "countMessages"
>;

/** The view templates a class read, and nothing that registers one. */
export type ServiceViews = Pick<IViewsNamespace, "get" | "list">;

/** The bus as a class asked it, and nothing that answers or hears. */
export type ServiceClassMessaging = Pick<
  IMessagingNamespace,
  "request" | "command" | "gather" | "broadcast"
>;

/** The job queue as a class queued through it. */
export interface ServiceClassJobs {
  /**
   * A job by its type, or another package's job through its contract, its
   * data parsed by the contract's input before anything is queued.
   */
  readonly enqueue: EnqueueJobFn;
  /** A job's status, by its id; none for a job the queue does not hold. */
  getStatus(jobId: string): Promise<JobInfo | null>;
  /** The latest jobs of the types named, newest first, at most `limit`. */
  getRecentJobs(types?: string[], limit?: number): Promise<JobInfo[]>;
  /** The jobs pending or running, of the types named or of every type. */
  getActiveJobs(types?: string[]): Promise<JobInfo[]>;
  /**
   * A batch of jobs, each type scoped to the plugin, as the class queued
   * one through `context.jobs.enqueueBatch`; its batch id.
   */
  readonly enqueueBatch: EnqueueBatchFn;
  /** A batch's status, by its id; none for a batch the queue does not hold. */
  getBatchStatus(batchId: string): Promise<BatchJobStatus | null>;
}

/** The entity service's writes a first-party class made. */
export type ServiceEntityWrites = Pick<
  IEntityService,
  | "createEntity"
  | "updateEntity"
  | "upsertEntity"
  | "deleteEntity"
  | "renameEntity"
  | "addFileOrigin"
  | "stageAsset"
  | "discardStagedAsset"
>;

/**
 * The brain's groupings, which Studio owns: their definitions validated
 * and replaced, the source that keeps them current, and reads of their
 * usage, members and catalog.
 */
export interface ServiceGroupings
  extends
    Pick<
      IEntitiesNamespace,
      | "validateGroupings"
      | "replaceGroupings"
      | "registerGroupingSource"
      | "getGroupings"
      | "ensureGroupingsCurrent"
    >,
    Pick<
      IEntityService,
      | "ensureGroupingsReady"
      | "queryGroupingUsage"
      | "queryGroupingMembers"
      | "queryGroupingCatalog"
    > {
  /**
   * Keep grouping fields valid when a record is written, as Studio's class
   * registered its validators through context.entities: only on a type that
   * contributes groupings, or on the type a grouping source reads them from.
   */
  registerPersistValidator(type: string, validator: PersistValidator): void;
}

/** What the brain's auth authority binds, as its class bound it through the plugin context. */
export interface ServiceAuthAuthority {
  /** Binds the brain's auth backend; released when the package shuts down. */
  bind(backend: AuthBackend): void;
  readonly accountSettings: {
    /** The registry of every package's account settings. */
    readonly registry: AccountSettingsRegistry;
    /** Binds where account settings are kept; released when the package shuts down. */
    bindBackend(backend: AccountSettingsBackend): void;
    /** Forgets what an account kept, once the account is deleted. */
    accountDeleted(actorId: string): void;
  };
  readonly principals: {
    /** The exact principals the brain's configuration seeds. */
    configuredSeeds(): ConfiguredPrincipalSeeds;
    /** Replaces the runtime principal projection, once auth storage is loaded. */
    replaceRuntimeState(state: RuntimeInterfacePrincipalState): void;
  };
}

/** A first-party service's own account settings, as its class kept them. */
export interface ServiceAccountSettingsRegistry {
  register<TDefinition extends AnyAccountSettingsDefinition>(
    input: RegisterAccountSettingsInput<TDefinition>,
  ): AccountSettingsRegistration<TDefinition>;
  getForActor<TDefinition extends AnyAccountSettingsDefinition>(
    registration: AccountSettingsRegistration<TDefinition>,
    actorId: string,
  ): Promise<AccountSettingsValue<TDefinition> | null>;
  save(
    registrationId: string,
    actorId: string,
    values: Readonly<Record<string, unknown>>,
  ): Promise<void>;
  delete(registrationId: string, actorId: string): Promise<boolean>;
}

/** What any first-party service reads of the brain's groupings. */
export type ServiceGroupingReads = Pick<
  ServiceGroupings,
  | "ensureGroupingsCurrent"
  | "getGroupings"
  | "queryGroupingCatalog"
  | "queryGroupingMembers"
>;

/** Where the brain's git broker listens and keeps its checkout; none without Git. */
export interface ServiceGitBroker {
  readonly socket: string | undefined;
  readonly checkout: string | undefined;
}

/** What a first-party service asks the brain's AI. */
export interface ServiceAI extends Pick<
  IEntityAINamespace,
  "generateObject" | "generate" | "canDescribeImages"
> {
  readonly judge: IShell["judge"];
}

/** Who the brain is and whom it represents, as the shell keeps them. */
export interface ServiceIdentity {
  get(): BrainCharacter;
  getProfile(): AnchorProfile;
  /** The app's metadata (version, model, plugins), as the class read it. */
  getAppInfo(): Promise<AppInfo>;
}

import type { AtprotoBlobRef, AtprotoLexicon } from "@brains/atproto-contracts";
import type { Channel } from "@brains/contracts";
import type {
  RecurringAlert,
  RecurringCheckCadence,
  RecurringCheckResult,
} from "@brains/recurring-checks";
import type {
  EntityActionPolicyRuleInput,
  Template,
  UserPermissionLevel,
} from "@brains/templates";
import type { z } from "@brains/utils/zod";
import type {
  CreateCheckResult,
  CreateInput,
  CreateResultAttachment,
  EntityContentForm,
  EntityReaderDeclaration,
  EntityTypeClassification,
} from "@brains/entity-service";
import type { ProjectionRule } from "./projection-rule";
import type {
  InboxActor,
  InboxFacetDefinition,
  InboxItem,
  InboxItemDetail,
} from "../inbox-registry";
import type {
  ResolvedRuntimeUpload,
  RuntimeUploadRecord,
} from "../service/upload-registry";
import type { AgentContextItem, AgentContextRequest } from "@brains/contracts";
import type {
  EntityDefinitionConfig,
  EntityScheduledGenerationDeclaration,
} from "./entity-definition-config";
import type {
  EntityMarkdownCodec,
  EntityMetadataInput,
  EntityMetadataSchema,
  EntityReadTextDeclaration,
  EntitySeedDefinition,
  EntityVisibility,
} from "./entity-storage-contract";
import type {
  EntityFeedDeclaration,
  EntityPublishAssetDeclaration,
  EntityPublishDeclaration,
} from "./entity-publishing-contract";
import type { EntityAttachmentDeclaration } from "./media-attachment-contract";

export type {
  EntityDefinitionConfig,
  EntityScheduledGenerationDeclaration,
} from "./entity-definition-config";

/**
 * What an entity type binds its dashboard widgets to: it has no config,
 * state or account settings. A widget definition's `bind` takes it.
 */
export interface EntityDashboardBindingContext {
  readonly config: Readonly<Record<string, never>>;
  readonly state: Readonly<Record<string, never>>;
  readonly accountSettings: undefined;
}

/**
 * A dashboard widget an entity type has bound to its loader: what
 * `defineDashboardWidget(...).bind(context, load)` returns. Stated by its
 * shape so the entity contract does not depend on the operator one, whose
 * loaders read entity definitions; the runtime checks it is a binding.
 */
export interface EntityDashboardWidget {
  readonly kind: "rizom-dashboard-widget-binding";
  readonly definition: { readonly id: string };
}

/** Definition-typed reads of the declaring type alone. */
export interface EntityRecordReader<TEntity> {
  get(id: string): Promise<TEntity | null>;
  list(options?: DataSourceListOptions): Promise<readonly TEntity[]>;
}

/** What an Inbox action may change on the record it acts on. */
export interface EntityInboxChange<TDefinition extends AnyEntityDefinition> {
  readonly content?: string | undefined;
  readonly metadata?: EntityMetadataInput<TDefinition["metadata"]> | undefined;
}

/**
 * The writes an Inbox action makes, as the actor and to the record it read.
 * Each is refused when the actor may not take that action on the type, and
 * when the record changed after it was read, so an operator never acts on
 * something other than what they saw.
 */
export interface EntityInboxEdits<TDefinition extends AnyEntityDefinition> {
  update(
    record: EntityOf<TDefinition>,
    change: EntityInboxChange<TDefinition>,
  ): Promise<void>;
  /** An update that publishes, which the action policy may hold to more. */
  publish(
    record: EntityOf<TDefinition>,
    change: EntityInboxChange<TDefinition>,
  ): Promise<void>;
  delete(record: EntityOf<TDefinition>): Promise<void>;
}

/**
 * What listing the Inbox reads with. The listing is gathered with no viewer
 * behind it, so it reads as the package.
 */
export interface EntityInboxListContext<
  TDefinition extends AnyEntityDefinition,
> {
  /** The declaring type's records, at every visibility. */
  readonly records: EntityRecordReader<EntityOf<TDefinition>>;
  /**
   * Reads as the package: its own package's types at every visibility, other
   * types at the package's grant, which is public unless the brain grants
   * `service:<plugin id>` more.
   */
  readonly entities: EntityReader;
}

/** What an operator opening or acting on an item reads with: their own view. */
export interface EntityInboxDetailContext<
  TDefinition extends AnyEntityDefinition,
> {
  readonly actor: InboxActor;
  /** The declaring type's records, at the actor's visibility. */
  readonly records: EntityRecordReader<EntityOf<TDefinition>>;
  /** Reads of any type, at the actor's visibility. */
  readonly entities: EntityReader;
  readonly signal: AbortSignal;
}

export interface EntityInboxActionContext<
  TDefinition extends AnyEntityDefinition,
> extends Omit<EntityInboxDetailContext<TDefinition>, "signal"> {
  readonly edits: EntityInboxEdits<TDefinition>;
}

/**
 * What this type puts in front of the operator to act on. Items are listed
 * for the Inbox, opened for detail and acted on by action id; the brain
 * validates every item and shows only actions the item declares.
 */
export interface EntityInboxDeclaration<
  TDefinition extends AnyEntityDefinition = AnyEntityDefinition,
> {
  /** Brain-wide, kebab-case: one source per id. */
  readonly sourceId: string;
  readonly displayName: string;
  readonly facets?: readonly InboxFacetDefinition[] | undefined;
  list(
    context: EntityInboxListContext<TDefinition>,
  ): Promise<readonly InboxItem[]>;
  resolveDetail?(
    itemId: string,
    context: EntityInboxDetailContext<TDefinition>,
  ): Promise<InboxItemDetail>;
  act(
    itemId: string,
    actionId: string,
    context: EntityInboxActionContext<TDefinition>,
  ): Promise<void>;
}

/** How often a check runs. */
export type EntityCheckCadence = RecurringCheckCadence;

/**
 * One condition a check raises. Keep `dedupeKey` stable while the
 * condition lasts and change it when the condition changes; alerts are
 * operational state and must not carry secrets.
 */
export type EntityCheckAlert = RecurringAlert;

export type EntityCheckResult = RecurringCheckResult;

/** What a check runs with. */
export interface EntityCheckContext {
  /**
   * Definition-typed reads as the package, since a scheduled run has no
   * caller: its own package's types at every visibility, other types at the
   * package's grant, which is public unless the brain grants
   * `service:<plugin id>` more.
   */
  readonly entities: EntityReader;
  /**
   * The brain's own address, for a link an alert sends. Undefined on a
   * brain nobody outside can reach.
   */
  readonly siteUrl: string | undefined;
  /** Aborted when the run is cancelled or the brain stops. */
  readonly signal: AbortSignal;
}

/**
 * A check the brain runs on a schedule. The alerts it returns are delivered
 * to the operator and shown in the Inbox, each once per condition.
 */
export interface EntityCheckDeclaration {
  /** Local to the type; the runtime scopes it to the declaring plugin. */
  readonly id: string;
  readonly cadence: EntityCheckCadence;
  /** Deliver the alerts it returns. Defaults to true. */
  readonly deliverAlerts?: boolean | undefined;
  /** Show the alerts it returns in the Inbox. Defaults to true. */
  readonly includeInInbox?: boolean | undefined;
  run(context: EntityCheckContext): Promise<EntityCheckResult>;
}

/** What a report reads with: the caller's view of the brain. */
export interface EntityAnalyticsReportContext {
  /**
   * Definition-typed reads at the caller's visibility. A public caller is a
   * site's visitor and sees only what is published.
   */
  readonly entities: EntityReader;
  readonly visibility: EntityVisibility;
}

/**
 * One `system_analytics` report: an aggregate the agent can ask for, with
 * the params it may pass. The tool shows the report and its params to the
 * model and validates params before `report` runs.
 */
export interface EntityAnalyticsReportDeclaration<
  TParams extends z.ZodObject = z.ZodObject,
> {
  readonly kind: "rizom-analytics-report";
  /** The id the caller names: kebab-case, durable and brain-wide. */
  readonly type: string;
  /** What the report answers, for the model choosing one. */
  readonly description: string;
  /** The report's params; `z.object({})` when it takes none. */
  readonly params: TParams;
  /** The lowest caller level it answers; omitted, every caller may ask. */
  readonly minVisibility?: UserPermissionLevel | undefined;
  report(
    params: z.output<TParams>,
    context: EntityAnalyticsReportContext,
  ): Promise<Record<string, unknown>>;
}

/** The identities a record may name: this brain's DID and its anchor's. */
export interface EntityAtprotoPublishConfig {
  readonly brainDid?: string | undefined;
  readonly anchorDid?: string | undefined;
}

/** What a projection builds one record from. */
export interface EntityAtprotoRecordInput<TEntity> {
  readonly entity: TEntity;
  readonly config: EntityAtprotoPublishConfig;
  /** The record's page on this brain's site, when the site gives it one. */
  readonly pageUrl?: string | undefined;
  readonly topics?: readonly string[] | undefined;
  /** True when the record is previewed rather than published. */
  readonly dryRun: boolean;
  /**
   * The entity's stored document, header and all, for a type whose file
   * states more than its metadata indexes. Read when asked for.
   */
  storedDocument(): Promise<string>;
  /**
   * Definition-typed reads of public entries only: the record is published
   * to a public PDS, so an entry that is not public reads as absent.
   */
  readonly entities: EntityReader;
  /**
   * Store bytes on the PDS and return the blob naming them. A preview stores
   * nothing and returns a placeholder of the same type and size.
   */
  uploadBlob(input: {
    readonly data: Uint8Array;
    readonly mimeType: string;
  }): Promise<AtprotoBlobRef>;
}

/**
 * How a type's public records become AT Protocol records. The lexicon names
 * the collection; the runtime registers the projection for the type and
 * validates each record against the lexicon before it is written.
 */
export interface EntityAtprotoProjection<TEntity> {
  readonly lexicon: AtprotoLexicon;
  /** Whether the PDS also validates records against the lexicon. */
  readonly validate?: boolean | undefined;
  /**
   * Whether a public record is ready to publish, such as a post that is no
   * longer a draft. Without it, every public record is. It sees validated
   * records only: one that does not validate fails to build and is reported,
   * rather than withdrawn from the PDS as unpublishable.
   */
  isPublishable?(entity: TEntity): boolean;
  buildRecord(
    input: EntityAtprotoRecordInput<TEntity>,
  ): Promise<Record<string, unknown>>;
}

export interface EntityDefinition<
  TType extends string = string,
  TMetadataSchema extends EntityMetadataSchema = EntityMetadataSchema,
> {
  readonly kind: "rizom-entity";
  readonly type: TType;
  readonly purpose: string;
  readonly classification: EntityTypeClassification;
  readonly metadata: TMetadataSchema;
  /**
   * Normalize stored metadata before the schema sees it, so records written
   * before a shape changed still parse. Declared beside `metadata` rather
   * than folded into it, so the schema stays an object shape. It must return
   * current metadata unchanged.
   */
  readonly metadataFrom?: ((stored: unknown) => unknown) | undefined;
  /**
   * The type is found by the text read from its stored file, not by its
   * content, which is the file's reference: search, Chat and embeddings use
   * the text. Only an asset-backed type declares it.
   */
  readonly readText?: EntityReadTextDeclaration<TMetadataSchema> | undefined;
  /** One authored record, whose id is the entity type. */
  readonly singleton?: boolean | undefined;
  /** False when the type has no free-form body below its frontmatter. */
  readonly hasBody?: boolean | undefined;
  /**
   * How a record reads to a person it is shared with. Ordinary content needs
   * nothing; a type whose records must never be shared gives the reason in
   * `exclude`.
   */
  readonly reader?: EntityReaderDeclaration | undefined;
  readonly markdown?: EntityMarkdownCodec<TMetadataSchema> | undefined;
  /**
   * A label derived from the record, for where it is shown. Reading it never
   * writes the stored record; no label falls back to the record's own title.
   */
  displayTitle?(entity: {
    readonly content: string;
    readonly metadata: z.output<TMetadataSchema>;
  }): string | undefined;
  /** Entity-type settings; omitted keys keep the runtime defaults. */
  readonly config?: EntityDefinitionConfig | undefined;
  /**
   * A persistence invariant, checked before every create and update of this
   * type, including installs without a service. Throwing rejects the write.
   */
  readonly validatePersist?:
    | ((entity: {
        readonly content: string;
        readonly visibility: EntityVisibility;
      }) => void | Promise<void>)
    | undefined;
  /**
   * Who may do what to this type, when the platform baseline is not right:
   * this type's own rule in the brain's action policy. It overrides the
   * brain's wildcard defaults action by action, and the brain's own rules
   * for this type override it in turn. `config.actionPolicy` is the other
   * form, a minimum that only tightens the wildcard defaults.
   */
  readonly actions?: EntityActionPolicyRuleInput | undefined;
  /** Whether this type carries a cover image in `coverImageId`. */
  readonly coverImage?: boolean | undefined;
  readonly seed?: EntitySeedDefinition<TMetadataSchema> | undefined;
  /**
   * Templates keyed by local name. The runtime registers each under this
   * type's scope, and a template whose `dataSourceId` names one of its
   * package's data sources follows it to the scoped id.
   */
  readonly templates?: Readonly<Record<string, Template>> | undefined;
  /**
   * How `system_create` treats this type, routed by the shape of the
   * request. Unrouted shapes go on to ordinary creation.
   */
  readonly create?: EntityCreateRouting<TMetadataSchema> | undefined;
  /** Source-derived artifacts of this type, such as a printable PDF. */
  readonly attachments?: readonly EntityAttachmentDeclaration[] | undefined;
  /**
   * Durable jobs this type declares, keyed by local name. The runtime
   * registers each under the type's scope; a create route delegates to one
   * by that name.
   */
  readonly jobs?: Readonly<Record<string, AnyEntityJobDeclaration>> | undefined;
  /**
   * Prompt generation for this type, registered as its `{type}:generation`
   * job — the job `system_generate` queues after writing the `stub`.
   */
  readonly generation?:
    EntityGenerationDeclaration<z.ZodType, TMetadataSchema> | undefined;
  /**
   * The placeholder a queued generation starts from. Without one,
   * `system_generate` refuses the type.
   */
  readonly stub?:
    | ((input: { readonly id: string; readonly title: string }) => {
        readonly content: string;
        readonly metadata: EntityMetadataInput<TMetadataSchema>;
      })
    | undefined;
  /**
   * What this type writes from when the content pipeline schedules one and
   * nothing says what about. Requires `generation`.
   */
  readonly scheduledGeneration?:
    EntityScheduledGenerationDeclaration | undefined;
  /** How and when an agent should reach for this type, in plain text. */
  readonly instructions?: string | undefined;
  /** Grounding this type offers the agent before it answers. */
  readonly agentContext?: EntityAgentContextProvider | undefined;
  /** Eval handlers, keyed by handler id. */
  readonly evals?: EntityEvalDeclaration | undefined;
  /** This type's syndication feed, written into every site build. */
  readonly feed?:
    | EntityFeedDeclaration<EntityOf<EntityDefinition<TType, TMetadataSchema>>>
    | undefined;
  /**
   * Rules that derive entities of this type from many sources, or from
   * sources no single `defineProjection` names. Each rule writes this type
   * only. Rule ids are durable and brain-wide. The function form receives
   * the registered name of each template this type declares, for a rule
   * that generates through one.
   */
  readonly projectionRules?:
    | readonly ProjectionRule[]
    | ((context: {
        readonly template: (localName: string) => string;
      }) => readonly ProjectionRule[])
    | undefined;
  /**
   * Widgets this type shows on the Dashboard, each a `defineDashboardWidget`
   * bound to the loader that fills it, which reads at the caller's
   * visibility.
   */
  readonly dashboardWidgets?:
    | ((
        context: EntityDashboardBindingContext,
      ) => readonly EntityDashboardWidget[])
    | undefined;
  /** What this type puts in front of the operator in the Inbox. */
  readonly inbox?:
    | EntityInboxDeclaration<EntityDefinition<TType, TMetadataSchema>>
    | undefined;
  /** Checks the brain runs for this type on a schedule. */
  readonly checks?: readonly EntityCheckDeclaration[] | undefined;
  /** Reports this type adds to `system_analytics`. */
  readonly analyticsReports?:
    readonly EntityAnalyticsReportDeclaration[] | undefined;
  /** How this type is published through the brain's publish pipeline. */
  readonly publish?: EntityPublishDeclaration<TMetadataSchema> | undefined;
  /** Images the publish pipeline renders before a record goes out. */
  readonly publishAssets?: readonly EntityPublishAssetDeclaration[] | undefined;
  /** How this type's public records are published as AT Protocol records. */
  readonly atproto?:
    | EntityAtprotoProjection<
        EntityOf<EntityDefinition<TType, TMetadataSchema>>
      >
    | undefined;
}

export type AnyEntityDefinition = EntityDefinition<
  string,
  EntityMetadataSchema
>;

/**
 * Writes to the entity types a service's header `entities` declares, or to
 * the type an entity job is declared on, as the current caller: the tool
 * caller inside a tool, the requester inside a running job, the operator
 * inside a workspace action, and the package's own grant anywhere else. A
 * write is held to the type's action policy at that permission level;
 * `update` and `delete` refuse a record that changed after it was read, or
 * that the caller cannot see.
 */
export interface OwnedEntityWriter<TOwned extends AnyEntityDefinition> {
  /** Creates a record; one with that id at any visibility is refused. */
  create<TDefinition extends TOwned>(
    definition: TDefinition,
    input: NoInfer<{
      /** Omitted, the runtime picks one. */
      readonly id?: string | undefined;
      readonly content: string;
      /**
       * What `content` is: the record's body, which is never read for
       * frontmatter, unless this says it is the whole `document`, whose
       * frontmatter is stored as written.
       */
      readonly contentForm?: EntityContentForm | undefined;
      /**
       * `brain` for content no person wrote, such as a model's answer: text
       * the type has no place for is left out and logged. Unset, such text
       * is a person's and refuses the write.
       */
      readonly bodyWrittenBy?: "brain" | undefined;
      readonly metadata: EntityMetadataInput<TDefinition["metadata"]>;
      readonly visibility?: EntityVisibility | undefined;
    }>,
  ): Promise<{ readonly id: string }>;
  /** Changes the content, the metadata or both of a record as it was read. */
  update<TDefinition extends TOwned>(
    definition: TDefinition,
    record: NoInfer<EntityOf<TDefinition>>,
    change: NoInfer<{
      readonly content?: string | undefined;
      /** The body unless this says `content` is the whole `document`. */
      readonly contentForm?: EntityContentForm | undefined;
      /** `brain` for content no person wrote, as for `create`. */
      readonly bodyWrittenBy?: "brain" | undefined;
      readonly metadata?:
        EntityMetadataInput<TDefinition["metadata"]> | undefined;
    }>,
  ): Promise<void>;
  /** Deletes a record as it was read. */
  delete<TDefinition extends TOwned>(
    definition: TDefinition,
    record: NoInfer<EntityOf<TDefinition>>,
  ): Promise<void>;
}

export interface EntityOf<TDefinition extends AnyEntityDefinition> {
  readonly id: string;
  readonly entityType: TDefinition["type"];
  readonly content: string;
  readonly visibility: EntityVisibility;
  readonly metadata: z.output<TDefinition["metadata"]>;
  readonly contentHash: string;
  readonly created: string;
  readonly updated: string;
}

/** One field a declared list is ordered by. */
export interface DataSourceSortField {
  readonly field: string;
  readonly direction: "asc" | "desc";
  readonly nullsFirst?: boolean | undefined;
  readonly nullsLast?: boolean | undefined;
}

/** How a declared data source asks for a list in order. */
export interface DataSourceListOptions {
  readonly limit?: number | undefined;
  readonly offset?: number | undefined;
  readonly sort?: readonly DataSourceSortField[] | undefined;
}

/**
 * Definition-typed reads, each typed by the definition it names. Every
 * context that reads entities is given one, at that context's authority: a
 * data source sees what the build may show, a check reads as the package, an
 * Inbox detail reads as its actor.
 */
export interface EntityReader {
  get<TDefinition extends AnyEntityDefinition>(
    definition: TDefinition,
    id: string,
  ): Promise<EntityOf<TDefinition> | null>;
  list<TDefinition extends AnyEntityDefinition>(
    definition: TDefinition,
    options?: DataSourceListOptions,
  ): Promise<readonly EntityOf<TDefinition>[]>;
  count<TDefinition extends AnyEntityDefinition>(
    definition: TDefinition,
  ): Promise<number>;
  /**
   * The bytes of a record of a type that declares `binaryStorage`, read
   * through the record this reader can see. Null when the record is not
   * visible or holds no bytes yet; a type without `binaryStorage` is refused
   * with `invalid_input`.
   */
  readBytes(
    definition: AnyEntityDefinition,
    id: string,
  ): Promise<EntityBytes | null>;
}

/** A binary record's bytes, with the media type they are served as. */
export interface EntityBytes {
  readonly bytes: Uint8Array;
  readonly mediaType: string;
  readonly sizeBytes: number;
}

/**
 * A link a create hands back, built from the id the runtime actually wrote.
 */
export type EntityCreateAttachment = (written: {
  readonly entityId: string;
}) => CreateResultAttachment;

/** The uploads a create request may refer to, read-only. */
export interface EntityCreateUploadReader {
  read(uploadId: string): Promise<ResolvedRuntimeUpload>;
  readRecord(uploadId: string): Promise<RuntimeUploadRecord>;
}

/**
 * What a create route decides with: the request, reads at the caller's
 * visibility, and the uploads the request may refer to. All of it is
 * frozen; a route returns what should happen and the runtime does it.
 */
export interface EntityCreateContext {
  readonly input: Readonly<CreateInput>;
  readonly entities: EntityReader;
  readonly uploads: EntityCreateUploadReader;
}

/**
 * A route's answer before the user confirms a create: ready (with the title
 * and fields it derived), a question to ask first, or an error.
 */
export type EntityCreateCheck = CreateCheckResult;

/**
 * What a create route decided. Content rather than a completed write: the
 * runtime performs it and reports what happened, so a route cannot claim a
 * create it did not make.
 */
export type EntityCreateResolution<
  TMetadataSchema extends EntityMetadataSchema = EntityMetadataSchema,
> =
  | {
      readonly create: {
        readonly id: string;
        readonly content: string;
        /** The body unless this says `content` is the whole `document`. */
        readonly contentForm?: EntityContentForm | undefined;
        readonly metadata: EntityMetadataInput<TMetadataSchema>;
      };
      readonly attachment?: EntityCreateAttachment | undefined;
    }
  /** The thing asked for already exists; nothing is written. */
  | {
      readonly existing: { readonly id: string };
      readonly attachment?: EntityCreateAttachment | undefined;
    }
  | {
      readonly update: {
        readonly id: string;
        readonly content: string;
        readonly metadata: EntityMetadataInput<TMetadataSchema>;
        /**
         * The `contentHash` of the record as it was read. When the record has
         * changed since, nothing is written and the route is asked again.
         */
        readonly expectedContentHash?: string | undefined;
      };
    }
  | { readonly refuse: string };

/**
 * What to do with a create request of one shape: refuse it outright, or
 * resolve it — optionally checking it first, before the user is asked to
 * confirm.
 */
export type EntityCreateRoute<
  TMetadataSchema extends EntityMetadataSchema = EntityMetadataSchema,
> =
  | { readonly reject: string }
  | {
      check?(context: EntityCreateContext): Promise<EntityCreateCheck>;
      resolve(
        context: EntityCreateContext,
      ): Promise<
        | EntityCreateResolution<TMetadataSchema>
        | EntityCreateAllocation<TMetadataSchema>
      >;
    };

/** A job this type declares, named locally, and the input it is given. */
export interface EntityCreateDelegation {
  readonly job: string;
  readonly input?: Readonly<Record<string, unknown>> | undefined;
}

/**
 * A create that finishes later: the runtime writes the placeholder (or finds
 * the existing entity), queues the declared job with that entity's id, and
 * reports `generating`. An allocation delegates to a job that generates, so
 * the runtime owns the entity's lifecycle — the write on success and the
 * failure marking on error. A bare `delegate` queues any declared job.
 */
export type EntityCreateAllocation<
  TMetadataSchema extends EntityMetadataSchema = EntityMetadataSchema,
> =
  | {
      readonly create: {
        readonly id: string;
        readonly content: string;
        readonly metadata: EntityMetadataInput<TMetadataSchema>;
      };
      readonly delegate: EntityCreateDelegation;
      readonly attachment?: EntityCreateAttachment | undefined;
    }
  | {
      readonly existing: { readonly id: string };
      readonly delegate: EntityCreateDelegation;
      readonly attachment?: EntityCreateAttachment | undefined;
    }
  | { readonly delegate: EntityCreateDelegation };

/** How a job reports progress. */
export interface EntityJobProgress {
  report(update: {
    readonly progress: number;
    readonly total?: number | undefined;
    readonly message?: string | undefined;
  }): Promise<void>;
}

/**
 * How a job announces what happened, to every subscriber: an event on a
 * channel declared with `defineChannel`, its payload typed by the channel and
 * parsed by its schema before it is sent. A payload the channel refuses
 * throws, and nothing is sent.
 */
export interface EntityJobMessaging {
  publish<TPayload>(
    channel: Channel<TPayload>,
    payload: NoInfer<TPayload>,
  ): Promise<void>;
}

/**
 * What a declared job is given: its parsed input, definition-typed reads,
 * messaging, progress and cancellation. Frozen.
 *
 * The job reads with the authority of whoever started it, recorded when it
 * is queued and resolved again when it runs: the caller of the create that
 * delegated to it, or of the `system_generate` that queued a generation. A
 * requester who is revoked or rebound before it runs is refused. A job the
 * package starts on its own, such as a scheduled generation, reads as the
 * package: its own types at every visibility, and other types at the
 * package's grant, which is public unless the brain grants
 * `service:<plugin id>` more.
 */
export interface EntityJobContext<TInput> {
  readonly input: TInput;
  readonly entities: EntityReader;
  readonly messaging: EntityJobMessaging;
  readonly progress: EntityJobProgress;
  readonly signal: AbortSignal;
}

/**
 * What a job that does its own work is given: a job's context, with writes
 * to the records of the type whose `jobs` slot declares it. A job is
 * declared on its own, before it knows that type, so the writer is typed
 * for any definition and the runtime refuses any other type. It writes as
 * the job reads: as its requester, held to the type's action policy and the
 * visibility they may write, or as the package when the package queued it.
 */
export interface EntityJobHandleContext<TInput> extends Omit<
  EntityJobContext<TInput>,
  "entities"
> {
  readonly entities: EntityReader & OwnedEntityWriter<AnyEntityDefinition>;
}

/** One generation through a template this type declares. */
export interface EntityGenerationRequest {
  /** Local template name; the runtime resolves its scope. */
  readonly template: string;
  readonly prompt: string;
  readonly data?: Readonly<Record<string, unknown>> | undefined;
  readonly representedIdentity?: "brain" | "anchor" | "none" | undefined;
  /** Write in the brain's voice: the style guide governs voice and form. */
  readonly voice?: boolean | undefined;
}

export interface EntityGenerationAI {
  generate<TSchema extends z.ZodType>(
    request: EntityGenerationRequest,
    schema: TSchema,
  ): Promise<z.output<TSchema>>;
}

/**
 * What a generation is given: a job's context, the allocated entity it
 * fills (when there is one), and template-based generation.
 */
export interface EntityGenerationContext<
  TInput,
> extends EntityJobContext<TInput> {
  readonly entityId: string | undefined;
  readonly ai: EntityGenerationAI;
}

/**
 * Point the entity a generation came from at what it produced. The runtime
 * makes the write as the generation reads, after checking the target before
 * anything is saved: a target the generation cannot see, or one its
 * requester may not update, is refused.
 */
export type EntityGenerationLink = {
  readonly entityType: string;
  readonly entityId: string;
} & (
  | {
      /** A frontmatter field holding one id, such as a cover image. */
      readonly field: string;
    }
  | {
      /** A frontmatter list of `{ id }`, added to rather than replaced. */
      readonly list: string;
      /** Entries a re-render supersedes, removed while linking. */
      readonly replaces?: readonly string[] | undefined;
    }
);

/**
 * The text a generation wrote, in the form it holds it. The runtime never
 * guesses the form from the text: a body that opens with a `---` block
 * keeps it as text.
 */
export type EntityGenerationText =
  | {
      /**
       * The entity's text as written, never read for a header: the runtime
       * frames it as a document whose fields are the result's `metadata`.
       * The form for text a model or a caller wrote.
       */
      readonly body: string;
      readonly document?: never;
    }
  | {
      /**
       * A whole document the generation built itself: its header states
       * fields, read as the type's file is, over its body.
       */
      readonly document: string;
      readonly body?: never;
    };

/**
 * What a generation produced, or why it could not. Content, not a written
 * entity: the runtime persists it, fills an allocated entity, or marks it
 * failed.
 */
export type EntityGenerationResult<
  TMetadataSchema extends EntityMetadataSchema = EntityMetadataSchema,
> =
  | (EntityGenerationText & {
      readonly success: true;
      /**
       * `person` when the text was handed to the generation as it stands:
       * text the type has no place for then refuses the write. Unset, the
       * generation wrote it, and such text is left out and logged.
       */
      readonly bodyWrittenBy?: "person" | undefined;
      readonly metadata: EntityMetadataInput<TMetadataSchema>;
      /** The id when nothing was allocated; defaults to the slugified title. */
      readonly id?: string | undefined;
      /**
       * How visible the entity is. Unset, a generation written from a source
       * entry is no more visible than that source, and one with no source is
       * public. An allocated entity is never made more visible by it: it
       * keeps the visibility it has when the text is saved, unless this is
       * more private. Either way it is never more visible than its requester
       * may write.
       */
      readonly visibility?: EntityVisibility | undefined;
      /** Extra fields merged into the job's success result. */
      readonly resultExtras?: Readonly<Record<string, unknown>> | undefined;
      readonly linkInto?: EntityGenerationLink | undefined;
    })
  | { readonly success: false; readonly error: string };

/** A durable job that does its own work and returns its result. */
export interface EntityJobDeclaration<
  TInputSchema extends z.ZodType = z.ZodType,
> {
  readonly input: TInputSchema;
  /**
   * Runs in slots of its own, at most this many at once, beside the brain's
   * shared slots: for a job that mostly waits on another service. The
   * brain's `jobQueue.slots` overrides it.
   */
  readonly slots?: number | undefined;
  handle(
    context: EntityJobHandleContext<z.output<TInputSchema>>,
  ): Promise<unknown>;
}

/**
 * A durable job that generates an entity of this type. The runtime parses
 * the input, then persists what comes back — filling the allocated entity
 * when the job was given one — or marks that entity failed. It writes as it
 * reads: held to the type's create policy at the requester's level, and
 * filling an allocated entity only while the requester can still see it. A
 * generation written from a source entry is no more visible than its source
 * unless its result sets `visibility`; one with no source writes a new
 * entity public. It never writes more visibly than its requester may.
 */
export interface EntityGenerationDeclaration<
  TInputSchema extends z.ZodType = z.ZodType,
  TMetadataSchema extends EntityMetadataSchema = EntityMetadataSchema,
> {
  readonly input: TInputSchema;
  generate(
    context: EntityGenerationContext<z.output<TInputSchema>>,
  ): Promise<EntityGenerationResult<TMetadataSchema>>;
}

export type AnyEntityJobDeclaration =
  EntityJobDeclaration | EntityGenerationDeclaration;

/**
 * Create routing, keyed by how the caller expressed what they want:
 *
 * - `fromPrompt`: described in words.
 * - `fromUpload`: an uploaded file. `mediaTypes` also claims those uploads
 *   from the upload endpoint, through the same route; `maxBytes` is the
 *   largest file the type takes there.
 * - `fromAttachment`: another entity's attachment, such as a rendered PDF.
 * - `fromContent`: the content itself, pasted or taken from a message.
 */
export interface EntityCreateRouting<
  TMetadataSchema extends EntityMetadataSchema = EntityMetadataSchema,
> {
  readonly fromPrompt?: EntityCreateRoute<TMetadataSchema> | undefined;
  readonly fromUpload?:
    | (EntityCreateRoute<TMetadataSchema> & {
        readonly mediaTypes?: readonly string[] | undefined;
        readonly maxBytes?: number | undefined;
      })
    | undefined;
  readonly fromAttachment?: EntityCreateRoute<TMetadataSchema> | undefined;
  readonly fromContent?: EntityCreateRoute<TMetadataSchema> | undefined;
  /**
   * Fields a creator may state that the type does not store, such as where
   * a deck's slides break. The brain's create tool takes them with the
   * editable fields; nothing updates them.
   */
  readonly fields?: z.ZodObject<z.ZodRawShape> | undefined;
}

/**
 * Grounding for the agent's next turn. The request is what the agent was
 * asked; reads are scoped to what the asker may see, so a provider cannot
 * surface restricted records into a public conversation.
 */
export type EntityAgentContextProvider = (context: {
  readonly request: AgentContextRequest;
  readonly entities: EntityReader;
}) => Promise<readonly AgentContextItem[]>;

/**
 * Fixture control, for evals only: plant the entities an eval measures
 * against, wait for their embeddings, and remove what was planted plus what
 * this type stores, so one run cannot contaminate the next.
 */
export interface EntityEvalFixtures {
  seed(entity: {
    readonly id: string;
    readonly entityType: string;
    readonly content: string;
    readonly metadata?: Readonly<Record<string, unknown>> | undefined;
    readonly visibility?: EntityVisibility | undefined;
  }): Promise<void>;
  /** Clears this type's records up to `visibilityScope` (default public), and the seeded ones. */
  reset(options?: {
    readonly visibilityScope?: EntityVisibility | undefined;
  }): Promise<void>;
  /** Wait for queued embeddings before measuring semantic matches (60s bound). */
  settleEmbeddings(): Promise<void>;
}

/** What an eval handler is given: generation, reads as the package, fixtures. */
export interface EntityEvalContext {
  readonly ai: EntityGenerationAI;
  /**
   * Reads as the package, since an eval runs with no caller: its own
   * package's types at every visibility, other types at the package's grant.
   */
  readonly entities: EntityReader;
  readonly fixtures: EntityEvalFixtures;
}

export type EntityEvalDeclaration = Readonly<
  Record<
    string,
    (input: unknown, context: EntityEvalContext) => Promise<unknown>
  >
>;

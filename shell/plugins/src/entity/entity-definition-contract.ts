import type { AtprotoBlobRef, AtprotoLexicon } from "@brains/atproto-contracts";
import type { FeedItem } from "@brains/site-composition";
import type { Channel, PublishProvider } from "@brains/contracts";
import type {
  RecurringAlert,
  RecurringCheckCadence,
  RecurringCheckResult,
} from "@brains/recurring-checks";
import type {
  EntityActionPolicyRuleInput,
  Template,
  UserPermissionLevel,
  ViewTemplate,
} from "@brains/templates";
import type { z } from "@brains/utils/zod";
import type { JsonObject, JsonObjectOutputGuard } from "@brains/contracts";
import type {
  BaseEntity,
  CreateCheckResult,
  CreateInput,
  CreateResultAttachment,
  EntityContentForm,
  EntityReaderDeclaration,
  EntitySchema,
  EntityTypeClassification,
  FileText,
  PaginationInfo,
} from "@brains/entity-service";
import type { AnchorProfile } from "../contracts/identity";
import type { SharedState } from "../public/shared-state";
import type { ProjectionRule } from "./projection-rule";
import type {
  InboxActor,
  InboxFacetDefinition,
  InboxItem,
  InboxItemDetail,
} from "../inbox-registry";
import type { AttachmentProvider } from "../service/attachment-registry";
import type {
  ResolvedRuntimeUpload,
  RuntimeUploadRecord,
} from "../service/upload-registry";
import type { EntityNavigation, EntitySourceQuery } from "./entity-list-read";
import type { AgentContextItem, AgentContextRequest } from "@brains/contracts";
import type {
  EntityDefinitionConfig,
  EntityScheduledGenerationDeclaration,
} from "./entity-definition-config";
import type { SchemaValue } from "../internal/schema-value";

export type {
  EntityDefinitionConfig,
  EntityScheduledGenerationDeclaration,
} from "./entity-definition-config";

export type EntityVisibility = "public" | "shared" | "restricted";
export type EntityMetadataSchema = z.ZodObject<z.ZodRawShape>;

/**
 * Metadata a definition writes — a seed, a stub, a decoded document, a
 * create or a generation result: the schema's input, also accepted
 * read-only, so that with `defineEntity` taking its schema as a `const`
 * parameter a literal written inline keeps its literal type.
 */
export type EntityMetadataInput<TMetadataSchema extends EntityMetadataSchema> =
  SchemaValue<TMetadataSchema>;

export interface EntityMarkdownDocument<TMetadata> {
  readonly content: string;
  readonly metadata: TMetadata;
}

export interface EncodedEntityMarkdown {
  readonly content: string;
  readonly frontmatter: Record<string, unknown>;
}

/**
 * How a type's stored document maps to its record. A text type's document
 * is markdown: `decode` reads its body and frontmatter into the record, and
 * `encode` writes them back; omitted, the metadata is the frontmatter. A
 * type that declares `binaryStorage` stores its content unchanged, with no
 * frontmatter: its metadata is kept beside the content, `decode` is handed
 * the content alone and says what the content itself says, and `encode` is
 * not used.
 *
 * A text type's decoded metadata is checked against its schema as it is
 * decoded. A binary type's may be partial, what the bytes say: an import
 * merges it with the metadata handed beside the file, and the schema checks
 * the record when it is stored.
 */
export interface EntityMarkdownCodec<
  TMetadataSchema extends EntityMetadataSchema,
> {
  decode(input: {
    readonly content: string;
    readonly frontmatter: Readonly<Record<string, unknown>>;
  }): EntityMarkdownDocument<
    EntityMetadataInput<TMetadataSchema> | Partial<z.input<TMetadataSchema>>
  >;
  encode?(
    input: EntityMarkdownDocument<z.output<TMetadataSchema>>,
  ): EncodedEntityMarkdown;
}

/**
 * Lifecycle moments a seed may attach to, named rather than given as
 * channel strings so the public surface never names an internal channel.
 *
 * `startup-content-settled` fires once startup content is in place: after a
 * pending initial sync succeeded, or at boot when none was pending. It is
 * the only safe point to write a default, since seeding earlier could race
 * synced content and resurrect something deleted upstream. After a failed
 * sync it does not fire, so a default is never exported over unimported files.
 */
export type EntitySeedTrigger = "startup-content-settled";

/**
 * A default entity the brain should hold before anyone authors one, such
 * as a house style guide.
 *
 * Seeding is create-if-absent: an entity with this id, at any visibility,
 * is never overwritten, so a seed cannot clobber authored content.
 */
export interface EntitySeedDefinition<
  TMetadataSchema extends EntityMetadataSchema,
> {
  readonly on: EntitySeedTrigger;
  readonly id: string;
  /** Lazy, so the default is only built when it is actually needed. */
  readonly content: () => string;
  readonly metadata?: EntityMetadataInput<TMetadataSchema> | undefined;
}

/**
 * How a type contributes to a syndication feed. The type says how one of its
 * records becomes an item; the site build decides which records qualify
 * (published only, or everything in a preview), where the file goes, and how
 * a slug becomes a URL.
 */
/** The site build a feed item is made for. */
export interface EntityFeedBuild {
  /**
   * A preview carries every record; a production build only those the type
   * counts as published, which the type may narrow further.
   */
  readonly environment: "preview" | "production";
}

export interface EntityFeedDeclaration<TEntity> {
  /**
   * Path the feed is written to, relative to the build output. The channel
   * links the site's URL as configured, and the feed's self link hangs off
   * it.
   */
  readonly path: string;
  /** The channel's title when the site config gives none; "Feed" without it. */
  readonly title?: string | undefined;
  /**
   * The channel's description when the site config gives none; "Latest
   * updates" without it.
   */
  readonly description?: string | undefined;
  /** Null for a record that does not belong in this build's feed. */
  toItem(entity: TEntity, build: EntityFeedBuild): FeedItem | null;
}

/**
 * How this type is published. The brain's publish pipeline calls the
 * provider when a record goes out, then records the outcome on the record
 * itself: its status becomes `published`, the time goes in
 * `timestampField` (`publishedAt` by default), and the provider's result
 * id in `resultIdField` when one is named. Both fields belong in the
 * metadata schema.
 */
export interface EntityPublishDeclaration<
  TMetadataSchema extends EntityMetadataSchema = EntityMetadataSchema,
> {
  readonly provider: PublishProvider;
  readonly resultIdField?: MetadataField<TMetadataSchema> | undefined;
  readonly timestampField?: MetadataField<TMetadataSchema> | undefined;
}

type MetadataField<TMetadataSchema extends EntityMetadataSchema> = Extract<
  keyof z.output<TMetadataSchema>,
  string
>;

/**
 * An image the publish pipeline renders before a record goes out, such as
 * a social card. It is rendered from one of this type's attachments through
 * the brain's image job, saved as an image entity, and its id recorded in
 * `field`. A record whose field is already set keeps it.
 */
export interface EntityPublishAssetDeclaration {
  /** The attachment it is rendered from; the type declares it in `attachments`. */
  readonly attachmentType: string;
  /** `coverImageId` requires `coverImage: true`. */
  readonly field: "coverImageId" | "ogImageId";
  /** Only records in this state need it. */
  readonly requiredWhen?:
    | {
        readonly status?: string | undefined;
        readonly visibility?: EntityVisibility | undefined;
      }
    | undefined;
}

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

/** How an asset-backed type's file is read for search and Chat. */
export interface EntityReadTextDeclaration<
  TMetadataSchema extends EntityMetadataSchema = EntityMetadataSchema,
> {
  /** Which records are found by their file's text; without it, every one. */
  appliesTo?(metadata: z.output<TMetadataSchema>): boolean;
  /**
   * Read the file's text, up to a limit the type sets. A file with no text
   * layer reads as `no-text`; bytes it cannot read throw, saying why.
   */
  read(bytes: Uint8Array): Promise<FileText>;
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

export interface EntityWriteInput<TDefinition extends AnyEntityDefinition> {
  readonly id: string;
  readonly content: string;
  /** Unset, a projected entry takes the visibility of its source. */
  readonly visibility?: EntityVisibility | undefined;
  readonly metadata: z.input<TDefinition["metadata"]>;
}

export interface ProjectionTarget<TTarget extends AnyEntityDefinition> {
  upsert(input: EntityWriteInput<TTarget>): Promise<void>;
}

export interface ProjectionDefinition<
  TSource extends AnyEntityDefinition = AnyEntityDefinition,
  TTarget extends AnyEntityDefinition = AnyEntityDefinition,
> {
  readonly kind: "rizom-projection";
  readonly id: string;
  readonly source: TSource;
  readonly target: TTarget;
  project(context: {
    readonly source: EntityOf<TSource>;
    readonly target: ProjectionTarget<TTarget>;
    readonly signal: AbortSignal;
  }): Promise<void>;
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

/** A shared runtime-state record, as a data source reads it. */
export interface SharedStateReader<TValue> {
  /** The record under `key`, parsed by the declaration's schema; null when absent. */
  get(key: string): Promise<TValue | null>;
}

/** What the build tells a data source about the read it is serving. */
export interface DataSourceReadContext {
  /** True for a production build, which shows only published records. */
  readonly publishedOnly?: boolean | undefined;
  /**
   * Reads a runtime-state record its owner declared shared with
   * `defineSharedState`. A package's private runtime state is never readable.
   */
  readonly sharedState: <TValue>(
    state: SharedState<TValue, unknown>,
  ) => SharedStateReader<TValue>;
  /** Reads other packages' data sources at this build's context. */
  readonly dataSources: DataSourceReader;
}

/** Another package's data sources, as a data source reads them. */
export interface DataSourceReader {
  /**
   * Fetches the source a package declares as `<package name>:<local id>`,
   * at the calling build's reads: public records, and only published ones in
   * a production build. The answer is validated by `schema`. Null when no
   * installed package serves the source; a read that would re-enter a source
   * this build is already reading is refused.
   */
  fetch<TSchema extends z.ZodType>(
    source: `${string}:${string}`,
    query: unknown,
    schema: TSchema,
  ): Promise<z.output<TSchema> | null>;
}

/**
 * A source of data a template reads from: one `fetch` over definition-typed
 * reads. The author returns plain data and the runtime validates it against
 * the caller's schema.
 */
export interface DataSourceDefinition {
  readonly kind: "rizom-data-source";
  /** Local id. The runtime scopes it to the installed package. */
  readonly id: string;
  readonly name: string;
  readonly description: string;
  fetch(
    query: unknown,
    entities: EntityReader,
    context: DataSourceReadContext,
  ): Promise<unknown>;
}

/** The query a template sends a list-and-detail source. */
export type DataSourceQuery = EntitySourceQuery;

/**
 * What a detail view is given. `siblings` is the list the runtime already
 * loads to resolve prev/next, so a view that orders its neighbors
 * differently computes that itself.
 */
/** What a list view may read beyond its page, such as related entries. */
export interface EntityListContext {
  readonly entities: EntityReader;
}

export interface EntityDetailContext<TTransformed> {
  readonly item: TTransformed;
  readonly navigation: EntityNavigation<TTransformed> | null;
  readonly siblings: readonly TTransformed[];
  readonly entities: EntityReader;
}

/**
 * A list-and-detail source over one declared type. The runtime derives the
 * entity schema from `entity`, as `EntityOf` does, and keeps every read —
 * listing, counting, paging, lookup and prev/next — on its own side; the
 * author supplies order and pure functions over loaded entities.
 */
export interface EntityDataSourceInput<
  TDefinition extends AnyEntityDefinition,
  TTransformed,
  TListResult extends object,
> {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly entity: TDefinition;
  readonly defaultSort: readonly DataSourceSortField[];
  /** Items per list page when the query names no page size (default 100). */
  readonly defaultLimit?: number | undefined;
  /** How a detail query's `id` finds the entity (default: `metadata.slug`). */
  readonly lookupField?: "slug" | "id" | undefined;
  /** Resolve prev/next for a detail view (default false). */
  readonly enableNavigation?: boolean | undefined;
  /** Most entities read to resolve prev/next (default 1000). */
  readonly navigationLimit?: number | undefined;
  /**
   * Narrow the list by something the query asked for, as an exact match on
   * the type's own metadata. Applied in the database query, so a filtered
   * list pages over the filtered set.
   */
  filter?(query: DataSourceQuery):
    | {
        readonly metadata?:
          Partial<z.output<TDefinition["metadata"]>> | undefined;
      }
    | undefined;
  transform(entity: EntityOf<TDefinition>): TTransformed;
  list(
    items: readonly TTransformed[],
    pagination: PaginationInfo | null,
    query: DataSourceQuery,
    context: EntityListContext,
  ):
    | (TListResult & JsonObjectOutputGuard<TListResult>)
    | Promise<TListResult & JsonObjectOutputGuard<TListResult>>;
  detail?(
    context: EntityDetailContext<TTransformed>,
  ): unknown | Promise<unknown>;
}

export interface EntityDataSourceDefinition<
  TDefinition extends AnyEntityDefinition = AnyEntityDefinition,
  TTransformed = EntityOf<TDefinition>,
  TListResult extends object = JsonObject,
> extends EntityDataSourceInput<TDefinition, TTransformed, TListResult> {
  readonly kind: "rizom-entity-data-source";
}

/**
 * An entity data source with its types erased, as a package stores a
 * heterogeneous list of them. Method syntax keeps a source that transforms
 * to a concrete shape assignable here.
 */
export interface AnyEntityDataSourceDefinition {
  readonly kind: "rizom-entity-data-source";
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly entity: AnyEntityDefinition;
  readonly defaultSort: readonly DataSourceSortField[];
  readonly defaultLimit?: number | undefined;
  readonly lookupField?: "slug" | "id" | undefined;
  readonly enableNavigation?: boolean | undefined;
  readonly navigationLimit?: number | undefined;
  filter?(
    query: DataSourceQuery,
  ):
    | { readonly metadata?: Readonly<Record<string, unknown>> | undefined }
    | undefined;
  transform(entity: EntityOf<AnyEntityDefinition>): unknown;
  /** Typed JSON at the declaration; the caller's schema validates it. */
  list(
    items: readonly unknown[],
    pagination: PaginationInfo | null,
    query: DataSourceQuery,
    context: EntityListContext,
  ): object | Promise<object>;
  detail?(context: EntityDetailContext<unknown>): unknown | Promise<unknown>;
}

/** Either declared form, as a package stores them. */
export type AnyDataSourceDeclaration =
  AnyEntityDataSourceDefinition | DataSourceDefinition;

/**
 * What an attachment provider is built with: the media members providers
 * use, as frozen, bound, read-only handles. `EntityPluginContext` satisfies
 * it, so a provider factory works for declared and class-based types alike.
 */
/** One stored record a media provider reads. */
export interface MediaEntityRequest {
  readonly entityType: string;
  readonly id: string;
  /** As stored, with its file's header, rather than decoded. */
  readonly source?: boolean | undefined;
}

/** Records of one type a media provider reads, such as a singleton. */
export interface MediaEntityListRequest {
  readonly entityType: string;
  readonly options?:
    | {
        readonly limit?: number | undefined;
        /** As stored, with each file's header, rather than decoded. */
        readonly source?: boolean | undefined;
        readonly sortFields?:
          | ReadonlyArray<{
              readonly field: string;
              readonly direction: "asc" | "desc";
            }>
          | undefined;
        /**
         * Records whose metadata field starts with a prefix, such as a
         * container's members: a book's sections.
         */
        readonly metadataPrefix?: Readonly<Record<string, string>> | undefined;
      }
    | undefined;
}

/**
 * The entity reads a media provider uses: a stored record, or one parsed by
 * the schema that proves its shape. Reads see public records only; a
 * request cannot name another visibility.
 */
export interface MediaEntityReads {
  getEntity(request: MediaEntityRequest): Promise<BaseEntity | null>;
  getEntity<T extends BaseEntity>(
    request: MediaEntityRequest,
    schema: EntitySchema<T>,
  ): Promise<T | null>;
  listEntities(request: MediaEntityListRequest): Promise<BaseEntity[]>;
  listEntities<T extends BaseEntity>(
    request: MediaEntityListRequest,
    schema: EntitySchema<T>,
  ): Promise<T[]>;
}

export interface MediaAttachmentContext {
  readonly domain: string | undefined;
  readonly themeCSS: string;
  readonly identity: { getProfile(): AnchorProfile };
  readonly entityService: MediaEntityReads;
  /** Registered view templates an artifact is rendered from. */
  readonly views: { get(name: string): ViewTemplate | undefined };
}

/**
 * A source-derived artifact of this type. The provider is a factory because
 * the media context exists only once the type is registered; the runtime
 * registers it and releases it on shutdown.
 */
export interface EntityAttachmentDeclaration {
  /** Semantic attachment type, e.g. "printable" or "og-image". */
  readonly type: string;
  provider(context: MediaAttachmentContext): AttachmentProvider;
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
 * What a generation produced, or why it could not. Content, not a written
 * entity: the runtime persists it, fills an allocated entity, or marks it
 * failed.
 */
export type EntityGenerationResult<
  TMetadataSchema extends EntityMetadataSchema = EntityMetadataSchema,
> =
  | {
      readonly success: true;
      readonly content: string;
      readonly metadata: EntityMetadataInput<TMetadataSchema>;
      /** The id when nothing was allocated; defaults to the slugified title. */
      readonly id?: string | undefined;
      /**
       * How visible the entity is. Unset, a generation written from a source
       * entry is no more visible than that source (or than the allocated
       * entity, when that is more private); one with no source is public,
       * or keeps its allocated entity's visibility. Either way it is never
       * more visible than its requester may write.
       */
      readonly visibility?: EntityVisibility | undefined;
      /** Extra fields merged into the job's success result. */
      readonly resultExtras?: Readonly<Record<string, unknown>> | undefined;
      readonly linkInto?: EntityGenerationLink | undefined;
    }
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

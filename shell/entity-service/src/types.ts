import type { StorageFormat } from "./yaml-storage";
import type { EntityTypeClassification } from "./entity-type-classification";
import type { GroupingProjectionTarget } from "./grouping-projection-state";
import type {
  AssetRef,
  AssetSource,
  AssetStat,
  StageAssetOptions,
  StagedAsset,
} from "@brains/assets";
import type {
  EntityGrouping,
  EntityGroupingCatalog,
  QueryGroupingCatalogRequest,
  QueryGroupingMembersRequest,
  EntityGroupingUsage,
  QueryGroupingUsageRequest,
} from "./entity-grouping";
import type { EntityIdPath, EntityIdPathInput } from "./entity-id-path";
import type { ActorRef, EntitySharingTarget } from "@brains/contracts";
import type { SharingRecord } from "./entity-sharing";
import type { EmbeddingDocument } from "./embedding-types";
import type { EnqueueJobRouting } from "@brains/job-queue";
import type { BroadcastBus } from "@brains/messaging-service";
import type { ProjectionStore } from "./projection-store";
import type {
  BulkMutationInput,
  DurableBulkMutationChildInput,
  DurableBulkMutationRootInput,
  ProjectionBatchRecoveryResult,
  ProjectionBatchRootReader,
  SettleDurableBulkMutationChildInput,
} from "./projection-batch-contracts";
export type {
  BulkMutationInput,
  DurableBulkMutationChildInput,
  DurableBulkMutationRootInput,
  ProjectionBatchOwnedJob,
  ProjectionBatchRecoveryResult,
  ProjectionBatchRootReader,
  SettleDurableBulkMutationChildInput,
} from "./projection-batch-contracts";
import type { ProjectionChangedTarget } from "./schema/projection-state";
import type {
  AcknowledgeEntityExportsRequest,
  EntityExportIntent,
} from "./entity-export-types";
export type {
  AcknowledgeEntityExportsRequest,
  EntityExportAcknowledgement,
  EntityExportIntent,
} from "./entity-export-types";
import { z } from "@brains/utils/zod";
import {
  contentVisibilitySchema,
  type ContentVisibility,
  type RawContentVisibility,
} from "./visibility";

/**
 * Entity type for unstructured notes (the "note" entity type).
 * Used as a sentinel for the default catch-all markdown file shape —
 * no typed frontmatter schema required, content is the entire file body.
 */
export const NOTE_ENTITY_TYPE = "note";

/**
 * A row a quiet rewrite restated: the same entity, its document written in
 * the form its type writes now. What derives from its meaning (a vote, a
 * fold) is not redone; whoever keys such work by content hash moves it
 * from the hash the row had to the one it has.
 */
export interface RestatedEntity {
  entityType: string;
  entityId: string;
  previousHash: string;
  contentHash: string;
}

/** What a quiet rewrite did: the rows it rewrote. */
export interface StoredFormRewrite {
  rewritten: number;
  restated: RestatedEntity[];
}

/** What a startup repair did: the stored rows it changed, and those it could not. */
export interface StoredRecordRepair {
  changed: number;
  skipped: number;
}

/**
 * Embedding job data - minimal data for job queue
 * Content is NOT stored to avoid large base64 data in job queue
 * (which would end up in dashboard hydration props JSON)
 * Handler fetches fresh content from entity when processing
 */
export interface EmbeddingJobData {
  id: string;
  entityType: string;
  /** Hash of content at job creation time - for staleness detection */
  contentHash: string;
  operation: "create" | "update";
  /** Queued by a quiet rewrite: the row was restated, not changed in meaning. */
  restated?: true | undefined;
}

/**
 * Options for entity mutation operations (create, update, upsert)
 */
export interface EntityMutationEventContext {
  conversationId?: string;
  channelId?: string;
  runId?: string;
  toolCallId?: string;
  actor?: ActorRef;
  interfaceType?: string;
}

export type {
  EntityMutationAdmission,
  EntityMutationAdmissionTarget,
} from "./mutation-admission";

import type {
  EntityContentForm,
  EntityWriteCondition,
} from "./entity-write-contracts";
import type {
  EntityMutationReceipt,
  EntityMutationReceiptKey,
} from "./entity-mutation-receipt";

/** First committed result wins, even if retries choose a different destination.
 * Receipts survive destination edits, folds and deletion. Transaction retries
 * never replay callbacks; validation can still run in separate attempts.
 * A content conflict does not consume the identity. This is not an author SDK API.
 */
export type ApplyEntityMutationOnceRequest = {
  receipt: EntityMutationReceiptKey;
} & (
  | { operation: "none" }
  | { operation: "create"; request: CreateEntityRequest<BaseEntity> }
  | { operation: "update"; request: UpdateEntityRequest<BaseEntity> }
);

export interface EntityWriteSnapshot {
  entity: BaseEntity;
  revision: string;
}

export type EntityPersistenceOrigin = "ordinary" | "directory-sync";

export interface EntityJobOptions {
  priority?: number;
  maxRetries?: number;
  eventContext?: EntityMutationEventContext;
  /**
   * Identifies authoritative file imports/deletes so they clear, rather than
   * create, an outbound directory-export intent.
   */
  persistenceOrigin?: EntityPersistenceOrigin;
  /**
   * What the written entity's `content` holds: its `body` (the default),
   * never read for a header, or the whole `document`, header and body.
   * A type whose reads hand back its stored document writes that document
   * either way.
   */
  contentForm?: EntityContentForm | undefined;
}

export {
  canonicalContentVisibilitySchema,
  contentVisibilitySchema,
  normalizeContentVisibility,
  getVisibleContentVisibilities,
  isVisibleWithinScope,
  permissionToVisibilityScope,
  canWriteVisibility,
} from "./visibility";
export type { ContentVisibility, RawContentVisibility } from "./visibility";

/**
 * Options for entity creation (extends EntityJobOptions with deduplication)
 */
export interface CreateEntityOptions extends EntityJobOptions {
  /** Cancel before the atomic write boundary, not after a mutation commits. */
  signal?: AbortSignal;
  /** Runtime-only guard over the final persisted fields, immediately before writing. */
  beforeWrite?: (entity: Readonly<BaseEntity>) => Promise<void>;
  deduplicateId?: boolean;
  /** Atomic create-if-absent. Cannot deduplicate. */
  conditionalWrite?: EntityWriteCondition;
}

/** Options for updating an existing entity. */
export interface UpdateEntityOptions extends EntityJobOptions {
  /** An import replaced the record at this address, not an in-place edit. */
  replaceInstance?: boolean;
  /** Cancel before the atomic write boundary, not after a mutation commits. */
  signal?: AbortSignal;
  /** Runtime-only guard over the final persisted fields, immediately before writing. */
  beforeWrite?: (entity: Readonly<BaseEntity>) => Promise<void>;
  /** Apply only while the stored entity still has this content hash. */
  expectedContentHash?: string | undefined;
  /** Atomic full-revision replace. */
  conditionalWrite?: EntityWriteCondition;
}

/**
 * Result of an entity mutation that triggers an embedding job.
 * When skipped is true, no DB write, event, or embedding job was produced.
 */
export interface EntityMutationResult {
  entityId: string;
  jobId: string;
  skipped: boolean;
  skipReason?: "content-conflict" | undefined;
}

/**
 * Input for adapter-validated direct creation from finalized markdown.
 */
export interface CreateEntityFromMarkdownInput {
  entityType: string;
  id: string;
  markdown: string;
  /** Explicit core visibility. When omitted, markdown frontmatter or the public default applies. */
  visibility?: ContentVisibility;
}

/**
 * Data for storing an embedding for an entity
 */
export interface StoreEmbeddingData {
  entityId: string;
  entityType: string;
  embedding: Float32Array;
  contentHash: string;
}

/**
 * Base entity schema that all entities must extend
 */
export const baseEntitySchema: z.ZodObject<{
  id: z.ZodString;
  entityType: z.ZodString;
  content: z.ZodString;
  created: z.ZodString;
  updated: z.ZodString;
  visibility: typeof contentVisibilitySchema;
  metadata: z.ZodRecord<z.ZodString, z.ZodUnknown>;
  contentHash: z.ZodString;
}> = z.object({
  id: z.string(),
  entityType: z.string(),
  content: z.string(),
  created: z.string().datetime(),
  updated: z.string().datetime(),
  visibility: contentVisibilitySchema,
  metadata: z.record(z.string(), z.unknown()),
  contentHash: z.string(),
});

const canonicalContentVisibilityParserSchema: z.ZodEnum<{
  public: "public";
  shared: "shared";
  restricted: "restricted";
}> = z.enum(["public", "shared", "restricted"]);

/** Zod 4-owned parser base for entity schemas whose registration slot is structural. */
export const baseEntityParserSchema: z.ZodObject<{
  id: z.ZodString;
  entityType: z.ZodString;
  content: z.ZodString;
  created: z.ZodString;
  updated: z.ZodString;
  visibility: z.ZodPipe<
    z.ZodOptional<
      z.ZodUnion<
        readonly [
          typeof canonicalContentVisibilityParserSchema,
          z.ZodLiteral<"private">,
        ]
      >
    >,
    z.ZodTransform<ContentVisibility, RawContentVisibility | undefined>
  >;
  metadata: z.ZodRecord<z.ZodString, z.ZodUnknown>;
  contentHash: z.ZodString;
}> = z.object({
  id: z.string(),
  entityType: z.string(),
  content: z.string(),
  created: z.string().datetime(),
  updated: z.string().datetime(),
  visibility: z
    .union([canonicalContentVisibilityParserSchema, z.literal("private")])
    .optional()
    .transform((value): ContentVisibility => {
      if (value === undefined) return "public";
      if (value === "private") return "restricted";
      return value;
    }),
  metadata: z.record(z.string(), z.unknown()),
  contentHash: z.string(),
});

/** Shared empty frontmatter schema for entity types with no typed frontmatter. */
export const emptyFrontmatterSchema: z.ZodObject<Record<string, never>> =
  z.object({});

export type EntitySchema<T> = z.ZodType<T, unknown>;

export type UnknownEntitySchema = EntitySchema<unknown>;
export type FrontmatterSchema = z.ZodObject<z.ZodRawShape>;

/**
 * Base entity type - generic to support typed metadata
 * TMetadata defaults to Record<string, unknown> for backward compatibility
 */
export interface BaseEntity<TMetadata = Record<string, unknown>> {
  id: string;
  entityType: string;
  content: string;
  created: string;
  updated: string;
  visibility: ContentVisibility;
  metadata: TMetadata;
  /** SHA256 hash of content for change detection */
  contentHash: string;
}

/**
 * Entity input type for creation - allows partial entities with optional system fields
 * contentHash is excluded because it's computed automatically by the entity service
 */
export type EntityInput<T extends BaseEntity> = Omit<
  T,
  "id" | "created" | "updated" | "contentHash" | "visibility"
> & {
  id?: string;
  created?: string;
  updated?: string;
  visibility?: RawContentVisibility;
};

/**
 * Search result type
 */
export interface SearchResult<T extends BaseEntity = BaseEntity> {
  entity: T;
  score: number;
  excerpt: string;
}

/**
 * Normalized system_create input shape used by plugin create interceptors.
 */
export interface CreateCoverImageInput {
  generate?: boolean | undefined;
  prompt?: string | undefined;
}

export interface CreateFromAttachmentInput {
  kind: "entity-attachment";
  sourceEntityType: string;
  sourceEntityId: string;
  attachmentType: string;
}

export interface CreateFromUploadInput {
  kind: "upload";
  id: string;
}

export interface CreateFromConversationMessageInput {
  kind: "conversation-message";
  messageId?: string | undefined;
}

export type CreateFromInput =
  | CreateFromAttachmentInput
  | CreateFromUploadInput
  | CreateFromConversationMessageInput;

export type CreateTransform = "extract-markdown" | "preserve";

export interface CreateInput {
  entityType: string;
  prompt?: string;
  title?: string;
  visibility?: ContentVisibility;
  content?: string;
  /**
   * What `content` holds: the new entity's body (the default), never read
   * for frontmatter, or a whole document whose frontmatter states its
   * fields, as a pasted document or an uploaded file is.
   */
  contentForm?: EntityContentForm;
  url?: string;
  from?: CreateFromInput;
  transform?: CreateTransform;
  replace?: boolean;
  sourceEntityType?: string;
  sourceEntityId?: string;
  sourceEntityIds?: string[];
  targetEntityType?: string;
  targetEntityId?: string;
  coverImage?: boolean | CreateCoverImageInput;
  /**
   * Frontmatter fields the caller states for the new entity that are not part
   * of its source text, such as the original publication date of an essay.
   */
  fields?: Record<string, unknown>;
}

/**
 * Minimal caller context forwarded to plugin create interceptors.
 */
export interface CreateExecutionContext {
  interfaceType: string;
  actor: ActorRef;
  /** The caller's permission level; absent reads as public, failing closed. */
  userPermissionLevel?: "admin" | "trusted" | "public";
  /** The conversation the create was asked for in, when it was asked in one. */
  conversationId?: string;
  channelId?: string;
  channelName?: string;
}

/**
 * Result returned to system_create when a plugin fully handles creation.
 */
export const createResultAttachmentSchema: z.ZodObject<{
  mediaType: z.ZodString;
  url: z.ZodString;
  downloadUrl: z.ZodOptional<z.ZodString>;
  previewUrl: z.ZodOptional<z.ZodString>;
  filename: z.ZodOptional<z.ZodString>;
  sizeBytes: z.ZodOptional<z.ZodNumber>;
  source: z.ZodOptional<
    z.ZodObject<{
      entityType: z.ZodOptional<z.ZodString>;
      entityId: z.ZodOptional<z.ZodString>;
      attachmentType: z.ZodOptional<z.ZodString>;
    }>
  >;
}> = z.object({
  mediaType: z.string(),
  url: z.string(),
  downloadUrl: z.string().optional(),
  previewUrl: z.string().optional(),
  filename: z.string().optional(),
  sizeBytes: z.number().optional(),
  source: z
    .object({
      entityType: z.string().optional(),
      entityId: z.string().optional(),
      attachmentType: z.string().optional(),
    })
    .optional(),
});

export type CreateResultAttachment = z.infer<
  typeof createResultAttachmentSchema
>;

export type CreateResult =
  | {
      success: true;
      data: {
        entityId?: string;
        jobId?: string;
        status: string;
        attachment?: CreateResultAttachment;
      };
    }
  | {
      success: false;
      error: string;
    };

/**
 * What a create asks the user for before it is confirmed: a title or field
 * (`fields`), or where a deck's slides break (`slide-breaks`).
 */
export type CreateQuestion = "fields" | "slide-breaks";

/**
 * A type's check of a system_create before the user is asked to confirm it.
 * A save that needs an answer asks before the confirmation, so the user
 * answers once and approves once, seeing the complete save.
 */
export type CreateCheckResult =
  /** Ready to confirm, with what the type fills in: the title and fields it derived. */
  | { kind: "ready"; title?: string; fields?: Record<string, unknown> }
  /**
   * Ask the user first. `question` is put to the user as written;
   * `answerWith` tells the agent how to pass the answer, and stays with it.
   * The source text is pinned for the retry, so the answer cannot change it.
   */
  | {
      kind: "question";
      asks: CreateQuestion;
      question: string;
      answerWith: string;
    }
  /** The create cannot go ahead as given. */
  | { kind: "error"; error: string };

/**
 * Runs before system_create asks the user to confirm a create. It reads
 * and never writes: the confirmed create runs the type's interceptor.
 */
export type CreateCheck = (
  input: CreateInput,
  executionContext: CreateExecutionContext,
) => Promise<CreateCheckResult>;

/**
 * Plugin create interceptors can either fully handle creation,
 * or continue with a rewritten normalized input.
 */
export type CreateInterceptionResult =
  | { kind: "handled"; result: CreateResult }
  | { kind: "continue"; input: CreateInput };

export type CreateInterceptor = (
  input: CreateInput,
  executionContext: CreateExecutionContext,
) => Promise<CreateInterceptionResult>;

/**
 * How `system_generate` queues one entity type's `{type}:generation` job.
 *
 * It exists so a generation runs with the authority of the caller who asked
 * for it: a public-SDK entity type records that caller beside the job data
 * when the job is queued, and resolves them again when it runs, refusing one
 * who was revoked meanwhile. `system_generate` hands it the job data it built
 * (the allocated `entityId`, the prompt, any source and target) and the
 * caller's routing, and reports the job id it answers. A type that registers
 * none, such as a class-based one, is queued with that data as written.
 */
export type GenerationEnqueuer = (
  data: Record<string, unknown>,
  toolContext: NonNullable<EnqueueJobRouting["toolContext"]>,
) => Promise<string>;

export interface UploadSaveInput {
  upload: CreateFromUploadInput;
  title?: string;
  visibility?: ContentVisibility;
}

export type UploadSaveHandler = (
  input: UploadSaveInput,
  executionContext: CreateExecutionContext,
) => Promise<CreateResult>;

export interface UploadSaveHandlerRegistration {
  entityType: string;
  mediaTypes: string[];
  /** The largest file the type takes; the endpoint's default when absent. */
  maxBytes?: number | undefined;
  handler: UploadSaveHandler;
}

/**
 * Called before an entity is persisted (on create or update). Throws to reject
 * the write with an operator-facing error. Use this for cross-entity invariants
 * the per-entity Zod schema cannot express. Includes projection upserts, which
 * validate inside their transaction. Read-only lookups are allowed; mutations
 * and external effects are not.
 */
export type PersistValidator<T extends BaseEntity = BaseEntity> = (
  entity: T,
  context: { operation: "create" | "update" },
) => Promise<void>;

/**
 * The part of the message bus entity-service uses: it broadcasts its
 * lifecycle events on their typed channels, as `broadcastChannel` sends them.
 */
export type EntityEventBus = BroadcastBus;

/**
 * Interface for entity adapter - handles conversion between entities and markdown
 * following the hybrid storage model
 *
 * @template TEntity - The full entity type
 * @template TMetadata - The metadata type (defaults to Record<string, unknown>)
 */
/**
 * A stored file's text as a type's reader returns it: what was read and how
 * much of the file that is, counted in the reader's unit ("page" for a PDF).
 * A file with no text layer reads as `no-text`, a result, not a failure.
 */
export type FileText =
  | {
      readonly status: "read";
      readonly text: string;
      readonly unit: string;
      readonly read: number;
      readonly total: number;
    }
  | {
      readonly status: "no-text";
      readonly unit: string;
      readonly total: number;
    };

/** What a type declares to be found by its file's text. */
export interface EntityTextReader {
  /** Whether this entry is found by its file's text; one that is not is not indexed at all. */
  appliesTo(metadata: Record<string, unknown>): boolean;
  /** Read the file's text; throws, saying why, for bytes it cannot read. */
  read(bytes: Uint8Array): Promise<FileText>;
}

/**
 * What is known of an entry's file text: read, no text in it, or a failed
 * last attempt with nothing read before it.
 */
export type EntityReadText =
  FileText | { readonly status: "failed"; readonly error: string };

/** One metadata field a reader sees, under the label people call it. */
export interface EntityReaderField {
  readonly key: string;
  readonly label: string;
  /** How a stored value reads, such as `doing` as "Doing". */
  readonly values?: Readonly<Record<string, string>>;
}

/**
 * A type's reader declaration. `exclude` keeps every record of the type out
 * of sharing, with the reason a plugin author can read. Otherwise `fields`
 * names the metadata a reader sees, in order and no other, and `body` picks
 * the part of the stored record that is the reader's text.
 */
export type EntityReaderDeclaration =
  | {
      readonly exclude: string;
      readonly fields?: undefined;
      readonly body?: undefined;
    }
  | {
      readonly exclude?: undefined;
      readonly fields?: readonly EntityReaderField[];
      /** From the stored record, frontmatter included: what a reader reads. */
      readonly body?: (content: string) => string;
    };

export interface EntityAdapter<
  TEntity extends BaseEntity<TMetadata>,
  TMetadata = Record<string, unknown>,
> {
  entityType: string;

  /**
   * One declarative sentence describing what this entity type is. This is the
   * data the model reads to select `entityType`, replacing hardcoded example
   * phrasings in system instructions. Required: every type must define itself.
   */
  purpose: string;

  schema: EntitySchema<TEntity>;

  // Convert entity to markdown content (may include frontmatter for entity-specific fields)
  /**
   * The stored document for an entity. `form` is the stored form the store
   * writes (docs/external-plugin-authoring.md, The stored format); a type that reads two forms
   * writes this one, and every other type ignores it.
   */
  toMarkdown(entity: TEntity): string;

  // Extract entity-specific fields from markdown
  // Returns Partial<TEntity> as core fields come from database
  fromMarkdown(markdown: string): Partial<TEntity>;

  // Extract metadata from entity for search/filtering - now strongly typed
  extractMetadata(entity: TEntity): TMetadata;

  /**
   * What the entity is called where it is shown, when its title lives
   * somewhere other than a metadata title (a body heading, say).
   */
  displayTitle?(entity: TEntity): string | undefined;

  // Parse frontmatter metadata from markdown
  parseFrontMatter<TFrontmatter>(
    markdown: string,
    schema: { parse(data: unknown): TFrontmatter },
  ): TFrontmatter;

  // Generate frontmatter for markdown
  generateFrontMatter(entity: TEntity): string;

  /**
   * Optional: groups of header keys that stand for one another across a
   * type's stored forms (a nested `source` and its flat `sourceRef` and
   * `sourceLabel`): a write that states one group's keys in place of
   * another's puts them where the replaced document held those.
   */
  headerKeyPlaces?: readonly (readonly string[])[];

  /**
   * Optional: header keys the type's next stored form states in its body
   * (docs/external-plugin-authoring.md, The stored format). Once the store writes that form, a key
   * a file states in its header is never carried back into the header,
   * even where a frontmatter extension names it.
   */
  bodyFieldKeys?: readonly string[];

  /**
   * Optional: the body fields an editor edits beside the header, as it
   * presents them: fields the stored form keeps in its body that are
   * fields, not writing. Each is among bodyFieldKeys; the type's own
   * reading and writing of a document moves them between it and metadata.
   */
  bodyFieldsSchema?: z.ZodObject<z.ZodRawShape>;

  /** Optional: Zod schema for frontmatter fields. Used by Studio config generation. */
  frontmatterSchema?: z.ZodObject<z.ZodRawShape>;

  /**
   * Optional: the frontmatter fields the type writes itself, when they are
   * more than the frontmatter it presents: a declared type whose metadata
   * holds fields its class kept out of the file presents the class's
   * header, and still writes, or leaves out, every field its metadata
   * names. The serializer keeps from the source only fields neither names.
   */
  writtenFrontmatterSchema?: z.ZodObject<z.ZodRawShape>;
  /**
   * The header is what a codec writes, not a schema the type states: the
   * registry cannot check it when the type registers, so each write is
   * checked instead.
   */
  headerWrittenByCodec?: boolean;

  /**
   * Optional: fields a creator may state that the type does not store, such
   * as where a deck's slides break. The brain's create tool takes them with
   * the editable fields; nothing updates them.
   */
  createFieldsSchema?: z.ZodObject<z.ZodRawShape>;

  /** Optional: Declares this entity type is a singleton (one file, e.g., identity/identity.md). Used by Studio to generate files collection. */
  isSingleton?: boolean;

  /** Optional: Whether this entity has a free-form markdown body below frontmatter. Defaults to true. When false, Studio omits the body widget. */
  hasBody?: boolean;

  /** Returns a markdown body template with section headings for this entity type. Empty string for free-form entities. */
  getBodyTemplate(): string;

  /** Optional: Declares that this entity type supports cover images via coverImageId in frontmatter */
  supportsCoverImage?: boolean;

  /**
   * Optional: the type's metadata is its frontmatter. Reads hand back the
   * body as `content` and the decoded frontmatter as `metadata`, so
   * frontmatter an update carries in its content is a write — a cover or a
   * social card recorded by id — and the metadata follows it.
   */
  metadataFromFrontmatter?: boolean;

  /**
   * Optional, with `metadataFromFrontmatter`: reads hand back the stored
   * document as `content`, its header included, not the body alone. What
   * such a type is handed to write is that document.
   */
  contentIsDocument?: boolean;

  /**
   * Optional: the `metadata.status` values that count as published for
   * `publishedOnly` queries (production site builds). Declaring this makes the
   * list exact — entities without a status are NOT published. When absent, the
   * default lifecycle semantics apply: status `published`, `active`, or no
   * status at all.
   */
  publishedStatuses?: string[];

  /**
   * Optional: the `metadata.status` values that do NOT count as published,
   * for a type whose records are published unless they are, such as a
   * document still rendering or one that failed. Every other status, and no
   * status at all, counts as published. `publishedStatuses` wins when both
   * are declared.
   */
  unpublishedStatuses?: string[];

  /**
   * Optional: the type is found by the text read from its stored file, not
   * by its content, which for an asset-backed type is the file's reference.
   * Only an asset-backed type declares it.
   */
  readText?: EntityTextReader;

  /**
   * Optional: how a record reads to a person it is shared with. Ordinary
   * content needs no declaration; a type whose records must never be shared
   * says why.
   */
  reader?: EntityReaderDeclaration;

  /** Optional: Extract coverImageId from entity content/frontmatter */
  getCoverImageId?(entity: TEntity): string | undefined;

  /**
   * Optional: titles for the folders a nested id stands in, one per segment
   * above its own, outermost first; undefined where the entity does not know
   * a folder's title. A book section names its parts by its headings.
   */
  getFolderTitles?(entity: Pick<TEntity, "content">): Array<string | undefined>;

  /**
   * Optional: build the markdown content and metadata for a queued-generation stub.
   * When undefined, this entity type does not support prompt-based queued creation
   * via system_create; the tool will reject the call rather than silently degrade.
   * The returned metadata must satisfy this entity's metadata schema (with
   * status set to "generating"); central code only stamps id/timestamps/visibility.
   */
  buildStub?(input: { id: string; title: string }): {
    content: string;
    metadata: TMetadata;
  };
}

/**
 * Sort field specification for multi-field sorting
 */
export interface SortField {
  /** Field to sort by - "created", "updated", or a metadata field name */
  field: string;
  /** Sort direction */
  direction: "asc" | "desc";
  /** Sort NULL values before non-NULL values (default: false / SQLite default) */
  nullsFirst?: boolean;
  /** Sort NULL values after non-NULL values, whatever the direction */
  nullsLast?: boolean;
}

/**
 * List entities options
 * Generic over metadata type for type-safe filtering
 */
/**
 * How entities are read. An asset-backed record is read as stored: its
 * content is the asset reference, and its bytes are read separately.
 */
export interface EntityReadOptions {
  /** Cooperative boundary checks, not proof of remote SQL cancellation. */
  signal?: AbortSignal;
}

export interface ListOptions<
  TMetadata = Record<string, unknown>,
> extends EntityReadOptions {
  limit?: number;
  offset?: number;
  /** Multi-field sorting - supports system fields (created, updated) and metadata fields */
  sortFields?: SortField[];
  filter?: {
    // Typed metadata filter - partial match on metadata fields
    metadata?: Partial<TMetadata>;
    /** String metadata fields that start with a prefix, e.g. `{ slug: "book/" }`: an index range on an indexed field. */
    metadataPrefix?: Record<string, string> | undefined;
    /** Literal substring search through serialized content, including frontmatter. */
    contentContains?: string | undefined;
    /** Exact visibility, intersected with visibilityScope rather than widening it. */
    visibility?: ContentVisibility | undefined;
    visibilityScope?: ContentVisibility | undefined;
  };
  /** Filter to only entities with metadata.status = "published" */
  publishedOnly?: boolean;
  source?: SourceReadOption;
}

/**
 * Hand back each record's content as stored: the markdown document, its
 * frontmatter included, as an editor edits it. A declared type's ordinary
 * reads carry its body alone; every other type reads the same either way.
 */
export type SourceReadOption = boolean | undefined;

/**
 * A query's meaning as another brain embedded it: the vector of exactly
 * the words searched, with the model, size and prompt revision that made it.
 */
export interface SearchQueryVector {
  /** Canonical `provider:model`. */
  model: string;
  dimensions: number;
  promptRevision: number;
  values: number[];
}

/**
 * Search options
 */
export interface SearchOptions extends EntityReadOptions {
  limit?: number;
  offset?: number;
  types?: string[];
  excludeTypes?: string[];
  sortBy?: "relevance" | "created" | "updated";
  sortDirection?: "asc" | "desc";
  /** Score multipliers per entity type - applied after initial search */
  weight?: Record<string, number>;
  visibilityScope?: ContentVisibility | undefined;
  /** Include queued/failed generation stubs in search results (default: false) */
  includeUngenerated?: boolean;
  /** Only entities their type counts as published, as for published-only listings (default: false) */
  publishedOnly?: boolean;
  /** Minimum relevance score to return. Omit for no score cutoff. */
  minScore?: number;
  /**
   * The query's vector, made elsewhere. Compared directly, with no
   * embedding call, when it is of this brain's model, size and prompt
   * revision and holds that many finite numbers; otherwise the query is
   * embedded as usual. The query's words are matched either way.
   */
  vector?: SearchQueryVector | undefined;
}

export type ProjectionSourceRole =
  "canonical" | "primary" | "secondary" | "supporting" | "ambient" | "excluded";

/**
 * Configuration for entity type registration
 */
export interface EntityTypeConfig {
  /** Plugin-owned semantic role, defaulting to content. System types cannot contribute to groupings. */
  classification?: EntityTypeClassification;
  /** Score multiplier for search results (default: 1.0) */
  weight?: number;
  /** Whether to generate embeddings for this entity type (default: true).
   *  Set to false for entity types with non-textual content (e.g., images). */
  embeddable?: boolean;
  /** Whether to index serialized content in full-text search (default: true).
   *  Set to false for binary entity types. Mutations remove stale FTS rows. */
  fullTextSearchable?: boolean;
  /** Whether a search that names no entity types includes this type (default: true).
   *  Set to false for entities derived from the brain's own answers, so they are
   *  not retrieved as sources; a search naming the type still finds them, and
   *  raw-distance search is unaffected. */
  includeInBroadSearch?: boolean;
  /** Binary storage policy. Absence means text content. */
  binaryStorage?: "data-url" | "asset";
  /**
   * The largest one record's bytes may be, for an asset-backed type that
   * keeps larger files than the default: its mirrored files are imported up
   * to this size. Unset, the importer's default applies.
   */
  assetMaxBytes?: number;
  /**
   * How a text type's records are stored as files: markdown (the default),
   * or YAML, for a type whose record is data with no body; its files are
   * YAML once the store writes the next form (docs/external-plugin-authoring.md, The stored format).
   */
  storage?: StorageFormat;
  /** Default system_list order, applied by the entity service before pagination. */
  defaultSort?: SortField[];
  /** Accepts upload text extraction through system_create extract-markdown. */
  markdownImport?: boolean;
  /**
   * Whether the type's records are written to the content repo as files
   * (default: true). False for records that must never leave the database,
   * such as a copy of another brain's entity: no file is written for one,
   * no file is read as one, and its having no file is never a deletion.
   */
  contentRepo?: boolean;
  /**
   * What happens to a deleted record's file in the content repo's history:
   * kept (the default), or purged, for records whose deletion is a promise
   * to the people they came from. A purged type's deleted files are taken
   * out of every commit, locally and on the remote, in a daily batch.
   */
  deletedHistory?: "kept" | "purged";
  /**
   * Frontmatter keys this type no longer owns. Stored entities may still
   * carry them: they are read past, never written back, and removed from
   * stored content by `rewriteRetiredFields`.
   */
  retiredFields?: readonly string[];
  /**
   * Retired keys whose stored value the type still reads, moving it to its
   * new field when it parses. Unlike `retiredFields` they reach the parser;
   * like them they are never written back and are rewritten on start.
   */
  translatedFields?: readonly string[];
  /**
   * The type's own minimum action policy, from whoever registers it. It
   * tightens wildcard defaults without relaxing stricter rules, including
   * `never`, so an admin-only type stays protected without its bundle's rule.
   * An explicit per-type instance entry still overrides, action by action.
   */
  actionPolicy?: Partial<
    Record<
      "create" | "update" | "delete" | "extract" | "publish",
      "never" | "admin" | "trusted" | "public"
    >
  >;
  /** Whether this entity type may be used as source material for derived projections (default: true).
   *  Set to false for projection outputs that would create feedback loops. */
  projectionSource?: boolean;
  /** Default source authority role for derived projections. Entity types own
   *  their durable/source character; consumers may map roles to local policy. */
  projectionSourceRole?: ProjectionSourceRole;
  /**
   * The type this one is contained in, as a book's sections are in their
   * book: a contained entity's id starts with its container's id, it is
   * stored in its container's folder, shown under it, and deleted with it.
   * One level only; a container's own ids are flat.
   */
  containedIn?: string;
  /**
   * Whether the type's schema marks a translatable field, so its entries can
   * have language versions. Read off the effective schema by the registry;
   * a type does not declare it.
   */
  translatable?: boolean;
  /**
   * The group this collection type's members join it through, as posts join
   * a series: a list field on the member named after this type, holding the
   * collection's title, which people choose. Studio shows it as a built-in
   * group, with its members and their count.
   */
  memberGroup?: { label: string; multiple: boolean };
  /**
   * The source types this type's generation uses up, as a refined note uses
   * up the notes it is written from: once what it wrote is saved, the
   * sources of these types are deleted, as the requester and under their
   * delete policy. `system_generate` says so in its confirmation, and
   * refuses a source of any other type. Sources of an unlisted type are
   * kept. Absent, a generation keeps every source.
   */
  consumesSources?: readonly string[];
  /**
   * Whether a record of this type must belong somewhere: where at least one
   * grouping applies to the type, every create and update is refused unless
   * the record carries a value in one of them. A brain with no grouping for
   * the type asks nothing more, and the placeholder of a generation, queued
   * or failed, is exempt. Absent, a record may float free.
   */
  requiresGroupingMembership?: boolean;
  /**
   * The one visibility every record of this type has, for a type whose
   * readers are part of what it is: the brain's public identity is always
   * public, the grouping definitions always shared. A create or update at
   * any other is refused, and Studio offers no visibility choice for it.
   * Absent, each record has its own.
   */
  fixedVisibility?: ContentVisibility;
  /** Publish semantics for status-bearing entity types. Statuses listed here
   *  represent publication commitment/execution states and require the
   *  `publish` entity action when entered or modified. */
  publish?: {
    publishStatuses: string[];
    /**
     * Fields an entry must fill before it is queued or published. A draft
     * may leave them empty; the publishing plugin refuses until it does not.
     */
    requiredFields?: string[] | undefined;
  };
}

/**
 * Core entity service interface for read-only operations
 * Used by core plugins that need entity access but shouldn't modify entities
 */
export interface GetEntityRequest extends EntityReadOptions {
  entityType: string;
  id: string;
  /**
   * Optional visibility scope. Undefined fails closed to "public" — callers
   * with elevated access must opt up explicitly.
   */
  visibilityScope?: ContentVisibility | undefined;
  /** Only an entity its type counts as published, as for published-only listings. */
  publishedOnly?: boolean | undefined;
  source?: SourceReadOption;
}

export type GetEntityRawRequest = GetEntityRequest;

export interface ProjectionOwnedEntityRequest {
  entityType: string;
  id: string;
}

export interface ListEntitiesRequest {
  entityType: string;
  options?: ListOptions | undefined;
}

export interface QueryEntityHierarchyRequest {
  entityType: string;
  /** Null/omitted means the collection root; segments identify stored identity. */
  prefix?: EntityIdPathInput | null | undefined;
  /** Search matching entries throughout the prefix; no folder rows in this mode. */
  includeDescendants?: boolean | undefined;
  /** Omitted fails closed to public, including folder names and counts. */
  visibilityScope?: ContentVisibility | undefined;
  limit?: number | undefined;
  offset?: number | undefined;
  sortFields?: SortField[] | undefined;
  filter?:
    | {
        metadata?: Record<string, unknown> | undefined;
        contentContains?: string | undefined;
        visibility?: ContentVisibility | undefined;
      }
    | undefined;
  signal?: AbortSignal | undefined;
  source?: SourceReadOption;
}

export interface EntityHierarchyPage {
  prefix: EntityIdPath | null;
  folders: Array<{
    path: EntityIdPath;
    name: string;
    descendantCount: number;
  }>;
  /** Only direct children, with derived paths kept outside durable entity data. */
  entities: Array<{ entity: BaseEntity; path: EntityIdPath }>;
  offset: number;
  totalEntities: number;
}

export interface CountEntitiesRequest {
  entityType: string;
  options?: Pick<ListOptions, "publishedOnly" | "filter"> | undefined;
}

export interface CreateEntityRequest<T extends BaseEntity> {
  entity: EntityInput<T>;
  /** Staged bytes published in the same transaction as their entity reference. */
  stagedAsset?: StagedAsset | undefined;
  options?: CreateEntityOptions | undefined;
}

export interface CreateEntityFromMarkdownRequest {
  input: CreateEntityFromMarkdownInput;
  options?: CreateEntityOptions | undefined;
}

export interface UpdateEntityRequest<T extends BaseEntity> {
  entity: T;
  /** Staged bytes published in the same transaction as their entity reference. */
  stagedAsset?: StagedAsset | undefined;
  options?: UpdateEntityOptions | undefined;
}

/** Native-only atomic same-type, same-visibility update and removal.
 * Both revisions must come from admitted write snapshots. The source is
 * removed only when the destination and both journals commit with it.
 */
export interface FoldEntityRequest<T extends BaseEntity = BaseEntity> {
  source: { entityType: string; id: string; expectedRevision: string };
  targetRevision: string;
  entity: T;
  options?: Omit<
    UpdateEntityOptions,
    "conditionalWrite" | "expectedContentHash"
  >;
}

/**
 * Give an entity another id and keep everything else about it: one change,
 * never a delete and a create. The new id must be free.
 */
export interface RenameEntityRequest {
  entityType: string;
  id: string;
  newId: string;
  options?:
    | (Pick<EntityJobOptions, "eventContext" | "persistenceOrigin"> & {
        /** Rename only while the stored entity still has this content hash. */
        expectedContentHash?: string | undefined;
      })
    | undefined;
}

export interface RenameEntityResult {
  renamed: boolean;
  /** Why nothing was renamed: the stored version is not the one named. */
  skipReason?: "content-conflict";
}

export interface DeleteEntityRequest {
  entityType: string;
  id: string;
  options?:
    | (Pick<EntityJobOptions, "eventContext" | "persistenceOrigin"> & {
        /** Delete only while the stored entity still has this content hash; false otherwise. */
        expectedContentHash?: string | undefined;
      })
    | undefined;
}

export interface UpsertEntityRequest<T extends BaseEntity> {
  entity: T;
  /** Staged bytes published in the same transaction as their entity reference. */
  stagedAsset?: StagedAsset | undefined;
  /** Conditional upserts never fall through from a raced create to update. */
  options?:
    | (EntityJobOptions &
        Pick<UpdateEntityOptions, "conditionalWrite" | "replaceInstance">)
    | undefined;
}

export interface EntitySearchRequest {
  query: string;
  options?: SearchOptions | undefined;
}

export interface SearchWithDistancesRequest {
  query: string;
  /** Only these entity types; empty or omitted includes all types. */
  types?: string[] | undefined;
  /** Only results at most this cosine distance from the query. */
  maxDistance?: number | undefined;
}

export interface SemanticEntityReference {
  entityId: string;
  entityType: string;
}

export interface NearestToEntityRequest {
  /** The entity whose stored embedding the others are measured from. */
  origin: SemanticEntityReference;
  /** Entity types to consider; the origin itself is never returned. */
  types: string[];
  /** Only entries at most this cosine distance from the origin. */
  maxDistance?: number | undefined;
  limit?: number | undefined;
  /** Undefined fails closed to public-only visibility, origin included. */
  visibilityScope?: ContentVisibility | undefined;
  /** Only entries their type counts as published, as for published-only listings. */
  publishedOnly?: boolean | undefined;
  /**
   * Carry each entry's metadata, so a caller that needs only its fields
   * loads no entry: a theme page reads up to thousands of neighbours.
   */
  includeMetadata?: boolean | undefined;
}

/** An entity near another, closest first. */
export interface NearestEntity {
  entityId: string;
  entityType: string;
  distance: number;
  /** Present when the request asked for it. */
  metadata?: Record<string, unknown>;
}

export interface ProjectSemanticSpaceRequest {
  /** Entity types to include as projected points. Empty or omitted includes all types. */
  types?: string[];
  /**
   * Only these entities, when given: a bounded map reads a few hundred
   * vectors instead of the whole corpus. Unknown or invisible ones are skipped.
   */
  entities?: SemanticEntityReference[];
  /** Optional entity used as the semantic origin. Missing origins fall back to the point centroid. */
  origin?: SemanticEntityReference;
  /** Include pairwise neighbors at or below this cosine distance. */
  maxNeighborDistance?: number;
  /** Undefined fails closed to public-only visibility. */
  visibilityScope?: ContentVisibility | undefined;
}

export interface SemanticSpacePoint extends SemanticEntityReference {
  /** Coordinates on the first two principal components of the semantic space. */
  coordinates: [number, number];
  /** Cosine distance from the requested origin or the fallback centroid. */
  distanceToOrigin: number;
}

export interface SemanticSpaceNeighbor {
  source: SemanticEntityReference;
  target: SemanticEntityReference;
  distance: number;
}

export type SemanticSpaceOrigin =
  ({ kind: "entity" } & SemanticEntityReference) | { kind: "centroid" };

export interface SemanticSpaceDistanceRange {
  min: number;
  max: number;
}

export interface SemanticSpaceProjection {
  origin: SemanticSpaceOrigin;
  points: SemanticSpacePoint[];
  neighbors: SemanticSpaceNeighbor[];
  /** Observed origin-distance extent for projection-independent scaling. */
  distanceRange: SemanticSpaceDistanceRange;
}

/**
 * Context passed to all DataSource operations
 * Contains internal state that should not be mixed with user query parameters
 */
export interface BaseDataSourceContext {
  /**
   * Whether to filter to only published/complete content
   * Set by site-builder: true for production, false for preview
   */
  publishedOnly?: boolean;

  /**
   * Scoped entity service that auto-applies publishedOnly filter
   * Datasources should use this instead of their injected entityService
   * to ensure consistent filtering behavior across environments
   */
  entityService: EntityServiceClient;
}

export type DataSourceSchema<T> = z.ZodType<T, unknown>;

/**
 * DataSource Interface
 *
 * Provides data for templates through fetch, generate, or transform operations.
 * DataSources are registered in the DataSourceRegistry and referenced by templates
 * via their dataSourceId property.
 */
/** Runtime-only, read-only access for caller-bound generation. */
export interface DataSourceGenerationContext {
  readonly visibilityScope: ContentVisibility;
  readonly signal?: AbortSignal;
  getEntity(entityType: string, id: string): Promise<BaseEntity | null>;
  search(
    query: string,
    options?: Pick<SearchOptions, "limit" | "weight">,
  ): Promise<SearchResult[]>;
}

export interface DataSource {
  /**
   * Unique identifier for this data source
   */
  id: string;

  /**
   * The name another package's data source reads this one by:
   * `<package name>:<local id>`. Set for a declared source, whatever
   * scope its id is registered under.
   */
  publicId?: string | undefined;

  /**
   * Human-readable name for this data source
   */
  name: string;

  /**
   * Optional description of what this data source provides
   */
  description?: string;

  /**
   * Optional: Fetch existing data
   * Used by data sources that aggregate or retrieve data (e.g., dashboard stats, API data)
   * DataSources validate output using the provided schema
   * @param query - Query parameters for fetching data
   * @param outputSchema - Schema for validating output data
   * @param context - Context with environment
   */
  fetch?: <T>(
    query: unknown,
    outputSchema: z.ZodSchema<T>,
    context: BaseDataSourceContext,
  ) => Promise<T>;

  /**
   * Optional: Generate new content
   * Used by data sources that create content (e.g., AI-generated content, reports)
   */
  generate?: <T>(
    request: unknown,
    schema: z.ZodSchema<T>,
    signal?: AbortSignal,
  ) => Promise<T>;

  /**
   * Opt-in scoped generation. All content reads must use this runtime context,
   * not ambient entity services/caches. Never fall back to generate().
   */
  generateScoped?: <T>(
    request: unknown,
    schema: z.ZodSchema<T>,
    context: DataSourceGenerationContext,
  ) => Promise<T>;

  /**
   * Optional: Transform content between formats
   * Used by data sources that convert content (e.g., markdown to HTML, data formatting)
   */
  transform?: <T>(
    content: unknown,
    format: string,
    schema: z.ZodSchema<T>,
  ) => Promise<T>;
}

/**
 * DataSource capabilities for discovery and validation
 */
export interface DataSourceCapabilities {
  canFetch: boolean;
  canGenerate: boolean;
  canTransform: boolean;
}

export interface ICoreEntityService {
  /**
   * Stream a published asset's chunks in order. A reference is not access:
   * a caller that serves the bytes reads the owning entity at its own scope
   * first and opens only that entity's reference.
   */
  openAsset(ref: AssetRef): Promise<AsyncIterable<Uint8Array>>;
  /** A published asset's whole bytes, under the same rule as `openAsset`. */
  readAsset(ref: AssetRef): Promise<Uint8Array>;
  /** A published asset's header, or null when it is not published. */
  statAsset(ref: AssetRef): Promise<AssetStat | null>;
  /**
   * What is known of the text read from an entry's file: nothing for an
   * entry its type does not find by its file's text. Read the entry at the
   * caller's scope first: the text is the file's, and so is access to it.
   */
  fileTextOf(
    entity: Pick<BaseEntity, "entityType" | "contentHash" | "metadata">,
  ): Promise<EntityReadText | undefined>;

  // Read-only operations. Without a schema these return the registered
  // BaseEntity view; pass the entity schema you own to get a parsed,
  // proven T instead of asserting one.
  getEntity(request: GetEntityRequest): Promise<BaseEntity | null>;
  getEntity<T extends BaseEntity>(
    request: GetEntityRequest,
    schema: EntitySchema<T>,
  ): Promise<T | null>;

  /**
   * Get entity without content resolution (raw)
   * Used internally to avoid recursion when resolving image references
   */
  getEntityRaw(request: GetEntityRawRequest): Promise<BaseEntity | null>;
  getEntityRaw<T extends BaseEntity>(
    request: GetEntityRawRequest,
    schema: EntitySchema<T>,
  ): Promise<T | null>;

  listEntities(request: ListEntitiesRequest): Promise<BaseEntity[]>;
  listEntities<T extends BaseEntity>(
    request: ListEntitiesRequest,
    schema: EntitySchema<T>,
  ): Promise<T[]>;

  /** Immediate folders and paginated direct children; no filesystem interpretation. */
  queryEntityHierarchy(
    request: QueryEntityHierarchyRequest,
  ): Promise<EntityHierarchyPage>;

  queryGroupingCatalog(
    request: QueryGroupingCatalogRequest,
  ): Promise<EntityGroupingCatalog>;
  queryGroupingMembers(
    request: QueryGroupingMembersRequest,
  ): Promise<EntityGroupingMembers>;
  queryGroupingUsage(
    request: QueryGroupingUsageRequest,
  ): Promise<EntityGroupingUsage>;

  search(request: EntitySearchRequest): Promise<SearchResult<BaseEntity>[]>;
  search<T extends BaseEntity>(
    request: EntitySearchRequest,
    schema: EntitySchema<T>,
  ): Promise<SearchResult<T>[]>;

  /**
   * A query's vector as this brain's search embeds it, with the model
   * that made it, to send to another brain beside the query; none when the
   * brain indexes no meaning.
   */
  embedSearchQuery(query: string): Promise<SearchQueryVector | undefined>;

  /** Return embedded entities with raw cosine distance to a query. */
  searchWithDistances(
    request: SearchWithDistancesRequest,
  ): Promise<Array<{ entityId: string; entityType: string; distance: number }>>;

  /**
   * Visible entities of the given types nearest an entity's stored embedding,
   * closest first, by raw cosine distance. It reads one vector and asks the
   * store for the rest, so it costs no API call and stays linear.
   */
  nearestToEntity(request: NearestToEntityRequest): Promise<NearestEntity[]>;

  /** Project visible entities into a provider-independent semantic space. */
  projectSemanticSpace(
    request: ProjectSemanticSpaceRequest,
  ): Promise<SemanticSpaceProjection>;

  // Entity type information
  getEntityTypes(): string[];
  hasEntityType(type: string): boolean;

  // Entity counts
  countEntities(request: CountEntitiesRequest): Promise<number>;
  /**
   * Group counts by entity type. Fails closed: undefined visibilityScope
   * filters to public-only counts so aggregate reports cannot reveal
   * non-public entity existence.
   */
  getEntityCounts(
    visibilityScope?: ContentVisibility,
  ): Promise<Array<{ entityType: string; count: number }>>;

  /** Get configuration for a specific entity type */
  getEntityTypeConfig(type: string): EntityTypeConfig;

  /**
   * The extension a text type's files take in the form this store writes:
   * `.yaml` for a YAML type once it writes the next form, else `.md`.
   */
  fileExtension(type: string): ".md" | ".yaml";

  /** Get weight map for all registered entity types with non-default weights */
  getWeightMap(): Record<string, number>;
}

/** One visibility-scoped, mixed-type member page. */
export interface EntityGroupingMembers {
  entities: BaseEntity[];
  total: number;
}

/** A single document owner refreshes in-memory grouping contracts before use. */
export interface EntityGroupingSource {
  readonly entityType: string;
  /** Read-only with respect to persistence: never mutate entities or reproject. */
  ensureCurrent(options?: { afterWrite?: boolean }): Promise<void>;
}

/**
 * Entity service interface for managing brain entities
 */
export interface IEntitiesNamespace {
  registerGroupingSource(source: EntityGroupingSource): void;
  ensureGroupingsCurrent(): Promise<void>;
  /** Preflight a complete replacement set without modifying active schemas. */
  validateGroupings(groupings: readonly EntityGrouping[]): void;
  /** Atomically replace declarations; observers may recheck retained fields. */
  replaceGroupings(
    groupings: readonly EntityGrouping[],
    options?: { reprojectExisting?: boolean },
  ): void;
  registerGrouping(grouping: EntityGrouping): void;
  getGroupings(): EntityGrouping[];
  /** Whether this type participates in any declared grouping. */
  isGroupingContributor(type: string): boolean;
  /** Register a new entity type with schema and adapter */
  register<TEntity extends BaseEntity>(
    entityType: string,
    schema: EntitySchema<TEntity>,
    adapter: EntityAdapter<TEntity>,
    config?: EntityTypeConfig,
  ): void;

  /**
   * Get the adapter for an entity type.
   *
   * Returns the structural `EntityAdapter<BaseEntity>` view — namespace
   * consumers don't narrow by entity type. For typed access tied to a
   * specific `TEntity`, use the underlying `EntityRegistry.getAdapter<T>`
   * directly (see `entity-serializer.ts`).
   */
  getAdapter(entityType: string): EntityAdapter<BaseEntity> | undefined;

  /** Extend an adapter's frontmatterSchema with additional fields */
  extendFrontmatterSchema(
    type: string,
    extension: z.ZodObject<z.ZodRawShape>,
  ): void;

  /** Get effective frontmatter schema (base + extensions) for an entity type */
  getEffectiveFrontmatterSchema(
    type: string,
  ): z.ZodObject<z.ZodRawShape> | undefined;

  /** Update an existing entity */
  update<TEntity extends BaseEntity>(
    entity: TEntity,
  ): Promise<{ entityId: string; jobId: string }>;

  /** Register a data source for dynamic content */
  registerDataSource(dataSource: DataSource): void;

  /** Register plugin-owned validation that runs before create/update persistence. */
  registerPersistValidator(
    entityType: string,
    validator: PersistValidator,
  ): void;

  /** Register a create interceptor for this plugin's entity type */
  registerCreateInterceptor(
    entityType: string,
    interceptor: CreateInterceptor,
  ): void;

  /** Register the check a create of this plugin's entity type passes before it is confirmed */
  registerCreateCheck(entityType: string, check: CreateCheck): void;

  /**
   * Register how system_generate queues this plugin's entity type's
   * generation, so the job carries the caller's authority.
   */
  registerGenerationEnqueuer(
    entityType: string,
    enqueuer: GenerationEnqueuer,
  ): void;

  /** Register a raw-upload durable save handler for this plugin's entity type */
  registerUploadSaveHandler(registration: UploadSaveHandlerRegistration): void;

  /** Look up the registered upload-save handler claiming a media type */
  getUploadSaveHandler(
    mediaType: string,
  ): UploadSaveHandlerRegistration | undefined;
}

export interface EmbeddingBackfillResult {
  queued: number;
  skipped: number;
}

export interface EmbeddingFailureReference {
  entityId: string;
  entityType: string;
  contentHash: string;
}

export interface EmbeddingIndexStats {
  missingEmbeddings: number;
  staleEmbeddings: number;
  failedEmbeddings: number;
  /** Entities whose type generates embeddings (non-embeddable types excluded). */
  embeddableEntities: number;
  /** Embeddable entities whose embedding is present and current. */
  embeddedEntities: number;
}

export interface IndexReadinessOptions {
  /** Stop polling after this duration. Omit for an owning runtime monitor. */
  timeoutMs?: number;
  intervalMs?: number;
  /** Cancels readiness polling when the owning runtime shuts down. */
  signal?: AbortSignal;
}

export interface IndexReadinessStatus extends EmbeddingIndexStats {
  ready: boolean;
  degraded: boolean;
  activeEmbeddingJobs: number;
}

/**
 * The entity-service surface ordinary plugins receive. A real interface
 * rather than Omit<EntityService, ...>: mapped types collapse overloaded
 * methods (like the schema-taking reads) down to one signature.
 */
export interface EntityServiceClient extends ICoreEntityService {
  /** Internal sharing bridge; ordinary entity reads never accept grants. */
  sharingTarget(
    record: SharingRecord,
    prepare?: boolean,
  ): Promise<EntitySharingTarget | null>;
  readGrantedEntity(grant: EntitySharingTarget): Promise<BaseEntity | null>;
  /** Compare just the supplied reader-visible projections, not the source index. */
  textSimilarity(
    query: string,
    documents: readonly EmbeddingDocument[],
    signal: AbortSignal,
    authorizeBatch: () => Promise<boolean>,
  ): Promise<number[] | undefined>;
  /** Durably stage bytes for one later create, update or upsert to publish. */
  stageAsset(
    source: AssetSource,
    options?: StageAssetOptions,
  ): Promise<StagedAsset>;
  /** Discard a staged upload no mutation will publish; a published asset stays. */
  discardStagedAsset(asset: StagedAsset): Promise<void>;
  /** Visibility-scoped read and revision for atomic conditional writes. */
  getEntityWriteSnapshot(
    request: GetEntityRequest,
  ): Promise<EntityWriteSnapshot | null>;
  /** Local admission state; grouping endpoints must not serve partial bootstrap results. */
  areGroupingsReady(): boolean;
  /** Refresh definitions and start missing scans outside write transactions. */
  ensureGroupingsReady(): Promise<boolean>;
  /** Internal source-authority check used by persistence integrations. */
  isProjectionOwnedEntity(
    request: ProjectionOwnedEntityRequest,
  ): Promise<boolean>;
  /** Release a retired rule's entity ownership without deleting its content. */
  releaseProjectionOwnership(
    request: ProjectionOwnedEntityRequest,
  ): Promise<void>;

  // Durable entity-to-directory export coordination
  listPendingEntityExports(): Promise<EntityExportIntent[]>;
  hasPendingEntityExports(): Promise<boolean>;
  acknowledgeEntityExports(
    request: AcknowledgeEntityExportsRequest,
  ): Promise<number>;

  // Callback-scoped bulk mutation coordination
  runBulkMutation<TResult>(
    input: BulkMutationInput,
    mutation: () => Promise<TResult>,
  ): Promise<TResult>;

  // Mutations
  createEntity<T extends BaseEntity>(
    request: CreateEntityRequest<T>,
  ): Promise<EntityMutationResult>;
  createEntityFromMarkdown(
    request: CreateEntityFromMarkdownRequest,
  ): Promise<EntityMutationResult>;
  updateEntity<T extends BaseEntity>(
    request: UpdateEntityRequest<T>,
  ): Promise<EntityMutationResult>;
  deleteEntity(request: DeleteEntityRequest): Promise<boolean>;
  /**
   * Delete every stored row of a type no plugin registers any more, with its
   * search index, embeddings and files. Refuses a registered type.
   */
  purgeEntityType(entityType: string): Promise<number>;
  foldEntity(request: FoldEntityRequest): Promise<EntityMutationResult>;
  renameEntity(request: RenameEntityRequest): Promise<RenameEntityResult>;
  getEntityMutationReceipt(
    key: EntityMutationReceiptKey,
  ): Promise<EntityMutationReceipt | null>;
  applyEntityMutationOnce(
    request: ApplyEntityMutationOnceRequest,
  ): Promise<EntityMutationReceipt>;
  upsertEntity<T extends BaseEntity>(
    request: UpsertEntityRequest<T>,
  ): Promise<EntityMutationResult & { created: boolean }>;
  storeEmbedding(data: StoreEmbeddingData): Promise<void>;
  reconcileProjectionTargets(
    targets: readonly ProjectionChangedTarget[],
  ): Promise<void>;
  backfillMissingEmbeddings(): Promise<EmbeddingBackfillResult>;
  /** Ask once for a reading of every file an entry is found by that has none. */
  backfillMissingReads(): Promise<{ queued: number }>;
  /**
   * The text an entry is found by: its content, or for a type found by its
   * file's text, the text read from it; nothing when there is none yet.
   */
  searchTextOf(entity: BaseEntity): Promise<string | undefined>;
  /** Rewrite stored entities whose content still carries a retired frontmatter field. */
  rewriteRetiredFields(): Promise<StoredRecordRepair>;
  /**
   * Move records stored before their type was given a fixed visibility to
   * it, each through an ordinary update, so saves and imports are accepted.
   */
  applyFixedVisibility(): Promise<StoredRecordRepair>;
  /** Re-derive declared types' stored metadata from their stored markdown, the metadata column alone. */
  reconcileDeclaredMetadata(): Promise<{ reconciled: number }>;
  /**
   * Rewrite stored rows whose document differs from the form their type
   * writes now, quietly: content and hash only, no event, marked for export.
   */
  rewriteStoredForms(): Promise<StoredFormRewrite>;
  /**
   * Restate one entity with a new body, quietly, as the rewrite on start
   * writes; for a body its codec passes through and something outside it
   * lays out. Nothing when the stored document would not change.
   */
  restateEntity(request: {
    entityType: string;
    id: string;
    body: string;
  }): Promise<RestatedEntity | null>;
  isIndexReady(): boolean;
  getIndexReadinessStatus(): Promise<IndexReadinessStatus>;
  awaitIndexReady(
    options: IndexReadinessOptions,
  ): Promise<IndexReadinessStatus>;

  // Serialization
  serializeEntity(entity: BaseEntity): string;
  deserializeEntity(markdown: string, entityType: string): Partial<BaseEntity>;
  /** The header keys a document holds that its type does not name, as `key` or `parent.key`. */
  unknownFrontmatterKeys(markdown: string, entityType: string): string[];

  // Counts
  countEmbeddings(): Promise<number>;

  // Lifecycle
  initialize(): Promise<void>;

  // Job status
  getAsyncJobStatus(jobId: string): Promise<{
    status: "pending" | "processing" | "completed" | "failed";
    error?: string;
  } | null>;
}

/**
 * The durable bulk-mutation coordination surface, kept out of
 * EntityServiceClient so ordinary plugins cannot reach it by accident.
 *
 * Projection-owning plugins genuinely need it. Publishing it as its own
 * capability makes that dependency explicit and checkable — the alternative
 * was asserting the narrowed client back up to the full EntityService, which
 * also silently re-granted everything else the client omits.
 */
export type DurableBulkMutationCoordinator = Pick<
  EntityService,
  | "prepareDurableBulkMutation"
  | "finalizeDurableBulkMutationEnqueue"
  | "failDurableBulkMutationEnqueue"
  | "runDurableBulkMutationChild"
  | "settleDurableBulkMutationChild"
>;

export interface EntityService extends EntityServiceClient {
  /** Normal web/combined boot only, after initial sync; not an ordinary mutation. */
  reprojectRegisteredGroupings(): Promise<void>;
  // Scheduler-owned projection coordination
  getProjectionStore(): ProjectionStore;
  setProjectionWakeup(wakeup: () => Promise<void>): () => void;

  // Durable bulk mutation coordination
  prepareDurableBulkMutation(
    input: DurableBulkMutationRootInput,
  ): Promise<void>;
  finalizeDurableBulkMutationEnqueue(operationId: string): Promise<void>;
  failDurableBulkMutationEnqueue(operationId: string): Promise<void>;
  runDurableBulkMutationChild<TResult>(
    input: DurableBulkMutationChildInput,
    mutation: () => Promise<TResult>,
  ): Promise<TResult>;
  settleDurableBulkMutationChild(
    input: SettleDurableBulkMutationChildInput,
  ): Promise<boolean>;
  recoverProjectionBatches(
    readRoot: ProjectionBatchRootReader,
  ): Promise<ProjectionBatchRecoveryResult>;
}

/**
 * Entity Registry interface for managing entity types and their schemas/adapters
 */
export interface EntityRegistry {
  registerEntityType<
    TEntity extends BaseEntity<TMetadata>,
    TMetadata extends Record<string, unknown> = Record<string, unknown>,
  >(
    type: string,
    schema: UnknownEntitySchema,
    adapter: EntityAdapter<TEntity, TMetadata>,
    config?: EntityTypeConfig,
  ): void;

  /** Remove an entity type after failed plugin registration or shell teardown. */
  unregisterEntityType(type: string): void;

  getSchema(type: string): UnknownEntitySchema;

  getAdapter(type: string): EntityAdapter<BaseEntity>;

  hasEntityType(type: string): boolean;

  validateEntity(type: string, entity: unknown): BaseEntity;

  getAllEntityTypes(): string[];

  /** Get configuration for a specific entity type */
  getEntityTypeConfig(type: string): EntityTypeConfig;

  /** Get weight map for all registered entity types with non-default weights */
  getWeightMap(): Record<string, number>;
  /** Each contained type with the type it is contained in. */
  getContainment(): ReadonlyMap<string, string>;

  registerCreateInterceptor(type: string, interceptor: CreateInterceptor): void;

  getCreateInterceptor(type: string): CreateInterceptor | undefined;

  registerCreateCheck(type: string, check: CreateCheck): void;

  getCreateCheck(type: string): CreateCheck | undefined;

  registerGenerationEnqueuer(type: string, enqueuer: GenerationEnqueuer): void;

  getGenerationEnqueuer(type: string): GenerationEnqueuer | undefined;

  registerUploadSaveHandler(registration: UploadSaveHandlerRegistration): void;

  getUploadSaveHandler(
    mediaType: string,
  ): UploadSaveHandlerRegistration | undefined;

  registerPersistValidator(type: string, validator: PersistValidator): void;

  getPersistValidator(type: string): PersistValidator | undefined;

  /**
   * Extend an adapter's frontmatterSchema with additional fields.
   * Used by plugins to add domain-specific fields (e.g., professional-site adds tagline to profile).
   * Extensions are merged into the effective schema returned by getEffectiveFrontmatterSchema().
   */
  extendFrontmatterSchema(
    type: string,
    extension: z.ZodObject<z.ZodRawShape>,
  ): void;

  registerGroupingSource(source: EntityGroupingSource): void;
  /** Capture preparation state; invoke the guard inside the write transaction. */
  captureGroupingWriteGuard(entityType: string): () => Promise<void>;
  getGroupingSourceType(): string | undefined;
  getPendingGroupingProjections(): GroupingProjectionTarget[];
  completeGroupingProjections(
    targets: readonly GroupingProjectionTarget[],
  ): void;
  /** The source's own entity reads skip refresh to avoid recursion. */
  ensureGroupingsCurrent(
    entityType?: string,
    options?: { afterWrite?: boolean },
  ): Promise<void>;
  /** Preflight a complete replacement set without modifying active schemas. */
  validateGroupings(groupings: readonly EntityGrouping[]): void;
  /** Atomically replace declarations; observers may recheck retained fields. */
  replaceGroupings(
    groupings: readonly EntityGrouping[],
    options?: { reprojectExisting?: boolean },
  ): void;
  registerGrouping(grouping: EntityGrouping): void;
  getGrouping(key: string): EntityGrouping;
  getGroupings(): EntityGrouping[];
  projectMetadata(
    type: string,
    content: string,
    metadata: Record<string, unknown>,
  ): Record<string, unknown>;
  /** Bootstrap projection: an invalid stored value is omitted, never fatal. */
  projectStoredMetadata(
    type: string,
    content: string,
    metadata: Record<string, unknown>,
  ): Record<string, unknown>;
  groupingFields(type: string): string[];
  isGroupingContributor(type: string): boolean;

  /** Registered extension contracts, including their refinements. */
  getFrontmatterExtensions(type: string): readonly FrontmatterSchema[];

  /**
   * Get the effective frontmatter schema for an entity type,
   * with all registered extensions merged in.
   * Returns undefined if the adapter has no frontmatterSchema.
   */
  getEffectiveFrontmatterSchema(
    type: string,
  ): z.ZodObject<z.ZodRawShape> | undefined;

  /**
   * The fields of an entity type's effective frontmatter that callers may
   * set through the brain's create and update tools, typed as the
   * frontmatter types them: every field but those a schema marks as the
   * brain's own record, `studioWidget: "provenance"` or `"hidden"`, the
   * marks by which Studio shows a field read-only or leaves it off its
   * form. Undefined when the type has no frontmatter.
   */
  getEditableFieldsSchema(type: string): z.ZodObject<z.ZodRawShape> | undefined;

  /**
   * The fields a caller may state when creating an entity of this type: its
   * editable fields and those its adapter takes only on create.
   */
  getCreateFieldsSchema(type: string): z.ZodObject<z.ZodRawShape> | undefined;
}

/**
 * Database configuration for entity service
 */
export type { DbConfig as EntityDbConfig } from "@brains/contracts";

/**
 * The read-only projection of the entity service.
 *
 * What a plugin is handed when it has no business writing: analytics reports
 * compute over entities and return a summary. A projection of
 * `ICoreEntityService` rather than a hand-written parallel interface, so a
 * method that changes shape fails to compile here instead of drifting.
 */
export type ReadOnlyEntityService = Pick<
  ICoreEntityService,
  | "getEntity"
  | "getEntityRaw"
  | "listEntities"
  | "search"
  | "searchWithDistances"
  | "getEntityTypes"
  | "hasEntityType"
  | "countEntities"
  | "getEntityCounts"
  | "getEntityTypeConfig"
  | "readAsset"
>;

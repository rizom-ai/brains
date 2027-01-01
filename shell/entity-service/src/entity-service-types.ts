import type {
  AssetRef,
  AssetSource,
  AssetStat,
  StageAssetOptions,
  StagedAsset,
} from "@brains/assets";
import type {
  BaseEntity,
  ContentVisibility,
  EntityContentForm,
  EntityGetter,
  EntityMutationResult,
  EntitySchema,
  EntitySharingTarget,
  EntityUpdater,
  GetEntityRequest,
} from "@brains/contracts";
import type { EmbeddingDocument } from "./embedding-types";
import type { EntityReadText } from "./entity-adapter-types";
import type {
  AcknowledgeEntityExportsRequest,
  EntityExportIntent,
} from "./entity-export-types";
import type {
  EntityGroupingCatalog,
  EntityGroupingUsage,
  QueryGroupingCatalogRequest,
  QueryGroupingMembersRequest,
  QueryGroupingUsageRequest,
} from "./entity-grouping";
import type {
  EntityMutationReceipt,
  EntityMutationReceiptKey,
} from "./entity-mutation-receipt";
import type {
  CountEntitiesRequest,
  EntityHierarchyPage,
  EntitySearchRequest,
  GetEntityRawRequest,
  ListEntitiesRequest,
  NearestEntity,
  NearestToEntityRequest,
  ProjectionOwnedEntityRequest,
  ProjectSemanticSpaceRequest,
  QueryEntityHierarchyRequest,
  SearchQueryVector,
  SearchResult,
  SearchWithDistancesRequest,
  SemanticSpaceProjection,
} from "./entity-read-types";
import type { SharingRecord } from "./entity-sharing";
import type { EntityTypeConfig } from "./entity-type-config";
import type {
  AddFileOriginRequest,
  ApplyEntityMutationOnceRequest,
  CreateEntityFromMarkdownRequest,
  CreateEntityRequest,
  DeleteEntityRequest,
  EntityWriteSnapshot,
  FoldEntityRequest,
  RenameEntityRequest,
  RenameEntityResult,
  RestatedEntity,
  StoreEmbeddingData,
  StoredFormRewrite,
  StoredRecordRepair,
  UpsertEntityRequest,
} from "./entity-write-types";
import type {
  BulkMutationInput,
  DurableBulkMutationChildInput,
  DurableBulkMutationRootInput,
  ProjectionBatchRecoveryResult,
  ProjectionBatchRootReader,
  SettleDurableBulkMutationChildInput,
} from "./projection-batch-contracts";
import type { ProjectionStore } from "./projection-store";
import type { UnkeptTextOptions } from "./unkept-body-text";
import type { ProjectionChangedTarget } from "./schema/projection-state";

export interface ICoreEntityService extends EntityGetter {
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
   * non-public entity existence. Kept targets add the restricted records
   * kept for the reader's groups.
   */
  getEntityCounts(
    visibilityScope?: ContentVisibility,
    keptTargets?: readonly EntitySharingTarget[],
  ): Promise<Array<{ entityType: string; count: number }>>;

  /** Get configuration for a specific entity type */
  getEntityTypeConfig(type: string): EntityTypeConfig;

  /** What an ordinary read returns in content. A source read always returns a document. */
  getEntityReadForm(type: string): EntityContentForm;

  /**
   * The extension a text type's files take in the form this store writes:
   * `.yaml` for a YAML type once it writes the next form, else `.md`.
   */
  fileExtension(type: string): ".md" | ".yaml";

  /** Get weight map for all registered entity types with non-default weights */
  getWeightMap(): Record<string, number>;
}

/** A record's address and the people groups it is kept for, by name. */
export interface RecordWithGroups {
  entityType: string;
  id: string;
  groups: string[];
}

/** The entries to ask about, and the scope of whoever asks. */
export interface ReadableEntriesRequest {
  entries: readonly Pick<BaseEntity, "entityType" | "id">[];
  /** Fails closed, as every read does: none admits public entries alone. */
  visibilityScope: ContentVisibility | undefined;
}

/** One visibility-scoped, mixed-type member page. */
export interface EntityGroupingMembers {
  entities: BaseEntity[];
  total: number;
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

type ArtifactUse = Pick<BaseEntity, "entityType" | "id">;

export interface ArtifactRequest {
  entityType: string;
  id: string;
  visibilityScope: ContentVisibility;
  replacementId?: string;
  /** Resume the readable uses only. Never narrow the deletion check. */
  usesAfter?: ArtifactUse;
}

/** Server-side evidence. A client receives neither revisions nor failure proofs. */
export type ArtifactReview = EntityWriteSnapshot &
  (
    | { kind: "failed"; proof: string; failedAt: number }
    | { kind: "unused"; replacement: EntityWriteSnapshot }
    | {
        kind: "used";
        replacement: EntityWriteSnapshot;
        uses: ArtifactUse[];
        nextAfter?: ArtifactUse;
      }
  );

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
export interface EntityServiceClient extends ICoreEntityService, EntityUpdater {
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
  deleteEntity(request: DeleteEntityRequest): Promise<boolean>;
  /**
   * Delete every stored row of a type no plugin registers any more, with its
   * search index, embeddings and files. Refuses a registered type.
   */
  purgeEntityType(entityType: string): Promise<number>;
  /** Every record that names a people group, whatever its visibility: for the
   * runtime to bring access in line, never for a reader. */
  listRecordsWithGroups(): Promise<RecordWithGroups[]>;
  /**
   * Which of these entries are stored now and within the scope, in one read
   * that fetches no content. One left out is gone, or not theirs to read.
   */
  readableEntries(
    request: ReadableEntriesRequest,
  ): Promise<Pick<BaseEntity, "entityType" | "id">[]>;
  foldEntity(request: FoldEntityRequest): Promise<EntityMutationResult>;
  /**
   * Say that a stored file came from an entry too, such as an image that two
   * notes name by one address: whoever may read any of its entries may read
   * it. A file that came from no entry is on its own, and stays so.
   */
  addFileOrigin(request: AddFileOriginRequest): Promise<void>;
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
  /** Store an embedding; false when its entry no longer holds that text. */
  storeEmbedding(data: StoreEmbeddingData): Promise<boolean>;
  reconcileProjectionTargets(
    targets: readonly ProjectionChangedTarget[],
  ): Promise<void>;
  backfillMissingEmbeddings(): Promise<EmbeddingBackfillResult>;
  /** Ask once for a reading of every file an entry is found by that has none. */
  backfillMissingReads(): Promise<{ queued: number }>;
  /** Internal assessment for explicitly reviewed cleanup. Never a deletion by itself. */
  reviewArtifact(
    request: ArtifactRequest,
    mentionedInChat: (id: string) => Promise<boolean>,
  ): Promise<ArtifactReview | null>;
  /**
   * The proof that this entry is an empty placeholder of the brain's own that
   * failed, for `replacedStub` when a new attempt takes its place; null for
   * any other entry.
   */
  replaceableFailure(
    request: Pick<ArtifactRequest, "entityType" | "id" | "visibilityScope">,
  ): Promise<string | null>;
  /**
   * One maintenance run: placeholders no job will fill are marked failed, and
   * a bounded page of unchanged failed ones is removed once they are old.
   */
  expireGenerationStubs(
    mentionedInChat: (id: string) => Promise<boolean>,
  ): Promise<number>;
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
  /**
   * Find which entries the files and language versions came from that were
   * stored before this was kept. Reads go by it, so it is done before any is
   * served.
   */
  indexAttachments(): Promise<void>;
  /**
   * Narrow each stored language version, and each entity that quotes an
   * entry, that more people may read than that entry. Never widens one.
   */
  holdFollowersToEntries(): Promise<StoredRecordRepair>;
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
  /** The header keys of a file that its stored form does not hold as the file states them. */
  unkeptFrontmatterKeys(
    markdown: string,
    stored: string,
    entityType: string,
  ): string[];
  /**
   * Why text a document holds under its header is not in its stored form, a
   * message for each passage that names its heading. A person's write of such
   * a document is refused.
   */
  unkeptText(
    markdown: string,
    stored: string,
    entityType: string,
    options?: UnkeptTextOptions,
  ): string[];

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

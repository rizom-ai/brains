import type {
  AssetRef,
  AssetSource,
  AssetStat,
  AssetVerification,
  StageAssetOptions,
  StagedAsset,
} from "@brains/assets";
import type {
  QueryGroupingCatalogRequest,
  QueryGroupingMembersRequest,
  EntityGroupingCatalog,
  EntityGroupingUsage,
  QueryGroupingUsageRequest,
} from "./entity-grouping";
import type {
  ReadableEntriesRequest,
  RecordWithGroups,
  ArtifactRequest,
  ArtifactReview,
} from "./entity-service-types";
import type {
  AddFileOriginRequest,
  BaseEntity,
  ContentVisibility,
  SearchResult,
  SearchOptions,
  EntityMutationResult,
  EntityWriteSnapshot,
  StoreEmbeddingData,
  EmbeddingBackfillResult,
  IndexReadinessOptions,
  IndexReadinessStatus,
  EntityService as IEntityService,
  GetEntityRequest,
  GetEntityRawRequest,
  ProjectionOwnedEntityRequest,
  ListEntitiesRequest,
  QueryEntityHierarchyRequest,
  EntityHierarchyPage,
  EntityGroupingMembers,
  CountEntitiesRequest,
  DeleteEntityRequest,
  RenameEntityRequest,
  RenameEntityResult,
  FoldEntityRequest,
  ApplyEntityMutationOnceRequest,
  EntitySearchRequest,
  SearchWithDistancesRequest,
  SearchQueryVector,
  NearestEntity,
  NearestToEntityRequest,
  ProjectSemanticSpaceRequest,
  SemanticSpaceProjection,
  CreateEntityRequest,
  CreateEntityFromMarkdownRequest,
  UpdateEntityRequest,
  UpsertEntityRequest,
  EntityTypeConfig,
  BulkMutationInput,
  DurableBulkMutationChildInput,
  DurableBulkMutationRootInput,
  ProjectionBatchRecoveryResult,
  ProjectionBatchRootReader,
  SettleDurableBulkMutationChildInput,
  EntityExportIntent,
  AcknowledgeEntityExportsRequest,
  EntityRegistry as IEntityRegistry,
  EntitySchema,
  EntityReadText,
  RestatedEntity,
  StoredRecordRepair,
  StoredFormRewrite,
} from "./types";
import type { ProjectionChangedTarget } from "./schema/projection-state";
import type { EmbeddingDocument } from "./embedding-types";
import type { IJobQueueService } from "@brains/job-queue";
import type { TextSimilarity } from "./text-similarity";
import type { EntitySerializer } from "./entity-serializer";
import type { SharingRecord, SharingTarget } from "./entity-sharing";
import type { EntityMaintenance } from "./entity-maintenance";
import type { UnkeptTextOptions } from "./unkept-body-text";
import { storedFileExtension } from "./yaml-storage";
import type { EntityContentForm } from "./entity-write-contracts";
import type {
  EntityMutationReceipt,
  EntityMutationReceiptKey,
} from "./entity-mutation-receipt";
import type { ProjectionStore } from "./projection-store";
import type { SqliteAssetRepository } from "./sqlite-asset-repository";
import type { EntityServiceGroupings } from "./entity-service-groupings";
import type { EntityServiceWrites } from "./entity-service-writes";
import type { EntityServiceReads } from "./entity-service-reads";
import type { EntityServiceProjections } from "./entity-service-projections";
import type { EntityServiceIndex } from "./entity-service-index";
import type { EntityServiceCleanup } from "./entity-service-cleanup";

/**
 * The entity service's public surface. Every method hands its call to the
 * collaborator that does the job; EntityService builds those and owns the
 * databases behind them.
 */
export abstract class EntityServiceSurface implements IEntityService {
  protected abstract readonly entityRegistry: IEntityRegistry;
  protected abstract readonly jobQueueService: IJobQueueService;
  protected abstract readonly similarity?: TextSimilarity;
  protected abstract readonly entitySerializer: EntitySerializer;
  protected abstract readonly maintenance: EntityMaintenance;
  protected abstract readonly projectionStore: ProjectionStore;
  protected abstract readonly assetRepository: SqliteAssetRepository;
  protected abstract readonly groupings: EntityServiceGroupings;
  protected abstract readonly writes: EntityServiceWrites;
  protected abstract readonly reads: EntityServiceReads;
  protected abstract readonly projections: EntityServiceProjections;
  protected abstract readonly index: EntityServiceIndex;
  protected abstract readonly cleanup: EntityServiceCleanup;

  public abstract initialize(): Promise<void>;

  // ── Projection coordination ───────────────────────────────────────

  public getProjectionStore(): ProjectionStore {
    return this.projectionStore;
  }

  public isProjectionOwnedEntity(
    request: ProjectionOwnedEntityRequest,
  ): Promise<boolean> {
    return this.projections.isProjectionOwnedEntity(request);
  }

  public releaseProjectionOwnership(
    request: ProjectionOwnedEntityRequest,
  ): Promise<void> {
    return this.projections.releaseProjectionOwnership(request);
  }

  public setProjectionWakeup(wakeup: () => Promise<void>): () => void {
    return this.projections.setProjectionWakeup(wakeup);
  }

  public listPendingEntityExports(): Promise<EntityExportIntent[]> {
    return this.projections.listPendingEntityExports();
  }

  public hasPendingEntityExports(): Promise<boolean> {
    return this.projections.hasPendingEntityExports();
  }

  public acknowledgeEntityExports(
    request: AcknowledgeEntityExportsRequest,
  ): Promise<number> {
    return this.projections.acknowledgeEntityExports(request);
  }

  public runBulkMutation<TResult>(
    input: BulkMutationInput,
    mutation: () => Promise<TResult>,
  ): Promise<TResult> {
    return this.projections.runBulkMutation(input, mutation);
  }

  public prepareDurableBulkMutation(
    input: DurableBulkMutationRootInput,
  ): Promise<void> {
    return this.projections.prepareDurableBulkMutation(input);
  }

  public finalizeDurableBulkMutationEnqueue(
    operationId: string,
  ): Promise<void> {
    return this.projections.finalizeDurableBulkMutationEnqueue(operationId);
  }

  public failDurableBulkMutationEnqueue(operationId: string): Promise<void> {
    return this.projections.failDurableBulkMutationEnqueue(operationId);
  }

  public runDurableBulkMutationChild<TResult>(
    input: DurableBulkMutationChildInput,
    mutation: () => Promise<TResult>,
  ): Promise<TResult> {
    return this.projections.runDurableBulkMutationChild(input, mutation);
  }

  public settleDurableBulkMutationChild(
    input: SettleDurableBulkMutationChildInput,
  ): Promise<boolean> {
    return this.projections.settleDurableBulkMutationChild(input);
  }

  public recoverProjectionBatches(
    readRoot: ProjectionBatchRootReader,
  ): Promise<ProjectionBatchRecoveryResult> {
    return this.projections.recoverProjectionBatches(readRoot);
  }

  // ── Mutations ─────────────────────────────────────────────────────

  public createEntity<T extends BaseEntity>(
    request: CreateEntityRequest<T>,
  ): Promise<EntityMutationResult> {
    return this.writes.createEntity(request);
  }

  public createEntityFromMarkdown(
    request: CreateEntityFromMarkdownRequest,
  ): Promise<EntityMutationResult> {
    return this.writes.createEntityFromMarkdown(request);
  }

  public updateEntity<T extends BaseEntity>(
    request: UpdateEntityRequest<T>,
  ): Promise<EntityMutationResult> {
    return this.writes.updateEntity(request);
  }

  public getEntityMutationReceipt(
    key: EntityMutationReceiptKey,
  ): Promise<EntityMutationReceipt | null> {
    return this.writes.getEntityMutationReceipt(key);
  }

  public applyEntityMutationOnce(
    request: ApplyEntityMutationOnceRequest,
  ): Promise<EntityMutationReceipt> {
    return this.writes.applyEntityMutationOnce(request);
  }

  public foldEntity(request: FoldEntityRequest): Promise<EntityMutationResult> {
    return this.writes.foldEntity(request);
  }

  public addFileOrigin(request: AddFileOriginRequest): Promise<void> {
    return this.writes.addFileOrigin(request);
  }

  public renameEntity(
    request: RenameEntityRequest,
  ): Promise<RenameEntityResult> {
    return this.writes.renameEntity(request);
  }

  public deleteEntity(request: DeleteEntityRequest): Promise<boolean> {
    return this.writes.deleteEntity(request);
  }

  public listRecordsWithGroups(): Promise<RecordWithGroups[]> {
    return this.reads.listRecordsWithGroups();
  }

  public readableEntries(
    request: ReadableEntriesRequest,
  ): Promise<Pick<BaseEntity, "entityType" | "id">[]> {
    return this.reads.readableEntries(request);
  }

  public purgeEntityType(entityType: string): Promise<number> {
    return this.writes.purgeEntityType(entityType);
  }

  public upsertEntity<T extends BaseEntity>(
    request: UpsertEntityRequest<T>,
  ): Promise<EntityMutationResult & { created: boolean }> {
    return this.writes.upsertEntity(request);
  }

  public storeEmbedding(data: StoreEmbeddingData): Promise<boolean> {
    return this.index.storeEmbedding(data);
  }

  public reconcileProjectionTargets(
    targets: readonly ProjectionChangedTarget[],
  ): Promise<void> {
    return this.writes.reconcileProjectionTargets(targets);
  }

  public backfillMissingEmbeddings(): Promise<EmbeddingBackfillResult> {
    return this.index.backfillMissingEmbeddings();
  }

  public reviewArtifact(
    request: ArtifactRequest,
    mentionedInChat: (id: string) => Promise<boolean>,
  ): Promise<ArtifactReview | null> {
    return this.cleanup.reviewArtifact(request, mentionedInChat);
  }

  public replaceableFailure(
    request: Pick<ArtifactRequest, "entityType" | "id" | "visibilityScope">,
  ): Promise<string | null> {
    return this.cleanup.replaceableFailure(request);
  }

  public expireGenerationStubs(
    mentionedInChat: (id: string) => Promise<boolean>,
  ): Promise<number> {
    return this.cleanup.expireGenerationStubs(mentionedInChat);
  }

  public backfillMissingReads(): Promise<{ queued: number }> {
    return this.index.backfillMissingReads();
  }

  public fileTextOf(
    entity: Pick<BaseEntity, "entityType" | "contentHash" | "metadata">,
  ): Promise<EntityReadText | undefined> {
    return this.index.fileTextOf(entity);
  }

  public searchTextOf(entity: BaseEntity): Promise<string | undefined> {
    return this.index.searchTextOf(entity);
  }

  public async rewriteRetiredFields(): Promise<StoredRecordRepair> {
    await this.initialize();
    return this.maintenance.rewriteRetiredFields();
  }

  public async reconcileDeclaredMetadata(): Promise<{ reconciled: number }> {
    await this.initialize();
    return this.maintenance.reconcileDeclaredMetadata();
  }

  public restateEntity(request: {
    entityType: string;
    id: string;
    body: string;
  }): Promise<RestatedEntity | null> {
    return this.writes.restateEntity(request);
  }

  public async rewriteStoredForms(): Promise<StoredFormRewrite> {
    await this.initialize();
    return this.maintenance.rewriteStoredForms();
  }

  public async applyFixedVisibility(): Promise<StoredRecordRepair> {
    await this.initialize();
    return this.maintenance.applyFixedVisibility();
  }

  public async indexAttachments(): Promise<void> {
    await this.initialize();
    return this.maintenance.indexAttachments();
  }

  public async holdFollowersToEntries(): Promise<StoredRecordRepair> {
    await this.initialize();
    return this.maintenance.holdFollowersToEntries();
  }

  public isIndexReady(): boolean {
    return this.index.isIndexReady();
  }

  public awaitIndexReady(
    options: IndexReadinessOptions,
  ): Promise<IndexReadinessStatus> {
    return this.index.awaitIndexReady(options);
  }

  public getIndexReadinessStatus(): Promise<IndexReadinessStatus> {
    return this.index.getIndexReadinessStatus();
  }

  // ── Reads ─────────────────────────────────────────────────────────

  public getEntityWriteSnapshot(
    request: GetEntityRequest,
  ): Promise<EntityWriteSnapshot | null> {
    return this.reads.getEntityWriteSnapshot(request);
  }

  /**
   * Durably stage bytes for one later create, update or upsert, which
   * publishes them with the entity reference. Unused uploads are discarded.
   */
  public async stageAsset(
    source: AssetSource,
    options?: StageAssetOptions,
  ): Promise<StagedAsset> {
    await this.initialize();
    return this.assetRepository.stage(source, options);
  }

  /** Discard a staged upload no mutation will publish; a published asset stays. */
  public async discardStagedAsset(asset: StagedAsset): Promise<void> {
    await this.initialize();
    await this.assetRepository.release(asset);
  }

  /** Stream a published asset's chunks in order. */
  public async openAsset(ref: AssetRef): Promise<AsyncIterable<Uint8Array>> {
    await this.initialize();
    return this.assetRepository.openRead(ref);
  }

  public async readAsset(ref: AssetRef): Promise<Uint8Array> {
    await this.initialize();
    return this.assetRepository.read(ref);
  }

  public async statAsset(ref: AssetRef): Promise<AssetStat | null> {
    await this.initialize();
    return this.assetRepository.stat(ref);
  }

  public async verifyAsset(ref: AssetRef): Promise<AssetVerification> {
    await this.initialize();
    return this.assetRepository.verify(ref);
  }

  public async getEntity(request: GetEntityRequest): Promise<BaseEntity | null>;
  public async getEntity<T extends BaseEntity>(
    request: GetEntityRequest,
    schema: EntitySchema<T>,
  ): Promise<T | null>;
  public async getEntity(
    request: GetEntityRequest,
    schema?: EntitySchema<BaseEntity>,
  ): Promise<BaseEntity | null> {
    return this.reads.getEntity(request, schema);
  }

  public sharingTarget(
    record: SharingRecord,
    prepare = false,
  ): Promise<SharingTarget | null> {
    return this.reads.sharingTarget(record, prepare);
  }

  public async textSimilarity(
    query: string,
    documents: readonly EmbeddingDocument[],
    signal: AbortSignal,
    authorizeBatch: () => Promise<boolean>,
  ): Promise<number[] | undefined> {
    await this.initialize();
    return this.similarity?.scores(query, documents, signal, authorizeBatch);
  }

  /** Return source only. Never follow references using the recipient's grant. */
  public readGrantedEntity(grant: SharingTarget): Promise<BaseEntity | null> {
    return this.reads.readGrantedEntity(grant);
  }

  public async getEntityRaw(
    request: GetEntityRawRequest,
  ): Promise<BaseEntity | null>;
  public async getEntityRaw<T extends BaseEntity>(
    request: GetEntityRawRequest,
    schema: EntitySchema<T>,
  ): Promise<T | null>;
  public async getEntityRaw(
    request: GetEntityRawRequest,
    schema?: EntitySchema<BaseEntity>,
  ): Promise<BaseEntity | null> {
    return this.reads.getEntityRaw(request, schema);
  }

  public async listEntities(
    request: ListEntitiesRequest,
  ): Promise<BaseEntity[]>;
  public async listEntities<T extends BaseEntity>(
    request: ListEntitiesRequest,
    schema: EntitySchema<T>,
  ): Promise<T[]>;
  public async listEntities(
    request: ListEntitiesRequest,
    schema?: EntitySchema<BaseEntity>,
  ): Promise<BaseEntity[]> {
    return this.reads.listEntities(request, schema);
  }

  public queryEntityHierarchy(
    request: QueryEntityHierarchyRequest,
  ): Promise<EntityHierarchyPage> {
    return this.reads.queryEntityHierarchy(request);
  }

  public areGroupingsReady(): boolean {
    return this.groupings.areGroupingsReady();
  }

  public reprojectRegisteredGroupings(): Promise<void> {
    return this.groupings.reprojectRegisteredGroupings();
  }

  public ensureGroupingsReady(): Promise<boolean> {
    return this.groupings.ensureGroupingsReady();
  }

  public queryGroupingCatalog(
    request: QueryGroupingCatalogRequest,
  ): Promise<EntityGroupingCatalog> {
    return this.reads.queryGroupingCatalog(request);
  }

  public queryGroupingMembers(
    request: QueryGroupingMembersRequest,
  ): Promise<EntityGroupingMembers> {
    return this.reads.queryGroupingMembers(request);
  }

  public queryGroupingUsage(
    request: QueryGroupingUsageRequest,
  ): Promise<EntityGroupingUsage> {
    return this.reads.queryGroupingUsage(request);
  }

  public countEntities(request: CountEntitiesRequest): Promise<number> {
    return this.reads.countEntities(request);
  }

  public getEntityCounts(
    visibilityScope?: ContentVisibility,
    keptTargets?: readonly SharingTarget[],
  ): Promise<Array<{ entityType: string; count: number }>> {
    return this.reads.getEntityCounts(visibilityScope, keptTargets);
  }

  // ── Search ────────────────────────────────────────────────────────

  public async search(
    request: EntitySearchRequest,
  ): Promise<SearchResult<BaseEntity>[]>;
  public async search<T extends BaseEntity>(
    request: EntitySearchRequest,
    schema: EntitySchema<T>,
  ): Promise<SearchResult<T>[]>;
  public async search(
    request: EntitySearchRequest,
    schema?: EntitySchema<BaseEntity>,
  ): Promise<SearchResult<BaseEntity>[]> {
    return this.reads.search(request, schema);
  }

  public searchEntities(
    entityType: string,
    query: string,
    options?: Pick<SearchOptions, "limit">,
  ): Promise<SearchResult[]> {
    return this.reads.searchEntities(entityType, query, options);
  }

  public embedSearchQuery(
    query: string,
  ): Promise<SearchQueryVector | undefined> {
    return this.reads.embedSearchQuery(query);
  }

  public searchWithDistances(
    request: SearchWithDistancesRequest,
  ): Promise<
    Array<{ entityId: string; entityType: string; distance: number }>
  > {
    return this.reads.searchWithDistances(request);
  }

  public nearestToEntity(
    request: NearestToEntityRequest,
  ): Promise<NearestEntity[]> {
    return this.reads.nearestToEntity(request);
  }

  public projectSemanticSpace(
    request: ProjectSemanticSpaceRequest,
  ): Promise<SemanticSpaceProjection> {
    return this.reads.projectSemanticSpace(request);
  }

  public countEmbeddings(): Promise<number> {
    return this.index.countEmbeddings();
  }

  // ── Serialization ─────────────────────────────────────────────────

  public serializeEntity(entity: BaseEntity): string {
    return this.entitySerializer.serializeEntity(entity);
  }

  public unknownFrontmatterKeys(
    markdown: string,
    entityType: string,
  ): string[] {
    return this.entitySerializer.unknownFrontmatterKeys(markdown, entityType);
  }

  public unkeptFrontmatterKeys(
    markdown: string,
    stored: string,
    entityType: string,
  ): string[] {
    return this.entitySerializer.unkeptFrontmatterKeys(
      markdown,
      stored,
      entityType,
    );
  }

  public unkeptText(
    markdown: string,
    stored: string,
    entityType: string,
    options?: UnkeptTextOptions,
  ): string[] {
    return this.entitySerializer.unkeptText(
      markdown,
      stored,
      entityType,
      options,
    );
  }

  public deserializeEntity(
    markdown: string,
    entityType: string,
  ): Partial<BaseEntity> {
    return this.entitySerializer.deserializeEntity(markdown, entityType);
  }

  // ── Registry ──────────────────────────────────────────────────────

  public getEntityTypes(): string[] {
    return this.entityRegistry.getAllEntityTypes();
  }

  public hasEntityType(type: string): boolean {
    return this.entityRegistry.hasEntityType(type);
  }

  public fileExtension(type: string): ".md" | ".yaml" {
    return storedFileExtension(
      this.entityRegistry.getEntityTypeConfig(type).storage,
    );
  }

  public getEntityReadForm(type: string): EntityContentForm {
    return this.entitySerializer.writesDocument(type, undefined)
      ? "document"
      : "body";
  }

  public getEntityTypeConfig(type: string): EntityTypeConfig {
    return this.entityRegistry.getEntityTypeConfig(type);
  }

  public getWeightMap(): Record<string, number> {
    return this.entityRegistry.getWeightMap();
  }

  // ── Job status ────────────────────────────────────────────────────

  public async getAsyncJobStatus(jobId: string): Promise<{
    status: "pending" | "processing" | "completed" | "failed";
    error?: string;
  } | null> {
    const status = await this.jobQueueService.getStatus(jobId);

    if (!status) {
      return null;
    }

    return {
      status: status.status,
      ...(status.lastError && { error: status.lastError }),
    };
  }
}

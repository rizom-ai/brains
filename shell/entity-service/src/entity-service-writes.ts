import type { StagedAsset } from "@brains/assets";
import type { Logger } from "@brains/utils/logger";
import type { EntityMutations } from "./entity-mutations";
import {
  entityMutationReceiptKeySchema,
  type EntityMutationReceipt,
  type EntityMutationReceiptKey,
} from "./entity-mutation-receipt";
import { snapshotEntityMutation } from "./entity-mutation-request";
import type { EntityQueries } from "./entity-queries";
import type { EntitySerializer } from "./entity-serializer";
import type { EntityServiceGroupings } from "./entity-service-groupings";
import type { ProjectionChangedTarget } from "./schema/projection-state";
import type { SqliteAssetRepository } from "./sqlite-asset-repository";
import type {
  AddFileOriginRequest,
  ApplyEntityMutationOnceRequest,
  BaseEntity,
  CreateEntityFromMarkdownRequest,
  CreateEntityRequest,
  DeleteEntityRequest,
  EntityMutationResult,
  EntityRegistry as IEntityRegistry,
  FoldEntityRequest,
  RenameEntityRequest,
  RenameEntityResult,
  RestatedEntity,
  UpdateEntityRequest,
  UpsertEntityRequest,
} from "./types";

export interface EntityServiceWritesDeps {
  initialize: () => Promise<void>;
  entityRegistry: IEntityRegistry;
  entitySerializer: EntitySerializer;
  entityQueries: EntityQueries;
  entityMutations: EntityMutations;
  assetRepository: SqliteAssetRepository;
  groupings: EntityServiceGroupings;
  logger: Logger;
}

/**
 * The entity service's public writes. Each waits for the databases, brings
 * groupings current, runs one mutation, and then reprojects the groupings it
 * may have moved; a staged asset serves exactly one of them.
 */
export class EntityServiceWrites {
  private readonly initialize: () => Promise<void>;
  private readonly entityRegistry: IEntityRegistry;
  private readonly entitySerializer: EntitySerializer;
  private readonly entityQueries: EntityQueries;
  private readonly entityMutations: EntityMutations;
  private readonly assetRepository: SqliteAssetRepository;
  private readonly groupings: EntityServiceGroupings;
  private readonly logger: Logger;

  constructor(deps: EntityServiceWritesDeps) {
    this.initialize = deps.initialize;
    this.entityRegistry = deps.entityRegistry;
    this.entitySerializer = deps.entitySerializer;
    this.entityQueries = deps.entityQueries;
    this.entityMutations = deps.entityMutations;
    this.assetRepository = deps.assetRepository;
    this.groupings = deps.groupings;
    this.logger = deps.logger;
  }

  public async createEntity<T extends BaseEntity>(
    request: CreateEntityRequest<T>,
  ): Promise<EntityMutationResult> {
    return this.withStagedAsset(request.stagedAsset, async () => {
      await this.initialize();
      await this.entityRegistry.ensureGroupingsCurrent();
      const result = await this.entityMutations.createEntity(request);
      await this.groupings.afterGroupingSourceMutation(
        request.entity.entityType,
      );
      return result;
    });
  }

  public async createEntityFromMarkdown(
    request: CreateEntityFromMarkdownRequest,
  ): Promise<EntityMutationResult> {
    await this.initialize();
    const { input, options } = request;
    await this.entityRegistry.ensureGroupingsCurrent();
    const parsed = this.entitySerializer.deserializeEntity(
      input.markdown,
      input.entityType,
    );

    const result = await this.entityMutations.createEntity({
      entity: {
        ...parsed,
        id: input.id,
        entityType: input.entityType,
        content: input.markdown,
        metadata: parsed.metadata ?? {},
        ...(input.visibility !== undefined
          ? { visibility: input.visibility }
          : {}),
        ...(input.groups !== undefined ? { groups: input.groups } : {}),
      },
      options: { ...options, contentForm: "document" },
    });
    await this.groupings.afterGroupingSourceMutation(input.entityType);
    return result;
  }

  public async updateEntity<T extends BaseEntity>(
    request: UpdateEntityRequest<T>,
  ): Promise<EntityMutationResult> {
    return this.withStagedAsset(request.stagedAsset, async () => {
      await this.initialize();
      await this.entityRegistry.ensureGroupingsCurrent();
      const result = await this.entityMutations.updateEntity(request);
      await this.groupings.afterGroupingSourceMutation(
        request.entity.entityType,
      );
      return result;
    });
  }

  public async getEntityMutationReceipt(
    key: EntityMutationReceiptKey,
  ): Promise<EntityMutationReceipt | null> {
    const captured = entityMutationReceiptKeySchema.parse(key);
    await this.initialize();
    return this.entityMutations.getEntityMutationReceipt(captured);
  }

  public async applyEntityMutationOnce(
    request: ApplyEntityMutationOnceRequest,
  ): Promise<EntityMutationReceipt> {
    const captured = snapshotEntityMutation(request);
    const stagedAsset =
      captured.operation === "none" ? undefined : captured.request.stagedAsset;
    return this.withStagedAsset(stagedAsset, async () => {
      await this.initialize();
      await this.entityRegistry.ensureGroupingsCurrent();
      const result =
        await this.entityMutations.applyEntityMutationOnce(captured);
      if (result.applied && result.receipt.operation !== "none")
        await this.groupings.afterGroupingSourceMutation(
          result.receipt.entityType,
        );
      return result.receipt;
    });
  }

  public async foldEntity(
    request: FoldEntityRequest,
  ): Promise<EntityMutationResult> {
    await this.initialize();
    await this.entityRegistry.ensureGroupingsCurrent();
    const result = await this.entityMutations.foldEntity(request);
    await this.groupings.afterGroupingSourceMutation(request.entity.entityType);
    return result;
  }

  public async restateEntity(request: {
    entityType: string;
    id: string;
    body: string;
  }): Promise<RestatedEntity | null> {
    await this.initialize();
    return this.entityMutations.restateEntity(request);
  }

  public async addFileOrigin(request: AddFileOriginRequest): Promise<void> {
    await this.initialize();
    return this.entityMutations.addFileOrigin(request);
  }

  public async renameEntity(
    request: RenameEntityRequest,
  ): Promise<RenameEntityResult> {
    await this.initialize();
    if (request.entityType === this.entityRegistry.getGroupingSourceType())
      await this.entityRegistry.ensureGroupingsCurrent();
    const result = await this.entityMutations.renameEntity(request);
    if (result.renamed)
      await this.groupings.afterGroupingSourceMutation(request.entityType);
    return result;
  }

  public async deleteEntity(request: DeleteEntityRequest): Promise<boolean> {
    await this.initialize();
    if (request.entityType === this.entityRegistry.getGroupingSourceType())
      await this.entityRegistry.ensureGroupingsCurrent();
    const result = await this.entityMutations.deleteEntity(request);
    if (result)
      await this.groupings.afterGroupingSourceMutation(request.entityType);
    return result;
  }

  public async purgeEntityType(entityType: string): Promise<number> {
    await this.initialize();
    if (this.entityRegistry.hasEntityType(entityType)) {
      throw new Error(
        `${entityType} is a registered entity type; delete its entities instead`,
      );
    }
    const ids = await this.entityQueries.listStoredIds(entityType);
    return ids.reduce<Promise<number>>(
      async (count, id) =>
        (await count) +
        ((await this.entityMutations.deleteEntity({ entityType, id })) ? 1 : 0),
      Promise.resolve(0),
    );
  }

  public async upsertEntity<T extends BaseEntity>(
    request: UpsertEntityRequest<T>,
  ): Promise<EntityMutationResult & { created: boolean }> {
    return this.withStagedAsset(request.stagedAsset, async () => {
      await this.initialize();
      await this.entityRegistry.ensureGroupingsCurrent();
      const result = await this.entityMutations.upsertEntity(request);
      await this.groupings.afterGroupingSourceMutation(
        request.entity.entityType,
      );
      return result;
    });
  }

  /**
   * A staged handle serves one public mutation, which may try create and then
   * update. Afterwards its upload is discarded unless that mutation published it.
   */
  private async withStagedAsset<TResult>(
    stagedAsset: StagedAsset | undefined,
    mutation: () => Promise<TResult>,
  ): Promise<TResult> {
    if (!stagedAsset) return mutation();
    this.assetRepository.claim(stagedAsset);
    try {
      return await mutation();
    } finally {
      // The sweeper reclaims an upload that cannot be discarded now.
      await this.assetRepository.release(stagedAsset).catch((error) => {
        this.logger.warn("Failed to discard unpublished asset upload", error);
      });
    }
  }

  public async reconcileProjectionTargets(
    targets: readonly ProjectionChangedTarget[],
  ): Promise<void> {
    await this.initialize();
    await this.entityMutations.reconcileProjectionTargets(targets);
    const sourceType = this.entityRegistry.getGroupingSourceType();
    if (
      sourceType &&
      targets.some((target) => target.entityType === sourceType)
    ) {
      // Projection preparation does not capture this source's before-state.
      await this.groupings.afterGroupingSourceMutation(sourceType, false);
    }
  }
}

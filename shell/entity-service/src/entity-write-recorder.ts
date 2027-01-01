import { clearAttachments, recordAttachments } from "./entity-attachments";
import { deleteEntityFts } from "./entity-fts";
import type {
  EntityExportStore,
  EntityExportTransaction,
} from "./entity-export-store";
import type { EntityMutationReceiptEntry } from "./entity-mutation-receipt";
import type { EntityMutationReceiptStore } from "./entity-mutation-receipt-store";
import { entityRevision } from "./entity-revision";
import { syncEntityFts } from "./entity-search-text";
import type { EntityWriteGuard } from "./entity-write-planner";
import type { MarkProjectionDirtyInput } from "./projection-store";
import type { EntityTransaction } from "./projection-transaction-runner";
import type {
  AssetTransaction,
  SqliteAssetRepository,
  StagedUpload,
} from "./sqlite-asset-repository";
import type { BaseEntity, EntityJobOptions, EntityRegistry } from "./types";

export interface EntityWriteRecorderDeps {
  entityRegistry: EntityRegistry;
  assetRepository: SqliteAssetRepository;
  entityExportStore: EntityExportStore;
  mutationReceipts: EntityMutationReceiptStore;
  projectionNow: () => number;
}

/**
 * What every entity row write carries inside its transaction: the last
 * guards before the row is written, its search index, what it says belongs
 * to which entry, the export journal, its receipt, and the projection dirty
 * input that journals it.
 */
export class EntityWriteRecorder {
  private readonly entityRegistry: EntityRegistry;
  private readonly assetRepository: SqliteAssetRepository;
  private readonly entityExportStore: EntityExportStore;
  private readonly mutationReceipts: EntityMutationReceiptStore;
  private readonly projectionNow: () => number;

  constructor(deps: EntityWriteRecorderDeps) {
    this.entityRegistry = deps.entityRegistry;
    this.assetRepository = deps.assetRepository;
    this.entityExportStore = deps.entityExportStore;
    this.mutationReceipts = deps.mutationReceipts;
    this.projectionNow = deps.projectionNow;
  }

  public async bindAssetContent(
    transaction: AssetTransaction,
    entityType: string,
    storedContent: string,
    stagedUpload?: StagedUpload,
  ): Promise<void> {
    if (
      this.entityRegistry.getEntityTypeConfig(entityType).binaryStorage !==
      "asset"
    ) {
      return;
    }
    await this.assetRepository.bindEntityContent(
      transaction,
      storedContent,
      stagedUpload,
    );
  }

  /**
   * The last refusals before an entity row is written, inside its transaction:
   * asset binding, the caller's guard over the final persisted fields,
   * cancellation, and grouping currency.
   */
  public async guardEntityWrite(
    transaction: EntityTransaction,
    write: EntityWriteGuard,
  ): Promise<void> {
    const { entity, markdown, contentHash, metadata, options } = write;
    await this.bindAssetContent(
      transaction,
      entity.entityType,
      markdown,
      write.stagedUpload,
    );
    await options?.beforeWrite?.({
      ...entity,
      content: markdown,
      contentHash,
      metadata,
    });
    options?.signal?.throwIfAborted();
    await write.assertGroupingsCurrent();
    options?.signal?.throwIfAborted();
  }

  /** Index, journal and receipt an entity row written in this transaction. */
  public async recordEntityUpsert(
    transaction: EntityTransaction,
    write: {
      operation: "create" | "update";
      entityType: string;
      entityId: string;
      markdown: string;
      contentHash: string;
      metadata: Record<string, unknown>;
    },
    receipt: EntityMutationReceiptEntry | undefined,
    origin: EntityJobOptions["persistenceOrigin"],
  ): Promise<void> {
    const { operation, entityType, entityId } = write;
    await syncEntityFts(transaction, this.entityRegistry, {
      entityId,
      entityType,
      content: write.markdown,
      contentHash: write.contentHash,
      metadata: write.metadata,
    });
    await recordAttachments(transaction, this.entityRegistry, {
      entityType,
      id: entityId,
      content: write.markdown,
      metadata: write.metadata,
    });
    await this.persistEntityExport(
      transaction,
      { entityType, entityId, operation: "upsert" },
      origin,
    );
    if (receipt)
      await this.mutationReceipts.record(transaction, receipt, {
        operation,
        entityType,
        entityId,
      });
  }

  /** Unindex and journal an entity row deleted in this transaction. */
  public async recordEntityRemoval(
    transaction: EntityTransaction,
    target: { entityType: string; entityId: string },
    origin: EntityJobOptions["persistenceOrigin"],
  ): Promise<void> {
    await deleteEntityFts(transaction, target.entityType, target.entityId);
    await clearAttachments(transaction, {
      entityType: target.entityType,
      id: target.entityId,
    });
    await this.persistEntityExport(
      transaction,
      { ...target, operation: "delete" },
      origin,
    );
  }

  /** The projection dirty input that journals an entity row being written. */
  public dirtyUpsert(
    write: Pick<EntityWriteGuard, "contentHash" | "metadata"> & {
      entity: Pick<
        BaseEntity,
        "entityType" | "id" | "visibility" | "groups" | "fromBrains"
      >;
    },
  ): MarkProjectionDirtyInput {
    return {
      sourceType: write.entity.entityType,
      sourceId: write.entity.id,
      revision: entityRevision({
        contentHash: write.contentHash,
        metadata: write.metadata,
        visibility: write.entity.visibility,
        groups: write.entity.groups,
        fromBrains: write.entity.fromBrains,
      }),
      operation: "upsert",
      markedAt: this.projectionNow(),
    };
  }

  /** The projection dirty input that journals the removal of `revision`. */
  public dirtyDelete(
    target: { entityType: string; entityId: string },
    revision: string,
  ): MarkProjectionDirtyInput {
    return {
      sourceType: target.entityType,
      sourceId: target.entityId,
      revision: `deleted:${revision}`,
      operation: "delete",
      markedAt: this.projectionNow(),
    };
  }

  public async persistEntityExport(
    transaction: EntityExportTransaction,
    target: {
      entityType: string;
      entityId: string;
      operation: "upsert" | "delete";
    },
    origin: EntityJobOptions["persistenceOrigin"],
  ): Promise<void> {
    if (origin === "directory-sync") {
      await this.entityExportStore.clear(transaction, target);
      return;
    }
    await this.entityExportStore.record(transaction, {
      ...target,
      markedAt: this.projectionNow(),
    });
  }
}

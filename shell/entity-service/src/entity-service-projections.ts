import type { EntityExportStore } from "./entity-export-store";
import type { EntityMutations } from "./entity-mutations";
import type { ProjectionStore } from "./projection-store";
import type {
  AcknowledgeEntityExportsRequest,
  BulkMutationInput,
  DurableBulkMutationChildInput,
  DurableBulkMutationRootInput,
  EntityExportIntent,
  ProjectionBatchRecoveryResult,
  ProjectionBatchRootReader,
  ProjectionOwnedEntityRequest,
  SettleDurableBulkMutationChildInput,
} from "./types";

export interface EntityServiceProjectionsDeps {
  initialize: () => Promise<void>;
  projectionStore: ProjectionStore;
  entityMutations: EntityMutations;
  entityExportStore: EntityExportStore;
}

/**
 * The entity service's projection coordination: who owns a projected entity,
 * the exports waiting for the content repo, and the bulk mutations whose
 * projections run once they close. Each waits for the databases, and one
 * that may release held projections wakes their scheduler.
 */
export class EntityServiceProjections {
  private readonly initialize: () => Promise<void>;
  private readonly projectionStore: ProjectionStore;
  private readonly entityMutations: EntityMutations;
  private readonly entityExportStore: EntityExportStore;

  constructor(deps: EntityServiceProjectionsDeps) {
    this.initialize = deps.initialize;
    this.projectionStore = deps.projectionStore;
    this.entityMutations = deps.entityMutations;
    this.entityExportStore = deps.entityExportStore;
  }

  public async isProjectionOwnedEntity(
    request: ProjectionOwnedEntityRequest,
  ): Promise<boolean> {
    await this.initialize();
    return this.projectionStore.isProjectionOwnedEntity(request);
  }

  public async releaseProjectionOwnership(
    request: ProjectionOwnedEntityRequest,
  ): Promise<void> {
    await this.initialize();
    await this.projectionStore.releaseProjectionOwnership(request);
  }

  public setProjectionWakeup(wakeup: () => Promise<void>): () => void {
    return this.entityMutations.setProjectionWakeup(wakeup);
  }

  public async listPendingEntityExports(): Promise<EntityExportIntent[]> {
    await this.initialize();
    return this.entityExportStore.list();
  }

  public async hasPendingEntityExports(): Promise<boolean> {
    await this.initialize();
    return this.entityExportStore.hasPending();
  }

  public async acknowledgeEntityExports(
    request: AcknowledgeEntityExportsRequest,
  ): Promise<number> {
    await this.initialize();
    return this.entityExportStore.acknowledge(request.intents);
  }

  public async runBulkMutation<TResult>(
    input: BulkMutationInput,
    mutation: () => Promise<TResult>,
  ): Promise<TResult> {
    await this.initialize();
    try {
      return await this.projectionStore.runBulkMutation(input, mutation);
    } finally {
      await this.entityMutations.wakeProjectionScheduler();
    }
  }

  public async prepareDurableBulkMutation(
    input: DurableBulkMutationRootInput,
  ): Promise<void> {
    await this.initialize();
    await this.projectionStore.prepareDurableBulkMutation(input);
  }

  public async finalizeDurableBulkMutationEnqueue(
    operationId: string,
  ): Promise<void> {
    await this.initialize();
    await this.projectionStore.finalizeDurableBulkMutationEnqueue(operationId);
  }

  public async failDurableBulkMutationEnqueue(
    operationId: string,
  ): Promise<void> {
    await this.initialize();
    await this.projectionStore.failDurableBulkMutationEnqueue(operationId);
  }

  public async runDurableBulkMutationChild<TResult>(
    input: DurableBulkMutationChildInput,
    mutation: () => Promise<TResult>,
  ): Promise<TResult> {
    await this.initialize();
    return this.projectionStore.runDurableBulkMutationChild(input, mutation);
  }

  public async settleDurableBulkMutationChild(
    input: SettleDurableBulkMutationChildInput,
  ): Promise<boolean> {
    await this.initialize();
    const closed =
      await this.projectionStore.settleDurableBulkMutationChild(input);
    if (closed) await this.entityMutations.wakeProjectionScheduler();
    return closed;
  }

  public async recoverProjectionBatches(
    readRoot: ProjectionBatchRootReader,
  ): Promise<ProjectionBatchRecoveryResult> {
    await this.initialize();
    const result =
      await this.projectionStore.recoverProjectionBatches(readRoot);
    if (result.fencedCallbacks + result.releasedDurableRoots > 0) {
      await this.entityMutations.wakeProjectionScheduler();
    }
    return result;
  }
}

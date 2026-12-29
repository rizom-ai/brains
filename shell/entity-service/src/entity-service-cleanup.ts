import type { IJobQueueService } from "@brains/job-queue";
import { writeOnCurrent } from "@brains/utils/write-on-current";
import { reviewArtifact } from "./artifact-review";
import type { EntityDB } from "./db";
import type { EntityQueries } from "./entity-queries";
import type { EntitySerializer } from "./entity-serializer";
import type { ArtifactRequest, ArtifactReview } from "./entity-service-types";
import { failedGeneration } from "./generation-machine";
import { expiredStubPage, waitingStubs } from "./generation-retention";
import { internalFullScope } from "./internal-scope";
import type {
  BaseEntity,
  DeleteEntityRequest,
  EntityMutationResult,
  EntityRegistry as IEntityRegistry,
  GetEntityRequest,
  UpdateEntityRequest,
} from "./types";

export interface EntityServiceCleanupDeps {
  initialize: () => Promise<void>;
  db: EntityDB;
  entityRegistry: IEntityRegistry;
  entitySerializer: EntitySerializer;
  entityQueries: EntityQueries;
  jobQueueService: IJobQueueService;
  getEntity: (request: GetEntityRequest) => Promise<BaseEntity | null>;
  updateEntity: (
    request: UpdateEntityRequest<BaseEntity>,
  ) => Promise<EntityMutationResult>;
  deleteEntity: (request: DeleteEntityRequest) => Promise<boolean>;
}

const NEVER_STARTED =
  "The brain stopped before it could start writing this, so it was never started. Ask for it again.";

/**
 * The entity service's cleanup of what generations left behind: the review
 * of one copy or failed attempt before a person removes it, the failure of
 * placeholders no job will fill, and the expiry of unchanged failed ones, a
 * page at a time.
 */
export class EntityServiceCleanup {
  private expiryCursor = 0;
  private readonly initialize: () => Promise<void>;
  private readonly db: EntityDB;
  private readonly entityRegistry: IEntityRegistry;
  private readonly entitySerializer: EntitySerializer;
  private readonly entityQueries: EntityQueries;
  private readonly jobQueueService: IJobQueueService;
  private readonly getEntity: EntityServiceCleanupDeps["getEntity"];
  private readonly updateEntity: EntityServiceCleanupDeps["updateEntity"];
  private readonly deleteEntity: EntityServiceCleanupDeps["deleteEntity"];

  constructor(deps: EntityServiceCleanupDeps) {
    this.initialize = deps.initialize;
    this.db = deps.db;
    this.entityRegistry = deps.entityRegistry;
    this.entitySerializer = deps.entitySerializer;
    this.entityQueries = deps.entityQueries;
    this.jobQueueService = deps.jobQueueService;
    this.getEntity = deps.getEntity;
    this.updateEntity = deps.updateEntity;
    this.deleteEntity = deps.deleteEntity;
  }

  public async reviewArtifact(
    request: ArtifactRequest,
    mentionedInChat: (id: string) => Promise<boolean>,
  ): Promise<ArtifactReview | null> {
    await this.initialize();
    return reviewArtifact(
      this.db,
      this.entityRegistry,
      this.entitySerializer,
      this.entityQueries,
      this.jobQueueService,
      request,
      mentionedInChat,
    );
  }

  public async expireGenerationStubs(
    mentionedInChat: (id: string) => Promise<boolean>,
  ): Promise<number> {
    await this.initialize();
    // Read before the placeholders: a job that ends in between has written
    // its placeholder by the time that is read. A retry can be queued against
    // a failed one's id before its first write.
    const active = await this.jobQueueService.getActiveJobs();
    const hasJob = (id: string): boolean =>
      active.some((job) => job.data.includes(id));
    await this.failOrphanedStubs(hasJob);
    const page = await expiredStubPage(this.db, this.expiryCursor);
    if (!page.length) {
      this.expiryCursor = 0;
      return 0;
    }
    let removed = 0;
    for (const { cursor, entityType, id, generationStub } of page) {
      // If a check fails, resume at the next item, not past the whole page.
      this.expiryCursor = cursor;
      if (!generationStub || !this.entityRegistry.hasEntityType(entityType))
        continue;
      if (hasJob(id) || (await mentionedInChat(id))) continue;
      if (
        await this.deleteEntity({
          entityType,
          id,
          options: { expiredStub: generationStub },
        })
      )
        removed++;
    }
    return removed;
  }

  /**
   * A process that dies between writing a placeholder and queueing its job
   * leaves it waiting for nothing: it is marked failed, as its job would
   * have marked it, to be seen, retried and in time expired.
   */
  private async failOrphanedStubs(
    hasJob: (id: string) => boolean,
  ): Promise<void> {
    const orphans = (await waitingStubs(this.db)).filter(
      ({ entityType, id }) =>
        !hasJob(id) && this.entityRegistry.hasEntityType(entityType),
    );
    await Promise.all(
      orphans.map(({ entityType, id }) =>
        writeOnCurrent<BaseEntity>({
          read: () =>
            this.getEntity({
              entityType,
              id,
              visibilityScope: internalFullScope(
                "mark a placeholder no job will fill as failed",
              ),
            }),
          change: (entity) =>
            failedGeneration(
              entity,
              NEVER_STARTED,
              this.entityRegistry.getAdapter(entityType),
            ),
          write: (entity, expectedContentHash) =>
            this.updateEntity({
              entity,
              options: {
                expectedContentHash,
                generationFailure: true,
                carriesNoReadContent: true,
              },
            }),
        }),
      ),
    );
  }
}

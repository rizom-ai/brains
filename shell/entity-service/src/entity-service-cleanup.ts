import type { IJobQueueService } from "@brains/job-queue";
import { reviewArtifact } from "./artifact-review";
import type { EntityDB } from "./db";
import type { EntityQueries } from "./entity-queries";
import type { EntitySerializer } from "./entity-serializer";
import type { ArtifactRequest, ArtifactReview } from "./entity-service-types";
import { expiredStubPage } from "./generation-retention";
import type {
  DeleteEntityRequest,
  EntityRegistry as IEntityRegistry,
} from "./types";

export interface EntityServiceCleanupDeps {
  initialize: () => Promise<void>;
  db: EntityDB;
  entityRegistry: IEntityRegistry;
  entitySerializer: EntitySerializer;
  entityQueries: EntityQueries;
  jobQueueService: IJobQueueService;
  deleteEntity: (request: DeleteEntityRequest) => Promise<boolean>;
}

/**
 * The entity service's cleanup of what generations left behind: the review
 * of one copy or failed attempt before a person removes it, and the expiry
 * of unchanged failed placeholders, a page at a time.
 */
export class EntityServiceCleanup {
  private expiryCursor = 0;
  private readonly initialize: () => Promise<void>;
  private readonly db: EntityDB;
  private readonly entityRegistry: IEntityRegistry;
  private readonly entitySerializer: EntitySerializer;
  private readonly entityQueries: EntityQueries;
  private readonly jobQueueService: IJobQueueService;
  private readonly deleteEntity: (
    request: DeleteEntityRequest,
  ) => Promise<boolean>;

  constructor(deps: EntityServiceCleanupDeps) {
    this.initialize = deps.initialize;
    this.db = deps.db;
    this.entityRegistry = deps.entityRegistry;
    this.entitySerializer = deps.entitySerializer;
    this.entityQueries = deps.entityQueries;
    this.jobQueueService = deps.jobQueueService;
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
    const page = await expiredStubPage(this.db, this.expiryCursor);
    if (!page.length) {
      this.expiryCursor = 0;
      return 0;
    }
    // A retry can be queued against the same id before its first write.
    const active = await this.jobQueueService.getActiveJobs();
    let removed = 0;
    for (const { cursor, entityType, id, generationStub } of page) {
      // If a check fails, resume at the next item, not past the whole page.
      this.expiryCursor = cursor;
      if (!generationStub || !this.entityRegistry.hasEntityType(entityType))
        continue;
      if (
        active.some((job) => job.data.includes(id)) ||
        (await mentionedInChat(id))
      )
        continue;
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
}

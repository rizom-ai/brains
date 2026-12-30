import { broadcastChannel } from "@brains/messaging-service";
import { embeddingReadyChannel } from "../entity-event-channels";
import { ConsoleLogger, type Logger } from "@brains/utils/logger";
import { ReportedError } from "@brains/utils/error";
import { type ProgressReporter } from "@brains/utils/progress";
import { z } from "@brains/utils/zod";
import type {
  EntityService as IEntityService,
  EmbeddingJobData,
  EntityEventBus,
} from "../types";
import type { IEmbeddingService } from "../embedding-types";
import { entityTitle } from "../frontmatter";
import type { JobHandler } from "@brains/job-queue";
import { internalFullScope } from "../internal-scope";
/**
 * Zod schema for embedding job data validation
 * Content is NOT in job data - fetched fresh from entity when processing
 */
const embeddingJobDataSchema = z.object({
  id: z.string().min(1, "Entity ID is required"),
  entityType: z.string().min(1, "Entity type is required"),
  contentHash: z.string().min(1, "Content hash is required"),
  operation: z.enum(["create", "update"]),
  restated: z.literal(true).optional(),
});

function splitModel(qualified: string): [string, string] {
  const colon = qualified.indexOf(":");
  return [qualified.slice(0, colon), qualified.slice(colon + 1)];
}

/**
 * Job handler for embedding generation
 * Processes entities to generate embeddings using the EmbeddingService
 */
export class EmbeddingJobHandler implements JobHandler<"embedding"> {
  // The index counts an entity whose embedding failed for good as failed,
  // not missing, by finding its failed job: that row has to outlive a sweep.
  public readonly retainFailures = true;
  private logger: Logger;
  private embeddingService: IEmbeddingService;
  private entityService: IEntityService;
  private messageBus?: EntityEventBus;

  public static createFresh(
    entityService: IEntityService,
    embeddingService: IEmbeddingService,
    messageBus?: EntityEventBus,
  ): EmbeddingJobHandler {
    return new EmbeddingJobHandler(entityService, embeddingService, messageBus);
  }

  private constructor(
    entityService: IEntityService,
    embeddingService: IEmbeddingService,
    messageBus?: EntityEventBus,
  ) {
    this.logger = ConsoleLogger.getInstance().child("EmbeddingJobHandler");
    this.embeddingService = embeddingService;
    this.entityService = entityService;
    if (messageBus) {
      this.messageBus = messageBus;
    }
  }

  /**
   * Process an embedding job
   * Generates embedding for entity content and stores it in the embeddings table
   * Entity must already exist in entities table (stored immediately by createEntity/updateEntity)
   */
  public async process(
    data: EmbeddingJobData,
    jobId: string,
    // Embedding jobs are enqueued silent, so progress is never emitted
    _progressReporter: ProgressReporter,
  ): Promise<void> {
    try {
      this.logger.debug("Processing embedding job", {
        jobId,
        entityId: data.id,
        entityType: data.entityType,
        contentHash: data.contentHash,
      });

      // Fetch fresh entity - content is NOT stored in job data to avoid
      // large base64 data bloating job queue and dashboard hydration props.
      // The embedding is of the stored record: a declared type reads back
      // its body alone, and its frontmatter is part of what search matches.
      const currentEntity = await this.entityService.getEntity({
        entityType: data.entityType,
        id: data.id,
        visibilityScope: internalFullScope(
          "embedding regeneration must index every entity, no user surface",
        ),
        source: true,
      });

      if (!currentEntity) {
        this.logger.warn("Entity no longer exists, skipping embedding job", {
          jobId,
          entityId: data.id,
          entityType: data.entityType,
          operation: data.operation,
        });
        return;
      }

      // Check if content has changed since job was queued (staleness detection)
      if (currentEntity.contentHash !== data.contentHash) {
        this.logger.info(
          "Entity content changed since job created, skipping stale embedding",
          {
            jobId,
            entityId: data.id,
            entityType: data.entityType,
            jobContentHash: data.contentHash,
            currentContentHash: currentEntity.contentHash,
          },
        );
        return;
      }

      // A type found by its file's text is embedded from that text, once
      // there is some: its reading queues this job again.
      const content = await this.entityService.searchTextOf(currentEntity);
      if (content === undefined) {
        this.logger.debug("No text to embed yet, skipping embedding", {
          jobId,
          entityId: data.id,
          entityType: data.entityType,
        });
        return;
      }

      // Embed the fresh content as a document, titled when the entity is
      const title = entityTitle(
        currentEntity,
        this.entityService.getEntityReadForm(currentEntity.entityType),
      );
      const {
        embeddings: [embedding],
        usage,
      } = await this.embeddingService.embedDocuments([
        {
          ...(title !== null ? { title } : {}),
          content,
        },
      ]);
      if (!embedding) throw new Error("Embedding provider returned no vector");

      // Log usage event for monitoring; identity names `provider:model`
      const [provider, model] = splitModel(
        this.embeddingService.identity.model,
      );
      this.logger.info("ai:usage", {
        operation: "embedding",
        provider,
        model,
        inputTokens: usage.tokens,
        outputTokens: 0,
      });

      // Store the embedding in the embeddings table
      const stored = await this.entityService.storeEmbedding({
        entityId: data.id,
        entityType: data.entityType,
        embedding,
        contentHash: data.contentHash,
      });
      if (!stored) {
        this.logger.debug("Entity changed while it was embedded", {
          jobId,
          entityId: data.id,
          entityType: data.entityType,
        });
        return;
      }

      // Emit entity:embedding:ready event after successful save
      // Note: entity:created is now emitted by createEntity() when entity is first persisted
      if (this.messageBus) {
        this.logger.debug(
          `Emitting entity:embedding:ready event for ${data.entityType}:${data.id}`,
        );

        await broadcastChannel(
          this.messageBus,
          embeddingReadyChannel,
          {
            entityType: data.entityType,
            entityId: data.id,
            entity: { ...currentEntity },
            ...(data.restated && { restated: true }),
          },
          "entity-service",
        );
      }

      this.logger.debug("Embedding job completed successfully", {
        jobId,
        entityId: data.id,
        embeddingDimensions: embedding.length,
      });
    } catch (error) {
      if (error instanceof ReportedError) throw error;
      this.logger.error("Embedding job failed", {
        jobId,
        entityId: data.id,
        entityType: data.entityType,
        error,
      });
      throw error;
    }
  }

  /**
   * Handle embedding job errors
   */
  public async onError(
    error: Error,
    data: EmbeddingJobData,
    jobId: string,
  ): Promise<void> {
    if (error instanceof ReportedError) return;
    this.logger.error("Embedding job error handler called", {
      jobId,
      entityId: data.id,
      entityType: data.entityType,
      contentHash: data.contentHash,
      errorMessage: error.message,
      errorStack: error.stack,
    });
  }

  /**
   * Validate and parse embedding job data using Zod schema
   * Ensures type safety and data integrity
   */
  public validateAndParse(data: unknown): EmbeddingJobData | null {
    const parsed = embeddingJobDataSchema.safeParse(data);
    if (!parsed.success) {
      this.logger.warn("Invalid embedding job data", {
        data,
        validationError: parsed.error.issues,
      });
      return null;
    }

    this.logger.debug("Embedding job data validation successful", {
      entityId: parsed.data.id,
      entityType: parsed.data.entityType,
      contentHash: parsed.data.contentHash,
    });

    return parsed.data;
  }
}

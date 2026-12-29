import { SHELL_CHANNELS } from "@brains/contracts";
import type { IJobQueueService } from "@brains/job-queue";
import type { EmbeddingJobHandler } from "./handlers/embeddingJobHandler";
import type { ReadTextJobHandler } from "./handlers/readTextJobHandler";

/**
 * The job handlers the entity service registers: embedding, when embeddings
 * are enabled, and reading file text, which full-text search needs as well.
 * They are unregistered together when the service closes or fails to start.
 */
export class EntityJobHandlers {
  private readonly jobQueueService: IJobQueueService;
  private embeddingHandlerRegistered = false;
  private readTextHandlerRegistered = false;

  constructor(jobQueueService: IJobQueueService) {
    this.jobQueueService = jobQueueService;
  }

  public register(handlers: {
    embedding: EmbeddingJobHandler | undefined;
    readText: ReadTextJobHandler;
  }): void {
    if (handlers.embedding) {
      this.jobQueueService.registerHandler(
        SHELL_CHANNELS.embedding,
        handlers.embedding,
      );
      this.embeddingHandlerRegistered = true;
    }
    this.jobQueueService.registerHandler(
      SHELL_CHANNELS.readText,
      handlers.readText,
    );
    this.readTextHandlerRegistered = true;
  }

  public unregister(): void {
    if (this.embeddingHandlerRegistered) {
      this.jobQueueService.unregisterHandler(SHELL_CHANNELS.embedding);
      this.embeddingHandlerRegistered = false;
    }
    if (this.readTextHandlerRegistered) {
      this.jobQueueService.unregisterHandler(SHELL_CHANNELS.readText);
      this.readTextHandlerRegistered = false;
    }
  }
}

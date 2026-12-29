import { createMockJobQueueService } from "@brains/job-queue/test";
import { EntityService } from "../../src/entityService";
import { EntityRegistry } from "../../src/entityRegistry";
import { createSilentLogger } from "@brains/test-utils";
import type { IJobQueueService } from "@brains/job-queue";
import type { Logger } from "@brains/utils/logger";
import type { IEmbeddingService } from "../../src/embedding-types";
import type {
  EntityDbConfig,
  EntityAdapter,
  BaseEntity,
  EntityEventBus,
  EntityMutationAdmission,
  EntityTypeConfig,
} from "../../src/types";
import { mockEmbeddingService } from "./mock-services";
import { createTestEntityDatabase } from "./test-entity-db";

export interface EntityServiceTestContext {
  entityService: EntityService;
  entityRegistry: EntityRegistry;
  jobQueueService: IJobQueueService;
  dbConfig: EntityDbConfig;
  embeddingDbConfig: EntityDbConfig;
  cleanup: () => Promise<void>;
}

interface EntityTypeRegistration {
  name: string;
  schema: EntityAdapter<BaseEntity>["schema"];
  adapter: EntityAdapter<BaseEntity>;
  config?: EntityTypeConfig;
}

/**
 * Create a fully wired EntityService with a temporary on-disk database,
 * suitable for integration-style tests that need real persistence.
 *
 * Handles: singleton resets, test DB creation, logger, job queue mock,
 * entity type registration, and cleanup.
 */
export async function setupEntityService(
  registrations: EntityTypeRegistration[],
  options?: {
    messageBus?: EntityEventBus;
    mutationAdmission?: EntityMutationAdmission;
    embeddingsEnabled?: boolean;
    /** A queue the test keeps; the mock queue otherwise. */
    jobQueueService?: IJobQueueService;
    /** An embedding service the test keeps; the mock one otherwise. */
    embeddingService?: IEmbeddingService;
    /** A logger the test reads; a silent one otherwise. */
    logger?: Logger;
  },
): Promise<EntityServiceTestContext> {
  const testDb = await createTestEntityDatabase();
  const logger = options?.logger ?? createSilentLogger();
  const entityRegistry = EntityRegistry.createFresh(logger);
  const mockJobQueueService =
    options?.jobQueueService ??
    createMockJobQueueService({
      returns: { enqueue: "mock-job-id" },
    });

  for (const reg of registrations) {
    entityRegistry.registerEntityType(
      reg.name,
      reg.schema,
      reg.adapter,
      reg.config,
    );
  }

  const entityService = EntityService.createFresh({
    embeddingService: options?.embeddingService ?? mockEmbeddingService,
    ...(options?.embeddingsEnabled !== undefined && {
      embeddingsEnabled: options.embeddingsEnabled,
    }),
    entityRegistry,
    logger,
    jobQueueService: mockJobQueueService,
    reserveChatArtifact: async () => (): void => {},
    dbConfig: testDb.config,
    embeddingDbConfig: testDb.embeddingConfig,
    ...(options?.messageBus && { messageBus: options.messageBus }),
    ...(options?.mutationAdmission && {
      mutationAdmission: options.mutationAdmission,
    }),
  });

  const cleanup = async (): Promise<void> => {
    await testDb.cleanup();
  };

  return {
    entityService,
    entityRegistry,
    jobQueueService: mockJobQueueService,
    dbConfig: testDb.config,
    embeddingDbConfig: testDb.embeddingConfig,
    cleanup,
  };
}

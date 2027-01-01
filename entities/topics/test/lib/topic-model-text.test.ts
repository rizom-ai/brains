import { afterEach, expect, it } from "bun:test";
import { EntityRegistry, EntityService } from "@brains/entity-service";
import { migrateEntities } from "@brains/entity-service/migrate";
import { createRefusingEmbeddingService } from "@brains/entity-service/test";
import { createMockShell } from "@brains/plugins/test";
import { createSilentLogger, createTestDirectory } from "@brains/test-utils";
import { TopicService } from "../../src/lib/topic-service";
import { topicTypeAdapter } from "../topics-plugins";

/**
 * A model adds to the topic it writes: a title of its own, a source list, a
 * closing remark, a comment. The topic is stored all the same.
 */

let close: (() => Promise<void>) | undefined;
afterEach(async () => {
  await close?.();
  close = undefined;
});

async function topics(): Promise<TopicService> {
  const directory = await createTestDirectory();
  const logger = createSilentLogger();
  const registry = EntityRegistry.createFresh(logger);
  const adapter = topicTypeAdapter();
  registry.registerEntityType("topic", adapter.schema, adapter);
  const dbConfig = { url: `file:${directory.dir}/entities.db` };
  await migrateEntities(dbConfig, logger);
  const service = EntityService.createFresh({
    dbConfig,
    embeddingDbConfig: { url: `file:${directory.dir}/embeddings.db` },
    entityRegistry: registry,
    logger,
    jobQueueService: createMockShell().getJobQueueService(),
    embeddingsEnabled: false,
    embeddingService: createRefusingEmbeddingService(),
  });
  await service.initialize();
  close = async (): Promise<void> => {
    service.close();
    await directory.cleanup();
  };
  return new TopicService(service, logger);
}

const written = (text: string): string =>
  `# A title of its own\n\n${text}\n\n## Sources\n\n- [A note](https://example.org)\n\nA closing remark.\n\n<!-- made by a model -->`;

it("stores a topic with text of the model's own, new and written again", async () => {
  const service = await topics();

  const created = await service.createTopic({
    title: "Soil",
    content: written("Soil is alive."),
  });
  expect((await service.getTopic(created?.id ?? ""))?.content).toContain(
    "Soil is alive.",
  );

  await service.updateTopic(created?.id ?? "", {
    content: written("Soil is a commons."),
  });
  expect((await service.getTopic(created?.id ?? ""))?.content).toContain(
    "Soil is a commons.",
  );
});

import { expect, it } from "bun:test";
import { join } from "node:path";
import { MigrationManager } from "@brains/app";
import commentsPackage from "@brains/comments";
import { commentWaitContract } from "@brains/contracts";
import { Shell } from "@brains/core";
import { instantiatePluginPackageDefinition } from "@brains/plugins";
import { createSilentLogger, createTempDirSync } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import {
  MOCK_LOAD_API_KEY,
  MOCK_LOAD_MODEL,
  MockLoadAIService,
  MockLoadEmbeddingService,
  MockLoadTracker,
} from "./helpers/mocked-ai-load-services";
import { refuseNetwork } from "./helpers/refuse-network";

refuseNetwork();

/** A page with an entry open waits 25 seconds at a time for news of its comments. */
it("stops a brain at once while a page waits for news of its comments", async () => {
  const directory = createTempDirSync("stop-while-open-");
  const url = (name: string): string => `file:${join(directory, name)}`;
  const logger = createSilentLogger("stop-while-open");
  await new MigrationManager(logger).runAllMigrations({
    database: url("brain.db"),
    jobQueueDatabase: url("jobs.db"),
    conversationDatabase: url("conversations.db"),
    runtimeStateDatabase: url("runtime-state.db"),
  });
  const tracker = new MockLoadTracker();
  const shell = Shell.createFresh(
    {
      name: "Stops while an entry is open",
      version: "0.0.0-test",
      plugins: instantiatePluginPackageDefinition(
        commentsPackage,
        {},
        { name: "@brains/comments", version: "0.0.0-test" },
        { pluginId: "comments" },
      ),
      permissions: {},
      spaces: [],
      database: { url: url("brain.db") },
      jobQueueDatabase: { url: url("jobs.db") },
      conversationDatabase: { url: url("conversations.db") },
      runtimeStateDatabase: { url: url("runtime-state.db") },
      embeddingDatabase: { url: url("embeddings.db") },
      dataDir: join(directory, "brain-data"),
      ai: {
        providerKeys: { openai: MOCK_LOAD_API_KEY },
        model: MOCK_LOAD_MODEL,
      },
      embedding: { enabled: false },
      logging: { level: "error", context: "stop-while-open" },
    },
    {
      logger,
      aiService: new MockLoadAIService(tracker, { delayMs: 0 }),
      embeddingService: new MockLoadEmbeddingService(tracker, {
        delayMs: 0,
        dimensions: 1536,
      }),
    },
  );
  await shell.initialize();
  const news = async (seen?: string): Promise<string> =>
    z.object({ data: z.object({ seen: z.string() }) }).parse(
      await shell.getMessageBus().send({
        type: commentWaitContract.name,
        payload: { entityType: "note", entityId: "lantern-night", seen },
        sender: "studio",
      }),
    ).data.seen;
  const seen = await news();
  const waiting = news(seen);

  const startedAt = performance.now();
  await shell.shutdown();

  expect(performance.now() - startedAt).toBeLessThan(5_000);
  expect(await waiting).toBe(seen);
}, 40_000);

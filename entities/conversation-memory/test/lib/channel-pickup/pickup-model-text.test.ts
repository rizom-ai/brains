import { afterEach, expect, it } from "bun:test";
import { EntityRegistry, EntityService } from "@brains/entity-service";
import { migrateEntities } from "@brains/entity-service/migrate";
import { createRefusingEmbeddingService } from "@brains/entity-service/test";
import type { Conversation, Message } from "@brains/plugins";
import { createMockShell, isDeclaredEntityType } from "@brains/plugins/test";
import { createSilentLogger, createTestDirectory } from "@brains/test-utils";
import type { FoundClaim } from "../../../src/lib/channel-pickup/claim-extractor";
import type { ChannelExtractionResult } from "../../../src/lib/channel-pickup/extractor";
import {
  channelBookmarks,
  pickUpChannel,
  type ChannelPickupDeps,
} from "../../../src/lib/channel-pickup/pickup";
import { createConversationMemoryPlugins } from "../../conversation-memory-plugins";

/**
 * A model adds to what it picks up: a title of its own, a closing remark, a
 * comment. Each decision, insight and card is stored all the same.
 */

const CONVERSATION = "discord:1466";
const conversation: Conversation = {
  id: CONVERSATION,
  sessionId: CONVERSATION,
  interfaceType: "discord",
  channelId: "1466",
  channelName: "executive-room",
  startedAt: "2026-10-23T09:00:00.000Z",
  lastActiveAt: "2026-10-23T09:05:00.000Z",
  createdAt: "2026-10-23T09:00:00.000Z",
  updatedAt: "2026-10-23T09:05:00.000Z",
  metadata: {},
};
const jo = { kind: "user", userId: "usr_jo" } as const;
const said: Message = {
  id: "m1",
  conversationId: CONVERSATION,
  role: "user",
  content: "We drop the company field. Few people fill it in. I'll do it.",
  timestamp: "2026-10-23T09:01:00.000Z",
  metadata: {
    actor: {
      identity: jo,
      interfaceType: "discord",
      role: "user",
      displayName: "Jo",
    },
    source: { messageId: "discord-1", fromTeam: true },
    spaceId: "discord:1466",
  },
};

const written = (text: string): string =>
  `# A title of its own\n\n${text}\n\nA closing remark.\n\n<!-- made by a model -->`;

const claim = (kind: FoundClaim["kind"], text: string): FoundClaim => ({
  kind,
  title: text,
  text: written(text),
  sourcePosition: 1,
  source: said,
  by: [{ identity: jo, displayName: "Jo" }],
});

let close: (() => Promise<void>) | undefined;
afterEach(async () => {
  await close?.();
  close = undefined;
});

async function brain(): Promise<{
  service: EntityService;
  deps: ChannelPickupDeps;
}> {
  const directory = await createTestDirectory();
  const logger = createSilentLogger();
  const registry = EntityRegistry.createFresh(logger);
  createConversationMemoryPlugins()
    .filter(isDeclaredEntityType)
    .forEach(({ entityType, schema, adapter }) =>
      registry.registerEntityType(entityType, schema, adapter),
    );
  const dbConfig = { url: `file:${directory.dir}/entities.db` };
  await migrateEntities(dbConfig, logger);
  const shell = createMockShell();
  const service = EntityService.createFresh({
    dbConfig,
    embeddingDbConfig: { url: `file:${directory.dir}/embeddings.db` },
    entityRegistry: registry,
    logger,
    jobQueueService: shell.getJobQueueService(),
    embeddingsEnabled: false,
    embeddingService: createRefusingEmbeddingService(),
  });
  await service.initialize();
  close = async (): Promise<void> => {
    service.close();
    await directory.cleanup();
  };
  const found: ChannelExtractionResult = {
    items: [
      {
        title: "Drop the field",
        text: written("Jo drops the company field."),
        sourcePosition: 1,
        source: said,
      },
    ],
    updates: [],
    withdrawals: [],
  };
  return {
    service,
    deps: {
      conversations: {
        get: async () => conversation,
        countMessages: async () => 1,
        getMessages: async () => [said],
      },
      bookmarks: channelBookmarks(shell.getRuntimeState()),
      extractor: { extract: async () => found },
      claims: {
        extractor: {
          extract: async () => ({
            claims: [
              claim("decision", "The company field goes."),
              claim("insight", "Few people name their company."),
            ],
          }),
        },
        insights: true,
      },
      entityService: service,
      visibility: "shared",
      group: async () => undefined,
      members: async () => [],
      now: () => new Date("2026-10-23T10:00:00.000Z"),
      contextSize: 2,
    },
  };
}

it.each([
  ["decision", "The company field goes."],
  ["insight", "Few people name their company."],
  ["action-item", "Jo drops the company field."],
])("stores a %s with text of the model's own", async (entityType, text) => {
  const { service, deps } = await brain();

  await pickUpChannel(deps, CONVERSATION, "job-1");

  const stored = await service.listEntities({
    entityType,
    options: { filter: { visibilityScope: "restricted" } },
  });
  expect(stored.map(({ content }) => content)).toEqual([
    expect.stringContaining(text),
  ]);
});

import { afterAll, beforeAll, expect, it } from "bun:test";
import type { AIGenerationSchema } from "@brains/ai-service";
import type { App } from "@brains/app";
import { type BaseEntity, publishedQuestionsContract } from "@brains/contracts";
import type { Shell } from "@brains/core";
import { JobQueueWorker } from "@brains/job-queue";
import {
  createMockProgressReporter,
  createSilentLogger,
  createTestDirectory,
  waitUntil,
} from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import { createFullPresetApp, fullPresetYaml } from "./helpers/full-preset-app";
import {
  MockLoadAIService,
  MockLoadEmbeddingService,
  MockLoadTracker,
} from "./helpers/mocked-ai-load-services";

/**
 * One whole brain, from a reply it stored for a person with Public access to
 * the FAQ its worker made of it, and what everyone can read after an admin
 * published that FAQ.
 */

/** Takes every exchange for a FAQ of its own, in the words it was given. */
class FaqModel extends MockLoadAIService {
  override async generateObject<T>(
    systemPrompt: string,
    userPrompt: string,
    schema: AIGenerationSchema<T>,
    signal?: AbortSignal,
  ): Promise<{
    object: T;
    usage: {
      promptTokens: number;
      completionTokens: number;
      totalTokens: number;
    };
  }> {
    const [, question = "", answer = ""] =
      /Question:\n(.*)\n\nAnswer:\n(.*)/.exec(userPrompt) ?? [];
    const said = [
      ...(question ? [{ reusable: true, question, answer }] : []),
      { same: false },
    ]
      .map((one) => schema.safeParse(one))
      .find(({ success }) => success);
    return said?.success
      ? {
          object: said.data,
          usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
        }
      : super.generateObject(systemPrompt, userPrompt, schema, signal);
  }
}

let directory: Awaited<ReturnType<typeof createTestDirectory>>;
let app: App;
let shell: Shell;
let worker: JobQueueWorker;

beforeAll(async () => {
  directory = await createTestDirectory("faq-from-another-brain-");
  await createFullPresetApp(directory.dir).migrate();
  const tracker = new MockLoadTracker();
  app = createFullPresetApp(directory.dir, fullPresetYaml, undefined, {
    aiService: new FaqModel(tracker, { delayMs: 0 }),
    embeddingService: new MockLoadEmbeddingService(tracker, {
      delayMs: 0,
      dimensions: 1536,
    }),
  });
  await app.initialize(
    { mode: "startup-check" },
    { migrationsCompleted: true },
  );
  shell = app.getShell();
  worker = JobQueueWorker.createFresh(
    shell.getJobQueueService(),
    {
      start: () => undefined,
      stop: async () => undefined,
      createProgressReporter: () => createMockProgressReporter(),
      emitJobCompletion: async () => undefined,
      emitJobFailure: async () => undefined,
      handleJobStatusChange: async () => undefined,
    },
    createSilentLogger(),
  );
  await worker.start();
}, 120_000);

afterAll(async () => {
  await worker.stop();
  await app.stop();
  await directory.cleanup();
});

/** The FAQ made of an answer to a person with Public access, published. */
async function publishedFrom(
  question: string,
  answer: string,
  marks: Record<string, unknown>,
): Promise<BaseEntity> {
  const conversationId = `asked: ${question}`;
  const conversations = shell.getConversationService();
  await conversations.startConversation({
    sessionId: conversationId,
    interfaceType: "mcp",
    channelId: conversationId,
    metadata: {
      channelName: "MCP",
      interfaceType: "mcp",
      channelId: conversationId,
    },
  });
  await conversations.addMessage({
    conversationId,
    role: "user",
    content: question,
    metadata: { userPermissionLevel: "public" },
  });
  await conversations.addMessage({
    conversationId,
    role: "assistant",
    content: answer,
    metadata: { userPermissionLevel: "public", ...marks },
  });
  const entityService = shell.getEntityService();
  const drafted = async (): Promise<BaseEntity | undefined> =>
    (
      await entityService.listEntities({
        entityType: "faq",
        options: { filter: { visibilityScope: "restricted" } },
      })
    ).find(({ content }) => content.includes(answer));
  await waitUntil(
    async () => (await drafted()) !== undefined,
    "the answer became a draft",
    { timeoutMs: 20_000 },
  );
  const draft = await drafted();
  if (!draft) throw new Error("No draft");
  await entityService.updateEntity({
    entity: {
      ...draft,
      metadata: { ...draft.metadata, status: "published" },
    },
  });
  const stored = await entityService.getEntity({
    entityType: "faq",
    id: draft.id,
    visibilityScope: "restricted",
  });
  if (stored?.metadata["status"] !== "published")
    throw new Error("Not published");
  return stored;
}

/** The questions a page shows anyone. */
async function shownToAnyone(): Promise<string[]> {
  const response = await shell.getMessageBus().send({
    type: publishedQuestionsContract.name,
    sender: "test",
    payload: {},
  });
  return z
    .looseObject({
      data: z.looseObject({
        faqs: z.array(z.looseObject({ answer: z.string() })),
      }),
    })
    .parse(response)
    .data.faqs.map(({ answer }) => answer);
}

it("shows nobody a published FAQ made from another brain's answer", async () => {
  const own = await publishedFrom(
    "What is a rota?",
    "A kelpworthy week of turns.",
    {},
  );
  const told = await publishedFrom(
    "What does a garden cost?",
    "The zephyranthes budget is 40.",
    { fromSharedCopy: ["third.example"], readSharedCopy: ["third.example"] },
  );

  expect(own.fromBrains).toBeUndefined();
  expect(told.fromBrains).toEqual(["third.example"]);
  expect(await shownToAnyone()).toEqual(["A kelpworthy week of turns."]);
}, 60_000);

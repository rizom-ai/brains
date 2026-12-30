import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import { ConversationService } from "@brains/conversation-service";
import { migrateConversations } from "@brains/conversation-service/migrate";
import { baseEntitySchema } from "@brains/entity-service";
import { migrateEntities } from "@brains/entity-service/migrate";
import { createTestEntityAdapter } from "@brains/entity-service/test";
import { JobQueueService } from "@brains/job-queue";
import { migrateJobQueue } from "@brains/job-queue/migrate";
import { MessageBus } from "@brains/messaging-service";
import {
  createSilentLogger,
  createTestDirectory,
  type TestDirectory,
} from "@brains/test-utils";
import { Shell } from "../src/shell";
import { createTestShellConfig } from "./helpers/test-config";

const file = { entityType: "note", id: "older-文書" };
const replacementId = "newer-file";
const type = "test:render";

describe("cleanup across the three stores", () => {
  let directory: TestDirectory;
  let shell: Shell;
  // Independent writers, as in a brain with a separate worker process.
  let chats: ConversationService;
  let jobs: JobQueueService;
  let remove: () => Promise<boolean>;

  beforeEach(async () => {
    directory = await createTestDirectory();
    const { dir } = directory;
    const logger = createSilentLogger();
    const chatDb = { url: `file:${dir}/test-conv.db` };
    const jobDb = { url: `file:${dir}/test-jobs.db` };
    await Promise.all([
      migrateEntities({ url: `file:${dir}/test.db` }),
      migrateConversations(chatDb),
      migrateJobQueue(jobDb),
    ]);
    shell = Shell.createFresh(
      createTestShellConfig(dir, { embedding: { enabled: false } }),
      { logger },
    );
    chats = ConversationService.createFreshFromConfig(
      logger,
      MessageBus.createFresh(logger),
      chatDb,
    );
    jobs = JobQueueService.createFresh(jobDb, logger);
    await Promise.all([chats.initialize(), jobs.initialize()]);
    jobs.registerHandler(type, {
      validateAndParse: (data) => data,
      process: async () => undefined,
    });
    await chats.startConversation({
      sessionId: "private",
      interfaceType: "test",
      channelId: "channel",
      metadata: {
        channelName: "Private",
        interfaceType: "test",
        channelId: "channel",
      },
    });
    shell
      .getEntityRegistry()
      .registerEntityType(
        "note",
        baseEntitySchema,
        createTestEntityAdapter("note"),
      );
    const service = shell.getEntityService();
    for (const [id, day] of [
      [file.id, 1],
      [replacementId, 2],
    ] as const) {
      await service.createEntity({
        entity: {
          entityType: file.entityType,
          id,
          content: "Body",
          metadata: {},
          visibility: "public",
          created: `2026-01-0${day}T00:00:00Z`,
        },
      });
    }
    const review = await service.reviewArtifact(
      { ...file, replacementId, visibilityScope: "public" },
      (id) => chats.mentionsArtifact(id),
    );
    if (review?.kind !== "unused")
      throw new Error("Expected an unused file at review");
    remove = (): Promise<boolean> =>
      service.deleteEntity({
        ...file,
        options: {
          retireIfUnused: {
            expectedRevision: review.revision,
            replacementId,
            replacementRevision: review.replacement.revision,
          },
        },
      });
  });

  afterEach(async () => {
    jobs.close();
    chats.close();
    await shell.shutdown();
    await directory.cleanup();
  });

  function attach(): Promise<void> {
    return chats.addMessage({
      conversationId: "private",
      role: "assistant",
      content: "Private message",
      metadata: { cards: [{ attachment: { source: { entityId: file.id } } }] },
    });
  }

  it("keeps a file attached in a private message after review", async () => {
    await attach();
    expect(await remove()).toBe(false);
    expect(await shell.getEntityService().getEntity(file)).not.toBeNull();
    await chats.deleteConversation("private");
    expect(await remove()).toBe(true);
    expect(
      await shell.getEntityService().getEntity({ ...file, id: replacementId }),
    ).not.toBeNull();
  });

  it("rechecks pending and processing payloads, including encoded links, but not completed history", async () => {
    const id = await jobs.enqueue({
      type,
      data: { url: `/files/${encodeURIComponent(file.id)}` },
    });
    expect(await remove()).toBe(false);
    const attempt = await jobs.dequeue();
    expect(attempt?.id).toBe(id);
    expect(await remove()).toBe(false);
    expect(await jobs.complete(id, {}, attempt?.attemptId ?? undefined)).toBe(
      true,
    );
    expect(await remove()).toBe(true);
  });

  it("keeps the file when a queue writer wins and releases the earlier chat reservation", async () => {
    const release = await jobs.reserveUnusedArtifact("other-file");
    if (!release) throw new Error("Expected a queue writer");
    try {
      expect(await remove()).toBe(false);
      await attach();
    } finally {
      release();
    }
    expect(await remove()).toBe(false);
    expect(await shell.getEntityService().getEntity(file)).not.toBeNull();
  });

  it("does not fall back to an unguarded cleanup if chat is unavailable", async () => {
    const service = shell.getEntityService();
    shell.getConversationService().close();
    await expect(remove()).rejects.toThrow("closed");
    expect(await service.getEntity(file)).not.toBeNull();
    // Ordinary, explicitly requested deletes don't depend on either store.
    expect(await service.deleteEntity(file)).toBe(true);
  });

  it("keeps both writer reservations past the delete callback and releases both after rollback", async () => {
    const service = shell.getEntityService();
    const store = service.getProjectionStore();
    const run = store.withDirtyInputs.bind(store);
    const refused = Promise.withResolvers<void>();
    const client = chats.getDatabaseClient();
    const reconnect = client.reconnect.bind(client);
    spyOn(client, "reconnect").mockImplementation(() => {
      refused.resolve();
      return reconnect();
    });
    let message: Promise<void> | undefined;
    store.withDirtyInputs = (inputs, mutate): Promise<never> =>
      run(inputs, async (transaction, markDirty) => {
        await mutate(transaction, markDirty);
        // The row is gone inside this transaction, but its commit is still ahead.
        expect(await jobs.reserveUnusedArtifact("unrelated")).toBeNull();
        message = attach();
        expect(
          await Promise.race([
            refused.promise.then(() => "busy"),
            message.then(() => "written"),
          ]),
        ).toBe("busy");
        throw new Error("abort entity commit");
      });
    await expect(remove()).rejects.toThrow("abort entity commit");
    store.withDirtyInputs = run;
    await message;
    expect(await chats.mentionsArtifact(file.id)).toBe(true);
    expect(
      await jobs.enqueue({ type, data: { entityId: file.id } }),
    ).toBeTruthy();
    expect(await service.getEntity(file)).not.toBeNull();
    expect(await remove()).toBe(false);
  });
});

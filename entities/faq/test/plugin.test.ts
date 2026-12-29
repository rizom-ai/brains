import { beforeEach, describe, expect, it } from "bun:test";
import { randomUUID } from "node:crypto";
import {
  CONVERSATION_GUEST_MESSAGE_ADDED_CHANNEL,
  CONVERSATION_MESSAGE_ADDED_CHANNEL,
} from "@brains/plugins";
import { askedBeforeContract } from "@brains/contracts";
import { createTestEntity } from "@brains/entity-service/test";
import {
  createMockShell,
  createMockAuthBackend,
  createPluginHarness,
  refuseEnqueues,
} from "@brains/plugins/test";
import { createSilentLogger, waitUntil } from "@brains/test-utils";
import { createFaqPlugins } from "./faq-plugins";

/** What the embedding job announces once an entity's embedding is stored. */
function embeddingReady(
  entityType: string,
  entityId: string,
): { entityType: string; entityId: string; entity: object } {
  return {
    entityType,
    entityId,
    entity: createTestEntity(entityType, { id: entityId }),
  };
}

describe("the faq package", () => {
  let harness: ReturnType<typeof createPluginHarness>;

  beforeEach(async () => {
    harness = createPluginHarness({
      dataDir: `/tmp/test-faq-plugin-${randomUUID()}`,
    });
    for (const plugin of createFaqPlugins())
      await harness.installPlugin(plugin);
  });

  async function addMessage(
    role: "user" | "assistant",
    metadata?: Record<string, unknown>,
  ): Promise<void> {
    await harness.sendMessage(CONVERSATION_MESSAGE_ADDED_CHANNEL, {
      conversationId: "conv-1",
      messageId: "m2",
      role,
      content: "text",
      ...(metadata ? { metadata } : {}),
      timestamp: new Date().toISOString(),
    });
  }

  async function queuedCaptures(): Promise<unknown[]> {
    const jobs = await harness
      .getMockShell()
      .getJobQueueService()
      .getActiveJobs();
    return jobs
      .filter((job) => job.type.endsWith("faq-capture"))
      .map((job) => JSON.parse(job.data));
  }

  it("answers the shell's asked-before question, with nothing when no FAQ asks it", async () => {
    const response = await harness.sendMessage(askedBeforeContract.name, {
      question: "How does Rizom keep memory?",
    });
    expect(response).toEqual({});
    // A question that is not one is refused, so the shell hears no hit.
    const blank: unknown = await harness.sendMessage(askedBeforeContract.name, {
      question: "",
    });
    expect(blank).toBeUndefined();
  });

  it("leaves the shell's asked-before question unanswered while FAQs are off", async () => {
    const off = createPluginHarness({
      dataDir: `/tmp/test-faq-plugin-off-${randomUUID()}`,
    });
    for (const plugin of createFaqPlugins({ enabled: false }))
      await off.installPlugin(plugin);
    const response: unknown = await off.sendMessage(askedBeforeContract.name, {
      question: "How does Rizom keep memory?",
    });
    expect(response).toBeUndefined();
  });

  it("registers the faq entity type without tools", () => {
    expect(harness.getEntityService().getEntityTypes()).toContain("faq");
    expect(harness.getCapabilities().tools).toHaveLength(0);
  });

  it("only admits new public replies after the owner enables capture", async () => {
    const brain = createPluginHarness({ encryptionKey: "z".repeat(32) });
    brain
      .getMockShell()
      .getAuthRegistry()
      .bindBackend(
        createMockAuthBackend({
          resolveSession: async () => ({
            userId: "owner",
            personId: "person",
            displayName: "Admin",
            status: "active",
            permissionLevel: "admin",
            role: "admin",
            isAnchor: true,
          }),
        }),
      );
    const plugins = createFaqPlugins({ ownerAutomation: "paused" });
    for (const plugin of plugins) await brain.installPlugin(plugin);
    const post = plugins
      .flatMap((p) => p.getWebRoutes?.() ?? [])
      .find(
        (r) =>
          r.method === "POST" && r.path === "/api/capabilities/faq-capture",
      );
    if (!post) throw new Error("No delegated FAQ route");
    const reply = async (messageId: string): Promise<void> => {
      await brain.sendMessage(CONVERSATION_GUEST_MESSAGE_ADDED_CHANNEL, {
        conversationId: "guest",
        messageId,
        role: "assistant",
        position: 3,
      });
    };
    await reply("paused");
    const result = await post.handler(
      new Request(`https://brain.test${post.path}`, {
        method: "POST",
        headers: {
          origin: "https://brain.test",
          "content-type": "application/json",
        },
        body: JSON.stringify({ action: "enable", revision: 0 }),
      }),
      { remoteAddress: "127.0.0.1" },
    );
    expect(result.status).toBe(200);
    await reply("enabled");
    const jobs = await brain
      .getMockShell()
      .getJobQueueService()
      .getActiveJobs();
    expect(jobs.map((job) => JSON.parse(job.data))).toEqual([
      expect.objectContaining({ messageId: "enabled" }),
    ]);
    await brain.reset();
  });

  it("queues a capture for a public reply with its position", async () => {
    const shell = harness.getMockShell();
    const conversations = shell.getConversationService();
    shell.getConversationService = (): typeof conversations => ({
      ...conversations,
      countMessages: async (): Promise<number> => 7,
    });
    await addMessage("assistant", { userPermissionLevel: "public" });

    expect(await queuedCaptures()).toEqual([
      {
        conversationId: "conv-1",
        messageId: "m2",
        userPermissionLevel: "public",
        position: 7,
      },
    ]);
  });

  // An operator asking about their own brain is not a question a FAQ
  // answers; only public turns and site visitors are captured.
  it.each(["trusted", "admin"])(
    "does not capture a reply to a %s operator",
    async (userPermissionLevel) => {
      await addMessage("assistant", { userPermissionLevel });

      expect(await queuedCaptures()).toEqual([]);
    },
  );

  it("does not capture a reply to an operator asking in a public channel", async () => {
    await addMessage("assistant", {
      userPermissionLevel: "public",
      actorPermissionLevel: "admin",
    });

    expect(await queuedCaptures()).toEqual([]);
  });

  // A guest, whose account is Public, was answered from their group's records.
  it("does not capture a reply made from a group's records", async () => {
    await addMessage("assistant", {
      userPermissionLevel: "public",
      groupRecordsOf: ["grp_board"],
    });

    expect(await queuedCaptures()).toEqual([]);
  });

  it("ignores user messages", async () => {
    await addMessage("user", { userPermissionLevel: "admin" });

    expect(await queuedCaptures()).toEqual([]);
  });

  it("ignores replies without a recorded permission level", async () => {
    await addMessage("assistant");

    expect(await queuedCaptures()).toEqual([]);
  });

  // Visitors ask the questions a public FAQ answers. Their replies become
  // public drafts the owner reviews; their own messages are never captured.
  it("queues a public capture for a reply to a site visitor", async () => {
    await harness.sendMessage(CONVERSATION_GUEST_MESSAGE_ADDED_CHANNEL, {
      conversationId: "guest-1",
      messageId: "g2",
      role: "assistant",
      position: 4,
    });
    await harness.sendMessage(CONVERSATION_GUEST_MESSAGE_ADDED_CHANNEL, {
      conversationId: "guest-1",
      messageId: "g1",
      role: "user",
      position: 3,
    });

    expect(await queuedCaptures()).toEqual([
      {
        conversationId: "guest-1",
        messageId: "g2",
        userPermissionLevel: "public",
        position: 4,
      },
    ]);
  });
});

describe("the faq package refused enqueues", () => {
  // The job queue refuses an enqueue while another process holds its write
  // lock; a capture or fold dropped then would never be made.
  it("queues a capture the queue refused once it admits it", async () => {
    const harness = createPluginHarness({
      dataDir: `/tmp/test-faq-plugin-${randomUUID()}`,
    });
    for (const plugin of createFaqPlugins())
      await harness.installPlugin(plugin);
    const queue = harness.getMockShell().getJobQueueService();
    const refusals = refuseEnqueues(queue, 1);

    await harness.sendMessage(CONVERSATION_GUEST_MESSAGE_ADDED_CHANNEL, {
      conversationId: "guest-1",
      messageId: "g2",
      role: "assistant",
      position: 4,
    });
    expect(refusals.count).toBe(1);

    await waitUntil(
      async () =>
        (await queue.getActiveJobs()).some((job) =>
          job.type.endsWith("faq-capture"),
        ),
      "the refused capture to be queued",
      { timeoutMs: 5_000 },
    );
    await harness.reset();
  });

  it("queues a fold the queue refused once it admits it", async () => {
    const harness = createPluginHarness({
      dataDir: `/tmp/test-faq-plugin-${randomUUID()}`,
    });
    for (const plugin of createFaqPlugins())
      await harness.installPlugin(plugin);
    const queue = harness.getMockShell().getJobQueueService();
    refuseEnqueues(queue, 1);

    await harness.sendMessage(
      "entity:embedding:ready",
      embeddingReady("faq", "faq-1"),
    );

    await waitUntil(
      async () =>
        (await queue.getActiveJobs()).some((job) =>
          job.type.endsWith("faq-reconcile"),
        ),
      "the refused fold to be queued",
      { timeoutMs: 5_000 },
    );
    await harness.reset();
  });

  it("stops retrying a refused capture when the plugin shuts down", async () => {
    const harness = createPluginHarness({
      dataDir: `/tmp/test-faq-plugin-${randomUUID()}`,
    });
    for (const plugin of createFaqPlugins())
      await harness.installPlugin(plugin);
    const queue = harness.getMockShell().getJobQueueService();
    const refusals = refuseEnqueues(queue, Number.POSITIVE_INFINITY);

    await harness.sendMessage(CONVERSATION_GUEST_MESSAGE_ADDED_CHANNEL, {
      conversationId: "guest-1",
      messageId: "g2",
      role: "assistant",
      position: 4,
    });
    await waitUntil(() => refusals.count >= 2, "a retry to be refused", {
      timeoutMs: 5_000,
    });
    await harness.reset();
    const attempts = refusals.count;
    await Bun.sleep(2_500);

    expect(refusals.count).toBe(attempts);
  });
});

describe("the faq package site surface", () => {
  it("keeps FAQs out of broad searches, so answers never cite them as sources", async () => {
    const harness = createPluginHarness({
      dataDir: `/tmp/test-faq-plugin-${randomUUID()}`,
    });
    for (const plugin of createFaqPlugins())
      await harness.installPlugin(plugin);

    expect(
      harness.getEntityRegistry().getEntityTypeConfig("faq"),
    ).toMatchObject({ includeInBroadSearch: false });
  });

  it("moves sources stored in frontmatter into the body", async () => {
    const harness = createPluginHarness({
      dataDir: `/tmp/test-faq-plugin-${randomUUID()}`,
    });
    for (const plugin of createFaqPlugins())
      await harness.installPlugin(plugin);

    expect(
      harness.getEntityRegistry().getEntityTypeConfig("faq"),
    ).toMatchObject({ translatedFields: ["sources"] });
  });

  it("makes publishing a FAQ a publish action", async () => {
    const harness = createPluginHarness({
      dataDir: `/tmp/test-faq-plugin-${randomUUID()}`,
    });
    for (const plugin of createFaqPlugins())
      await harness.installPlugin(plugin);

    expect(
      harness.getEntityRegistry().getEntityTypeConfig("faq").publish,
    ).toEqual({ publishStatuses: ["published"] });
  });

  it("offers a section for sites to place, without an automatic route", async () => {
    const harness = createPluginHarness({
      dataDir: `/tmp/test-faq-plugin-${randomUUID()}`,
    });
    for (const plugin of createFaqPlugins())
      await harness.installPlugin(plugin);

    const templates = [...harness.getTemplates().keys()];
    expect(templates.some((name) => name.endsWith("faq-section"))).toBe(true);
    expect(templates.some((name) => name.endsWith("faq-list"))).toBe(false);
    expect([...harness.getDataSources().keys()]).toContain("faq:entities");
  });
});

describe("the faq package disabled", () => {
  it("queues nothing when capture is disabled", async () => {
    const harness = createPluginHarness({
      dataDir: `/tmp/test-faq-plugin-${randomUUID()}`,
    });
    for (const plugin of createFaqPlugins({ enabled: false }))
      await harness.installPlugin(plugin);

    await harness.sendMessage(CONVERSATION_MESSAGE_ADDED_CHANNEL, {
      conversationId: "conv-1",
      messageId: "m2",
      role: "assistant",
      content: "text",
      metadata: { userPermissionLevel: "admin" },
      timestamp: new Date().toISOString(),
    });

    const jobs = await harness
      .getMockShell()
      .getJobQueueService()
      .getActiveJobs();
    expect(jobs.filter((job) => job.type.endsWith("faq-capture"))).toEqual([]);
  });

  it("queues nothing for a site visitor's reply when capture is disabled", async () => {
    const harness = createPluginHarness({
      dataDir: `/tmp/test-faq-plugin-${randomUUID()}`,
    });
    for (const plugin of createFaqPlugins({ enabled: false }))
      await harness.installPlugin(plugin);

    await harness.sendMessage(CONVERSATION_GUEST_MESSAGE_ADDED_CHANNEL, {
      conversationId: "guest-1",
      messageId: "g2",
      role: "assistant",
      position: 4,
    });

    const jobs = await harness
      .getMockShell()
      .getJobQueueService()
      .getActiveJobs();
    expect(jobs.filter((job) => job.type.endsWith("faq-capture"))).toEqual([]);
  });
});

describe("the faq package reconciliation", () => {
  it("queues a reconcile when a FAQ's embedding is ready, and only then", async () => {
    const harness = createPluginHarness({
      dataDir: `/tmp/test-faq-plugin-${randomUUID()}`,
    });
    for (const plugin of createFaqPlugins())
      await harness.installPlugin(plugin);

    await harness.sendMessage(
      "entity:embedding:ready",
      embeddingReady("note", "note-1"),
    );
    await harness.sendMessage(
      "entity:embedding:ready",
      embeddingReady("faq", "faq-1"),
    );

    const jobs = await harness
      .getMockShell()
      .getJobQueueService()
      .getActiveJobs();
    expect(
      jobs
        .filter((job) => job.type.endsWith("faq-reconcile"))
        .map((job) => JSON.parse(job.data)),
    ).toEqual([{ entityId: "faq-1" }]);
  });

  // A quiet rewrite re-embeds a FAQ it restated: the FAQ was findable by
  // meaning before, so there is nothing new to fold.
  it("queues no reconcile for a restated FAQ's fresh embedding", async () => {
    const harness = createPluginHarness({
      dataDir: `/tmp/test-faq-plugin-${randomUUID()}`,
    });
    for (const plugin of createFaqPlugins())
      await harness.installPlugin(plugin);

    await harness.sendMessage("entity:embedding:ready", {
      ...embeddingReady("faq", "faq-1"),
      restated: true,
    });

    const jobs = await harness
      .getMockShell()
      .getJobQueueService()
      .getActiveJobs();
    expect(jobs.filter((job) => job.type.endsWith("faq-reconcile"))).toEqual(
      [],
    );
  });
});

describe("the faq package evals", () => {
  it("registers the classifyExchange and sameQuestion eval handlers", async () => {
    const harness = createPluginHarness({
      dataDir: `/tmp/test-faq-plugin-${randomUUID()}`,
    });
    const registrations: string[] = [];
    harness.getMockShell().registerEvalHandler = (
      pluginId,
      handlerId,
    ): void => {
      registrations.push(`${pluginId}:${handlerId}`);
    };

    for (const plugin of createFaqPlugins())
      await harness.installPlugin(plugin);

    expect(registrations.sort()).toEqual([
      "faq:classifyExchange",
      "faq:sameQuestion",
    ]);
  });

  // Embeddings are computed in the worker, so the worker hears the event.
  it("queues the reconcile in the worker, where the embedding was made", async () => {
    const shell = createMockShell({
      logger: createSilentLogger("faq-worker-test"),
      dataDir: `/tmp/test-faq-worker-${randomUUID()}`,
    });
    for (const plugin of createFaqPlugins())
      await plugin.register(shell, { executionOnly: true });

    await shell.getMessageBus().send({
      type: "entity:embedding:ready",
      payload: embeddingReady("faq", "faq-1"),
      sender: "embedding",
      broadcast: true,
    });

    const jobs = await shell.getJobQueueService().getActiveJobs();
    expect(
      jobs
        .filter((job) => job.type.endsWith("faq-reconcile"))
        .map((job) => JSON.parse(job.data)),
    ).toEqual([{ entityId: "faq-1" }]);
  });
});

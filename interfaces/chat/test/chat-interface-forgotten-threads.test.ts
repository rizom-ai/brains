import { afterEach, describe, expect, it, mock, setSystemTime } from "bun:test";
import type { IConversationService } from "@brains/plugins";
import {
  MockChatSdk,
  authState,
  baseMatrixConfig,
  createChatPlugin,
  createMessage,
  createPlugin,
  createSentMessage,
  createThread,
  getFirstPromptActionToken,
  setupChatInterfaceTest,
  type MockThread,
} from "./harness/chat-interface-harness";
import { ROOM } from "./harness/matrix-room";

const usage = { promptTokens: 1, completionTokens: 2, totalTokens: 3 };
const THREAD = "discord:guild-123:channel-123:thread-456";

const image = {
  id: "generated",
  entityType: "image",
  content: "data:image/png;base64,iVBORw0KGgo=",
  metadata: {},
  visibility: "public" as const,
  created: "2026-01-01T00:00:00.000Z",
  updated: "2026-01-01T00:00:00.000Z",
  contentHash: "hash",
};

describe("ChatInterface in a thread it no longer remembers", () => {
  const suite = setupChatInterfaceTest();

  afterEach(async () => {
    setSystemTime();
    await daemons().stopPlugin("chat");
  });

  function daemons(): ReturnType<
    ReturnType<typeof suite.harness.getMockShell>["getDaemonRegistry"]
  > {
    return suite.harness.getMockShell().getDaemonRegistry();
  }

  /** Two hours on, past the hour a thread is remembered. */
  function goIdle(): void {
    setSystemTime(new Date(Date.now() + 2 * 3_600_000));
  }

  async function mention(thread: MockThread): Promise<void> {
    await MockChatSdk.instances[0]?.handlers.mentions[0]?.(
      thread,
      createMessage(),
    );
  }

  async function click(
    thread: MockThread,
    actionId: string,
    value: string,
  ): Promise<void> {
    const action = MockChatSdk.instances[0]?.handlers.actions.find(
      ({ actionIds }) => actionIds.includes(actionId),
    );
    if (!action) throw new Error(`No handler for ${actionId}`);
    await action.handler({
      actionId,
      adapter: { name: thread.adapter.name },
      messageId: "m-1",
      openModal: async () => undefined,
      raw: {},
      thread,
      threadId: thread.id,
      user: createMessage().author,
      value,
    });
  }

  function posted(thread: MockThread | undefined): string {
    return JSON.stringify(thread?.post.mock.calls ?? []);
  }

  function finishJob(
    status: "completed" | "processing" = "completed",
    routing = { interfaceType: "discord", channelId: THREAD },
  ): Promise<unknown> {
    return suite.harness.sendMessage("job-progress", {
      id: "job-1",
      type: "job",
      status,
      message: "Poster ready",
      metadata: {
        rootJobId: "job-1",
        operationType: "content_operations",
        operationTarget: "Poster",
        ...routing,
      },
    });
  }

  it("answers a suggested action clicked after an idle hour", async () => {
    await suite.harness.installPlugin(createPlugin());
    suite.agentService.chat
      .mockResolvedValueOnce({
        text: "Pick one.",
        usage,
        cards: [
          {
            kind: "actions",
            id: "actions-1",
            title: "Next",
            actions: [
              { type: "prompt", id: "a-1", label: "Draft", prompt: "Draft it" },
            ],
          },
        ],
      })
      .mockResolvedValueOnce({ text: "Drafted announcement.", usage });
    const thread = createThread();
    await mention(thread);
    goIdle();

    await click(thread, "chat.prompt", getFirstPromptActionToken(thread));

    expect(suite.agentService.chat).toHaveBeenCalledTimes(2);
    expect(posted(thread)).toContain("Drafted announcement.");
  });

  it("posts the receipt of an approval clicked after an idle hour", async () => {
    await suite.harness.installPlugin(createPlugin());
    suite.agentService.chat.mockResolvedValueOnce({
      text: "Please confirm.",
      usage,
      pendingConfirmations: [
        {
          id: "approval-1",
          toolName: "system_delete",
          summary: "Delete thing",
          args: {},
        },
      ],
    });
    suite.agentService.confirmPendingAction.mockResolvedValueOnce({
      text: "Deleted the thing.",
      usage,
    });
    const thread = createThread();
    await mention(thread);
    goIdle();

    await click(thread, "approval.confirm", "approval-1");

    expect(posted(thread)).toContain("Deleted the thing.");
  });

  it("posts the receipt of an approval restored after a restart", async () => {
    const getConversationService = suite.harness
      .getMockShell()
      .getConversationService();
    suite.harness.getMockShell().getConversationService =
      (): IConversationService => ({
        ...getConversationService,
        getMessages: mock(() =>
          Promise.resolve([
            {
              id: "assistant-message-1",
              conversationId: `discord-${THREAD}`,
              role: "assistant" as const,
              content: "Please confirm.",
              timestamp: new Date().toISOString(),
              metadata: JSON.stringify({
                cards: [
                  {
                    kind: "tool-approval",
                    id: "approval-1",
                    toolName: "system_publish",
                    summary: "Publish post",
                    state: "approval-requested",
                  },
                ],
              }),
            },
          ]),
        ),
      });
    await suite.harness.installPlugin(createPlugin());
    suite.agentService.confirmPendingAction.mockResolvedValueOnce({
      text: "Published the post.",
      usage,
    });
    const thread = createThread();

    await click(thread, "approval.confirm", "approval-1");

    expect(posted(thread)).toContain("Published the post.");
  });

  it("reports a job that ends after an idle hour on the answer that queued it, and sends its file", async () => {
    authState.resolveIdentityAccess = mock(async () => ({
      state: "resolved" as const,
      principal: {
        userId: "mira",
        personId: "mira",
        displayName: "Mira",
        role: "trusted" as const,
        status: "active" as const,
        permissionLevel: "trusted" as const,
        isAnchor: false,
      },
    }));
    await suite.harness.installPlugin(createPlugin());
    const editMessage = mock(
      async (threadId: string, id: string, _message: unknown) => ({
        id,
        threadId,
        raw: {},
      }),
    );
    const adapter = { name: "discord", editMessage };
    suite.agentService.chat.mockResolvedValueOnce({
      text: "Queued.",
      usage,
      cards: [
        {
          kind: "attachment",
          id: "card-1",
          title: "Poster",
          jobId: "job-1",
          attachment: {
            mediaType: "image/png",
            url: "/api/chat/attachments/image?id=generated",
            filename: "poster.png",
            source: { entityType: "image", entityId: "generated" },
          },
        },
      ],
    });
    const thread = createThread({
      adapter,
      post: mock(async () => createSentMessage("answer-1")),
    });
    MockChatSdk.instances[0]?.threads.set(THREAD, thread);
    await mention(thread);
    await daemons().startPlugin("chat");
    suite.harness.addEntities([image]);
    thread.post.mockClear();
    goIdle();

    await finishJob();

    expect(editMessage).toHaveBeenCalledTimes(1);
    expect(editMessage).toHaveBeenCalledWith(
      THREAD,
      "answer-1",
      expect.objectContaining({
        fallbackText: expect.stringContaining("Job completed"),
      }),
    );
    expect(posted(thread)).toContain('"files"');
  });

  it("reports a job that ends after a restart where it was asked for", async () => {
    await suite.harness.installPlugin(createPlugin());
    await daemons().startPlugin("chat");

    await finishJob("processing");
    expect(posted(MockChatSdk.instances[0]?.threads.get(THREAD))).toBe("[]");

    await finishJob();
    expect(posted(MockChatSdk.instances[0]?.threads.get(THREAD))).toContain(
      "Job completed: content operations: Poster",
    );
  });

  it("does not report a job in a channel the bot may no longer use", async () => {
    await suite.harness.installPlugin(
      createPlugin({ allowedChannels: ["another-channel"] }),
    );
    await daemons().startPlugin("chat");

    await finishJob();

    expect(posted(MockChatSdk.instances[0]?.threads.get(THREAD))).toBe("[]");
  });

  it("reports a job after a restart in a Matrix room once the bot knows the room", async () => {
    await suite.harness.installPlugin(
      createChatPlugin(
        { adapters: { matrix: baseMatrixConfig }, gatewayRunMs: 50 },
        undefined,
        {
          fetch: async () => Response.json({ access_token: "t" }),
        },
      ),
    );
    // Before its first sync the client would write in the clear in an
    // encrypted room.
    let members = 0;
    const fetchChannelInfo = mock(async () => ({
      id: ROOM,
      metadata: {},
      memberCount: members++,
    }));
    const thread = createThread({
      id: ROOM,
      channelId: ROOM,
      adapter: {
        name: "matrix",
        fetchChannelInfo,
        channelIdFromThreadId: (id: string): string => id,
      },
    });
    MockChatSdk.instances[0]?.threads.set(ROOM, thread);
    await daemons().startPlugin("chat");

    await finishJob("completed", { interfaceType: "matrix", channelId: ROOM });

    expect(fetchChannelInfo).toHaveBeenCalledTimes(2);
    expect(posted(thread)).toContain("Job completed");
  });
});

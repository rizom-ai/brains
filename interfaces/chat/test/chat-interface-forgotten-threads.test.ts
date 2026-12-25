import { afterEach, describe, expect, it, mock, setSystemTime } from "bun:test";
import type { AnswerReaders } from "@brains/contracts";
import { createExternalActorId } from "@brains/contracts";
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
import { ROOM, matrixRoom } from "./harness/matrix-room";

const usage = { promptTokens: 1, completionTokens: 2, totalTokens: 3 };
const THREAD = "discord:guild-123:channel-123:thread-456";
const HERE = { interfaceType: "discord", channelId: THREAD };
const MIRA = "@mira:brain.example.com";
const JO = "@jo:brain.example.com";
const STRANGER = "@guest:elsewhere.example.com";
/** Said in place of a result whose readers may be others now. */
const HELD_BACK = "I kept the result back";
const EVERYONE: AnswerReaders = { kind: "place", permissionLevel: "public" };
const TEAM: AnswerReaders = { kind: "place", permissionLevel: "trusted" };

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
    metadata: {
      interfaceType: string;
      channelId: string;
      readers?: AnswerReaders;
      requestedByActor?: unknown;
    } = { ...HERE, readers: EVERYONE },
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
        ...metadata,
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

    await finishJob("completed", {
      interfaceType: "matrix",
      channelId: ROOM,
      readers: EVERYONE,
    });

    expect(fetchChannelInfo).toHaveBeenCalledTimes(2);
    expect(posted(thread)).toContain("Job completed");
  });

  function link(people: Record<string, "admin" | "trusted">): void {
    authState.resolveIdentityAccess = mock(
      async ({ subject }: { subject: string }) => {
        const role = people[subject];
        return role
          ? {
              state: "resolved" as const,
              principal: {
                userId: subject,
                personId: subject,
                displayName: subject,
                role,
                status: "active" as const,
                permissionLevel: role,
                isAnchor: false,
              },
            }
          : { state: "unbound" as const };
      },
    );
  }

  /** Everything the thread was shown after a restart and a job's end. */
  async function shownInDiscord(
    teamChannels: string[],
    readers?: AnswerReaders,
  ): Promise<string> {
    await suite.harness.installPlugin(createPlugin({ teamChannels }));
    await daemons().startPlugin("chat");
    await finishJob("completed", { ...HERE, ...(readers && { readers }) });
    return posted(MockChatSdk.instances[0]?.threads.get(THREAD));
  }

  it("reports a team's job after a restart while only the team reads there", async () => {
    const shown = await shownInDiscord(["channel-123"], TEAM);

    expect(shown).toContain("Poster ready");
    expect(shown).not.toContain(HELD_BACK);
  });

  it("says only that a job ended once more people can read there", async () => {
    const shown = await shownInDiscord([], TEAM);

    expect(shown).toContain(HELD_BACK);
    expect(shown).not.toContain("Poster");
  });

  it("says only that a job ended when it does not say who could read", async () => {
    const shown = await shownInDiscord(["channel-123"]);

    expect(shown).toContain(HELD_BACK);
    expect(shown).not.toContain("Poster");
  });

  async function matrixAfterRestart(
    members: string[],
  ): Promise<ReturnType<typeof matrixRoom>> {
    await suite.harness.installPlugin(
      createChatPlugin(
        { adapters: { matrix: baseMatrixConfig }, gatewayRunMs: 50 },
        () => {
          const resolver = authState.resolveIdentityAccess;
          return resolver ? { resolveIdentityAccess: resolver } : undefined;
        },
        { fetch: async () => Response.json({ access_token: "t" }) },
      ),
    );
    const room = matrixRoom(members);
    Object.assign(room.thread.adapter, {
      channelIdFromThreadId: (id: string): string => id,
      fetchChannelInfo: async () => ({
        id: ROOM,
        metadata: {},
        memberCount: members.length + 1,
      }),
    });
    MockChatSdk.instances[0]?.threads.set(ROOM, room.thread);
    await daemons().startPlugin("chat");
    return room;
  }

  function finishMatrixJob(
    readers: AnswerReaders,
    requestedByActor?: unknown,
  ): Promise<unknown> {
    return finishJob("completed", {
      interfaceType: "matrix",
      channelId: ROOM,
      readers,
      requestedByActor,
    });
  }

  it("reports a team's job after a restart in its Matrix room", async () => {
    link({ [MIRA]: "admin", [JO]: "trusted" });
    const { thread } = await matrixAfterRestart([MIRA, JO]);

    await finishMatrixJob(TEAM);

    expect(posted(thread)).toContain("Poster ready");
  });

  it("says only that a job ended in a Matrix room a guest was invited to", async () => {
    link({ [MIRA]: "admin", [JO]: "trusted" });
    const { thread, invite } = await matrixAfterRestart([MIRA, JO]);
    invite(STRANGER);

    await finishMatrixJob(TEAM);

    expect(posted(thread)).toContain(HELD_BACK);
    expect(posted(thread)).not.toContain("Poster");
  });

  it("reports a job asked for in private to the person who asked alone", async () => {
    link({ [MIRA]: "admin", [JO]: "trusted" });
    const { thread, invite } = await matrixAfterRestart([MIRA]);
    const mira = { kind: "user", userId: MIRA };
    const guest = {
      kind: "external",
      externalActorId: createExternalActorId("matrix", MIRA),
    };

    await finishMatrixJob({ kind: "asker" }, mira);
    expect(posted(thread)).toContain("Poster ready");

    // Someone who had no account when they asked is known by their address.
    thread.post.mockClear();
    await finishMatrixJob({ kind: "asker" }, guest);
    expect(posted(thread)).toContain("Poster ready");

    thread.post.mockClear();
    await finishMatrixJob({ kind: "asker" }, { kind: "user", userId: JO });
    expect(posted(thread)).toContain(HELD_BACK);

    thread.post.mockClear();
    invite(JO);
    await finishMatrixJob({ kind: "asker" }, mira);
    expect(posted(thread)).toContain(HELD_BACK);
    expect(posted(thread)).not.toContain("Poster");
  });

  it("keeps a job's result and file back when a room opened up while it was idle", async () => {
    link({ [MIRA]: "admin", [JO]: "trusted" });
    const { thread, invite } = await matrixAfterRestart([MIRA, JO]);
    suite.harness.addEntities([image]);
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
    await MockChatSdk.instances[0]?.handlers.mentions[0]?.(
      thread,
      createMessage({
        author: { ...createMessage().author, userId: MIRA },
      }),
    );
    thread.post.mockClear();
    goIdle();
    invite(STRANGER);

    await finishMatrixJob(TEAM);

    expect(thread.post).toHaveBeenCalledTimes(1);
    expect(posted(thread)).toContain(HELD_BACK);
    expect(posted(thread)).not.toContain('"files"');
  });
});

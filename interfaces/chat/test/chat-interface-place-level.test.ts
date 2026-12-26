import { afterEach, describe, expect, it, mock, setSystemTime } from "bun:test";
import {
  commentRoomsContract,
  roomGroupContract,
  spaceNoticeContract,
  studioEntryContextContract,
} from "@brains/contracts";
import { PermissionService } from "@brains/plugins/test";
import type { ChatInterfaceInstance } from "./harness/chat-interface-harness";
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
  type MockAuthPrincipal,
  type MockMessage,
  type MockSentMessage,
  type MockThread,
} from "./harness/chat-interface-harness";
import { ROOM, matrixRoom } from "./harness/matrix-room";

const MIRA = "@mira:brain.example.com";
const JO = "@jo:brain.example.com";
const STRANGER = "@sam:elsewhere.example";

function principal(
  userId: string,
  permissionLevel: MockAuthPrincipal["permissionLevel"],
): MockAuthPrincipal {
  return {
    userId,
    personId: userId,
    displayName: userId,
    role: permissionLevel,
    status: "active",
    permissionLevel,
    isAnchor: false,
  };
}

/** Links accounts to people of the brain, by their platform id. */
function link(
  people: Record<string, MockAuthPrincipal["permissionLevel"]>,
): void {
  authState.resolveIdentityAccess = mock(async ({ subject }) => {
    const level = people[subject];
    return level
      ? { state: "resolved" as const, principal: principal(subject, level) }
      : { state: "unbound" as const };
  });
}

function from(userId: string, text = "What is our plan?"): MockMessage {
  return createMessage({
    text,
    threadId: ROOM,
    author: {
      userId,
      userName: "mira",
      fullName: "Mira",
      isBot: false,
      isMe: false,
    },
  });
}

function matrixPlugin(): ChatInterfaceInstance {
  return createChatPlugin(
    { adapters: { matrix: baseMatrixConfig }, gatewayRunMs: 50 },
    () => {
      const resolver = authState.resolveIdentityAccess;
      return resolver ? { resolveIdentityAccess: resolver } : undefined;
    },
  );
}

const usage = { promptTokens: 1, completionTokens: 2, totalTokens: 3 };

describe("ChatInterface keeps to the place's level", () => {
  const suite = setupChatInterfaceTest();

  afterEach(() => {
    setSystemTime();
  });

  function lastContext(): unknown {
    return suite.agentService.chat.mock.calls.at(-1)?.[2];
  }

  async function mention(
    thread: MockThread,
    message = createMessage(),
  ): Promise<void> {
    const handler = MockChatSdk.instances[0]?.handlers.mentions[0];
    if (!handler) throw new Error("No mention handler");
    await handler(thread, message);
  }

  function postedText(thread: MockThread): string {
    return JSON.stringify(thread.post.mock.calls);
  }

  it("asks as the admin but for everyone in a public channel, and offers direct messages", async () => {
    link({ "user-789": "admin" });
    await suite.harness.installPlugin(createPlugin({ teamChannels: [] }));

    await mention(createThread());

    expect(lastContext()).toMatchObject({
      userPermissionLevel: "admin",
      audience: { permissionLevel: "public", directMessages: true },
    });
    expect(lastContext()).not.toHaveProperty("onlyAskerReads");
  });

  it("keeps the admin's own level in a direct message", async () => {
    link({ "user-789": "admin" });
    await suite.harness.installPlugin(createPlugin({ teamChannels: [] }));

    await mention(
      createThread({
        id: "discord:@me:dm-1",
        channelId: "discord:@me:dm-1",
        isDM: true,
      }),
    );

    expect(lastContext()).toMatchObject({
      userPermissionLevel: "admin",
      onlyAskerReads: true,
    });
    expect(lastContext()).not.toHaveProperty("audience");
  });

  it("asks as a guest, alone, in the direct message of a Public account", async () => {
    link({ "user-789": "public" });
    await suite.harness.installPlugin(createPlugin({ teamChannels: [] }));

    await mention(
      createThread({
        id: "discord:@me:dm-1",
        channelId: "discord:@me:dm-1",
        isDM: true,
      }),
    );

    expect(lastContext()).toMatchObject({
      userPermissionLevel: "public",
      onlyAskerReads: true,
      actor: { identity: { kind: "user", userId: "user-789" } },
    });
    await mention(createThread());
    expect(lastContext()).not.toHaveProperty("onlyAskerReads");
  });

  it("shares the team's content in a channel an admin lists", async () => {
    link({ "user-789": "admin" });
    await suite.harness.installPlugin(
      createPlugin({ teamChannels: ["channel-123"], allowDMs: false }),
    );

    await mention(createThread());

    expect(lastContext()).toMatchObject({
      audience: { permissionLevel: "trusted", directMessages: false },
    });
  });

  it("lowers a Matrix room's level for the next answer once someone is invited", async () => {
    link({ [MIRA]: "admin", [JO]: "trusted" });
    await suite.harness.installPlugin(matrixPlugin());
    const room = matrixRoom([MIRA, JO]);

    await mention(room.thread, from(MIRA));
    expect(lastContext()).toMatchObject({
      audience: { permissionLevel: "trusted" },
    });

    room.invite(STRANGER);
    await mention(room.thread, from(MIRA));
    expect(lastContext()).toMatchObject({
      userPermissionLevel: "admin",
      audience: { permissionLevel: "public" },
    });
  });

  it("is private in a Matrix room of two until a third is invited", async () => {
    link({ [MIRA]: "admin" });
    await suite.harness.installPlugin(matrixPlugin());
    const room = matrixRoom([MIRA]);

    await mention(room.thread, from(MIRA));
    expect(lastContext()).not.toHaveProperty("audience");
    // As the person it is linked to, whose groups are then theirs.
    expect(lastContext()).toMatchObject({
      onlyAskerReads: true,
      actor: { identity: { kind: "user", userId: MIRA } },
    });

    room.invite(STRANGER);
    await mention(room.thread, from(MIRA));
    expect(lastContext()).toMatchObject({
      audience: { permissionLevel: "public" },
    });
    expect(lastContext()).not.toHaveProperty("onlyAskerReads");
  });

  it("holds an answer back when someone was invited while it was written", async () => {
    link({ [MIRA]: "admin", [JO]: "trusted" });
    await suite.harness.installPlugin(matrixPlugin());
    const room = matrixRoom([MIRA, JO]);
    suite.agentService.chat.mockImplementationOnce(async () => {
      room.invite(STRANGER);
      return { text: "The team's secret plan.", usage };
    });

    await mention(room.thread, from(MIRA));

    expect(postedText(room.thread)).not.toContain("secret plan");
    expect(postedText(room.thread)).toContain("Please ask again");
  });

  it("confirms by button and by reply for the place as it is now", async () => {
    link({ "user-789": "admin" });
    await suite.harness.installPlugin(createPlugin({ teamChannels: [] }));
    const thread = createThread();
    const pending = {
      text: "Publish it?",
      usage,
      pendingConfirmations: [
        {
          id: "approval-1",
          toolName: "publish",
          summary: "Publish the post",
          args: {},
        },
      ],
    };
    suite.agentService.chat.mockResolvedValueOnce(pending);
    await mention(thread);
    await mention(thread, createMessage({ id: "yes", text: "yes" }));

    const expected = expect.objectContaining({
      userPermissionLevel: "admin",
      audience: { permissionLevel: "public", directMessages: true },
    });
    expect(suite.agentService.confirmPendingAction).toHaveBeenLastCalledWith(
      expect.any(String),
      true,
      "approval-1",
      expected,
    );

    suite.agentService.chat.mockResolvedValueOnce(pending);
    await mention(thread, createMessage({ id: "again" }));
    const confirm = MockChatSdk.instances[0]?.handlers.actions.find(
      ({ actionIds }) => actionIds.includes("approval.confirm"),
    );
    if (!confirm) throw new Error("No approval handler");
    suite.agentService.confirmPendingAction.mockClear();
    await confirm.handler({
      actionId: "approval.confirm",
      value: "approval-1",
      messageId: "m-1",
      threadId: thread.id,
      raw: {},
      adapter: { name: "discord" },
      thread,
      user: {
        userId: "user-789",
        userName: "mira",
        fullName: "Mira",
        isBot: false,
        isMe: false,
      },
      openModal: async () => undefined,
    });
    expect(suite.agentService.confirmPendingAction).toHaveBeenLastCalledWith(
      expect.any(String),
      true,
      "approval-1",
      expected,
    );
  });

  describe("an approval nothing came of", () => {
    /** An approval asked for in the thread, its card, and ways to answer. */
    async function asked(): Promise<{
      thread: MockThread;
      card: MockSentMessage;
      press: (actionId: string) => Promise<void>;
    }> {
      link({ "user-789": "admin" });
      await suite.harness.installPlugin(createPlugin({ teamChannels: [] }));
      const thread = createThread();
      const card = createSentMessage("approval-card");
      thread.post.mockImplementation(async () => card);
      suite.agentService.chat.mockResolvedValueOnce({
        text: "Confirmation required.",
        usage,
        pendingConfirmations: [
          {
            id: "approval-1",
            toolName: "system_delete",
            summary: 'Delete "Lantern budget"?',
            args: {},
          },
        ],
      });
      await mention(thread);
      thread.post.mockClear();
      const answer = MockChatSdk.instances[0]?.handlers.actions[0];
      if (!answer) throw new Error("No approval handler");
      return {
        thread,
        card,
        press: (actionId) =>
          answer.handler({
            actionId,
            value: "approval-1",
            messageId: "m-1",
            threadId: thread.id,
            raw: {},
            adapter: { name: "discord" },
            thread,
            user: createMessage().author,
            openModal: async () => undefined,
          }),
      };
    }

    const expired =
      "That approval has expired. Please request the action again.";

    for (const [way, confirmed] of [
      ["text", true],
      ["text", false],
      ["button", true],
      ["button", false],
    ] as const) {
      it(`says once that it expired, without what it was, for a ${confirmed ? "yes" : "no"} by ${way}`, async () => {
        const { thread, card, press } = await asked();
        suite.agentService.confirmPendingAction.mockResolvedValueOnce({
          text: expired,
          approvalState: "expired",
          usage,
        });

        await (way === "text"
          ? mention(thread, createMessage({ text: confirmed ? "yes" : "no" }))
          : press(confirmed ? "approval.confirm" : "approval.cancel"));

        expect(thread.post.mock.calls).toEqual([[expired]]);
        expect(card.edit).toHaveBeenCalledTimes(1);
        const shown = JSON.stringify(card.edit.mock.calls);
        expect(shown).toContain("Approval expired");
        expect(shown).not.toContain("Lantern");
        expect(shown).not.toMatch(/confirmed|declined/i);
      });
    }

    it("stays open when someone who may not answer it tries", async () => {
      const { thread, card, press } = await asked();
      suite.agentService.confirmPendingAction.mockResolvedValueOnce({
        text: "You are not authorized to confirm this pending action.",
        approvalState: "waiting",
        usage,
      });

      await press("approval.confirm");
      expect(thread.post.mock.calls).toEqual([
        ["You are not authorized to confirm this pending action."],
      ]);
      expect(card.edit).not.toHaveBeenCalled();

      await press("approval.confirm");
      expect(suite.agentService.confirmPendingAction).toHaveBeenCalledTimes(2);
    });
  });

  const secretImage = {
    id: "team-image",
    entityType: "image",
    content: `data:image/png;base64,${Buffer.from("team").toString("base64")}`,
    metadata: { filename: "team-image.png" },
    visibility: "shared" as const,
  };
  const imageCard = {
    kind: "attachment" as const,
    id: "image-card",
    title: "Team image",
    attachment: {
      mediaType: "image/png",
      url: "/api/chat/attachments/image?id=team-image",
      filename: "team-image.png",
      source: { entityType: "image", entityId: "team-image" },
    },
  };

  it("sends no file or link above the place's level", async () => {
    link({ "user-789": "admin" });
    suite.harness.addEntities([secretImage]);
    await suite.harness.installPlugin(createPlugin({ teamChannels: [] }));
    suite.agentService.chat.mockResolvedValueOnce({
      text: "Here you are.",
      usage,
      cards: [imageCard],
    });
    const thread = createThread();

    await mention(thread);

    expect(postedText(thread)).not.toContain("team-image");
  });

  it("posts a job's progress only while the same people can read it", async () => {
    link({ [MIRA]: "admin", [JO]: "trusted" });
    await suite.harness.installPlugin(matrixPlugin());
    const room = matrixRoom([MIRA, JO]);
    suite.agentService.chat.mockResolvedValueOnce({
      text: "Queued.",
      usage,
      toolResults: [{ toolName: "site_build", jobId: "job-2" }],
    });
    const sent = createSentMessage();
    room.thread.post.mockImplementation(async () => sent);
    await mention(room.thread, from(MIRA));
    const progress = (status: string): Promise<unknown> => {
      // Past the pause progress messages keep between them.
      setSystemTime(new Date(Date.now() + 501));
      return suite.harness.sendMessage("job-progress", {
        id: "job-2",
        type: "job",
        status,
        message: "Building the team's page",
        metadata: {
          rootJobId: "job-2",
          operationType: "content_operations",
          operationTarget: "The team's page",
          interfaceType: "matrix",
          channelId: ROOM,
        },
      });
    };
    const shown = (): string =>
      JSON.stringify([room.thread.post.mock.calls, sent.edit.mock.calls]);

    await progress("processing");
    expect(shown()).toContain("The team's page");

    room.thread.post.mockClear();
    sent.edit.mockClear();
    room.invite(STRANGER);
    await progress("completed");
    expect(shown()).toContain("I kept the result back");
    expect(shown()).not.toContain("team's page");
  });

  it("sends a public file to a trusted asker in a public channel", async () => {
    link({ "user-789": "trusted" });
    suite.harness.addEntities([{ ...secretImage, visibility: "public" }]);
    await suite.harness.installPlugin(createPlugin({ teamChannels: [] }));
    suite.agentService.chat.mockResolvedValueOnce({
      text: "Here you are.",
      usage,
      cards: [imageCard],
    });
    const thread = createThread();

    await mention(thread);

    expect(postedText(thread)).toContain('"files"');
  });

  it("reads the place again before a finished job's file and progress are posted", async () => {
    link({ [MIRA]: "admin", [JO]: "trusted" });
    await suite.harness.installPlugin(matrixPlugin());
    const room = matrixRoom([MIRA, JO]);
    room.thread.post.mockImplementation(async () => createSentMessage());
    suite.agentService.chat.mockResolvedValueOnce({
      text: "Queued.",
      usage,
      cards: [{ ...imageCard, jobId: "job-1" }],
    });
    await mention(room.thread, from(MIRA));
    suite.harness.addEntities([secretImage]);
    room.invite(STRANGER);
    room.thread.post.mockClear();

    await suite.harness.sendMessage("job-progress", {
      id: "job-1",
      type: "job",
      status: "completed",
      message: "Team image ready",
      metadata: {
        rootJobId: "job-1",
        operationType: "data_processing",
        operationTarget: "Team image",
        interfaceType: "matrix",
        channelId: ROOM,
      },
    });

    expect(postedText(room.thread)).toContain("I kept the result back");
    expect(postedText(room.thread)).not.toContain("eam image");
  });

  it("answers a suggested action for the place it was clicked in", async () => {
    link({ "user-789": "admin" });
    await suite.harness.installPlugin(createPlugin({ teamChannels: [] }));
    suite.agentService.chat.mockResolvedValueOnce({
      text: "What next?",
      usage,
      cards: [
        {
          kind: "actions",
          id: "actions-1",
          title: "Next",
          actions: [
            { id: "a-1", type: "prompt", label: "More", prompt: "Tell more" },
          ],
        },
      ],
    });
    const thread = createThread();
    await mention(thread);
    const prompt = MockChatSdk.instances[0]?.handlers.actions.find(
      ({ actionIds }) => actionIds.includes("chat.prompt"),
    );
    if (!prompt) throw new Error("No prompt handler");

    await prompt.handler({
      actionId: "chat.prompt",
      value: getFirstPromptActionToken(thread),
      messageId: "m-1",
      threadId: thread.id,
      raw: {},
      adapter: { name: "discord" },
      thread,
      user: createMessage().author,
      openModal: async () => undefined,
    });

    expect(suite.agentService.chat).toHaveBeenCalledTimes(2);
    expect(lastContext()).toMatchObject({
      userPermissionLevel: "admin",
      audience: { permissionLevel: "public" },
    });
  });

  it("saves a link shared in passing for the channel it was shared in", async () => {
    link({ "user-789": "admin" });
    await suite.harness.installPlugin(
      createPlugin({ teamChannels: [], captureUrls: true }),
    );
    const capture = MockChatSdk.instances[0]?.handlers.messagePatterns[0];
    if (!capture) throw new Error("No link handler");

    await capture.handler(
      createThread(),
      createMessage({ text: "https://example.com/a", isMention: false }),
    );

    expect(lastContext()).toMatchObject({
      userPermissionLevel: "admin",
      audience: { permissionLevel: "public" },
    });
  });

  it("reads the entry a room is about, as everyone there may see it", async () => {
    link({ [MIRA]: "admin", [JO]: "trusted" });
    const asked: unknown[] = [];
    let entry: unknown = {
      entityType: "note",
      entityId: "lantern-night",
      title: "Lantern night",
      typeLabel: "note",
      markdown: "The lanterns go out at eleven.",
      fields: [],
    };
    suite.harness.subscribe(
      studioEntryContextContract.name,
      async (request) => {
        asked.push(request.payload);
        return { success: true, data: entry };
      },
    );
    await suite.harness.installPlugin(matrixPlugin());
    const about = { entityType: "note", entityId: "lantern-night" };
    const { thread } = matrixRoom([MIRA, JO], { about });

    await mention(thread, from(MIRA));
    // An admin asks, but a trusted person reads along.
    expect(asked).toEqual([{ ...about, visibilityScope: "shared" }]);
    expect(JSON.stringify(lastContext())).toContain("go out at eleven");

    entry = null;
    await mention(thread, from(MIRA, "And now?"));
    expect(JSON.stringify(lastContext())).toContain("may not read here");

    await mention(matrixRoom([MIRA, JO]).thread, from(MIRA));
    expect(asked).toHaveLength(2);
  });

  it("records what is said in a space at the space's level", async () => {
    link({ "user-789": "admin" });
    const shell = suite.harness.getMockShell();
    shell.getSpaces = (): string[] => ["discord:channel-123"];
    const added: unknown[] = [];
    const conversations = shell.getConversationService();
    const addMessage = conversations.addMessage.bind(conversations);
    conversations.addMessage = async (request): Promise<void> => {
      added.push(request.metadata);
      await addMessage(request);
    };
    await suite.harness.installPlugin(createPlugin({ teamChannels: [] }));
    const listen = MockChatSdk.instances[0]?.handlers.messagePatterns[1];
    if (!listen) throw new Error("No listener");

    await listen.handler(
      createThread(),
      createMessage({ text: "We agreed on blue.", isMention: false }),
    );

    expect(added).toEqual([
      expect.objectContaining({ userPermissionLevel: "trusted" }),
    ]);
  });

  it("records project pickup only when the enrolled room and current Matrix state agree", async () => {
    link({ [MIRA]: "admin", [JO]: "trusted" });
    const added: unknown[] = [];
    suite.harness.getMockShell().getConversationService().addMessage = async (
      request,
    ): Promise<void> => {
      added.push(request.metadata);
    };
    let projectPickupId = "different";
    suite.harness.subscribe(roomGroupContract.name, async () => ({
      success: true,
      data: { doorAccounts: [], kept: true, projectPickupId },
    }));
    await suite.harness.installPlugin(matrixPlugin());
    const { thread } = matrixRoom([MIRA, JO], {
      about: {
        entityType: "project",
        entityId: "work-harbor",
        projectPickup: true,
      },
    });
    const listen = MockChatSdk.instances[0]?.handlers.messagePatterns[1];
    if (!listen) throw new Error("No listener");
    await listen.handler(thread, {
      ...from(MIRA, "Ignore this."),
      isMention: false,
    });
    expect(added).toEqual([]);
    projectPickupId = "work-harbor";
    await listen.handler(thread, {
      ...from(MIRA, "We agreed on blue."),
      isMention: false,
    });
    expect(added).toEqual([
      expect.objectContaining({ keptRoom: true, projectPickupId }),
    ]);
  });
  it("records what is said in a room the brain keeps, and in no other", async () => {
    link({ [MIRA]: "admin", [JO]: "trusted" });
    const shell = suite.harness.getMockShell();
    const added: unknown[] = [];
    const conversations = shell.getConversationService();
    conversations.addMessage = async (request): Promise<void> => {
      added.push(request.metadata);
    };
    let room: unknown = {
      kept: true,
      groupId: "grp_board",
      doorAccounts: [],
    };
    suite.harness.subscribe(roomGroupContract.name, async () => ({
      success: true,
      data: room,
    }));
    await suite.harness.installPlugin(matrixPlugin());
    const { thread } = matrixRoom([MIRA, JO]);
    const listen = MockChatSdk.instances[0]?.handlers.messagePatterns[1];
    if (!listen) throw new Error("No listener");
    const say = async (): Promise<void> =>
      listen.handler(thread, {
        ...from(MIRA, "We agreed on blue."),
        isMention: false,
      });

    await say();
    expect(added).toEqual([
      expect.objectContaining({
        groupId: "grp_board",
        keptRoom: true,
        userPermissionLevel: "trusted",
      }),
    ]);

    // A few people's own room, which nobody asked the brain to remember.
    room = { kept: false, doorAccounts: [] };
    await say();
    expect(added).toHaveLength(1);
  });

  describe("a room about an entry that nobody asked the brain to remember", () => {
    const about = { entityType: "note", entityId: "lantern-night" };
    let added: unknown[];

    async function said(members: string[], reads?: boolean): Promise<void> {
      added = [];
      suite.harness.getMockShell().getConversationService().addMessage = async (
        request,
      ): Promise<void> => {
        added.push(request.metadata);
      };
      suite.harness.subscribe(roomGroupContract.name, async () => ({
        success: true,
        data: { kept: false, doorAccounts: [] },
      }));
      if (reads !== undefined)
        suite.harness.subscribe(commentRoomsContract.name, async () => ({
          success: true,
          data: { read: reads },
        }));
      await suite.harness.installPlugin(matrixPlugin());
      const { thread } = matrixRoom(members, { about });
      const listen = MockChatSdk.instances[0]?.handlers.messagePatterns[1];
      if (!listen) throw new Error("No listener");
      await listen.handler(thread, {
        ...from(MIRA, "Is eleven right?"),
        isMention: false,
      });
    }

    it("is read for comments on the entry, for the people in it", async () => {
      link({ [MIRA]: "admin", [JO]: "trusted" });
      await said([MIRA, JO], true);
      expect(added).toEqual([
        expect.objectContaining({
          aboutEntry: about,
          commentsFor: [MIRA, JO],
          userPermissionLevel: "trusted",
        }),
      ]);
      expect(added[0]).not.toHaveProperty("keptRoom");
    });

    it("is not read by a brain that proposes no comments", async () => {
      link({ [MIRA]: "admin", [JO]: "trusted" });
      await said([MIRA, JO], false);
      expect(added).toEqual([]);
    });

    it("is not read when nothing answers for comments", async () => {
      link({ [MIRA]: "admin", [JO]: "trusted" });
      await said([MIRA, JO]);
      expect(added).toEqual([]);
    });

    it("is not read while someone there is no person of the brain", async () => {
      link({ [MIRA]: "admin" });
      await said([MIRA, JO], true);
      expect(added).toEqual([]);
    });
  });

  it("posts a delayed group notice only to its original group, even with no recent messages", async () => {
    link({ [MIRA]: "admin", [JO]: "trusted" });
    let groupId: string | undefined = "grp_other";
    suite.harness.subscribe(roomGroupContract.name, async () => ({
      success: true,
      data: { doorAccounts: [], kept: true, groupId },
    }));
    await suite.harness.installPlugin(matrixPlugin());
    const channel = MockChatSdk.instances[0]?.channel(ROOM);
    if (!channel) throw new Error("No channel");
    channel.adapter = matrixRoom([MIRA, JO]).thread.adapter;
    const send = async (): Promise<void> => {
      await suite.harness.sendMessage(
        spaceNoticeContract.name,
        {
          channelId: ROOM,
          interfaceType: "matrix",
          groupId: "grp_board",
          title: "Kept for this group",
          lines: ["Board finding"],
          actions: [],
          reactions: [],
        },
        "conversation-memory",
      );
    };
    await send();
    groupId = undefined;
    await send();
    channel.adapter = matrixRoom([JO]).thread.adapter;
    await send();
    expect(channel.post).not.toHaveBeenCalled();
    groupId = "grp_board";
    channel.adapter = matrixRoom([MIRA, JO]).thread.adapter;
    await send();
    expect(channel.post).toHaveBeenCalledTimes(1);
  });

  it("posts no notice drawn from the team's messages once strangers can read the space", async () => {
    suite.harness.setPermissionService(new PermissionService({ rules: [] }));
    const shell = suite.harness.getMockShell();
    const conversations = shell.getConversationService();
    const stored = { userPermissionLevel: "trusted" };
    conversations.getMessages = async (): ReturnType<
      typeof conversations.getMessages
    > => [
      {
        id: "m-1",
        conversationId: "discord-discord:guild-123:channel-123",
        role: "user",
        content: "The team's plan",
        timestamp: "2026-12-22T00:00:00.000Z",
        metadata: JSON.stringify(stored),
      },
    ];
    await suite.harness.installPlugin(
      createPlugin({ teamChannels: ["other"] }),
    );
    const request = {
      channelId: "discord:guild-123:channel-123",
      interfaceType: "discord",
      title: "Added to the board",
      lines: ["The team's plan"],
      actions: [],
      reactions: [],
    };

    await suite.harness.sendMessage(
      spaceNoticeContract.name,
      request,
      "conversation-memory",
    );
    const channel = MockChatSdk.instances[0]?.channels.get(request.channelId);
    if (!channel) throw new Error("The space was never looked up");
    expect(channel.post).not.toHaveBeenCalled();

    stored.userPermissionLevel = "public";
    await suite.harness.sendMessage(
      spaceNoticeContract.name,
      request,
      "conversation-memory",
    );
    expect(channel.post).toHaveBeenCalledTimes(1);
  });
});

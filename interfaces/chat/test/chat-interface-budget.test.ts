import { describe, expect, it, mock } from "bun:test";
import {
  spendReserveContract,
  spendSettleContract,
  type SpendReservation,
} from "@brains/contracts";
import { PermissionService } from "@brains/plugins/test";
import {
  baseDiscordConfig,
  baseMatrixConfig,
  baseSlackConfig,
  createChatPlugin,
  createMessage,
  createPlugin,
  createThread,
  getFirstPromptActionToken,
  MockChatSdk,
  setupChatInterfaceTest,
} from "./harness/chat-interface-harness";

const unavailable = "This brain cannot answer right now.";
const refused = {
  success: true,
  data: { kind: "refused", reason: "month-used" },
} as const;
const reserved = {
  success: true,
  data: { kind: "reserved", leaseId: "chat-lease" },
} as const;

describe("ChatInterface public spending", () => {
  const suite = setupChatInterfaceTest({ publicSpend: false });

  for (const [platform, adapters, id, channelId] of [
    [
      "discord",
      { discord: baseDiscordConfig },
      "discord:guild-123:channel-123:thread-456",
      "discord:guild-123:channel-123",
    ],
    [
      "matrix",
      { matrix: baseMatrixConfig },
      "matrix:!room%3Abrain.example.com",
      "matrix:!room%3Abrain.example.com",
    ],
    [
      "slack",
      { slack: baseSlackConfig },
      "slack:C123:1712345678.000100",
      "slack:C123",
    ],
  ] as const) {
    it(`declines a public ${platform} mention before calling the agent`, async () => {
      const deny = mock(() => refused);
      suite.harness.subscribe(spendReserveContract.name, deny);
      await suite.harness.installPlugin(createChatPlugin({ adapters }));
      const thread = createThread({
        id,
        channelId,
        adapter: { name: platform },
      });
      await MockChatSdk.instances[0]?.handlers.mentions[0]?.(
        thread,
        createMessage(),
      );
      expect(suite.agentService.chat).not.toHaveBeenCalled();
      expect(deny).toHaveBeenCalledTimes(1);
      expect(deny).toHaveBeenCalledWith(
        expect.objectContaining({
          payload: {
            feature: { id: "public-chat", label: "Public chat" },
            quoteMicroUsd: 50_000,
          },
        }),
      );
      expect(thread.post).toHaveBeenCalledTimes(1);
      expect(thread.post).toHaveBeenCalledWith(
        platform === "discord" ? unavailable : { markdown: unavailable },
      );
    });
  }

  it("declines a public mention that waited while someone from the team wrote", async () => {
    suite.harness.setPermissionService(
      new PermissionService({
        rules: [{ pattern: "slack:U-ADMIN", level: "admin" }],
      }),
    );
    const deny = mock(() => refused);
    suite.harness.subscribe(spendReserveContract.name, deny);
    await suite.harness.installPlugin(
      createChatPlugin({ adapters: { slack: baseSlackConfig } }),
    );
    const thread = createThread({
      id: "slack:C123:1712345678.000100",
      channelId: "slack:C123",
      adapter: { name: "slack" },
    });
    const mention = createMessage();
    await MockChatSdk.instances[0]?.handlers.mentions[0]?.(
      thread,
      createMessage({
        id: "message-124",
        text: "Lunch?",
        isMention: false,
        author: { ...mention.author, userId: "U-ADMIN" },
      }),
      { skipped: [mention], totalSinceLastHandler: 2 },
    );
    expect(suite.agentService.chat).not.toHaveBeenCalled();
    expect(deny).toHaveBeenCalledTimes(1);
  });

  it("does not answer public DMs without a ledger", async () => {
    await suite.harness.installPlugin(createPlugin());
    const thread = createThread({
      isDM: true,
      id: "discord:@me:dm123",
      channelId: "discord:@me:dm123",
    });
    await MockChatSdk.instances[0]?.handlers.directMessages[0]?.(
      thread,
      createMessage({ threadId: thread.id }),
      thread,
    );
    expect(suite.agentService.chat).not.toHaveBeenCalled();
    expect(thread.post).toHaveBeenCalledWith(unavailable);
  });

  it("settles the first answer but requires fresh credit for a suggested prompt", async () => {
    const reserve = mock(
      (): typeof refused | typeof reserved => refused,
    ).mockReturnValueOnce(reserved);
    const settle = mock(() => ({ success: true, data: { settled: true } }));
    suite.harness.subscribe<unknown, SpendReservation>(
      spendReserveContract.name,
      reserve,
    );
    suite.harness.subscribe(spendSettleContract.name, settle);
    suite.agentService.chat.mockResolvedValueOnce({
      text: "Next?",
      usage: { promptTokens: 1, completionTokens: 2, totalTokens: 3 },
      cards: [
        {
          kind: "actions",
          id: "suggestions",
          title: "Next steps",
          actions: [
            {
              type: "prompt",
              id: "explain",
              label: "Explain",
              prompt: "Explain this",
            },
          ],
        },
      ],
    });
    await suite.harness.installPlugin(createPlugin());
    const chat = MockChatSdk.instances[0];
    const thread = createThread();
    await chat?.handlers.mentions[0]?.(thread, createMessage());
    const click = chat?.handlers.actions.find(
      ({ actionIds }) => actionIds === "chat.prompt",
    )?.handler;
    await click?.({
      actionId: "chat.prompt",
      adapter: { name: "discord" },
      messageId: "suggestions",
      openModal: mock(async () => undefined),
      raw: {},
      thread,
      threadId: thread.id,
      user: createMessage().author,
      value: getFirstPromptActionToken(thread),
    });
    expect(suite.agentService.chat).toHaveBeenCalledTimes(1);
    expect(reserve).toHaveBeenCalledTimes(2);
    expect(settle).toHaveBeenCalledTimes(1);
    expect(settle).toHaveBeenCalledWith(
      expect.objectContaining({
        payload: { leaseId: "chat-lease", cost: "unknown" },
      }),
    );
    expect(thread.post).toHaveBeenLastCalledWith(unavailable);
  });

  it("checks credit before approving a paid follow-up but still permits cancellation", async () => {
    const reserve = mock(
      (): typeof refused | typeof reserved => refused,
    ).mockReturnValueOnce(reserved);
    suite.harness.subscribe<unknown, SpendReservation>(
      spendReserveContract.name,
      reserve,
    );
    suite.harness.subscribe(spendSettleContract.name, () => ({
      success: true,
      data: { settled: true },
    }));
    suite.agentService.chat.mockResolvedValueOnce({
      text: "Please confirm.",
      usage: { promptTokens: 1, completionTokens: 2, totalTokens: 3 },
      pendingConfirmations: [
        {
          id: "approval-1",
          toolName: "ask",
          summary: "Send question",
          args: {},
        },
      ],
    });
    await suite.harness.installPlugin(createPlugin());
    const chat = MockChatSdk.instances[0];
    const thread = createThread();
    await chat?.handlers.mentions[0]?.(thread, createMessage());
    const reply = chat?.handlers.subscribedMessages[0];
    await reply?.(thread, createMessage({ text: "yes", isMention: false }));
    expect(suite.agentService.confirmPendingAction).not.toHaveBeenCalled();
    expect(thread.post).toHaveBeenLastCalledWith(unavailable);
    await reply?.(thread, createMessage({ text: "cancel", isMention: false }));
    expect(suite.agentService.confirmPendingAction).toHaveBeenCalledWith(
      expect.any(String),
      false,
      "approval-1",
      expect.any(Object),
    );
    expect(reserve).toHaveBeenCalledTimes(2);
  });

  it("does not use silent link capture to spend past the limit", async () => {
    const deny = mock(() => refused);
    suite.harness.subscribe(spendReserveContract.name, deny);
    await suite.harness.installPlugin(createPlugin());
    const thread = createThread();
    const message = createMessage({
      isMention: false,
      text: "https://example.com/notes",
    });
    await MockChatSdk.instances[0]?.handlers.messagePatterns
      .find(({ pattern }) => pattern.test(message.text))
      ?.handler(thread, message);
    expect(suite.agentService.chat).not.toHaveBeenCalled();
    expect(deny).toHaveBeenCalledTimes(1);
    expect(thread.post).not.toHaveBeenCalled();
  });

  it("keeps a granted role outside the budget", async () => {
    const deny = mock(() => refused);
    suite.harness.subscribe(spendReserveContract.name, deny);
    suite.harness.setPermissionService(
      new PermissionService({
        rules: [{ pattern: "discord:*", level: "trusted" }],
      }),
    );
    await suite.harness.installPlugin(createPlugin());
    const thread = createThread();
    await MockChatSdk.instances[0]?.handlers.mentions[0]?.(
      thread,
      createMessage(),
    );
    expect(suite.agentService.chat).toHaveBeenCalledTimes(1);
    expect(deny).not.toHaveBeenCalled();
    expect(thread.post).toHaveBeenCalledWith("Agent response text.");
  });
});

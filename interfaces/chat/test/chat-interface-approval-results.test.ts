import { describe, expect, it, mock } from "bun:test";
import {
  MockChatSdk,
  baseSlackConfig,
  createChatPlugin,
  createMessage,
  createPlugin,
  createSentMessage,
  createThread,
  setupChatInterfaceTest,
} from "./harness/chat-interface-harness";
import type {
  MockPostMessage,
  MockSentMessage,
  MockThread,
} from "./harness/chat-interface-harness";

const usage = { promptTokens: 1, completionTokens: 2, totalTokens: 3 };

/** Presses the approval card's button, or answers it in words. */
const ANSWERS = {
  button: async (thread: MockThread): Promise<void> => {
    await MockChatSdk.instances[0]?.handlers.actions[0]?.handler({
      actionId: "approval.confirm",
      adapter: { name: thread.adapter.name },
      messageId: "approval-card",
      openModal: mock(() => Promise.resolve(undefined)),
      raw: {},
      thread,
      threadId: thread.id,
      user: {
        userId: "user-789",
        userName: "mira",
        fullName: "Mira Ops",
        isBot: false,
        isMe: false,
      },
      value: "approval-1",
    });
  },
  words: async (thread: MockThread): Promise<void> => {
    await MockChatSdk.instances[0]?.handlers.subscribedMessages[0]?.(
      thread,
      createMessage({ text: "yes", threadId: thread.id, isMention: false }),
    );
  },
};

describe("an approval whose card can no longer be changed", () => {
  const suite = setupChatInterfaceTest();

  /** A thread with an approval in it, whose card somebody then deleted. */
  async function asked(platform: string): Promise<MockThread> {
    await suite.harness.installPlugin(
      platform === "slack"
        ? createChatPlugin({ adapters: { slack: baseSlackConfig } })
        : createPlugin(),
    );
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
    const card: MockSentMessage = {
      ...createSentMessage("approval-card"),
      edit: mock(() => Promise.reject(new Error("Unknown message"))),
    };
    const thread = createThread({
      ...(platform === "slack" && {
        id: "slack:C123:1712345678.000100",
        channelId: "slack:C123",
        adapter: { name: "slack" },
      }),
      post: mock((_message: MockPostMessage) => Promise.resolve(card)),
    });
    await MockChatSdk.instances[0]?.handlers.mentions[0]?.(
      thread,
      createMessage(),
    );
    thread.post.mockClear();
    return thread;
  }

  const cases = ["discord", "slack"].flatMap((platform) =>
    (["button", "words"] as const).map((how) => [how, platform] as const),
  );

  it.each(cases)(
    "tells what came of it in a new message (%s, %s)",
    async (how, platform) => {
      const thread = await asked(platform);
      suite.agentService.confirmPendingAction.mockResolvedValueOnce({
        text: "Completed: Delete thing",
        usage,
        cards: [
          {
            kind: "tool-approval",
            id: "approval-1",
            toolName: "system_delete",
            summary: "Delete thing",
            state: "output-available",
            output: { success: true },
          },
        ],
      });

      await ANSWERS[how](thread);

      expect(JSON.stringify(thread.post.mock.calls)).toContain(
        "Delete completed",
      );

      // The buttons are still on the old card: they carry out nothing more.
      await ANSWERS.button(thread);
      expect(suite.agentService.confirmPendingAction).toHaveBeenCalledTimes(1);
      expect(thread.post).toHaveBeenLastCalledWith(
        expect.objectContaining({
          fallbackText: "That approval is no longer pending.",
        }),
      );
    },
  );

  it.each(cases)("says that it lapsed (%s, %s)", async (how, platform) => {
    const thread = await asked(platform);
    suite.agentService.confirmPendingAction.mockResolvedValueOnce({
      text: "This approval has expired. Ask again.",
      approvalState: "expired",
      usage,
    });

    await ANSWERS[how](thread);

    expect(thread.post).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(thread.post.mock.calls)).toContain(
      "This approval has expired. Ask again.",
    );
  });
});

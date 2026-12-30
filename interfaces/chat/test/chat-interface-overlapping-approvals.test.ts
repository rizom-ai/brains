import { describe, expect, it, mock } from "bun:test";
import {
  MockChatSdk,
  baseSlackConfig,
  createChatPlugin,
  createMessage,
  createSentMessage,
  createThread,
  setupChatInterfaceTest,
  withToolActivity,
} from "./harness/chat-interface-harness";
import type {
  MockPostMessage,
  MockSentMessage,
  MockThread,
} from "./harness/chat-interface-harness";

const usage = { promptTokens: 1, completionTokens: 2, totalTokens: 3 };
const THREAD = "slack:C123:1712345678.000100";
const CONVERSATION = `slack-${THREAD}`;

const approve = async (thread: MockThread, value: string): Promise<void> => {
  await MockChatSdk.instances[0]?.handlers.actions[0]?.handler({
    actionId: "approval.confirm",
    adapter: { name: "slack" },
    messageId: "approval-message-1",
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
    value,
  });
};

describe("approvals and tools side by side on Slack", () => {
  const suite = setupChatInterfaceTest();

  async function installed(): Promise<{
    thread: MockThread;
    sent: MockSentMessage[];
    report: (
      type: "tool:invoking" | "tool:completed",
      toolCallId: string,
    ) => Promise<void>;
  }> {
    const plugin = createChatPlugin({ adapters: { slack: baseSlackConfig } });
    await suite.harness.installPlugin(plugin);
    const sent: MockSentMessage[] = [];
    const thread = createThread({
      id: THREAD,
      channelId: "slack:C123",
      adapter: { name: "slack" },
      post: mock((_message: MockPostMessage) => {
        const message = createSentMessage(`message-${sent.length + 1}`);
        sent.push(message);
        return Promise.resolve(message);
      }),
    });
    return {
      thread,
      sent,
      report: (type, toolCallId) =>
        withToolActivity(plugin).handleToolActivityEvent({
          type,
          toolName: "system_create",
          toolCallId,
          conversationId: CONVERSATION,
          interfaceType: "slack",
          channelId: THREAD,
        }),
    };
  }

  it("keeps the tool card of an approval away while another one ends", async () => {
    const { thread, report } = await installed();
    suite.agentService.chat.mockResolvedValueOnce({
      text: "Choose.",
      usage,
      pendingConfirmations: ["one", "two"].map((id) => ({
        id: `approval-${id}`,
        toolName: "system_create",
        summary: `Save ${id}`,
        args: {},
      })),
    });
    await MockChatSdk.instances[0]?.handlers.mentions[0]?.(
      thread,
      createMessage(),
    );
    let carryOn: (() => void) | undefined;
    suite.agentService.confirmPendingAction
      .mockImplementationOnce(async () => {
        await new Promise<void>((resolve) => {
          carryOn = resolve;
        });
        await report("tool:invoking", "two");
        await report("tool:completed", "two");
        return { text: "Saved two.", usage };
      })
      .mockResolvedValueOnce({ text: "Saved one.", usage });

    const two = approve(thread, "approval-two");
    await Bun.sleep(0);
    await approve(thread, "approval-one");
    thread.post.mockClear();
    carryOn?.();
    await two;

    expect(JSON.stringify(thread.post.mock.calls)).not.toContain(
      "Tool running",
    );
  });

  it("shows an approval by its own card, not on the call's too", async () => {
    const { thread, sent, report } = await installed();
    suite.agentService.chat.mockImplementationOnce(async () => {
      await report("tool:invoking", "one");
      await report("tool:completed", "one");
      return {
        text: "Confirmation required.",
        usage,
        pendingConfirmations: [
          {
            id: "approval-1",
            toolCallId: "one",
            toolName: "system_create",
            summary: "Save one",
            args: {},
          },
        ],
      };
    });

    await MockChatSdk.instances[0]?.handlers.mentions[0]?.(
      thread,
      createMessage(),
    );

    expect(sent[0]?.delete).toHaveBeenCalledTimes(1);
    expect(sent[0]?.edit).not.toHaveBeenCalled();
  });
});

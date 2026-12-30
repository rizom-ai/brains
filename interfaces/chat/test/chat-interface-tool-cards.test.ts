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
  withToolActivity,
} from "./harness/chat-interface-harness";
import type {
  ChatInterfaceInstance,
  MockPostMessage,
  MockSentMessage,
  MockThread,
} from "./harness/chat-interface-harness";

const usage = { promptTokens: 1, completionTokens: 2, totalTokens: 3 };
const SLACK = {
  id: "slack:C123:1712345678.000100",
  channelId: "slack:C123",
  adapter: { name: "slack" },
};

/** A thread that keeps what was posted to it. */
function keptThread(overrides: Partial<MockThread> = {}): {
  thread: MockThread;
  sent: MockSentMessage[];
} {
  const sent: MockSentMessage[] = [];
  const thread = createThread({
    post: mock((_message: MockPostMessage) => {
      const message = createSentMessage(`message-${sent.length + 1}`);
      sent.push(message);
      return Promise.resolve(message);
    }),
    ...overrides,
  });
  return { thread, sent };
}

describe("the cards of tool calls", () => {
  const suite = setupChatInterfaceTest();

  type CallEvent = "tool:invoking" | "tool:completed" | "tool:failed";
  /** Reports events of one tool, each call by its id. */
  function calls(
    plugin: ChatInterfaceInstance,
    thread: MockThread,
  ): (type: CallEvent, toolCallId: string) => Promise<void> {
    return (type, toolCallId) =>
      withToolActivity(plugin).handleToolActivityEvent({
        type,
        toolName: "system_create",
        toolCallId,
        conversationId: `${thread.adapter.name}-${thread.id}`,
        interfaceType: thread.adapter.name,
        channelId: thread.id,
        ...(type === "tool:failed" && { error: "Refused" }),
      });
  }
  const ask = async (thread: MockThread): Promise<void> => {
    await MockChatSdk.instances[0]?.handlers.mentions[0]?.(
      thread,
      createMessage(),
    );
  };

  it("are each finished on Discord when one tool was called twice", async () => {
    const plugin = createPlugin();
    await suite.harness.installPlugin(plugin);
    const { thread, sent } = keptThread();
    const report = calls(plugin, thread);
    suite.agentService.chat.mockImplementationOnce(async () => {
      await report("tool:invoking", "one");
      await report("tool:completed", "one");
      await report("tool:invoking", "two");
      await report("tool:completed", "two");
      return { text: "Both are there.", usage };
    });

    await ask(thread);

    const [first, second, ...rest] = sent;
    for (const card of [first, second]) {
      expect(card?.edit).toHaveBeenCalledTimes(1);
      expect(card?.edit).toHaveBeenCalledWith(
        expect.objectContaining({ fallbackText: "Tool completed: create" }),
      );
    }
    // The answer, and nothing else.
    expect(rest).toHaveLength(1);
  });

  it("are each removed on Slack when one tool was called twice", async () => {
    const plugin = createChatPlugin({ adapters: { slack: baseSlackConfig } });
    await suite.harness.installPlugin(plugin);
    const { thread, sent } = keptThread(SLACK);
    const report = calls(plugin, thread);
    suite.agentService.chat.mockImplementationOnce(async () => {
      await report("tool:invoking", "one");
      await report("tool:completed", "one");
      await report("tool:invoking", "two");
      await report("tool:completed", "two");
      return { text: "Both are there.", usage };
    });

    await ask(thread);

    expect(sent.map((message) => message.delete.mock.calls.length)).toEqual([
      1, 1, 0,
    ]);
  });

  it.each(["discord", "slack"])(
    "go with a turn that failed on %s, and say nothing later",
    async (platform) => {
      const plugin =
        platform === "slack"
          ? createChatPlugin({ adapters: { slack: baseSlackConfig } })
          : createPlugin();
      await suite.harness.installPlugin(plugin);
      const { thread, sent } = keptThread(platform === "slack" ? SLACK : {});
      const report = calls(plugin, thread);
      suite.agentService.chat.mockImplementationOnce(async () => {
        await report("tool:invoking", "ended");
        await report("tool:completed", "ended");
        await report("tool:invoking", "running");
        throw new Error("no model");
      });

      await ask(thread);
      const [ended, running] = sent;
      expect(ended?.delete).toHaveBeenCalledTimes(1);
      expect(running?.delete).toHaveBeenCalledTimes(1);

      // The call itself ends after its turn did.
      thread.post.mockClear();
      await report("tool:completed", "running");
      expect(thread.post).not.toHaveBeenCalled();
      await ask(thread);
      expect(thread.post).toHaveBeenCalledTimes(1);
      expect(ended?.edit).not.toHaveBeenCalled();
      expect(running?.edit).not.toHaveBeenCalled();
    },
  );

  it("are finished when the platform is slower to post one than the call is", async () => {
    const plugin = createPlugin();
    await suite.harness.installPlugin(plugin);
    const card = createSentMessage("card");
    let post: (() => void) | undefined;
    const { thread } = keptThread();
    thread.post.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          post = (): void => resolve(card);
        }),
    );
    const report = calls(plugin, thread);
    let invoking: Promise<void> | undefined;
    suite.agentService.chat.mockImplementationOnce(async () => {
      invoking = report("tool:invoking", "one");
      await report("tool:completed", "one");
      setTimeout(() => post?.(), 0);
      return { text: "It is there.", usage };
    });

    await ask(thread);
    await invoking;

    expect(card.edit).toHaveBeenCalledWith(
      expect.objectContaining({ fallbackText: "Tool completed: create" }),
    );
    expect(thread.post).toHaveBeenCalledTimes(2);
  });

  it("do not cost the answer when the platform refuses to change one", async () => {
    const plugin = createPlugin();
    await suite.harness.installPlugin(plugin);
    const { thread, sent } = keptThread();
    const report = calls(plugin, thread);
    suite.agentService.chat.mockImplementationOnce(async () => {
      await report("tool:invoking", "one");
      sent[0]?.edit.mockImplementation(() =>
        Promise.reject(new Error("Unknown message")),
      );
      await report("tool:completed", "one");
      return { text: "It is there.", usage };
    });

    await ask(thread);

    expect(sent[0]?.delete).toHaveBeenCalledTimes(1);
    expect(thread.post).toHaveBeenLastCalledWith("It is there.");
  });

  it("stay while another turn there is still running", async () => {
    const plugin = createPlugin();
    await suite.harness.installPlugin(plugin);
    const { thread, sent } = keptThread();
    const report = calls(plugin, thread);
    let finish: (() => void) | undefined;
    suite.agentService.chat.mockImplementationOnce(async () => {
      await report("tool:invoking", "slow");
      await new Promise<void>((resolve) => {
        finish = resolve;
      });
      await report("tool:completed", "slow");
      return { text: "Slow.", usage };
    });

    const slow = ask(thread);
    await Bun.sleep(0);
    await ask(thread);
    expect(sent[0]?.delete).not.toHaveBeenCalled();
    finish?.();
    await slow;
    expect(sent[0]?.edit).toHaveBeenCalledWith(
      expect.objectContaining({ fallbackText: "Tool completed: create" }),
    );
  });
});

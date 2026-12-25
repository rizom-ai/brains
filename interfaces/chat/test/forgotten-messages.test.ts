import { describe, expect, it } from "bun:test";
import { roomForgetContract } from "@brains/contracts";
import { ForgottenMessages } from "../src/forgotten-messages";
import {
  baseMatrixConfig,
  createChatPlugin,
  createMessage,
  createThread,
  MockChatSdk,
  setupChatInterfaceTest,
} from "./harness/chat-interface-harness";

describe("messages the brain was told to forget", () => {
  const suite = setupChatInterfaceTest();

  it("are not answered when their turn comes after that", async () => {
    await suite.harness.installPlugin(
      createChatPlugin({ adapters: { matrix: baseMatrixConfig } }),
    );
    const id = "matrix:!room%3Abrain.example.com";
    const thread = createThread({
      id,
      channelId: id,
      isDM: true,
      adapter: { name: "matrix" },
    });
    const gone = createMessage({ id: "$gone", text: "My address is" });
    const kept = createMessage({ id: "$kept", text: "When do we start?" });
    await suite.harness
      .getMockShell()
      .getMessageBus()
      .send({
        type: roomForgetContract.name,
        payload: { messageIds: ["$gone"] },
        sender: "matrix-server",
      });
    const handle = MockChatSdk.instances[0]?.handlers.directMessages[0];
    await handle?.(thread, gone, thread);
    expect(suite.agentService.chat).not.toHaveBeenCalled();
    await handle?.(thread, gone, thread, {
      skipped: [kept],
      totalSinceLastHandler: 2,
    });
    expect(suite.agentService.chat).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(suite.agentService.chat.mock.calls)).not.toContain(
      "My address",
    );
  });

  it("leave what was said after a removed mention unanswered", async () => {
    await suite.harness.installPlugin(
      createChatPlugin({ adapters: { matrix: baseMatrixConfig } }),
    );
    const id = "matrix:!room%3Abrain.example.com";
    const thread = createThread({
      id,
      channelId: id,
      adapter: { name: "matrix" },
    });
    const mention = createMessage({ id: "$gone", text: "@brain which one?" });
    const chatter = createMessage({
      id: "$kept",
      text: "The blue one, I think",
      isMention: false,
      author: { ...mention.author, userId: "@jo:brain.example.com" },
    });
    await suite.harness
      .getMockShell()
      .getMessageBus()
      .send({
        type: roomForgetContract.name,
        payload: { messageIds: ["$gone"] },
        sender: "matrix-server",
      });
    await MockChatSdk.instances[0]?.handlers.mentions[0]?.(thread, chatter, {
      skipped: [mention],
      totalSinceLastHandler: 2,
    });
    expect(suite.agentService.chat).not.toHaveBeenCalled();
  });

  it("are not kept in mind for ever", async () => {
    const rows = new Map<string, { at: number }>();
    let now = 0;
    const forgotten = new ForgottenMessages(
      {
        get: async (key): Promise<{ at: number } | null> =>
          rows.get(key) ?? null,
        set: async (key, value): Promise<void> => void rows.set(key, value),
        delete: async (key): Promise<boolean> => rows.delete(key),
        list: async (): Promise<{ key: string; value: { at: number } }[]> =>
          [...rows].map(([key, value]) => ({ key, value })),
      },
      (): number => now,
    );
    await forgotten.add(["$1"]);
    now = 25 * 60 * 60_000;
    await forgotten.add(["$2"]);
    expect([await forgotten.has("$1"), await forgotten.has("$2")]).toEqual([
      false,
      true,
    ]);
  });
});

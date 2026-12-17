import { describe, expect, it } from "bun:test";
import { QUEUED_MESSAGE_TTL_MS } from "../src/chat-sdk";
import {
  MockChatSdk,
  baseSlackConfig,
  createChatPlugin,
  setupChatInterfaceTest,
} from "./harness/chat-interface-harness";

describe("ChatInterface queued messages", () => {
  const suite = setupChatInterfaceTest();

  it("gives a follow-up thirty minutes without increasing queue depth", async () => {
    await suite.harness.installPlugin(
      createChatPlugin({ adapters: { slack: baseSlackConfig } }),
    );
    expect(QUEUED_MESSAGE_TTL_MS).toBe(30 * 60_000);
    expect(MockChatSdk.instances[0]?.config.concurrency).toMatchObject({
      strategy: "queue",
      queueEntryTtlMs: QUEUED_MESSAGE_TTL_MS,
      maxQueueSize: 5,
      onQueueFull: "drop-oldest",
    });
  });
});

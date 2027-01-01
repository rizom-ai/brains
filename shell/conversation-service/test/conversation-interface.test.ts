import { expect, it } from "bun:test";
import { MessageBus } from "@brains/messaging-service";
import { createSilentLogger } from "@brains/test-utils";
import { ConversationService } from "../src/conversation-service";
import { createTestConversationDatabase } from "./helpers/test-conversation-db";

it("gives a conversation to no other interface than the one it began in", async () => {
  const { db, cleanup } = await createTestConversationDatabase();
  const logger = createSilentLogger();
  const service = ConversationService.createFresh(
    db,
    logger,
    MessageBus.createFresh(logger),
  );
  const start = (interfaceType: string, personId?: string): Promise<string> =>
    service.startConversation({
      sessionId: "slack-slack:C0BOARD",
      interfaceType,
      channelId: "slack:C0BOARD",
      ...(personId && { personId }),
      metadata: {
        channelName: "#board",
        interfaceType,
        channelId: "slack:C0BOARD",
      },
    });
  try {
    await start("web-chat", "prsn_bob");

    // What is said in the channel would be Bob's to read.
    await expect(start("slack")).rejects.toThrow("Conversation scope mismatch");
    expect(await start("web-chat", "prsn_bob")).toBe("slack-slack:C0BOARD");
  } finally {
    await cleanup();
  }
});

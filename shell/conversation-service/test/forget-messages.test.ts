import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { MessageBus } from "@brains/messaging-service";
import { createSilentLogger } from "@brains/test-utils";
import { ConversationService } from "../src/conversation-service";
import { coerceConversationMetadata } from "../src/metadata";
import { createTestConversationDatabase } from "./helpers/test-conversation-db";

const ROOM = "matrix-room";
let service: ConversationService;
let cleanup: () => Promise<void>;

beforeEach(async () => {
  const database = await createTestConversationDatabase();
  cleanup = database.cleanup;
  const logger = createSilentLogger();
  service = ConversationService.createFresh(
    database.db,
    logger,
    MessageBus.createFresh(logger),
  );
  await start(ROOM, "matrix");
});
afterEach(() => cleanup());

async function start(id: string, interfaceType: string): Promise<void> {
  await service.startConversation({
    sessionId: id,
    interfaceType,
    channelId: id,
    metadata: { channelName: id, interfaceType, channelId: id },
  });
}

const say = (
  messageId: string,
  content: string,
  more: { conversationId?: string; supersededMessageIds?: string[] } = {},
): Promise<void> =>
  service.addMessage({
    conversationId: more.conversationId ?? ROOM,
    role: "user",
    content,
    metadata: {
      userPermissionLevel: "trusted",
      groupId: "crew",
      actor: { displayName: "ines.m" },
      source: {
        messageId,
        metadata: { supersededMessageIds: more.supersededMessageIds ?? [] },
      },
    },
  });
const contents = async (id = ROOM): Promise<string[]> =>
  (await service.getMessages(id)).map(({ content }) => content);

describe("forgetting messages", () => {
  it("takes out what was said and by whom, and keeps every place", async () => {
    await say("$1", "The boats are booked");
    await say("$2", "I am free after seven");
    await say("$3", "See you there");

    expect(
      await service.forgetMessages({
        interfaceType: "matrix",
        messageIds: ["$2", "$unknown"],
      }),
    ).toBe(1);

    expect(await contents()).toEqual([
      "The boats are booked",
      "[removed]",
      "See you there",
    ]);
    const forgotten = (await service.getMessages(ROOM))[1];
    // What decides who may read the conversation stays.
    expect(coerceConversationMetadata(forgotten?.metadata)).toEqual({
      userPermissionLevel: "trusted",
      groupId: "crew",
    });
    expect(await service.searchConversations("free after seven")).toEqual([]);
  });

  it("takes out a turn that carried the message along", async () => {
    await say("$2", "Earlier: I am free after seven. Now: hello", {
      supersededMessageIds: ["$1"],
    });
    await service.forgetMessages({
      interfaceType: "matrix",
      messageIds: ["$1"],
    });
    expect(await contents()).toEqual(["[removed]"]);
  });

  it("leaves other chats alone, and does nothing without messages", async () => {
    await start("slack-room", "slack");
    await say("$1", "On Slack", { conversationId: "slack-room" });
    await service.forgetMessages({
      interfaceType: "matrix",
      messageIds: ["$1"],
    });
    await service.forgetMessages({ interfaceType: "slack", messageIds: [] });
    expect(await contents("slack-room")).toEqual(["On Slack"]);
  });

  it("forgets more messages than one query takes", async () => {
    await say("$1", "First");
    const many = Array.from({ length: 1200 }, (_, index) => `$x${index}`);
    expect(
      await service.forgetMessages({
        interfaceType: "matrix",
        messageIds: [...many, "$1"],
      }),
    ).toBe(1);
  });
});

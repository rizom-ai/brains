import type { FetchLike } from "@brains/utils/fetch-like";
import type { Adapter } from "chat";
import { postToThread } from "./chat-post";
import { parseChatPlatform } from "./chat-platform";
import { replyToDiscordMessage } from "./discord-message-components";
import type { ChatPlatform } from "./types";
import {
  LEFT_OUT_NOTICE,
  type WaitingMessage,
  type WaitingMessageActions,
} from "./waiting-messages";

/** ⏳, in the form each adapter passes on: Slack names its emoji. */
const WAITING_REACTION: Record<ChatPlatform, string> = {
  discord: "⏳",
  slack: "hourglass_flowing_sand",
  matrix: "⏳",
};

/** How long to wait for a Matrix room the bot has not synced yet. */
const ROOM_SYNC_DELAYS_MS = [1_000, 2_000, 4_000, 8_000, 16_000, 32_000];

export type WaitingMessageAdapter = Pick<
  Adapter,
  | "removeReaction"
  | "deleteMessage"
  | "fetchChannelInfo"
  | "channelIdFromThreadId"
> & {
  /** The patched Matrix adapter answers with the reaction's event id. */
  addReaction(...args: Parameters<Adapter["addReaction"]>): Promise<unknown>;
};

export interface WaitingMessageActionsDeps {
  /** The platform's adapter, while it is configured. */
  adapter(platform: ChatPlatform): WaitingMessageAdapter | undefined;
  thread(threadId: string): Parameters<typeof postToThread>[0];
  discordBotToken: string | undefined;
  fetchFn: FetchLike;
  wait(ms: number): Promise<void>;
}

/** Reacts and replies through the Chat SDK's adapters. */
export function createWaitingMessageActions(
  deps: WaitingMessageActionsDeps,
): WaitingMessageActions {
  const target = (
    message: WaitingMessage,
  ): { platform: ChatPlatform; adapter: WaitingMessageAdapter } => {
    const platform = parseChatPlatform(message.threadId);
    const adapter = platform ? deps.adapter(platform) : undefined;
    if (!platform || !adapter) throw new Error("Chat platform not available");
    return { platform, adapter };
  };

  return {
    addReaction: async (message): Promise<string | undefined> => {
      const { platform, adapter } = target(message);
      const reactionId = await adapter.addReaction(
        message.threadId,
        message.messageId,
        WAITING_REACTION[platform],
      );
      return typeof reactionId === "string" ? reactionId : undefined;
    },
    removeReaction: async (message): Promise<void> => {
      const { platform, adapter } = target(message);
      if (message.reactionId) {
        // A Matrix reaction is an event of its own, and the adapter forgets
        // which one it sent when the brain restarts.
        await adapter.deleteMessage(message.threadId, message.reactionId);
        return;
      }
      await adapter.removeReaction(
        message.threadId,
        message.messageId,
        WAITING_REACTION[platform],
      );
    },
    reply: async (message): Promise<void> => {
      const { platform, adapter } = target(message);
      if (platform === "discord" && deps.discordBotToken) {
        await replyToDiscordMessage({
          threadId: message.threadId,
          messageId: message.messageId,
          content: LEFT_OUT_NOTICE,
          botToken: deps.discordBotToken,
          fetchFn: deps.fetchFn,
        });
        return;
      }
      if (platform === "matrix") {
        await matrixRoomSynced(
          adapter,
          message.threadId,
          deps.wait,
          ROOM_SYNC_DELAYS_MS,
        );
      }
      // The Slack and Matrix adapters post into the thread but cannot reply
      // to one message in it, so the notice quotes the message it is about.
      await postToThread(
        deps.thread(message.threadId),
        message.threadId,
        message.excerpt
          ? `> ${message.excerpt}\n\n${LEFT_OUT_NOTICE}`
          : LEFT_OUT_NOTICE,
      );
    },
  };
}

/**
 * Right after a start the Matrix client knows no rooms yet, and would post
 * unencrypted into an encrypted one. Its members arrive with its settings.
 */
export async function matrixRoomSynced(
  adapter: Pick<Adapter, "fetchChannelInfo" | "channelIdFromThreadId">,
  threadId: string,
  wait: (ms: number) => Promise<void>,
  [delay, ...later]: number[],
): Promise<void> {
  const members = await adapter
    .fetchChannelInfo?.(adapter.channelIdFromThreadId(threadId))
    .then((info) => info.memberCount ?? 0)
    .catch(() => 0);
  if (members) return;
  if (delay === undefined) throw new Error("Matrix room is not synced");
  await wait(delay);
  await matrixRoomSynced(adapter, threadId, wait, later);
}

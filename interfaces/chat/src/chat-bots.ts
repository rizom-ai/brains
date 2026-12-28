import type { InterfaceRuntime } from "@brains/sdk/internal/interface-runtime";
import { parseChatPlatform } from "./chat-platform";
import type { ChatSdkApp } from "./chat-sdk-app";
import type { ChatConfig, MatrixChatAdapterConfig } from "./config";
import type { DiscordConnection } from "./discord-connection";
import { shouldHandleChatAction } from "./discord-routing";
import type { ChatSlot, OwnerSlack } from "./owner-chat";
import type { ThreadRegistry } from "./thread-registry";
import type { ChatPlatform, ChatThread } from "./types";
import { matrixRoomSynced } from "./waiting-message-actions";

/** How long a finished job waits for a Matrix room the bot has not synced yet. */
const JOB_ROOM_SYNC_DELAYS_MS = [1_000, 2_000, 4_000];

interface ChatBotsDeps {
  config: ChatConfig;
  /** The settings with those of the delegated connections filled in. */
  effective: ChatConfig;
  /** The app of the bots the config names, once it is built. */
  chatApp: () => ChatSdkApp | undefined;
  chatAppRunning: () => boolean;
  discord: DiscordConnection;
  slack: ChatSlot<OwnerSlack>;
  matrixSlot: ChatSlot<MatrixChatAdapterConfig>;
  threadRegistry: ThreadRegistry;
  logger: InterfaceRuntime["logger"];
}

/** The bot that writes in a channel, and its app while there is one. */
export interface ChannelBot {
  app: ChatSdkApp | undefined;
  policy: ChatConfig["adapters"][ChatPlatform];
  owner?: string | undefined;
}

export interface ChatBots {
  botFor(platform: ChatPlatform, channelId: string): ChannelBot;
  /** The thread by its id, also when the registry has forgotten it. */
  findThread(threadId: string): Promise<ChatThread | undefined>;
}

/** Finds the bot of a channel, and through it a thread by its id. */
export function chatBots({
  config,
  effective,
  chatApp,
  chatAppRunning,
  discord,
  slack,
  matrixSlot,
  threadRegistry,
  logger,
}: ChatBotsDeps): ChatBots {
  const botFor = (platform: ChatPlatform, channelId: string): ChannelBot => {
    const own = config.adapters[platform];
    if (own) return { app: chatApp(), policy: own };
    if (platform === "discord") {
      const policy = discord.forChannel(channelId);
      return {
        app: policy && discord.app(policy.applicationId),
        policy,
        owner: policy?.applicationId,
      };
    }
    return {
      app: platform === "slack" ? slack.app : matrixSlot.app,
      policy: effective.adapters[platform],
    };
  };
  const findThread = async (
    threadId: string,
  ): Promise<ChatThread | undefined> => {
    const remembered = threadRegistry.get(threadId);
    if (remembered) return remembered;
    const platform = parseChatPlatform(threadId);
    if (!platform) return undefined;
    const { app, policy, owner } = botFor(platform, threadId);
    const running = !config.adapters[platform] || chatAppRunning();
    if (!app || !running) return undefined;
    try {
      const thread = app.thread(threadId);
      if (!shouldHandleChatAction(thread, policy)) return undefined;
      if (platform === "matrix")
        await matrixRoomSynced(
          thread.adapter,
          threadId,
          (ms) => Bun.sleep(ms),
          JOB_ROOM_SYNC_DELAYS_MS,
        );
      threadRegistry.set(thread, owner);
      return thread;
    } catch (error) {
      // The job has ended and its result is stored; only the report of it
      // is lost. Its caller goes on without a thread.
      logger.warn("Could not find a chat thread again", {
        error,
        channelId: threadId,
      });
      return undefined;
    }
  };
  return { botFor, findThread };
}

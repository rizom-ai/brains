import {
  matrixEncryptContract,
  roomForgetContract,
  spaceNoticeContract,
} from "@brains/contracts";
import type { InterfaceRuntime } from "@brains/sdk/internal/interface-runtime";
import type { ChatBots } from "./chat-bots";
import type { ChatFetch } from "./chat-input-builder";
import { getChatConversationId } from "./chat-metadata";
import type { MatrixCredentials } from "./chat-sdk";
import type { ChatSdkApp } from "./chat-sdk-app";
import type { ChatConfig } from "./config";
import type { DiscordConnection } from "./discord-connection";
import { isAllowedChannel } from "./discord-routing";
import type { ForgottenMessages } from "./forgotten-messages";
import { encryptAsBot } from "./matrix-encryption";
import type { Place, PlacedThread } from "./place-level";
import { noticeFitsPlace, postSpaceNotice } from "./space-notice";

interface SpaceNoticeAnswerDeps {
  config: ChatConfig;
  /** The app of the bots the config names, once it is built. */
  chatApp: () => ChatSdkApp | undefined;
  discord: DiscordConnection;
  botFor: ChatBots["botFor"];
  placeOf: (thread: PlacedThread) => Promise<Place>;
  fetchFn: ChatFetch | undefined;
}

/**
 * Another plugin's note for a configured space, e.g. the cards a
 * channel pickup added; posted where the chat app runs.
 */
export function answerSpaceNotices(
  runtime: Pick<InterfaceRuntime, "answer" | "conversations" | "logger">,
  { config, chatApp, discord, botFor, placeOf, fetchFn }: SpaceNoticeAnswerDeps,
): void {
  const { logger } = runtime;
  runtime.answer(spaceNoticeContract, async ({ request }) => {
    const { interfaceType, channelId } = request;
    let app = chatApp();
    const bot = config.adapters.discord ?? discord.forChannel(channelId);
    if (
      interfaceType === "discord" ||
      interfaceType === "slack" ||
      interfaceType === "matrix"
    ) {
      const writer = botFor(interfaceType, channelId);
      const { policy } = writer;
      if (
        !policy ||
        !channelId.startsWith(`${interfaceType}:`) ||
        !isAllowedChannel({ id: channelId, channelId, isDM: false }, policy)
      )
        throw new Error("Space notice channel is not enabled");
      app = writer.app;
    }
    const adapter = app?.channel(channelId).adapter;
    if (
      !adapter ||
      !noticeFitsPlace(
        await placeOf({ id: channelId, channelId, isDM: false, adapter }),
        await runtime.conversations.getMessages(
          getChatConversationId(interfaceType, channelId),
          { limit: 50 },
        ),
        request.groupId,
      )
    )
      throw new Error("More people can read the space than the notice is for");
    return postSpaceNotice(
      {
        app,
        discordBotToken: bot?.botToken,
        logger,
        fetchFn: fetchFn,
      },
      request,
    );
  });
}

interface MatrixAnswerDeps {
  config: ChatConfig;
  forgottenMessages: ForgottenMessages;
  matrixCredentials: MatrixCredentials;
}

/** What the brain asks of its Matrix bot, while its config names one. */
export function answerMatrixRequests(
  runtime: Pick<InterfaceRuntime, "answer" | "conversations">,
  { config, forgottenMessages, matrixCredentials }: MatrixAnswerDeps,
): void {
  if (config.adapters.matrix)
    runtime.answer(roomForgetContract, async ({ request }) => {
      const { messageIds } = request;
      // First, so none is stored between the two.
      await forgottenMessages.add(messageIds);
      return {
        forgotten: await runtime.conversations.forgetMessages({
          interfaceType: "matrix",
          messageIds,
        }),
      };
    });
  // Delivery's messages in encrypted rooms, from here and from the job
  // worker: only this process holds the bot's crypto.
  if (config.adapters.matrix) {
    runtime.answer(matrixEncryptContract, async ({ request }) => {
      if (matrixCredentials.password === undefined) {
        throw new Error("The Matrix bot has no credentials yet");
      }
      if (!matrixCredentials.recoveryKey) return { status: "off" };
      const client = matrixCredentials.client?.();
      if (!client) throw new Error("The Matrix bot is not running yet");
      return encryptAsBot(client, request);
    });
  }
}

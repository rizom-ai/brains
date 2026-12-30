import {
  commentRoomsContract,
  doorSpeakerContract,
  permissionToVisibilityScope,
  studioEntryContextContract,
  type DoorSpeaker,
  type StudioEntryContext,
} from "@brains/contracts";
import {
  extractCaptureableUrls,
  type InterfaceRuntime,
  type ScopedRuntimeUploadStore,
} from "@brains/sdk/internal/interface-runtime";
import type { ResolveHostname } from "@brains/utils/safe-public-fetch";
import { ChannelNames } from "./channel-names";
import { ChatInputBuilder, type ChatFetch } from "./chat-input-builder";
import type { ChatTurnController } from "./chat-turn-controller";
import type { ChatConfig } from "./config";
import { getThreadIdParts, isBotCreatedDiscordThread } from "./discord-routing";
import type { ForgottenMessages } from "./forgotten-messages";
import { SubscriptionRouter } from "./subscription-router";
import {
  createDiscordThreadSubscriptionStore,
  createSlackThreadSubscriptionStore,
  createThreadSubscriptionStore,
  type ChatThreadSubscriptionStore,
} from "./subscription-state";
import type { ToolStatusMessenger } from "./tool-status-messenger";
import { CHAT_PLATFORMS } from "./types";

type ChatTurnDeps = ConstructorParameters<typeof ChatTurnController>[0];

interface ChatTurnSources extends Pick<
  ChatTurnDeps,
  | "identityAccess"
  | "isMatrixTeammate"
  | "placeOf"
  | "promptActions"
  | "threadRegistry"
  | "uploadCoordinator"
  | "responseCoordinator"
> {
  runtime: InterfaceRuntime;
  toolStatusMessenger: ToolStatusMessenger;
  config: ChatConfig;
  /** The settings with those of the delegated connections filled in. */
  effective: ChatConfig;
  forgottenMessages: ForgottenMessages;
  fetchFn: ChatFetch | undefined;
  resolveHostname: ResolveHostname | undefined;
}

/** What a chat turn reads and asks, of the brain and of chat's own stores. */
export function chatTurnDeps({
  runtime,
  config,
  effective,
  identityAccess,
  isMatrixTeammate,
  placeOf,
  promptActions,
  threadRegistry,
  toolStatusMessenger,
  uploadCoordinator,
  responseCoordinator,
  forgottenMessages,
  fetchFn,
  resolveHostname,
}: ChatTurnSources): ChatTurnDeps {
  const { logger, messages } = runtime;
  let discordSubscriptions: ChatThreadSubscriptionStore | undefined;
  let slackSubscriptions: ChatThreadSubscriptionStore | undefined;
  const matrixSubscriptions =
    config.adapters.matrix || config.ownerMatrix
      ? createThreadSubscriptionStore(runtime.classRuntimeState, "matrix")
      : undefined;
  if (config.adapters.discord || config.ownerDiscord)
    discordSubscriptions = createDiscordThreadSubscriptionStore(
      runtime.classRuntimeState,
    );
  if (config.adapters.slack || config.ownerSlack)
    slackSubscriptions = createSlackThreadSubscriptionStore(
      runtime.classRuntimeState,
    );

  return {
    identityAccess,
    isForgotten: (messageId): Promise<boolean> =>
      forgottenMessages.has(messageId),
    readsEntryRooms: async (): Promise<boolean> => {
      const answer = await runtime.request(commentRoomsContract, {});
      return answer.status === "answered" && answer.data.read;
    },
    doorSpeaker: async (roomId, account): Promise<DoorSpeaker | undefined> => {
      const answer = await runtime.request(doorSpeakerContract, {
        roomId,
        account,
      });
      return answer.status === "answered" ? answer.data.speaker : undefined;
    },
    isMatrixTeammate,
    placeOf,
    readEntry: async (about, level): Promise<StudioEntryContext> => {
      const entry = await runtime.request(studioEntryContextContract, {
        entityId: about.entityId,
        entityType: about.entityType,
        visibilityScope: permissionToVisibilityScope(level),
      });
      return entry.status === "answered" ? entry.data : null;
    },
    config: effective,
    host: {
      context: runtime,
      startProcessingInput: (channelId): void => {
        messages.startProcessingInput(channelId);
      },
      endProcessingInput: async (channelId, conversationId): Promise<void> => {
        messages.endProcessingInput(channelId);
        // A turn that still runs there may be showing its own tools.
        if (threadRegistry.isInTurn(channelId)) return;
        await toolStatusMessenger.endTurn(channelId);
        // Calls that ended while an answer was awaited that never came: their
        // cards are gone, and the next answer is not about them.
        await messages.handleAgentResponseToolStatuses({}, conversationId);
      },
      extractCaptureableUrls: (content, blockedDomains): string[] =>
        extractCaptureableUrls(content, blockedDomains),
    },
    promptActions,
    threadRegistry,
    subscriptionRouter: new SubscriptionRouter({
      getSubscriptions: (
        platform: string,
      ): ChatThreadSubscriptionStore | undefined =>
        platform === "discord"
          ? discordSubscriptions
          : platform === "slack"
            ? slackSubscriptions
            : platform === "matrix"
              ? matrixSubscriptions
              : undefined,
      getPlatform: (thread): string => thread.adapter.name,
      isBotCreatedThread: isBotCreatedDiscordThread,
      logger,
    }),
    chatInputBuilder: new ChatInputBuilder({
      getUploadStore: (
        platform: string,
      ): ScopedRuntimeUploadStore | undefined =>
        CHAT_PLATFORMS.some((candidate) => candidate === platform)
          ? uploadCoordinator.getCanonicalStore()
          : undefined,
      getThreadIdParts,
      logger,
      fetch: (input, init): Promise<Response> =>
        (fetchFn ?? fetch)(input, init),
      resolveHostname,
    }),
    uploadCoordinator,
    responseCoordinator,
    channelNames: new ChannelNames(),
    logger: {
      debug: (message, details): void => logger.debug(message, details),
      error: (message, details): void => logger.error(message, details),
    },
  };
}

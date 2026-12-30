import {
  interfaceRuntime,
  shuttingDownChannel,
  withWebRoutes,
  type InterfaceRuntime,
} from "@brains/sdk/internal/interface-runtime";
import type { ResolveHostname } from "@brains/utils/safe-public-fetch";
import { defineInterface } from "@brains/sdk/interfaces";
import {
  chatConfigSchema,
  type ChatConfig,
  type MatrixChatAdapterConfig,
} from "./config";
import { PromptActionStore } from "./prompt-action-store";
import { ThreadRegistry } from "./thread-registry";
import { ToolStatusMessenger } from "./tool-status-messenger";
import { ChatResponseCoordinator } from "./chat-response-coordinator";
import { ChatUploadCoordinator } from "./chat-upload-coordinator";
import { DiscordConnection, type DiscordSession } from "./discord-connection";
import {
  ChatSlot,
  chatConnections,
  type OwnerSlack,
  type ChatSession,
} from "./owner-chat";
import { DiscordGatewayLoop } from "./discord-gateway-loop";
import { RunningCount } from "./running-count";
import { SlackSocketLoop } from "./slack-socket-loop";
import {
  ChatSdkAppHost,
  type BuiltChatApp,
  type ChatSdkApp,
} from "./chat-sdk-app";
import { createChatSdkApp, type MatrixCredentials } from "./chat-sdk";
import type { ChatFetch } from "./chat-input-builder";
import { chatBots } from "./chat-bots";
import { withPlatformChannels } from "./chat-channels";
import { withChatApp } from "./chat-daemon";
import { chatDoors } from "./chat-doors";
import { withChatTransport } from "./chat-message-transport";
import { chatPlaces } from "./chat-places";
import { answerMatrixRequests, answerSpaceNotices } from "./chat-requests";
import {
  CHAT_INTERFACE_ID,
  sendWithId,
  type ChatInterfaceDefinition,
  type ChatSlotContext,
  type ChatState,
} from "./chat-state";
import { chatTurnDeps } from "./chat-turn-deps";
import { answerDoors, tellDoorOf } from "./door-answers";
import { openForgottenMessages } from "./forgotten-messages";
import type { TellSlackDoor } from "./door-slack-adapter";
import { prepareMatrixBot } from "./matrix-homeserver";
import { matrixInviteDecision } from "./matrix-invites";
import type { ChatIdentityAccess } from "./chat-identity";
import { limitEveryRoomHistory } from "./matrix-history";
import { ChatTurnController } from "./chat-turn-controller";
import { clearDiscordMessageComponents } from "./discord-message-components";
import { retiredChatUploadNamespaces } from "./upload-store";
import { RetryingStart, type RetrySchedule } from "./retrying-start";
import {
  CHAT_START_RETRY_MAX_MS,
  isChatConfigurationError,
} from "./chat-start-errors";

/** Cap on retained prompt-action tokens; oldest never-clicked ones evict. */
const MAX_PROMPT_ACTIONS = 1000;

/**
 * Runtime collaborators the interface needs that are not configuration.
 *
 * Config is schema-validated operator input; a fetch implementation is not.
 * Threading it here lets a test hand the attachment downloader a fake and
 * read the requests off it, instead of reassigning globalThis.fetch for the
 * whole process and restoring it afterwards. Production leaves it unset.
 */
export interface ChatInterfaceDeps {
  fetch?: ChatFetch | undefined;
  /** How a linked attachment's host is looked up before it is downloaded. */
  resolveHostname?: ResolveHostname | undefined;
  /**
   * How a chat sender's linked account is resolved. Overridable so tests can
   * supply a linked principal directly; production reads the brain's auth
   * backend, per call, because auth-service binds it after registration.
   */
  identityAccess?: (() => ChatIdentityAccess | undefined) | undefined;
  /** The timer a failed start is tried again on; a test hands a fake clock. */
  scheduleRetry?: RetrySchedule | undefined;
}

/** The links chat posts: the local site when it is preferred, else the site. */
function displayBaseUrl(runtime: InterfaceRuntime): string | undefined {
  if (runtime.preferLocalUrls && runtime.localSiteUrl) {
    return runtime.localSiteUrl;
  }
  return runtime.siteUrl ?? runtime.localSiteUrl;
}

/**
 * The chat interface: one Chat SDK app for Discord and Slack, which routes
 * each platform's messages to the agent, shows its replies, approvals and
 * cards, follows job progress and tool status in place, and answers the
 * space notices other packages post. The collaborators default to the real
 * ones; a test hands its own.
 */
export function createChatInterface(
  deps: ChatInterfaceDeps = {},
): ChatInterfaceDefinition {
  const chat = defineInterface({
    id: CHAT_INTERFACE_ID,
    config: chatConfigSchema,
    setup: async (context): Promise<ChatState> => {
      const { config } = context;
      const runtime = interfaceRuntime(context);
      const { logger, messages } = runtime;

      // The platform upload stores chat kept before it wrote the shared one
      // hold only expired uploads, and nothing reads them.
      for (const namespace of retiredChatUploadNamespaces) {
        await runtime.retireUploads(namespace).catch((error: unknown) => {
          logger.warn("Could not delete retired chat uploads", {
            namespace,
            error,
          });
        });
      }

      const threadRegistry = new ThreadRegistry();
      const promptActions = new PromptActionStore(MAX_PROMPT_ACTIONS);
      const toolStatusMessenger = new ToolStatusMessenger({
        threadRegistry,
        logger,
      });
      const uploadCoordinator = new ChatUploadCoordinator({
        host: runtime,
        logger,
      });
      const matrixCredentials: MatrixCredentials = { password: undefined };
      const listenerLogger = {
        debug: (message: string): void => logger.debug(message),
        error: (message: string): void => logger.error(message),
      };
      const expectsTurn: ChatTurnController["expectsTurn"] = (
        thread,
        message,
      ) => turnController.expectsTurn(thread, message);
      // Delegated connections keep what their platform said out of the log.
      const privateWaitingWarning = (message: string): void =>
        logger.warn(message);
      const identityAccess =
        deps.identityAccess ??
        ((): ChatIdentityAccess | undefined => runtime.auth());
      const forgottenMessages = openForgottenMessages(
        runtime.classRuntimeState,
      );
      const tellDoor = tellDoorOf(runtime, "discord");
      const tellSlack = tellDoorOf(runtime, "slack");
      const tellSlackDoor: TellSlackDoor = (channelId, changed, threadId) => {
        if (threadId) slackDoor.heardIn(channelId, threadId);
        return tellSlack(channelId, changed);
      };
      const discord = new DiscordConnection({
        runtime,
        config,
        fetch: deps.fetch,
        clearThreads: (id): void => threadRegistry.clearOwner(id),
        schedule: deps.scheduleRetry,
        operatorListening: (): boolean => state.gatewayLoop.isRunning(),
        build: (adapter): DiscordSession => {
          const listener = new DiscordGatewayLoop({
            getApp: (): ChatSdkApp | undefined =>
              discord.app(adapter.applicationId),
            gatewayRunMs: config.gatewayRunMs,
            gatewayRestartDelayMs: config.gatewayRestartDelayMs,
            logger: listenerLogger,
          });
          const { app, waiting } = createChatSdkApp({
            userName: config.userName,
            discord: adapter,
            ownerDiscordWarning: (message): void => logger.warn(message),
            tellDoor,
            slack: undefined,
            matrix: undefined,
            gatewayLoop: listener,
            slackSocketLoop: state.slackSocketLoop,
            runtimeState: runtime.classRuntimeState,
            expectsTurn: (thread, message) =>
              controller.expectsTurn(thread, message),
            waitingWarning: privateWaitingWarning,
            fetch: deps.fetch,
          });
          const owner = adapter.applicationId;
          const controller = new ChatTurnController({
            ...turnDeps,
            owner,
            config: {
              ...config,
              adapters: {
                get discord(): ChatConfig["adapters"]["discord"] {
                  return discord.app(owner) === app ? adapter : undefined;
                },
              },
            },
          });
          controller.registerHandlers(app);
          return { app, waiting, listener };
        },
      });
      const slack = new ChatSlot<OwnerSlack>(
        (value): ChatSession => {
          const listener = new SlackSocketLoop({
            listenerRunMs: config.gatewayRunMs,
            restartDelayMs: config.gatewayRestartDelayMs,
            logger: listenerLogger,
          });
          const { app, waiting } = createChatSdkApp({
            userName: config.userName,
            discord: undefined,
            slack: value.adapter,
            tellSlackDoor,
            ownerSlack: value,
            matrix: undefined,
            privateWarning: (message) => logger.warn(message),
            gatewayLoop: state.gatewayLoop,
            slackSocketLoop: listener,
            runtimeState: runtime.classRuntimeState,
            expectsTurn,
            waitingWarning: privateWaitingWarning,
          });
          turnController.registerHandlers(app);
          return { app, waiting, listener };
        },
        () => threadRegistry.clearPlatform("slack"),
      );
      const matrixSlot = new ChatSlot<MatrixChatAdapterConfig>(
        (matrix): ChatSession => {
          const { app, waiting } = createChatSdkApp({
            userName: config.userName,
            discord: undefined,
            slack: undefined,
            matrix,
            privateWarning: (message) => logger.warn(message),
            gatewayLoop: state.gatewayLoop,
            slackSocketLoop: state.slackSocketLoop,
            runtimeState: runtime.classRuntimeState,
            // Delegated bots must already belong to the approved rooms.
            acceptMatrixInvite: async (invite) =>
              Boolean(invite.inviter && invite.isDirect && matrix.allowDMs),
            expectsTurn,
            waitingWarning: privateWaitingWarning,
          });
          turnController.registerHandlers(app);
          return { app, waiting };
        },
        () => threadRegistry.clearPlatform("matrix"),
      );
      const connections = chatConnections(
        runtime,
        config,
        deps.fetch ?? fetch,
        slack,
        matrixSlot,
        deps.scheduleRetry,
      );
      const effective: ChatConfig = {
        ...config,
        adapters: {
          ...config.adapters,
          get slack() {
            return config.adapters.slack ?? slack.value?.adapter;
          },
          get matrix() {
            return config.adapters.matrix ?? matrixSlot.value;
          },
          get discord() {
            return config.adapters.discord ?? discord.active;
          },
        },
      };
      const isMatrixTeammate = (userId: string): Promise<boolean> =>
        places.isTeammate(userId, effective.adapters.matrix?.userId ?? "");
      const { places, placeOf, progressPlaces } = chatPlaces({
        runtime,
        config,
        effective,
        discord,
        threadRegistry,
        identityAccess,
      });
      const { discordDoor, slackDoor } = chatDoors({
        runtime,
        config,
        fetchFn: deps.fetch,
        discord,
        slack,
        placeOf,
      });
      const { botFor, findThread } = chatBots({
        config,
        effective,
        chatApp: () => state.chatApp.instance,
        chatAppRunning: () => state.chatAppRunning,
        discord,
        slack,
        matrixSlot,
        threadRegistry,
        logger,
      });
      /** The rooms the bot was in before this start, and before it did this. */
      const limitMatrixHistory = async (): Promise<void> => {
        const rooms = matrixCredentials.rooms?.();
        const bot = config.adapters.matrix?.userId;
        if (!rooms || !bot) return;
        const failed = (error: unknown, roomId?: string): void =>
          logger.debug("Could not limit a Matrix room's history", {
            error,
            roomId,
          });
        await limitEveryRoomHistory(rooms, bot, failed).catch(failed);
      };
      const state: ChatState = {
        discord,
        connections,
        effective,
        threadRegistry,
        findThread,
        toolStatusMessenger,
        compactingSlackApprovals: new RunningCount(),
        uploadCoordinator,
        responseCoordinator: new ChatResponseCoordinator({
          host: runtime,
          request: (contract, input) => runtime.request(contract, input),
          getDisplayBaseUrl: (): string | undefined => displayBaseUrl(runtime),
          registerPromptAction: (threadId, action): string =>
            promptActions.register(threadId, action),
          clearMessageComponents: async (
            threadId,
            messageId,
          ): Promise<void> => {
            const owner = threadRegistry.ownerOf(threadId);
            const botToken =
              config.adapters.discord?.botToken ??
              (owner ? discord.adapter(owner) : discord.forChannel(threadId))
                ?.botToken;
            if (!botToken) return;
            await clearDiscordMessageComponents({
              threadId,
              messageId,
              botToken,
              logger,
              ...(deps.fetch ? { fetchFn: deps.fetch } : {}),
            });
          },
          sendMessageWithId: (input): Promise<string | undefined> =>
            sendWithId(state, input),
          handleAgentResponseToolStatuses: (
            response,
            conversationId,
          ): Promise<void> =>
            messages.handleAgentResponseToolStatuses(response, conversationId),
          trackAgentResponseForJob: (jobId, messageId, channelId): void => {
            messages.trackAgentResponseForJob(jobId, messageId, channelId);
          },
          threadRegistry,
          findThread,
          placeOf,
          jobStartedIn: (jobId, place): void => {
            progressPlaces.startedIn(jobId, place);
          },
          logger,
        }),
        gatewayLoop: new DiscordGatewayLoop({
          getApp: (): ChatSdkApp | undefined => state.chatApp.instance,
          gatewayRunMs: config.gatewayRunMs,
          gatewayRestartDelayMs: config.gatewayRestartDelayMs,
          logger,
        }),
        slackSocketLoop: new SlackSocketLoop({
          listenerRunMs: config.gatewayRunMs,
          restartDelayMs: config.gatewayRestartDelayMs,
          logger,
        }),
        chatApp: new ChatSdkAppHost({
          slack: config.adapters.slack,
          buildApp: (runtimeState): BuiltChatApp =>
            createChatSdkApp({
              userName: config.userName,
              discord: config.adapters.discord,
              tellDoor,
              tellSlackDoor,
              slack: config.adapters.slack,
              matrix: config.adapters.matrix,
              matrixCredentials,
              ...(config.adapters.matrix
                ? {
                    acceptMatrixInvite: matrixInviteDecision({
                      allowDMs: config.adapters.matrix.allowDMs,
                      peerTrust: () => runtime.auth(),
                      isTeammate: isMatrixTeammate,
                    }),
                  }
                : {}),
              gatewayLoop: state.gatewayLoop,
              slackSocketLoop: state.slackSocketLoop,
              runtimeState,
              expectsTurn,
              waitingWarning: (message, details): void =>
                logger.warn(message, details),
              fetch: deps.fetch,
            }),
        }),
        progressPlaces,
        matrixCredentials,
        prepareMatrix: (): Promise<void> =>
          prepareMatrixBot(runtime, config, matrixCredentials, deps.fetch),
        appStart: new RetryingStart({
          attempt: async (signal): Promise<void> => {
            // Read through a function: the interface may stop during any
            // of the waits below.
            const stopped = (): boolean => signal.aborted;
            await state.prepareMatrix();
            if (stopped()) return;
            try {
              await state.chatApp.initialize();
            } catch (error) {
              // The Chat SDK keeps a failed initialization, and an adapter
              // that got halfway is not one to start again: the next try
              // gets a new app.
              await state.chatApp.shutdown().catch((): undefined => undefined);
              if (!stopped()) {
                turnController.registerHandlers(
                  state.chatApp.build(runtime.classRuntimeState),
                );
              }
              throw error;
            }
            if (stopped()) return;
            state.chatAppRunning = true;
            void limitMatrixHistory();
            if (config.adapters.discord) state.gatewayLoop.start();
            if (config.adapters.slack?.mode === "socket")
              state.slackSocketLoop.start();
            void state.chatApp.answerLeftWaiting();
          },
          baseDelayMs: Math.max(1, config.gatewayRestartDelayMs),
          maxDelayMs: CHAT_START_RETRY_MAX_MS,
          isPermanent: isChatConfigurationError,
          onFailure: (error, retryInMs): void => {
            if (retryInMs === undefined) return;
            // The app's own settings: its cause is safe to log and says
            // what to fix. Delegated connections keep theirs out.
            logger.warn("Chat could not start yet; trying again", {
              error,
              retryInMs,
            });
          },
          schedule: deps.scheduleRetry,
        }),
        chatAppRunning: false,
      };

      const turnDeps = chatTurnDeps({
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
        responseCoordinator: state.responseCoordinator,
        forgottenMessages,
        fetchFn: deps.fetch,
        resolveHostname: deps.resolveHostname,
      });
      const turnController = new ChatTurnController(turnDeps);
      if (
        config.adapters.discord ||
        config.adapters.slack ||
        config.adapters.matrix
      ) {
        turnController.registerHandlers(
          state.chatApp.build(runtime.classRuntimeState),
        );
      }

      // Heard before the brain interrupts its running turns: the messages
      // waiting behind them are answered while the platforms can be reached.
      runtime.listen(shuttingDownChannel, async () => {
        await Promise.all([
          state.chatApp.leave(),
          discord.leave(),
          slack.leave(),
          matrixSlot.leave(),
        ]);
      });

      answerSpaceNotices(runtime, {
        config,
        chatApp: () => state.chatApp.instance,
        discord,
        botFor,
        placeOf,
        fetchFn: deps.fetch,
      });
      const hasDiscord = config.adapters.discord ?? config.ownerDiscord;
      const hasSlack = config.adapters.slack ?? config.ownerSlack;
      if (hasDiscord || hasSlack)
        answerDoors(runtime, {
          ...(hasDiscord && { discord: discordDoor }),
          ...(hasSlack && { slack: slackDoor }),
        });
      answerMatrixRequests(runtime, {
        config,
        forgottenMessages,
        matrixCredentials,
      });
      return state;
    },
  });

  /** The Discord and Slack webhooks, delegated to the Chat SDK app. */
  const withWebhooks = withWebRoutes(
    withPlatformChannels(chat, deps.fetch),
    ({ state }: ChatSlotContext) => [
      ...state.chatApp.getWebRoutes((request) =>
        state.discord.webhook(request),
      ),
      ...state.discord.routes(),
      ...state.connections.routes(),
    ],
  );

  return withChatTransport(withChatApp(withWebhooks));
}

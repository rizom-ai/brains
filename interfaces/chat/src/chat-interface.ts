import {
  commentRoomsContract,
  createExternalActorId,
  matrixBotCredentialsContract,
  matrixEncryptContract,
  permissionToVisibilityScope,
  doorSpeakerContract,
  roomForgetContract,
  roomGroupContract,
  studioEntryContextContract,
  spaceNoticeContract,
  type AgentResponse,
  type DoorSpeaker,
  MATRIX_USER_ID_PATTERN,
  type MatrixBotCredentials,
  type MatrixEncryptAnswer,
  type StudioEntryContext,
} from "@brains/contracts";
import {
  interfaceRuntime,
  withChannels,
  withDaemon,
  withMessageTransport,
  withWebRoutes,
  type FirstPartySlotContext,
  type InterfaceRuntime,
  type MessageTransport,
  type MessageTransportEdit,
  type MessageTransportSend,
  extractCaptureableUrls,
  getToolStatusKey,
  shuttingDownChannel,
  type ChannelDeliveryInput,
  type ChannelDeliveryResult,
  type DaemonHealth,
  type JobProgressEvent,
  type MessageInterfaceOutput,
  type ScopedRuntimeUploadStore,
  type ToolStatusUpdate,
} from "@brains/sdk/internal/interface-runtime";
import type { PluginPackageDefinition } from "@brains/sdk";
import type { ResolveHostname } from "@brains/utils/safe-public-fetch";
import { defineInterface } from "@brains/sdk/interfaces";
import {
  chatConfigSchema,
  type ChatConfig,
  type DiscordChatAdapterConfig,
  type SlackChatAdapterConfig,
  type MatrixChatAdapterConfig,
} from "./config";
import { PromptActionStore } from "./prompt-action-store";
import { ThreadRegistry } from "./thread-registry";
import { ToolStatusMessenger } from "./tool-status-messenger";
import { buildProgressCard } from "./chat-cards";
import { parseChatPlatform, toPlatformText } from "./chat-platform";
import { ChatResponseCoordinator } from "./chat-response-coordinator";
import { ChatUploadCoordinator } from "./chat-upload-coordinator";
import { toPlatformPostOutput } from "./chat-output";
import { postToThread } from "./chat-post";
import { DiscordConnection, type DiscordSession } from "./discord-connection";
import {
  ChatSlot,
  chatConnections,
  ownerMatrixDelivery,
  type ChatConnections,
  type OwnerSlack,
  type ChatSession,
} from "./owner-chat";
import { DiscordGatewayLoop } from "./discord-gateway-loop";
import { SlackSocketLoop } from "./slack-socket-loop";
import {
  ChatSdkAppHost,
  type BuiltChatApp,
  type ChatSdkApp,
} from "./chat-sdk-app";
import { createChatSdkApp, type MatrixCredentials } from "./chat-sdk";
import { SubscriptionRouter } from "./subscription-router";
import { ChatInputBuilder, type ChatFetch } from "./chat-input-builder";
import { getChatConversationId } from "./chat-metadata";
import { noticeFitsPlace, postSpaceNotice } from "./space-notice";
import { ChannelNames } from "./channel-names";
import { answerDoors, tellDoorOf } from "./door-answers";
import { DiscordDoor } from "./discord-door";
import { SlackDoor } from "./slack-door";
import { openForgottenMessages } from "./forgotten-messages";
import type { TellSlackDoor } from "./door-slack-adapter";
import { MatrixDelivery, checkMatrixLogin } from "./matrix-delivery";
import { encryptAsBot } from "./matrix-encryption";
import { matrixInviteDecision } from "./matrix-invites";
import { CHAT_PLATFORMS, type ChatPlatform, type ChatThread } from "./types";
import { matrixRoomSynced } from "./waiting-message-actions";
import { resolveOwnIdentity, type ChatIdentityAccess } from "./chat-identity";
import {
  PlaceLevels,
  type KeptRoom,
  type Place,
  type PlacedThread,
  type PlacePolicy,
} from "./place-level";
import { limitEveryRoomHistory } from "./matrix-history";
import { ProgressPlaces } from "./progress-place";
import {
  createDiscordThreadSubscriptionStore,
  createSlackThreadSubscriptionStore,
  createThreadSubscriptionStore,
  type ChatThreadSubscriptionStore,
} from "./subscription-state";
import {
  getThreadIdParts,
  isBotCreatedDiscordThread,
  isAllowedChannel,
  shouldHandleChatAction,
} from "./discord-routing";
import {
  ChatTurnController,
  isEnabledChatPlatform,
} from "./chat-turn-controller";
import { clearDiscordMessageComponents } from "./discord-message-components";
import { retiredChatUploadNamespaces } from "./upload-store";
import { RetryingStart, type RetrySchedule } from "./retrying-start";
import {
  CHAT_START_RETRY_MAX_MS,
  ChatConfigurationError,
  isChatConfigurationError,
} from "./chat-start-errors";

/** Cap on retained prompt-action tokens; oldest never-clicked ones evict. */
const MAX_PROMPT_ACTIONS = 1000;

/** How long a finished job waits for a Matrix room the bot has not synced yet. */
const JOB_ROOM_SYNC_DELAYS_MS = [1_000, 2_000, 4_000];

/** The interface type its progress and tool events are routed to. */
const CHAT_INTERFACE_ID = "chat";

/** Delivery on the matrix channel, available whenever Matrix is configured. */
/**
 * The bot's password from the brain's own homeserver, for a brain whose
 * config names none: the matrix-server plugin writes it with the
 * homeserver's configuration and answers in every process.
 */
async function homeserverBotPassword(
  runtime: Pick<InterfaceRuntime, "request">,
): Promise<string> {
  return (await homeserverBotCredentials(runtime)).password;
}

/** The bot's credentials as the brain's homeserver plugin answers them. */
async function homeserverBotCredentials(
  runtime: Pick<InterfaceRuntime, "request">,
  chat?: { directMessages: boolean },
): Promise<MatrixBotCredentials> {
  const answer = await runtime.request(
    matrixBotCredentialsContract,
    chat ? { purpose: "chat", ...chat } : {},
  );
  if (answer.status === "failed") {
    // A registered homeserver can still be starting up.
    throw new Error("Matrix bot credentials are not available yet");
  }
  if (answer.status === "unavailable") {
    throw new ChatConfigurationError(
      "No Matrix password: set adapters.matrix.password, or add the matrix bundle so the brain's homeserver provides it",
    );
  }
  return answer.data;
}

function matrixDelivery(
  config: MatrixChatAdapterConfig,
  fetchFn: ChatFetch | undefined,
  runtime: Pick<InterfaceRuntime, "request">,
): {
  isAvailable(): Promise<boolean>;
  send(input: ChannelDeliveryInput): Promise<ChannelDeliveryResult>;
} {
  const delivery = new MatrixDelivery({
    baseUrl: config.baseUrl,
    userId: config.userId,
    // A password of its own means a homeserver that is not the brain's, where
    // the bot has no encryption. On the brain's own, the main process holds
    // the bot's crypto and answers a job worker too.
    ...(config.password
      ? { password: config.password }
      : {
          password: (): Promise<string> => homeserverBotPassword(runtime),
          encryption: {
            encrypt: async (
              request,
            ): Promise<MatrixEncryptAnswer | undefined> => {
              const answer = await runtime.request(
                matrixEncryptContract,
                request,
              );
              return answer.status === "answered" ? answer.data : undefined;
            },
          },
        }),
    ...(fetchFn ? { fetch: fetchFn } : {}),
  });
  return {
    isAvailable: (): Promise<boolean> => Promise.resolve(true),
    send: (input): Promise<ChannelDeliveryResult> => delivery.send(input),
  };
}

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

/** What a running chat interface keeps: the Chat SDK app and what drives it. */
interface ChatState {
  readonly threadRegistry: ThreadRegistry;
  /** The thread by its id, also when the registry has forgotten it. */
  readonly findThread: (threadId: string) => Promise<ChatThread | undefined>;
  readonly toolStatusMessenger: ToolStatusMessenger;
  readonly compactingSlackApprovalToolStatuses: Set<string>;
  readonly uploadCoordinator: ChatUploadCoordinator;
  readonly responseCoordinator: ChatResponseCoordinator;
  /** Whether a job's progress may still be posted where it was started. */
  readonly progressPlaces: ProgressPlaces;
  readonly gatewayLoop: DiscordGatewayLoop;
  readonly discord: DiscordConnection;
  readonly connections: ChatConnections;
  readonly effective: ChatConfig;
  readonly slackSocketLoop: SlackSocketLoop;
  readonly chatApp: ChatSdkAppHost;
  /** The Matrix bot's password, when it comes from the brain's homeserver. */
  readonly matrixCredentials: MatrixCredentials;
  /** Fills in the Matrix bot's password before the app logs in. */
  readonly prepareMatrix: () => Promise<void>;
  /** Starts the configured app, and tries again while a platform is unreachable. */
  readonly appStart: RetryingStart;
  chatAppRunning: boolean;
}

type ChatSlotContext = FirstPartySlotContext<ChatConfig, ChatState>;

export type ChatInterfaceDefinition = PluginPackageDefinition<
  typeof chatConfigSchema,
  "interface"
>;

/** The links chat posts: the local site when it is preferred, else the site. */
function displayBaseUrl(runtime: InterfaceRuntime): string | undefined {
  if (runtime.preferLocalUrls && runtime.localSiteUrl) {
    return runtime.localSiteUrl;
  }
  return runtime.siteUrl ?? runtime.localSiteUrl;
}

/** Send a message to a thread, and the sent message for editing. */
async function sendWithId(
  state: ChatState,
  { channelId, message }: MessageTransportSend,
): Promise<string | undefined> {
  const thread = state.threadRegistry.get(channelId);
  if (!thread) return undefined;
  const sent = await postToThread(thread, channelId, message, {
    onSent: (posted) => state.threadRegistry.trackMessage(thread.id, posted),
  });
  return sent?.id;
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
      const toolStatusMessenger = new ToolStatusMessenger(threadRegistry);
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
      const places = new PlaceLevels({
        policyOf: (thread): PlacePolicy | undefined => {
          const platform = thread.adapter.name;
          if (platform !== "discord")
            return platform === "slack" || platform === "matrix"
              ? effective.adapters[platform]
              : undefined;
          const owner = threadRegistry.ownerOf(thread.id);
          return (
            config.adapters.discord ??
            discord.forChannel(thread.id) ??
            (owner ? discord.adapter(owner) : discord.active)
          );
        },
        spaces: (): readonly string[] => runtime.spaces,
        permissions: runtime.permissions,
        identityAccess,
        roomOf: async (roomId, present): Promise<KeptRoom> => {
          const answer = await runtime.request(roomGroupContract, {
            roomId,
            present,
          });
          return answer.status === "answered"
            ? answer.data
            : { kept: false, doorAccounts: [] };
        },
        logger,
      });
      const placeOf = (thread: PlacedThread): Promise<Place> =>
        places.of(thread);
      const progressPlaces = new ProgressPlaces({
        placeOf,
        isRequester: async (person, requester): Promise<boolean> => {
          if (requester?.kind === "external")
            return (
              requester.externalActorId ===
              createExternalActorId("matrix", person)
            );
          if (requester?.kind !== "user") return false;
          const { principal } = await resolveOwnIdentity(
            runtime.permissions,
            "matrix",
            person,
            identityAccess(),
          );
          return principal?.userId === requester.userId;
        },
      });
      const forgottenMessages = openForgottenMessages(
        runtime.classRuntimeState,
      );
      const tellDoor = tellDoorOf(runtime, "discord");
      const tellSlack = tellDoorOf(runtime, "slack");
      const tellSlackDoor: TellSlackDoor = (channelId, changed, threadId) => {
        if (threadId) slackDoor.heardIn(channelId, threadId);
        return tellSlack(channelId, changed);
      };
      const isTeams = async (
        id: string,
        platform: string,
      ): Promise<boolean> => {
        const place = await placeOf({
          id,
          channelId: id,
          isDM: false,
          adapter: { name: platform },
        });
        return (
          place.kind === "shared" && place.audience.permissionLevel !== "public"
        );
      };
      const doorDeps = {
        fetch: (
          input: string | URL | Request,
          init?: RequestInit,
        ): Promise<Response> => (deps.fetch ?? fetch)(input, init),
        now: Date.now,
        wait: (ms: number): Promise<void> => Bun.sleep(ms),
        failed: (message: string, error: unknown): void =>
          runtime.logger.warn(message, { error }),
      };
      const channelsOf = (
        platform: string,
        bots: Pick<
          DiscordChatAdapterConfig,
          "allowedChannels" | "teamChannels"
        >[],
      ): string[] => [
        ...new Set([
          ...bots.flatMap(({ allowedChannels, teamChannels = [] }) => [
            ...allowedChannels,
            ...teamChannels,
          ]),
          ...runtime.spaces.flatMap((space) => {
            const [app, id = "", ...rest] = space.split(":");
            return app === platform && /^\w+$/.test(id) && rest.length === 0
              ? id
              : [];
          }),
        ]),
      ];
      const mayUse = (
        { allowedChannels }: { allowedChannels: string[] },
        channelId: string,
      ): boolean =>
        allowedChannels.length === 0 || allowedChannels.includes(channelId);
      const slackBot = (): SlackChatAdapterConfig | undefined =>
        config.adapters.slack ?? slack.value?.adapter;
      const slackDoor = new SlackDoor({
        ...doorDeps,
        botOf: (channelId): SlackChatAdapterConfig | undefined => {
          const bot = slackBot();
          // Paused, or yet to start: whoever asks can try again.
          if (!bot) throw new Error("The Slack bot does not run");
          return mayUse(bot, channelId) ? bot : undefined;
        },
        channelIds: (): string[] => {
          const bot = slackBot();
          return bot ? channelsOf("slack", [bot]) : [];
        },
        isTeams: (channelId): Promise<boolean> =>
          isTeams(`slack:${channelId}`, "slack"),
      });
      const discord = new DiscordConnection({
        runtime,
        config,
        fetch: deps.fetch,
        clearThreads: (id): void => threadRegistry.clearOwner(id),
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
      /** The bot that writes in a channel, and its app while there is one. */
      const botFor = (
        platform: ChatPlatform,
        channelId: string,
      ): {
        app: ChatSdkApp | undefined;
        policy: ChatConfig["adapters"][ChatPlatform];
        owner?: string | undefined;
      } => {
        const own = config.adapters[platform];
        if (own) return { app: state.chatApp.instance, policy: own };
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
        const running = !config.adapters[platform] || state.chatAppRunning;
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
        compactingSlackApprovalToolStatuses: new Set<string>(),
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
        prepareMatrix: async (): Promise<void> => {
          const matrix = config.adapters.matrix;
          if (!matrix) return;
          if (matrix.password) {
            matrixCredentials.password = matrix.password;
          } else {
            // The brain's own homeserver: its password, and the device and
            // recovery key of the bot's encryption when it has them.
            const credentials = await homeserverBotCredentials(runtime, {
              directMessages: matrix.allowDMs,
            });
            matrixCredentials.password = credentials.password;
            matrixCredentials.deviceId = credentials.deviceId;
            matrixCredentials.recoveryKey = credentials.recoveryKey;
          }
          await checkMatrixLogin({
            baseUrl: matrix.baseUrl,
            userId: matrix.userId,
            password: matrixCredentials.password,
            fetch: deps.fetch,
          });
        },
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

      const turnDeps: ConstructorParameters<typeof ChatTurnController>[0] = {
        identityAccess,
        isForgotten: (messageId): Promise<boolean> =>
          forgottenMessages.has(messageId),
        readsEntryRooms: async (): Promise<boolean> => {
          const answer = await runtime.request(commentRoomsContract, {});
          return answer.status === "answered" && answer.data.read;
        },
        doorSpeaker: async (
          roomId,
          account,
        ): Promise<DoorSpeaker | undefined> => {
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
          endProcessingInput: (): void => {
            messages.endProcessingInput();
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
            (deps.fetch ?? fetch)(input, init),
          resolveHostname: deps.resolveHostname,
        }),
        uploadCoordinator,
        responseCoordinator: state.responseCoordinator,
        channelNames: new ChannelNames(),
        logger: {
          debug: (message, details): void => logger.debug(message, details),
          error: (message, details): void => logger.error(message, details),
        },
      };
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

      // Another plugin's note for a configured space, e.g. the cards a
      // channel pickup added; posted where the chat app runs.
      runtime.answer(spaceNoticeContract, async ({ request }) => {
        const { interfaceType, channelId } = request;
        let app = state.chatApp.instance;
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
          throw new Error(
            "More people can read the space than the notice is for",
          );
        return postSpaceNotice(
          {
            app,
            discordBotToken: bot?.botToken,
            logger,
            fetchFn: deps.fetch,
          },
          request,
        );
      });
      // A room connected to a channel of another chat app reads and writes it
      // through the bot, which runs here.
      const discordDoor = new DiscordDoor({
        ...doorDeps,
        botOf: (channelId): DiscordChatAdapterConfig | undefined => {
          const operators = config.adapters.discord;
          if (!operators) return discord.botOf(channelId);
          return mayUse(operators, channelId) ? operators : undefined;
        },
        channelIds: (): string[] =>
          channelsOf(
            "discord",
            config.adapters.discord
              ? [config.adapters.discord]
              : discord.listening,
          ),
        isTeams: ({ guildId, channelId }): Promise<boolean> =>
          isTeams(`discord:${guildId}:${channelId}`, "discord"),
      });
      const hasDiscord = config.adapters.discord ?? config.ownerDiscord;
      const hasSlack = config.adapters.slack ?? config.ownerSlack;
      if (hasDiscord || hasSlack)
        answerDoors(runtime, {
          ...(hasDiscord && { discord: discordDoor }),
          ...(hasSlack && { slack: slackDoor }),
        });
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
      return state;
    },
  });

  /** One channel per configured platform, in the worker too. */
  const withPlatformChannels = withChannels(chat, (context) => {
    const { config } = context;
    return [
      ...(config.adapters.discord || config.ownerDiscord
        ? [
            {
              descriptor: {
                type: "discord",
                displayName: "Discord",
                subjectLabel: "Discord user ID",
                subjectPattern: { source: "^[0-9]{17,20}$" },
                manualDelivery: true,
              },
            },
          ]
        : []),
      ...(config.adapters.slack || config.ownerSlack
        ? [
            {
              descriptor: {
                type: "slack",
                displayName: "Slack",
                subjectLabel: "Slack member ID",
                subjectPattern: { source: "^[UW][A-Z0-9]+$" },
                manualDelivery: true,
              },
            },
          ]
        : []),
      ...(config.adapters.matrix || config.ownerMatrix
        ? [
            {
              descriptor: {
                type: "matrix",
                displayName: "Matrix",
                subjectLabel: "Matrix user ID",
                subjectPattern: { source: MATRIX_USER_ID_PATTERN.source },
              },
              // Straight to the homeserver: the worker delivers too, and no
              // Matrix sync runs there.
              delivery: config.adapters.matrix
                ? matrixDelivery(
                    config.adapters.matrix,
                    deps.fetch,
                    interfaceRuntime(context),
                  )
                : ownerMatrixDelivery(
                    interfaceRuntime(context),
                    config,
                    deps.fetch ?? fetch,
                  ),
            },
          ]
        : []),
    ];
  });

  /** The Discord and Slack webhooks, delegated to the Chat SDK app. */
  const withWebhooks = withWebRoutes(
    withPlatformChannels,
    ({ state }: ChatSlotContext) => [
      ...state.chatApp.getWebRoutes((request) =>
        state.discord.webhook(request),
      ),
      ...state.discord.routes(),
      ...state.connections.routes(),
    ],
  );

  /** chat:chat, the Chat SDK app and its gateway and socket listeners. */
  const withChatApp = withDaemon(
    withWebhooks,
    ({ config, state }: ChatSlotContext) => {
      const discordEnabled = Boolean(config.adapters.discord);
      const slackSocketEnabled = config.adapters.slack?.mode === "socket";
      const hasStaticApp =
        discordEnabled ||
        Boolean(config.adapters.slack ?? config.adapters.matrix);

      return {
        id: CHAT_INTERFACE_ID,
        start: async (): Promise<void> => {
          await state.discord.start();
          await state.connections.start();
          if (!hasStaticApp) return;
          // A platform may be unreachable when the brain starts: a network
          // failure, or a homeserver started beside the brain that comes up
          // after it, as on a first deploy. The app keeps trying instead of
          // staying silent until a restart; health says so meanwhile.
          await state.appStart.start();
          if (state.appStart.status === "failed") {
            throw new Error(
              "Chat cannot start with its current settings; check the platform credentials",
            );
          }
        },
        stop: async (): Promise<void> => {
          state.appStart.stop();
          await state.appStart.settled();
          await state.chatApp.leave();
          await state.connections.stop();
          await state.discord.stop();
          await state.gatewayLoop.stop();
          await state.slackSocketLoop.stop();
          state.threadRegistry.clear();
          state.uploadCoordinator.clear();
          state.responseCoordinator.clear();
          state.progressPlaces.clear();
          state.toolStatusMessenger.clear();
          await state.chatApp.shutdown();
          state.chatAppRunning = false;
        },
        healthCheck: async (): Promise<DaemonHealth> => {
          const healthy =
            state.discord.ready &&
            state.connections.ready() &&
            (!hasStaticApp || state.chatAppRunning) &&
            (!discordEnabled || state.gatewayLoop.isRunning()) &&
            (!slackSocketEnabled || state.slackSocketLoop.isRunning());
          const retrying =
            state.appStart.status === "retrying" ||
            state.connections.retrying();
          return {
            status: healthy ? "healthy" : "error",
            message: !healthy
              ? retrying
                ? "Chat not connected; retrying"
                : "Chat SDK app stopped"
              : hasStaticApp ||
                  state.discord.active ||
                  state.effective.adapters.slack ||
                  state.effective.adapters.matrix
                ? "Chat SDK app running"
                : "Chat ready for configuration",
            lastCheck: new Date(),
          };
        },
      };
    },
  );

  /**
   * How chat posts, edits and renders what the runtime coordinates: replies
   * and progress as platform cards or text chunks, in the thread they belong
   * to, and job and tool events of either platform routed as chat's own.
   */
  return withMessageTransport(
    withChatApp,
    (context: ChatSlotContext): MessageTransport => {
      const { state } = context;
      const config = state.effective;
      const runtime = interfaceRuntime(context);
      const { logger } = runtime;
      return {
        send: ({ channelId, message }: MessageTransportSend): void => {
          const thread = state.threadRegistry.get(channelId);
          if (!thread) return;
          postToThread(thread, channelId, message).catch((error: unknown) =>
            logger.error("Failed to send chat message", { error, channelId }),
          );
        },
        sendWithId: (request) => sendWithId(state, request),
        edit: async ({
          channelId,
          messageId,
          message,
        }: MessageTransportEdit): Promise<boolean> => {
          const sent = state.threadRegistry.getMessage(channelId, messageId);
          // A thread that was forgotten and found again has none of the
          // messages sent there, but its platform still has them.
          const thread = sent ? undefined : state.threadRegistry.get(channelId);
          if (!sent && !thread) return false;
          const output =
            toPlatformPostOutput(channelId, message) ??
            toPlatformText(
              channelId,
              typeof message === "string" ? message : "",
            );
          try {
            if (!sent) {
              await thread?.adapter.editMessage(thread.id, messageId, output);
              return true;
            }
            const edited = await sent.edit(output);
            if (channelId) state.threadRegistry.trackMessage(channelId, edited);
            return true;
          } catch {
            // The platform rejected the edit. The boolean is the contract
            // here; callers retry or fall back rather than inspect a reason.
            return false;
          }
        },
        formatProgress: (event: JobProgressEvent): MessageInterfaceOutput =>
          buildProgressCard(event),
        formatCompletion: (event: JobProgressEvent): MessageInterfaceOutput =>
          buildProgressCard(event),
        progressEvent: async (event, next): Promise<void> => {
          const interfaceType = event.metadata.interfaceType;
          let routedEvent = event;
          if (interfaceType && interfaceType !== CHAT_INTERFACE_ID) {
            if (!isEnabledChatPlatform(config, interfaceType)) return;
            routedEvent = {
              ...event,
              metadata: {
                ...event.metadata,
                interfaceType: CHAT_INTERFACE_ID,
              },
            };
          }

          // Only the end of a job is worth finding a forgotten thread for.
          const { channelId } = routedEvent.metadata;
          const ended =
            routedEvent.status === "completed" ||
            routedEvent.status === "failed";
          const thread =
            channelId && interfaceType && ended
              ? await state.findThread(channelId)
              : state.threadRegistry.get(channelId ?? null);
          if (
            thread &&
            !(await state.progressPlaces.mayPost(routedEvent, thread))
          ) {
            if (ended)
              await state.responseCoordinator.holdBackJob(
                routedEvent.id,
                thread,
              );
            return;
          }
          await next(routedEvent);
          await state.responseCoordinator.deliverCompletedJobArtifacts(
            routedEvent,
          );
        },
        toolActivity: async (event, next): Promise<void> => {
          if (event.interfaceType === CHAT_INTERFACE_ID) {
            await next(event);
            return;
          }
          if (!isEnabledChatPlatform(config, event.interfaceType)) return;

          await next({ ...event, interfaceType: CHAT_INTERFACE_ID });
        },
        toolStatus: async (update: ToolStatusUpdate): Promise<void> => {
          if (update.interfaceType !== CHAT_INTERFACE_ID || !update.channelId)
            return;
          const platform = parseChatPlatform(update.channelId);
          // In a room each status is a message to everyone, and stays one. The
          // brain is seen typing, and its answer says what came of it.
          if (platform === "matrix") return;
          const isSlack = platform === "slack";
          const isActiveSlackConfirmation =
            isSlack &&
            state.responseCoordinator.isActiveSlackConfirmation(
              update.conversationId,
            );
          const isCompactedApprovalStatus =
            isSlack &&
            state.compactingSlackApprovalToolStatuses.has(
              getToolStatusKey(update),
            );
          if (
            isCompactedApprovalStatus ||
            isActiveSlackConfirmation ||
            (isSlack && update.state === "completed")
          ) {
            await state.toolStatusMessenger.dismiss(update);
            return;
          }
          await state.toolStatusMessenger.handle(update);
        },
        agentResponseToolStatuses: async (
          response: Pick<AgentResponse, "cards" | "pendingConfirmations">,
          conversationId: string,
          next: () => Promise<void>,
        ): Promise<void> => {
          const toolNames = new Set([
            ...(response.pendingConfirmations ?? []).map(
              (confirmation) => confirmation.toolName,
            ),
            ...(response.cards ?? [])
              .filter((card) => card.kind === "tool-approval")
              .map((card) => card.toolName),
          ]);
          const compactedKeys = conversationId.startsWith("slack-")
            ? [...toolNames].map((toolName) => `${conversationId}:${toolName}`)
            : [];
          for (const key of compactedKeys) {
            state.compactingSlackApprovalToolStatuses.add(key);
          }
          try {
            await next();
          } finally {
            for (const key of compactedKeys) {
              state.compactingSlackApprovalToolStatuses.delete(key);
            }
          }
        },
      };
    },
  );
}

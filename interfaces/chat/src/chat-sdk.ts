import type { ClassRuntimeState } from "@brains/sdk/internal/interface-runtime";
import type { EncryptingMatrixClient } from "./matrix-encryption";
import {
  downloadMatrixMedia,
  encryptMatrixMedia,
} from "@brains/utils/matrix-media";
import { messageUploadLargestMaxBytes } from "@brains/sdk/internal/interface-runtime";
import { Chat, type Adapter, type Message } from "chat";
import { answerMark } from "./answering";
import { isCrowd, isForTwo } from "./matrix-invites";
import type { TellDoor } from "./door-answers";
import { DoorDiscordAdapter } from "./door-discord-adapter";
import { DoorSlackAdapter, type TellSlackDoor } from "./door-slack-adapter";
import { OwnerDiscordAdapter } from "./owner-discord-adapter";

import { OwnerSlackAdapter, privateChatLogger } from "./owner-slack-adapter";
import type { OwnerSlack } from "./owner-chat";
import {
  createMatrixAdapter,
  type MatrixAdapter,
} from "@beeper/chat-adapter-matrix";
import { createMemoryState } from "@chat-adapter/state-memory";
import { createChatSubscriptionStateAdapter } from "./subscription-state";
import type {
  ChatAdapterMap,
  ChatThread,
  DiscordChatAdapter,
  SlackChatAdapter,
} from "./types";
import type {
  DiscordChatAdapterConfig,
  MatrixChatAdapterConfig,
  SlackChatAdapterConfig,
} from "./config";
import type { BuiltChatApp } from "./chat-sdk-app";
import type { ChatFetch } from "./chat-input-builder";
import type { MatrixInvite } from "./matrix-invites";
import { matrixClientOf, type MatrixRoomClient } from "./matrix-client";
import { limitRoomHistory } from "./matrix-history";
import { isChatOfTwo } from "./matrix-room";
import { createWaitingMessageActions } from "./waiting-message-actions";
import {
  WaitingMessages,
  createWaitingMessageStores,
} from "./waiting-messages";

/**
 * Ordinary turns have a step limit, not a wall-clock deadline. Allow three
 * minutes per step at the default ten steps, instead of the SDK's 90 seconds
 * for the whole turn.
 */
export const QUEUED_MESSAGE_TTL_MS: number = 10 * 3 * 60_000;

/** The Matrix bot's credentials, filled in before the chat starts. */
export interface MatrixCredentials {
  password: string | undefined;
  /** This start's device, when the bot chats with encryption. */
  deviceId?: string | undefined;
  recoveryKey?: string | undefined;
  /** The bot's client, once the chat runs; set when the adapter is built. */
  client?: (() => EncryptingMatrixClient | undefined) | undefined;
  /** The same client, for what the brain asks of its rooms. */
  rooms?: (() => MatrixRoomClient | undefined) | undefined;
}

interface CreateChatSdkAppOptions {
  userName: string;
  discord: DiscordChatAdapterConfig | undefined;
  ownerDiscordWarning?: (message: string) => void;
  /** Whether a Discord channel is a room's; none is without it. */
  tellDoor?: TellDoor | undefined;
  tellSlackDoor?: TellSlackDoor | undefined;
  ownerSlack?: OwnerSlack;
  privateWarning?: (message: string) => void;
  slack: SlackChatAdapterConfig | undefined;
  matrix: MatrixChatAdapterConfig | undefined;
  /**
   * Holds the bot's password, read when the adapter logs in: from config,
   * or filled in from the brain's own homeserver before the app starts.
   */
  matrixCredentials?: MatrixCredentials | undefined;
  /** Which Matrix invites the bot accepts; direct ones while DMs are allowed, if unset. */
  acceptMatrixInvite?: ((invite: MatrixInvite) => Promise<boolean>) | undefined;
  /** Long-lived adapters are handed to their daemon-owned listener loops. */
  gatewayLoop: { setAdapter(adapter: DiscordChatAdapter): void };
  slackSocketLoop: { setAdapter(adapter: SlackChatAdapter): void };
  runtimeState: ClassRuntimeState;
  /** Whether a message waiting behind a turn is one the brain will answer. */
  expectsTurn: (thread: ChatThread, message: Message) => Promise<boolean>;
  /** Told what could not be done for a waiting message. */
  waitingWarning: (message: string, details: Record<string, unknown>) => void;
  fetch?: ChatFetch | undefined;
}

function requireConfigValue(
  value: string | undefined,
  message: string,
): string {
  if (!value) throw new Error(message);
  return value;
}

/** Build one Chat SDK app for all configured chat adapters. */
export function createChatSdkApp(
  options: CreateChatSdkAppOptions,
): BuiltChatApp {
  const { discord, slack, matrix } = options;
  const noDoor = (): Promise<boolean> => Promise.resolve(false);
  const { tellDoor = noDoor, tellSlackDoor = noDoor } = options;
  const discordAdapter = discord
    ? options.ownerDiscordWarning
      ? new OwnerDiscordAdapter(discord, options.ownerDiscordWarning, tellDoor)
      : new DoorDiscordAdapter(
          {
            botToken: discord.botToken,
            publicKey: discord.publicKey,
            applicationId: discord.applicationId,
            mentionRoleIds: discord.mentionRoleIds,
          },
          tellDoor,
        )
    : undefined;
  if (discordAdapter) options.gatewayLoop.setAdapter(discordAdapter);
  // Under exactOptionalPropertyTypes, the Chat SDK adapters' botUserId
  // (string | undefined) does not satisfy Adapter's optional botUserId (absent
  // or string). The runtime contract is the same.
  // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- see above: no honest type describes the vendored adapter under this compiler option
  const compatibleDiscordAdapter = discordAdapter as
    (DiscordChatAdapter & Adapter) | undefined;

  const privateLogger = options.privateWarning
    ? privateChatLogger(options.privateWarning)
    : undefined;
  const slackAdapter =
    options.ownerSlack && privateLogger
      ? new OwnerSlackAdapter(options.ownerSlack, privateLogger, tellSlackDoor)
      : slack
        ? new DoorSlackAdapter(
            slack.mode === "socket"
              ? {
                  botToken: slack.botToken,
                  mode: "socket",
                  appToken: requireConfigValue(
                    slack.appToken,
                    "Slack app token is required in socket mode",
                  ),
                }
              : {
                  botToken: slack.botToken,
                  signingSecret: requireConfigValue(
                    slack.signingSecret,
                    "Slack signing secret is required in webhook mode",
                  ),
                },
            tellSlackDoor,
          )
        : undefined;
  // Under exactOptionalPropertyTypes, the Chat SDK adapters' botUserId
  // (string | undefined) does not satisfy Adapter's optional botUserId (absent
  // or string). The runtime contract is the same.
  // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- see above: no honest type describes the vendored adapter under this compiler option
  const compatibleSlackAdapter = slackAdapter as SlackChatAdapter | undefined;
  if (compatibleSlackAdapter && slack?.mode === "socket") {
    options.slackSocketLoop.setAdapter(compatibleSlackAdapter);
  }

  // The Matrix adapter syncs from initialize() onward, reconnecting on its
  // own, so it needs no listener loop. It logs in with the bot's password
  // once and keeps the session in the chat state, which persists its keys.
  /** Rooms being joined because they were said to be between two. */
  const forTwo = new Set<string>();
  /**
   * What the bot does in a room it was invited to, once it has joined or has
   * failed to: a join that failed here may have worked there.
   */
  const settleIn = async (roomID: string, joined: boolean): Promise<void> => {
    const saidForTwo = forTwo.delete(roomID);
    const client = createdMatrixAdapter && matrixClientOf(createdMatrixAdapter);
    if (!client || !matrix) return;
    if (
      !joined &&
      !(await client.getJoinedRooms()).joined_rooms.includes(roomID)
    )
      return;
    // Whoever invites says it is for two; the room says if it is.
    if (saidForTwo && (await isCrowd(client, roomID))) {
      await client.leave?.(roomID);
      return;
    }
    await limitRoomHistory(client, roomID, matrix.userId);
  };
  const createdMatrixAdapter: MatrixAdapter | undefined = matrix
    ? createMatrixAdapter({
        baseURL: matrix.baseUrl,
        ...(privateLogger ? { logger: privateLogger } : {}),
        auth: {
          type: "password",
          username: matrix.userId.slice(1).split(":")[0] ?? "",
          // Read at login, not here: the password may arrive after setup.
          get password(): string {
            return options.matrixCredentials?.password ?? matrix.password ?? "";
          },
          userID: matrix.userId,
        },
        // The device and recovery key of the bot's encryption arrive after
        // this is built; the patched adapter reads them when it starts.
        encryption: ():
          { deviceID: string; recoveryKey: string } | undefined => {
          const credentials = options.matrixCredentials;
          return credentials?.deviceId && credentials.recoveryKey
            ? {
                deviceID: credentials.deviceId,
                recoveryKey: credentials.recoveryKey,
              }
            : undefined;
        },
        // Files, read and sent: what the adapter lacks for encrypted rooms.
        media: {
          download: (source, session): Promise<Buffer> =>
            downloadMatrixMedia(source, {
              ...session,
              maxBytes: messageUploadLargestMaxBytes,
            }),
          encrypt: encryptMatrixMedia,
        },
        userName: options.userName,
        // Joining on invite is how a person opens a DM with the bot and how
        // a trusted peer's bot reaches the room its brain keeps for this one.
        inviteAutoJoin: {
          accept: async (invite): Promise<boolean> => {
            const accept =
              options.acceptMatrixInvite ??
              (({ isDirect }): Promise<boolean> =>
                Promise.resolve(isDirect && matrix.allowDMs));
            const isAccepted = await accept(invite);
            if (isAccepted && isForTwo(invite)) forTwo.add(invite.roomID);
            return isAccepted;
          },
          // At once, before the person writes their first question there.
          joined: (roomID): Promise<void> => settleIn(roomID, true),
          failed: (roomID): Promise<void> => settleIn(roomID, false),
        },
        annotate: answerMark,
        isDirect: (room): boolean =>
          isChatOfTwo({ ...room, bot: matrix.userId }),
        // matrix-js-sdk logs every request at debug; the brain log keeps warnings.
        matrixSDKLogLevel: "warn",
      })
    : undefined;
  if (createdMatrixAdapter && options.matrixCredentials) {
    options.matrixCredentials.client = (): EncryptingMatrixClient | undefined =>
      createdMatrixAdapter.getClient();
    options.matrixCredentials.rooms = (): MatrixRoomClient | undefined =>
      matrixClientOf(createdMatrixAdapter);
  }
  // Under exactOptionalPropertyTypes, the Chat SDK adapters' botUserId
  // (string | undefined) does not satisfy Adapter's optional botUserId (absent
  // or string). The runtime contract is the same.
  // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- see above: no honest type describes the vendored adapter under this compiler option
  const matrixAdapter = createdMatrixAdapter as Adapter | undefined;

  const adapters = {
    ...(compatibleDiscordAdapter ? { discord: compatibleDiscordAdapter } : {}),
    ...(compatibleSlackAdapter ? { slack: compatibleSlackAdapter } : {}),
    ...(matrixAdapter ? { matrix: matrixAdapter } : {}),
  } satisfies ChatAdapterMap;
  const enabledPlatforms = [
    ...(discord ? (["discord"] as const) : []),
    ...(slack ? (["slack"] as const) : []),
    ...(matrix ? (["matrix"] as const) : []),
  ];
  const waiting = new WaitingMessages({
    stores: createWaitingMessageStores(options.runtimeState),
    instance: crypto.randomUUID(),
    actions: createWaitingMessageActions({
      adapter: (platform): Adapter | undefined =>
        platform === "discord"
          ? compatibleDiscordAdapter
          : platform === "slack"
            ? compatibleSlackAdapter
            : matrixAdapter,
      thread: (threadId) => app.thread(threadId),
      discordBotToken: discord?.botToken,
      fetchFn: options.fetch ?? fetch,
      wait: (ms) => Bun.sleep(ms),
    }),
    bots: {
      ...(discord ? { discord: `discord:${discord.applicationId}` } : {}),
      ...(slack
        ? {
            slack: options.ownerSlack
              ? `slack:${options.ownerSlack.teamId}:${options.ownerSlack.botUserId}`
              : "slack",
          }
        : {}),
      ...(matrix ? { matrix: `matrix:${matrix.userId}` } : {}),
    },
    expectsTurn: (message): Promise<boolean> =>
      options.expectsTurn(app.thread(message.threadId), message),
    now: Date.now,
    wait: (ms): Promise<void> => Bun.sleep(ms),
    every: (ms, run): (() => void) => {
      const timer = setInterval(run, ms);
      timer.unref();
      return (): void => clearInterval(timer);
    },
    warn: options.waitingWarning,
  });
  const state =
    enabledPlatforms.length > 0
      ? createChatSubscriptionStateAdapter(
          options.runtimeState,
          enabledPlatforms,
          createMemoryState(),
          !privateLogger,
          waiting,
        )
      : createMemoryState();

  const appLogger =
    privateLogger ??
    (options.ownerDiscordWarning
      ? privateChatLogger(options.ownerDiscordWarning)
      : undefined);
  const app = new Chat({
    ...(appLogger ? { logger: appLogger } : {}),
    userName: options.userName,
    adapters,
    ...(enabledPlatforms.length > 0
      ? {
          concurrency: {
            strategy: "queue" as const,
            maxQueueSize: 5,
            onQueueFull: "drop-oldest" as const,
            queueEntryTtlMs: QUEUED_MESSAGE_TTL_MS,
          },
        }
      : {}),
    state,
  });
  return { app, waiting };
}

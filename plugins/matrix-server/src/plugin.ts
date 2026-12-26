import {
  defineServicePlugin,
  type ServicePackageDefinition,
} from "@brains/sdk/services";
import type { WebRouteDefinition } from "@brains/sdk/internal/interface-runtime";
import {
  SYSTEM_CHANNELS,
  serviceRuntime,
  withWebRoutes,
} from "@brains/sdk/internal/service-runtime";
import {
  a2aPeerTrustChangedChannel,
  peopleChangedChannel,
  authIdentityLinkedChannel,
  type ActorRef,
  type AuthIdentitySummary,
  BRAIN_BOT_LOCALPART,
  permissionToVisibilityScope,
  roomMissedContract,
  roomReadersContract,
  studioEntryContextContract,
  roomReadContract,
  ROOM_FILE_MAX_BYTES,
  roomAddContract,
  roomFileContract,
  roomGroupContract,
  roomFileSendContract,
  roomInvitationContract,
  roomLeaveContract,
  roomWithdrawContract,
  roomOpenContract,
  doorNewsContract,
  doorSpeakerContract,
  type RoomDoorPlate,
  roomActivityContract,
  roomSeenContract,
  roomSendContract,
  roomMarkContract,
  roomsListContract,
  roomWaitContract,
  type RoomPerson,
  matrixBotCredentialsContract,
  notificationsSendContract,
} from "@brains/contracts";
import {
  downloadMatrixMedia,
  uploadMatrixMedia,
  type MatrixMediaSession,
} from "@brains/utils/matrix-media";
import { INSTANCE_BEAT_MS } from "@brains/utils/live-instances";
import { SerialQueue } from "@brains/utils/serial-queue";
import { z } from "@brains/utils/zod";
import { accountRooms, type AccountRoom } from "./account-rooms";
import type { ActingAccount } from "./room-making";
import { ensureBotAccount, type MatrixFetch } from "./bot-account";
import { brainChatStateSchema, keepOpening, openBrainChat } from "./brain-chat";
import {
  claimRoomMaking,
  EVERYONE_ROOM,
  InviteWaits,
  keepRoom,
  roomClaimSchema,
} from "./kept-room";
import {
  groupRoomSchema,
  allInGroup,
  keepGroupRooms,
  type GroupMember,
} from "./group-rooms";
import { personRequest } from "./person-request";
import {
  BotKeys,
  botInstanceSchema,
  botKeysStateSchema,
  type BotKeysState,
  type KeysDevice,
  type KeysOutcome,
} from "./bot-keys";
import { setUpBotKeys, type SetUpBotKeysOptions } from "./bot-keys-device";
import { sealedFields } from "./sealed-state";
import { BotSession } from "./bot-session";
import { signInBot } from "./bot-sign-in";
import {
  HOMESERVER_CLIENT_ID,
  homeserverCallbackUrl,
} from "./homeserver-config";
import { homeserverHealth } from "./homeserver-health";
import {
  ensureHomeserverConfig,
  readHomeserverSecrets,
  type HomeserverSecrets,
} from "./homeserver-secrets";
import { connectDevices, type DeviceProcess } from "./devices/device-client";
import {
  linkRouteHandler,
  MATRIX_LINK_PATH,
  MatrixLinks,
  matrixIdOf,
  matrixLinkStateSchema,
} from "./matrix-links";
import {
  matrixAccount,
  matrixApproveDevice,
  matrixAskRemoval,
  matrixDeclineDevice,
  matrixHandlers,
  matrixUnlinkAccount,
  registerMatrixWorkspace,
  type MatrixHandlers,
  type MatrixWorkspaceDeps,
  type ApprovalsLike,
  type LinkedAccount,
} from "./matrix-workspace";
import { PeerRooms } from "./peer-rooms";
import {
  PERSON_SECRETS,
  PersonDevices,
  personStateSchema,
} from "./person-devices";
import { leftRoomSchema, VisitingTeams } from "./visiting-teams";
import { introductions, trustedTeams } from "./trusted-teams";
import {
  TeamRooms,
  type EveryoneRoom,
  type RoomAccount,
  type TeamPerson,
} from "./team-rooms";
import { signInAsPerson, type PersonSession } from "./person-sign-in";
import { forwardingRoutes, wellKnownRoutes } from "./routes";
import { inviteToSharedRooms } from "./shared-room-invites";
import { nameAccount, withoutAddedSuffix } from "./display-names";
import { DoorAccounts } from "./doors/door-accounts";
import { DoorStore } from "./doors/door-store";
import {
  doorAccountsOf,
  plateOf,
  roomBehind,
  speakerIn,
  type RoomDoors,
} from "./doors/room-doors";
import { startDoors } from "./doors/start-doors";

/** How long to wait before asking a homeserver that is still starting again. */
const BOT_RETRY_DELAY_MS = 15_000;

/** How long a link to a Matrix account on another server stays valid. */
const LINK_TTL_MS = 30 * 60_000;

/** Where Studio serves the Matrix workspace, until it says otherwise. */
const MATRIX_WORKSPACE_PATH =
  "/studio/workspaces/studio%3Aaccount?section=matrix-server%3Amatrix";

/** The auth backend as a service plugin reaches it. */
type ServiceAuth = NonNullable<
  ReturnType<ReturnType<typeof serviceRuntime>["auth"]>
>;

/** The host of the linked brain an identity came with, if one brought it. */
function brainItCameWith(
  identity: AuthIdentitySummary,
  identities: readonly AuthIdentitySummary[],
): string | undefined {
  const issuer = identities.find(
    (candidate) =>
      candidate.type === "oauth" &&
      !candidate.revokedAt &&
      identity.evidence.some((item) => item.sourceId === candidate.id),
  )?.issuer;
  return issuer && URL.canParse(issuer) ? new URL(issuer).host : undefined;
}

const readMarkSchema = z.object({ event_id: z.string() });

/** How often the brain tends the bot's devices: old ones out, the new one signed. */
const BOT_DEVICES_ROUND_MS = 15_000;

/** How often a peer's room that is not encrypted yet is looked at again. */
const PEER_ROOMS_ROUND_MS = 60_000;

/** The chat device of this start, with the bot's recovery key. */
interface ChatEncryption {
  deviceId: string;
  recoveryKey: string;
}

/**
 * What the shell seals the Matrix keys the brain holds for. Unchanged since
 * the brain sealed them itself, so keys stored then still open.
 */
const SEALING_PURPOSE = "matrix-server held keys";

/** How often the brain looks whether each person's device runs. */
const DEVICES_ROUND_MS = 2_000;

/** How often the team's room is put in step with the brain's people. */
const KEPT_ROOMS_ROUND_MS = 60_000;

export const matrixServerConfigSchema: z.ZodObject<{
  homeserverUrl: z.ZodURL;
  serverName: z.ZodString;
  publicBaseUrl: z.ZodOptional<z.ZodURL>;
  dataDir: z.ZodString;
  devicesSocket: z.ZodOptional<z.ZodString>;
}> = z.strictObject({
  homeserverUrl: z
    .url()
    .describe("Where the brain reaches its homeserver, inside the deploy"),
  serverName: z
    .string()
    .min(1)
    .describe("The Matrix server name: the brain's domain"),
  publicBaseUrl: z
    .url()
    .optional()
    .describe("The brain's public origin; https://<serverName> by default"),
  dataDir: z
    .string()
    .min(1)
    .describe(
      "The directory the brain shares with the homeserver, where the brain writes its configuration",
    ),
  devicesSocket: z
    .string()
    .min(1)
    .optional()
    .describe(
      "Where the process with people's Matrix devices listens; set by the brain's supervisor",
    ),
});

export type MatrixServerConfig = z.output<typeof matrixServerConfigSchema>;

export interface MatrixServerState {
  routes: WebRouteDefinition[];
  /** What Studio's Matrix page and the agent's tools run; none in a job worker. */
  matrix?: MatrixHandlers | undefined;
  askRemoval?: ((asker: ActorRef) => Promise<boolean>) | undefined;
}

export interface MatrixServerDeps {
  fetch?: MatrixFetch | undefined;
  /** How long to wait before trying the bot's account again. */
  botRetryDelayMs?: number | undefined;
  /** How often to see whether a peer's room can be encrypted by now. */
  peerRoomsRoundMs?: number | undefined;
  /** Replaces the bot's direct message that carries a link. */
  sendMatrixMessage?:
    ((matrixUserId: string, body: string) => Promise<void>) | undefined;
  /** Replaces the device approvals the Matrix workspace reads and settles. */
  approvals?: ApprovalsLike | undefined;
  /** Replaces the set-up of the bot's keys, which needs a real homeserver. */
  setUpBotKeys?:
    | ((input: SetUpBotKeysOptions) => Promise<{
        outcome: KeysOutcome;
        device: KeysDevice;
      }>)
    | undefined;
  /** Replaces the process that runs people's Matrix devices. */
  devices?: DeviceProcess | undefined;
}

/**
 * The brain's Matrix homeserver, which runs beside it: the brain fronts its
 * traffic at the brain's own origin, publishes the discovery documents that
 * send federation and clients there, makes sure its bot account exists, and
 * registers the homeserver as the OAuth client people sign in through.
 */
export function createMatrixServerPackage(
  deps: MatrixServerDeps = {},
): ServicePackageDefinition<typeof matrixServerConfigSchema> {
  const service = defineServicePlugin(
    {
      id: "matrix-server",
      config: matrixServerConfigSchema,
      setup: (context): MatrixServerState => {
        const runtime = serviceRuntime(context);
        const config = context.config;
        const publicBaseUrl = (
          config.publicBaseUrl ?? `https://${config.serverName}`
        ).replace(/\/+$/, "");
        const botUserId = `@${BRAIN_BOT_LOCALPART}:${config.serverName}`;

        // The main process writes the homeserver's configuration, keeping the
        // secrets it already holds; a job worker only reads them.
        const secrets: Promise<HomeserverSecrets | undefined> =
          runtime.executionOnly
            ? readHomeserverSecrets(config.dataDir)
            : ensureHomeserverConfig({
                dataDir: config.dataDir,
                serverName: config.serverName,
                publicBaseUrl,
              }).then(({ secrets: held, changed }) => {
                if (changed) {
                  runtime.logger.info(
                    "Wrote the homeserver configuration; the homeserver reads it when it starts",
                  );
                }
                return held;
              });
        // Keep a failed read from going unhandled until someone asks.
        secrets.catch((error: unknown) =>
          runtime.logger.error("Homeserver configuration unavailable", {
            error,
          }),
        );
        const requireSecrets = async (): Promise<HomeserverSecrets> => {
          const held = await secrets;
          if (!held)
            throw new Error("The homeserver configuration is not written yet");
          return held;
        };

        // The chat device of this start, once the bot's keys are decided; the
        // job worker delivers without encryption and decides at once.
        let chatEncryption: { value: ChatEncryption | undefined } | undefined =
          runtime.executionOnly ? { value: undefined } : undefined;
        const chatEncryptionReady = (
          value: ChatEncryption | undefined,
        ): void => {
          chatEncryption = { value };
        };

        // Settles once the chat that answers direct messages has its bot.
        let botAnswersDirectMessages: () => void = () => undefined;
        const directMessagesAnswered = new Promise<void>((resolve) => {
          botAnswersDirectMessages = resolve;
        });

        runtime.answer(
          matrixBotCredentialsContract,
          async ({ request }) => {
            const password = (await requireSecrets()).botPassword;
            if (request.purpose !== "chat") {
              return { userId: botUserId, password };
            }
            // The chat retries its start, so it is refused rather than kept
            // waiting while the brain becomes ready.
            if (!chatEncryption) {
              throw new Error(
                "The Matrix bot's encryption is still being set up",
              );
            }
            if (request.directMessages) botAnswersDirectMessages();
            return { userId: botUserId, password, ...chatEncryption.value };
          },
          { everyProcess: true },
        );

        // A job worker serves no HTTP and leaves the homeserver alone.
        if (runtime.executionOnly) return { routes: [] };

        // The bot, signed in for the brain's own room work.
        const botSession = secrets.then(
          (held) =>
            held &&
            new BotSession({
              homeserverUrl: config.homeserverUrl,
              botUserId,
              botPassword: held.botPassword,
              fetch: deps.fetch,
            }),
        );

        // What the brain keeps for each person's Matrix account, with their
        // recovery key and the device's token sealed by the shell. Without the
        // deployment's key the brain holds no one's keys.
        const sealer = runtime.sealer(SEALING_PURPOSE);
        const peopleRows = runtime.classRuntimeState.scoped({
          namespace: "matrix-server.people",
          schema: personStateSchema,
        });
        const peopleState = sealer
          ? sealedFields(peopleRows, sealer, PERSON_SECRETS, personStateSchema)
          : peopleRows;
        // A person's Matrix accounts on other servers, linked by a one-time
        // link the brain's bot sends to the account.
        const links = new MatrixLinks({
          serverName: config.serverName,
          publicBaseUrl,
          ttlMs: LINK_TTL_MS,
          now: Date.now,
          store: runtime.classRuntimeState.scoped({
            namespace: "matrix-server.links",
            schema: matrixLinkStateSchema,
          }),
          send:
            deps.sendMatrixMessage ??
            (async (matrixUserId, body): Promise<void> => {
              const result = await runtime.messaging.request(
                notificationsSendContract,
                {
                  recipient: { type: "matrix", address: matrixUserId },
                  title: "Link your Matrix account",
                  body,
                  sensitivity: "secret",
                },
              );
              if (
                result.status !== "answered" ||
                result.data.status !== "sent"
              ) {
                throw new Error(
                  "The brain could not send a message to that account",
                );
              }
            }),
          attach: async ({ userId, matrixUserId }): Promise<void> => {
            await requireAuth().attachIdentity(
              {
                userId,
                type: "matrix",
                subject: matrixUserId,
                label: matrixUserId,
                verifiedAt: Date.now(),
                source: { kind: "provider", id: "matrix-link" },
              },
              { actorUserId: userId },
            );
            await inviteLinkedAccount(userId, matrixUserId);
          },
        });
        // The new account picks up where the person already is. A room it
        // misses can still invite it; the link stands either way.
        const inviteLinkedAccount = async (
          userId: string,
          matrixUserId: string,
        ): Promise<void> => {
          try {
            const bot = await botSession;
            if (!bot) return;
            const accounts = (await requireAuth().listUserIdentities(userId))
              .flatMap((identity) => matrixIdOf(identity) ?? [])
              .filter((id) => id !== matrixUserId);
            await inviteToSharedRooms({
              bot,
              botUserId,
              personAccounts: accounts,
              newAccount: matrixUserId,
            });
          } catch (error) {
            runtime.logger.warn(
              "Could not invite a linked Matrix account to the person's rooms",
              { error, userId },
            );
          }
        };
        // An account that came with a brain the person linked is invited as
        // one they linked by hand is.
        runtime.listen(
          authIdentityLinkedChannel,
          async ({ payload }) => {
            if (payload.type !== "matrix") return;
            const identity = (
              await requireAuth().listUserIdentities(payload.userId)
            ).find((candidate) => candidate.id === payload.identityId);
            const matrixUserId = identity && matrixIdOf(identity);
            if (matrixUserId)
              await inviteLinkedAccount(payload.userId, matrixUserId);
          },
          { mode: "observe" },
        );
        const requireAuth = (): ServiceAuth => {
          const auth = runtime.auth();
          if (!auth) throw new Error("This brain runs without sign-in");
          return auth;
        };
        // The devices on people's accounts, once the brain is ready.
        let people: PersonDevices | undefined;
        const requirePeople = (): PersonDevices => {
          if (!people) throw new Error("People's Matrix devices do not run");
          return people;
        };
        const workspaceDeps: MatrixWorkspaceDeps = {
          store: peopleState,
          approvals: deps.approvals ?? {
            pending: (userId) => people?.pending(userId),
            confirm: (userId, id) => requirePeople().confirm(userId, id),
            decline: (userId, id) => requirePeople().decline(userId, id),
          },
          links,
          linked: {
            list: async (userId): Promise<LinkedAccount[]> => {
              const identities = await requireAuth().listUserIdentities(userId);
              return identities.flatMap((identity) => {
                const matrixUserId = matrixIdOf(identity);
                if (
                  !matrixUserId ||
                  matrixUserId.endsWith(`:${config.serverName}`)
                )
                  return [];
                const brain = brainItCameWith(identity, identities);
                return [
                  {
                    id: identity.id,
                    matrixUserId,
                    ...(brain ? { brain } : {}),
                  },
                ];
              });
            },
            unlink: (userId, id): Promise<void> =>
              requireAuth().detachOwnIdentity({ userId, identityId: id }),
          },
        };
        const matrix = matrixHandlers(workspaceDeps);
        const brainChats = runtime.classRuntimeState.scoped({
          namespace: "matrix-server.brain-chats",
          schema: brainChatStateSchema,
        });
        // People find their chat with the brain ready in any Matrix app.
        const openChat = keepOpening<PersonSession>({
          open: async (userId, session) => {
            await directMessagesAnswered;
            const bot = await botSession;
            if (!bot) throw new Error("The Matrix bot has no password yet");
            return openBrainChat({
              request: personRequest({
                homeserverUrl: config.homeserverUrl,
                session,
                fetch: deps.fetch ?? fetch,
              }),
              botRequest: bot.request.bind(bot),
              personUserId: session.userId,
              botUserId,
              store: {
                get: () => brainChats.get(userId),
                claim: (expected, value) =>
                  expected
                    ? brainChats.compareAndSet(userId, expected, value)
                    : brainChats.setIfNotExists(userId, value),
                set: (value) => brainChats.set(userId, value),
              },
              now: Date.now,
            });
          },
          failed: (error, userId): void =>
            runtime.logger.warn(
              "Could not open a person's chat with the bot; trying again later",
              { error, userId },
            ),
        });
        let workspacePath = MATRIX_WORKSPACE_PATH;
        runtime.registered(async () => {
          workspacePath =
            (await registerMatrixWorkspace(
              runtime.studio,
              workspaceDeps,
              matrix,
            )) ?? MATRIX_WORKSPACE_PATH;
        });
        const linkPage = linkRouteHandler({
          resolveUserId: async (request): Promise<string | undefined> =>
            (await runtime.auth()?.resolveSession(request))?.userId,
          complete: (input): Promise<void> => links.complete(input),
          get workspacePath(): string {
            return workspacePath;
          },
        });

        // A room per trusted peer, opened and closed as trust changes.
        const peerRooms = secrets.then(
          (held) =>
            held &&
            new PeerRooms({
              homeserverUrl: config.homeserverUrl,
              serverName: config.serverName,
              botUserId,
              botPassword: held.botPassword,
              chatDeviceId: (): string | undefined =>
                chatEncryption?.value?.deviceId,
              logger: runtime.logger,
              ...(deps.fetch ? { fetch: deps.fetch } : {}),
            }),
        );
        let tendRooms: (() => Promise<void>) | undefined;
        let withdrawFrom: ((teamId: string) => Promise<void>) | undefined;
        // Answered from the start: until its room is reached, a connected
        // channel would otherwise be answered in the other app itself.
        const doorStore = new DoorStore((options) =>
          runtime.classRuntimeState.scoped(options),
        );
        let doors: RoomDoors | undefined;
        runtime.answer(doorNewsContract, async ({ request }) => {
          const roomId = roomBehind(await doorStore.doors(), request);
          if (roomId) void doors?.poke(roomId, request.changed);
          return { connected: roomId !== undefined };
        });
        runtime.listen(
          peopleChangedChannel,
          // Not waited for: an admin's change is made either way.
          async () => void tendRooms?.(),
          { mode: "observe" },
        );
        runtime.listen(
          a2aPeerTrustChangedChannel,
          async ({ payload }) => {
            try {
              const rooms = await peerRooms;
              if (!rooms) return;
              await (payload.level === "trusted"
                ? rooms.trusted(payload.domain)
                : rooms.revoked(payload.domain));
              if (payload.level !== "trusted")
                await withdrawFrom?.(payload.domain);
              // Whom people can share a room with.
              void tendRooms?.();
            } catch (error) {
              runtime.logger.warn("Could not update the peer's Matrix room", {
                error,
                domain: payload.domain,
                level: payload.level,
              });
            }
          },
          { mode: "observe" },
        );

        // The bot shows as the brain, by the name the brain has now.
        const nameBot = async (): Promise<void> => {
          try {
            const bot = await botSession;
            if (!bot) return;
            await nameAccount({
              request: bot.request.bind(bot),
              userId: botUserId,
              name: () => runtime.identity.get().name,
            });
          } catch (error) {
            runtime.logger.warn("Could not name the Matrix bot", { error });
          }
        };
        runtime.listen(SYSTEM_CHANNELS.identityChanged, nameBot, {
          mode: "observe",
        });
        // Accounts made while the homeserver added hearts to every name lose
        // them again, unless the person has chosen a name since.
        const cleanName = async (
          userId: string,
          session: PersonSession,
        ): Promise<void> => {
          try {
            const person = (await requireAuth().listUsers()).find(
              (candidate) => candidate.userId === userId,
            );
            const localpart = session.userId.slice(1).split(":")[0];
            await nameAccount({
              request: personRequest({
                homeserverUrl: config.homeserverUrl,
                session,
                fetch: deps.fetch ?? fetch,
              }),
              userId: session.userId,
              name: (shown) =>
                withoutAddedSuffix(
                  shown,
                  [person?.displayName, localpart].filter(
                    (name): name is string => Boolean(name),
                  ),
                ),
            });
          } catch (error) {
            runtime.logger.warn("Could not check a person's Matrix name", {
              error,
              userId,
            });
          }
        };

        runtime.ready(async () => {
          const held = await requireSecrets();
          // Provisioning again on each start keeps the secret in step with
          // the one the homeserver's configuration was written with.
          await runtime.auth()?.provisionOAuthClient({
            clientId: HOMESERVER_CLIENT_ID,
            clientSecret: held.oidcClientSecret,
            clientName: "Matrix homeserver",
            redirectUris: [homeserverCallbackUrl(publicBaseUrl)],
            // A sign-in through the homeserver proves the person's Matrix id,
            // which the brain then records as theirs.
            identityClaim: {
              type: "matrix",
              subjectPrefix: "@",
              subjectSuffix: `:${config.serverName}`,
            },
          });

          let botExists: () => void = () => undefined;
          const botAccount = new Promise<void>((resolve) => {
            botExists = resolve;
          });
          const ensureBot = async (): Promise<void> => {
            try {
              const outcome = await ensureBotAccount({
                homeserverUrl: config.homeserverUrl,
                userId: botUserId,
                password: held.botPassword,
                registrationToken: held.registrationToken,
                ...(deps.fetch ? { fetch: deps.fetch } : {}),
              });
              if (outcome === "registered") {
                runtime.logger.info("Registered the Matrix bot account", {
                  userId: botUserId,
                });
              }
              void nameBot();
              botExists();
            } catch (error) {
              // The homeserver may still be starting; the chat adapter retries
              // its own login, and this asks again until the bot exists.
              runtime.logger.warn("Matrix bot account not ready yet", {
                error,
              });
              setTimeout(
                () => void ensureBot(),
                deps.botRetryDelayMs ?? BOT_RETRY_DELAY_MS,
              ).unref();
            }
          };
          await ensureBot();

          // The chat bot's encryption: its keys, set up once, and a fresh
          // chat device for this start, signed once the chat brings it up.
          const homeserverBase = `${config.homeserverUrl.replace(/\/+$/, "")}/_matrix/client/v3`;
          const fetchForBot = deps.fetch ?? fetch;
          if (!sealer) {
            runtime.logger.warn(
              "BRAIN_ENCRYPTION_KEY is not set, so the brain holds no Matrix keys: the bot chats without encryption and people set up their own keys",
            );
            chatEncryptionReady(undefined);
            return;
          }
          const botKeysState = sealedFields(
            runtime.classRuntimeState.scoped({
              namespace: "matrix-server.bot",
              schema: botKeysStateSchema,
            }),
            sealer,
            ["recoveryKey", "keysAccessToken"],
            botKeysStateSchema,
          );
          const botKeys = new BotKeys({
            store: {
              get: (): Promise<BotKeysState | null> => botKeysState.get("bot"),
              set: (value): Promise<void> => botKeysState.set("bot", value),
            },
            login: (deviceId): Promise<PersonSession> =>
              signInBot({
                homeserverUrl: config.homeserverUrl,
                password: held.botPassword,
                deviceId,
                deviceName: "your brain's keys",
                retries: runtime.retries,
                fetch: fetchForBot,
              }),
            logout: async (accessToken): Promise<void> => {
              await fetchForBot(`${homeserverBase}/logout`, {
                method: "POST",
                headers: { authorization: `Bearer ${accessToken}` },
              });
            },
            setUpKeys: async ({
              session,
              recoveryKey,
            }): Promise<{ outcome: KeysOutcome; device: KeysDevice }> =>
              (deps.setUpBotKeys ?? setUpBotKeys)({
                homeserverUrl: config.homeserverUrl,
                session,
                recoveryKey,
              }),
            listDeviceIds: async (): Promise<string[]> =>
              (await botSession)?.listDeviceIds() ?? [],
            deleteDevice: async (deviceId): Promise<void> => {
              await (await botSession)?.deleteDevice(deviceId);
            },
            newDeviceId: (prefix): string =>
              `${prefix}${crypto.randomUUID().slice(0, 8)}`,
            instances: runtime.classRuntimeState.scoped({
              namespace: "matrix-server.bot-instances",
              schema: botInstanceSchema,
            }),
            now: Date.now,
            logger: runtime.logger,
          });
          // In the background: the set-up may wait on the homeserver, and the
          // brain must not wait for it to become ready. On a first deploy the
          // homeserver starts after the brain, so this waits for the account:
          // tried too early it would fail, and leave the bot without encryption
          // until the next start.
          const encryption = botAccount.then(() => botKeys.start());
          void encryption.then(chatEncryptionReady, (error: unknown) => {
            runtime.logger.warn(
              "Could not set up the Matrix bot's encryption; its chat runs without it",
              { error },
            );
            chatEncryptionReady(undefined);
          });
          setInterval(
            () =>
              void botKeys
                .beat()
                .catch((error: unknown) =>
                  runtime.logger.warn(
                    "Could not say that this start uses its Matrix devices",
                    { error },
                  ),
                ),
            INSTANCE_BEAT_MS,
          ).unref();
          setInterval(
            () =>
              void botKeys.maintain().catch((error: unknown) =>
                runtime.logger.warn("Could not tend the Matrix bot's devices", {
                  error,
                }),
              ),
            BOT_DEVICES_ROUND_MS,
          ).unref();

          // Rooms from before peers' rooms were encrypted, and those whose
          // peer could not read an encrypted one when it was trusted.
          const encryptPeerRooms = async (): Promise<void> => {
            const rooms = await peerRooms;
            if (!rooms) return;
            const peers = (await runtime.auth()?.listA2APeerTrust()) ?? [];
            await Promise.all(
              peers
                .filter(({ grantedLevel }) => grantedLevel === "trusted")
                .map(({ domain }) =>
                  rooms
                    .encrypt(domain)
                    .catch((error: unknown) =>
                      runtime.logger.warn(
                        "Could not see to the encryption of a peer's Matrix room",
                        { error, domain },
                      ),
                    ),
                ),
            );
          };
          setInterval(
            () =>
              void encryptPeerRooms().catch((error: unknown) =>
                runtime.logger.warn("Could not list the trusted peers", {
                  error,
                }),
              ),
            deps.peerRoomsRoundMs ?? PEER_ROOMS_ROUND_MS,
          ).unref();

          // The brain's device on each person's account sets up their keys
          // before their own Matrix app does, so the app asks them to confirm
          // their identity instead of to create a recovery key.
          runtime.operationalHealth("matrix-homeserver", () =>
            homeserverHealth(config.homeserverUrl, deps.fetch ?? fetch),
          );
          const auth = runtime.auth();
          if (!auth) return;
          const deviceProcess =
            deps.devices ??
            (config.devicesSocket
              ? connectDevices(config.devicesSocket)
              : undefined);
          if (!deviceProcess) {
            runtime.logger.warn(
              "This start of the brain runs without people's Matrix devices; `brain start` runs them",
            );
            return;
          }
          const fetchFn = deps.fetch ?? fetch;
          const logout = async (accessToken: string): Promise<void> => {
            const response = await fetchFn(`${homeserverBase}/logout`, {
              method: "POST",
              headers: { authorization: `Bearer ${accessToken}` },
            });
            // 401: the session is gone already.
            if (!response.ok && response.status !== 401) {
              throw new Error(`Matrix logout failed: ${response.status}`);
            }
          };
          const devices = new PersonDevices({
            homeserverUrl: config.homeserverUrl,
            process: deviceProcess,
            now: Date.now,
            listPeople: async (): Promise<
              { userId: string; status: string }[]
            > =>
              (await auth.listUsers()).map((person) => ({
                userId: person.userId,
                status: person.status,
              })),
            store: {
              ...peopleState,
              delete: async (userId): Promise<void> => {
                await brainChats.delete(userId);
                await peopleRows.delete(userId);
              },
              userIds: async (): Promise<string[]> =>
                (await peopleRows.list()).map(({ key }) => key),
            },
            signIn: (userId): Promise<PersonSession> =>
              signInAsPerson({
                homeserverUrl: config.homeserverUrl,
                userId,
                authorize: (input) => auth.authorizeForUser(input),
                deviceName: "your brain",
                fetch: fetchFn,
              }),
            logout,
            logger: runtime.logger,
            onStarted: (userId, session): void => {
              void cleanName(userId, session);
              openChat(userId, session);
              void tendKeptRooms();
            },
          });
          /** What a person has on Matrix: here, and on servers they linked. */
          const requestAs = (
            session: Pick<PersonSession, "accessToken">,
            version?: "unstable",
          ): BotSession["request"] =>
            personRequest({
              homeserverUrl: config.homeserverUrl,
              session,
              fetch: fetchFn,
              ...(version && { version }),
            });
          const teamMember = async (person: {
            userId: string;
            personId: string;
            displayName: string;
            status: string;
            role: string;
          }): Promise<GroupMember> => {
            const [state, identities] = await Promise.all([
              peopleState.get(person.userId),
              auth.listUserIdentities(person.userId),
            ]);
            const linked = identities.flatMap(
              (identity) => matrixIdOf(identity) ?? [],
            );
            return {
              personId: person.personId,
              name: person.displayName,
              // A public account is an outsider's: what the team says is not theirs.
              active: person.status === "active" && person.role !== "public",
              accounts: [
                ...new Set([...(state ? [state.matrixUserId] : []), ...linked]),
              ],
              ...(state?.keys === "held" && {
                device: {
                  matrixUserId: state.matrixUserId,
                  join: async (roomId): Promise<void> => {
                    await requestAs(state)(
                      "POST",
                      `/join/${encodeURIComponent(roomId)}`,
                      {},
                    );
                  },
                },
              }),
            };
          };
          const roomClaims = runtime.classRuntimeState.scoped({
            namespace: "matrix-server.everyone-room",
            schema: roomClaimSchema,
          });
          const projectRooms = runtime.classRuntimeState.scoped({
            namespace: "matrix-server.project-rooms",
            schema: z.string().min(1).max(512),
          });
          const keptGroupRooms = runtime.classRuntimeState.scoped({
            namespace: "matrix-server.group-rooms",
            schema: groupRoomSchema,
          });
          let everyone: EveryoneRoom | undefined;
          let groupRooms: ReadonlyMap<string, string> = new Map();
          let team: TeamPerson[] = [];
          let otherTeams: ReadonlyMap<string, string> = new Map();
          const introduced = introductions((url, init) => fetch(url, init));
          const leftRooms = runtime.classRuntimeState.scoped({
            namespace: "matrix-server.left-rooms",
            schema: leftRoomSchema,
          });
          const mediaAs = async (
            userId: string,
          ): Promise<MatrixMediaSession & { fetch: MatrixFetch }> => {
            const state = await peopleState.get(userId);
            if (state?.keys !== "held") {
              throw new Error("The brain has no session of theirs");
            }
            const { homeserverUrl: baseUrl } = config;
            return { baseUrl, accessToken: state.accessToken, fetch: fetchFn };
          };
          const actAs = async (
            userId: string,
          ): Promise<ActingAccount | undefined> => {
            const state = await peopleState.get(userId);
            return state?.keys === "held"
              ? {
                  matrixUserId: state.matrixUserId,
                  request: requestAs(state),
                }
              : undefined;
          };
          const roomsOf = async (userId: string): Promise<AccountRoom[]> => {
            const state = await peopleState.get(userId);
            return state?.keys === "held"
              ? accountRooms(state.matrixUserId, requestAs(state, "unstable"))
              : [];
          };
          const doorRows = runtime.classRuntimeState.scoped({
            namespace: "matrix-server.door-accounts",
            schema: personStateSchema,
          });
          const doorAccounts = new DoorAccounts({
            homeserverUrl: config.homeserverUrl,
            serverName: config.serverName,
            registrationToken: held.registrationToken,
            process: deviceProcess,
            store: {
              ...sealedFields(
                doorRows,
                sealer,
                PERSON_SECRETS,
                personStateSchema,
              ),
              delete: (account): Promise<boolean> => doorRows.delete(account),
              userIds: async (): Promise<string[]> =>
                (await doorRows.list()).map(({ key }) => key),
            },
            wanted: (): ReturnType<typeof doorAccountsOf> =>
              doorAccountsOf(doorStore),
            logout,
            now: Date.now,
            wait: (ms): Promise<void> => Bun.sleep(ms),
            fetch: fetchFn,
            logger: runtime.logger,
          });
          const visiting = new VisitingTeams({
            bot: async (): Promise<ActingAccount | undefined> => {
              const bot = await botSession;
              return (
                bot && {
                  matrixUserId: botUserId,
                  request: bot.request.bind(bot),
                }
              );
            },
            brainName: (): string => runtime.identity.get().name,
            people: (): TeamPerson[] => team,
            teams: (): ReadonlyMap<string, string> => otherTeams,
            actAs,
            accountRooms: roomsOf,
            wait: (ms): Promise<void> => Bun.sleep(ms),
            devices: deviceProcess,
            left: leftRooms,
            failed: (error): void =>
              runtime.logger.warn("Could not do all of it in a shared room", {
                error,
              }),
            now: Date.now,
          });
          const rooms = new TeamRooms({
            teams: (): ReadonlyMap<string, string> => otherTeams,
            visiting,
            brain: (): RoomPerson => ({
              id: botUserId,
              name: runtime.identity.get().name,
            }),
            people: (): TeamPerson[] => team,
            everyone: (): EveryoneRoom | undefined => everyone,
            isDoor: (id): boolean => doorAccounts.isOurs(id),
            doors: async (): Promise<ReadonlyMap<string, RoomDoorPlate>> =>
              new Map(
                [...(await doorStore.doors())].flatMap(
                  ([roomId, door]): [string, RoomDoorPlate][] => {
                    const plate = plateOf(door);
                    return plate ? [[roomId, plate]] : [];
                  },
                ),
              ),
            isGroupRoom: (roomId): boolean => groupRooms.has(roomId),
            keepProject: async (roomId, projectId): Promise<void> => {
              await projectRooms.set(roomId, projectId);
            },
            isReadable: async (about, level): Promise<boolean> => {
              const entry = await runtime.messaging.request(
                studioEntryContextContract,
                {
                  entityId: about.entityId,
                  entityType: about.entityType,
                  visibilityScope: permissionToVisibilityScope(level),
                },
              );
              return entry.status === "answered" && entry.data !== null;
            },
            actAs,
            accountRooms: roomsOf,
            failed: (error): void =>
              runtime.logger.warn("Could not bring someone into a room yet", {
                error,
              }),
            account: async (userId): Promise<RoomAccount | undefined> => {
              const state = await peopleState.get(userId);
              if (!state) return undefined;
              const { matrixUserId } = state;
              return {
                matrixUserId,
                access:
                  state.keys === "elsewhere"
                    ? "keys-elsewhere"
                    : devices.runs(userId)
                      ? "ready"
                      : "starting",
              };
            },
            devices: deviceProcess,
            media: {
              upload: async (userId, data): Promise<string> =>
                uploadMatrixMedia(data, await mediaAs(userId)),
              download: async (
                userId,
                source,
              ): Promise<Uint8Array<ArrayBuffer>> =>
                Uint8Array.from(
                  await downloadMatrixMedia(source, {
                    ...(await mediaAs(userId)),
                    maxBytes: ROOM_FILE_MAX_BYTES,
                  }),
                ),
            },
            readMark: {
              get: async (userId, roomId): Promise<string | undefined> => {
                const state = await peopleState.get(userId);
                if (state?.keys !== "held") return undefined;
                const mark = await requestAs(state)(
                  "GET",
                  `/user/${encodeURIComponent(state.matrixUserId)}/rooms/${encodeURIComponent(roomId)}/account_data/m.fully_read`,
                  undefined,
                  [404],
                );
                return readMarkSchema.safeParse(mark).data?.event_id;
              },
              set: async (userId, roomId, messageId): Promise<void> => {
                const state = await peopleState.get(userId);
                if (state?.keys !== "held") return;
                await requestAs(state)(
                  "POST",
                  `/rooms/${encodeURIComponent(roomId)}/read_markers`,
                  {
                    "m.fully_read": messageId,
                    // Clears the count in their other apps, and tells nobody.
                    "m.read.private": messageId,
                  },
                );
              },
            },
          });
          runtime.answer(roomFileSendContract, async ({ request }) => ({
            messageId: await rooms.sendFile(request),
          }));
          runtime.answer(roomFileContract, async ({ request }) => ({
            file: await rooms.file(request),
          }));
          runtime.answer(roomActivityContract, ({ request }) =>
            rooms.activity(request),
          );
          runtime.answer(roomSeenContract, async ({ request }) => {
            await rooms.seen(request);
            return { marked: true as const };
          });
          runtime.answer(roomsListContract, ({ request }) =>
            rooms.list(request.userId),
          );
          runtime.answer(doorSpeakerContract, async ({ request }) => {
            const speaker = await speakerIn(doorStore, doorAccounts, request);
            return speaker ? { speaker } : {};
          });
          runtime.answer(roomGroupContract, async ({ request }) => {
            const groupId = groupRooms.get(request.roomId);
            const present = request.present.filter(
              (id) => !doorAccounts.isOurs(id),
            );
            const accounts = {
              doorAccounts: request.present.filter((id) =>
                doorAccounts.isOurs(id),
              ),
            };
            if (!groupId) {
              if (everyone?.roomId === request.roomId)
                return { ...accounts, kept: true };
              const projectPickupId = await projectRooms.get(request.roomId);
              return projectPickupId
                ? { ...accounts, kept: true, projectPickupId }
                : { ...accounts, kept: false };
            }
            // Read anew: the room may be a moment behind the group.
            const [groups, users] = await Promise.all([
              auth.peopleGroups.list(),
              auth.listUsers(),
            ]);
            const group = groups.find(({ id }) => id === groupId);
            const members = await Promise.all(users.map(teamMember));
            return group?.hasRoom && allInGroup(group, members, present)
              ? { ...accounts, groupId, kept: true }
              : { ...accounts, kept: false };
          });
          runtime.answer(roomOpenContract, ({ request }) =>
            rooms.open(request),
          );
          runtime.answer(roomInvitationContract, async ({ request }) => {
            await visiting.answer(request);
            return { answered: true as const };
          });
          runtime.answer(roomReadersContract, ({ request }) =>
            rooms.readers(request),
          );
          runtime.answer(roomAddContract, ({ request }) => rooms.add(request));
          runtime.answer(roomLeaveContract, async ({ request }) => {
            await rooms.leave(request);
            return { left: true as const };
          });
          runtime.answer(roomWithdrawContract, async ({ request }) => {
            await rooms.withdraw(request);
            return { withdrawn: true as const };
          });
          runtime.answer(roomReadContract, ({ request }) =>
            rooms.read(request),
          );
          runtime.answer(roomMissedContract, ({ request }) =>
            rooms.missed(request),
          );
          runtime.answer(roomMarkContract, async ({ request }) => ({
            messageId: await rooms.mark(request),
          }));
          runtime.answer(roomSendContract, async ({ request }) => ({
            messageId: await rooms.send(request),
          }));
          runtime.answer(roomWaitContract, async ({ request }) => ({
            seen: await rooms.wait(request),
          }));
          const mayMake = (alias: string): Promise<boolean> =>
            claimRoomMaking(
              {
                get: () => roomClaims.get(alias),
                swap: (expected, value) =>
                  expected
                    ? roomClaims.compareAndSet(alias, expected, value)
                    : roomClaims.setIfNotExists(alias, value),
              },
              Date.now,
            );
          const keptRounds = new SerialQueue();
          const waits = new InviteWaits(Date.now, (invite) =>
            runtime.logger.warn(
              "Could not invite someone's Matrix account to the team's rooms for more than a day. Check the account under People",
              invite,
            ),
          );
          const tendKeptRooms = (): Promise<void> =>
            keptRounds.run(async () => {
              const failed = (error: unknown): void =>
                runtime.logger.warn(
                  "Could not keep a room in step with the team",
                  {
                    error,
                  },
                );
              // The team's own rooms do not wait for the others.
              void trustedTeams(auth, runtime, introduced).then(
                (teams) => {
                  otherTeams = teams;
                },
                (error: unknown) =>
                  runtime.logger.warn(
                    "Could not tell which teams to share rooms with",
                    { error },
                  ),
              );
              try {
                const bot = await botSession;
                if (!bot) return;
                const users = await auth.listUsers();
                const members = await Promise.all(users.map(teamMember));
                waits.keepOnly(members.flatMap(({ accounts }) => accounts));
                team = users.flatMap((user, index) => {
                  const { active, accounts } = members[index] ?? {};
                  return active && accounts?.length
                    ? [
                        {
                          userId: user.userId,
                          name: user.displayName,
                          accounts,
                          level: user.role === "admin" ? "admin" : "trusted",
                        },
                      ]
                    : [];
                });
                const shared = {
                  request: bot.request.bind(bot),
                  botUserId,
                  serverName: config.serverName,
                  people: members,
                  isDoor: (id: string): boolean => doorAccounts.isOurs(id),
                  waits,
                  failed,
                };
                everyone = await keepRoom({
                  ...shared,
                  room: EVERYONE_ROOM,
                  mayMake: () => mayMake(EVERYONE_ROOM.alias),
                });
                groupRooms = await keepGroupRooms({
                  ...shared,
                  groups: await auth.peopleGroups.list(),
                  kept: keptGroupRooms,
                  mayMake,
                });
              } catch (error) {
                failed(error);
              }
            });
          const bot = await botSession;
          if (bot)
            doors = startDoors({
              runtime,
              store: doorStore,
              accounts: doorAccounts,
              devices: deviceProcess,
              brain: {
                matrixUserId: botUserId,
                request: bot.request.bind(bot),
              },
              people: (): TeamPerson[] => team,
              runs: (userId) => devices.runs(userId),
              actAs,
              accountRooms: roomsOf,
              userOf: async (type, subject): Promise<string | undefined> => {
                const access = await auth.resolveIdentityAccess({
                  type,
                  subject,
                });
                return access.state === "resolved"
                  ? access.principal.userId
                  : undefined;
              },
              link: async ({
                by,
                userId,
                platform,
                account,
                name,
              }): Promise<void> => {
                await auth.attachIdentity(
                  {
                    userId,
                    type: platform,
                    subject: account,
                    label: name,
                    verifiedAt: Date.now(),
                    source: { kind: "admin", id: by },
                  },
                  { actorUserId: by },
                );
              },
              mediaAs,
            });
          tendRooms = tendKeptRooms;
          withdrawFrom = (teamId): Promise<void> => visiting.withdraw(teamId);
          people = devices;
          runtime.operationalHealth("matrix-devices", () => devices.health());
          const round = async (): Promise<void> => {
            try {
              await devices.round();
            } catch (error) {
              runtime.logger.warn("Could not look after Matrix devices", {
                error,
              });
            }
          };
          void round();
          setInterval(() => void round(), DEVICES_ROUND_MS).unref();
          setInterval(() => void tendKeptRooms(), KEPT_ROOMS_ROUND_MS).unref();
        });

        return {
          matrix,
          askRemoval: async (asker): Promise<boolean> =>
            (await doors?.askRemoval(asker)) ?? false,
          routes: [
            ...wellKnownRoutes({
              serverName: config.serverName,
              publicBaseUrl,
            }),
            // Public so a signed-out visitor reaches it; it sends them to sign in.
            {
              path: MATRIX_LINK_PATH,
              method: "GET",
              public: true,
              handler: (request): Promise<Response> => linkPage(request),
            },
            ...forwardingRoutes({
              homeserverUrl: config.homeserverUrl,
              botPassword: async (): Promise<string | undefined> =>
                (await secrets)?.botPassword,
              ...(deps.fetch ? { fetch: deps.fetch } : {}),
              onUnreachable: (error, path): void =>
                runtime.logger.warn("The homeserver did not answer", {
                  error,
                  path,
                }),
            }),
          ],
        };
      },
    },
    {
      // The person's own account, as Studio's Matrix page shows and changes it.
      operations: (context) => {
        const { matrix, askRemoval } = context.state;
        if (!matrix) return [];
        return [
          matrixAskRemoval.bind(context, async ({ caller }) => ({
            asked: (caller && (await askRemoval?.(caller.ref))) ?? false,
          })),
          matrixAccount.bind(context, ({ caller }) => matrix.account(caller)),
          matrixApproveDevice.bind(context, ({ caller, input }) =>
            matrix.approve(caller, input.id),
          ),
          matrixDeclineDevice.bind(context, ({ caller, input }) =>
            matrix.decline(caller, input.id),
          ),
          matrixUnlinkAccount.bind(context, ({ caller, input }) =>
            matrix.unlink(caller, input.id),
          ),
        ];
      },
    },
  );

  return withWebRoutes<typeof matrixServerConfigSchema, MatrixServerState>(
    service,
    ({ state }) => state.routes,
  );
}

export const matrixServerPackage: ServicePackageDefinition<
  typeof matrixServerConfigSchema
> = createMatrixServerPackage();

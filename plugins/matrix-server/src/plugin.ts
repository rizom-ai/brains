import {
  defineServicePlugin,
  type ServicePackageDefinition,
} from "@brains/sdk/services";
import type { WebRouteDefinition } from "@brains/sdk/internal/interface-runtime";
import {
  SYSTEM_CHANNELS,
  serviceRuntime,
  withWebRoutes,
  type AuthBackend,
} from "@brains/sdk/internal/service-runtime";
import {
  a2aPeerTrustChangedChannel,
  peopleChangedChannel,
  type ActorRef,
  BRAIN_BOT_LOCALPART,
  doorNewsContract,
  matrixBotCredentialsContract,
} from "@brains/contracts";
import { accountNames } from "./account-names";
import { BotSession } from "./bot-session";
import { brainChatStateSchema, keepOpening, openBrainChat } from "./brain-chat";
import { connectDevices } from "./devices/device-client";
import { DoorStore } from "./doors/door-store";
import { roomBehind, type RoomDoors } from "./doors/room-doors";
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
import { linkedAccounts } from "./linked-accounts";
import { linkRouteHandler, MATRIX_LINK_PATH } from "./matrix-links";
import {
  matrixServerConfigSchema,
  type MatrixServerDeps,
} from "./matrix-server-config";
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
} from "./matrix-workspace";
import { PeerRoomTrust } from "./peer-room-trust";
import { PeerRooms } from "./peer-rooms";
import {
  PERSON_SECRETS,
  type PersonDevices,
  personStateSchema,
} from "./person-devices";
import { personRequest } from "./person-request";
import type { PersonSession } from "./person-sign-in";
import { forwardingRoutes, wellKnownRoutes } from "./routes";
import { sealedFields } from "./sealed-state";
import { storedValue } from "./stored-value";
import {
  startBotAccount,
  startBotEncryption,
  type ChatEncryption,
} from "./start-bot";
import { startTeam } from "./start-team";

/** Where Studio serves the Matrix workspace, until it says otherwise. */
const MATRIX_WORKSPACE_PATH =
  "/studio/workspaces/studio%3Aaccount?section=matrix-server%3Amatrix";

/**
 * How often the peers' rooms are looked at again: whether one can be
 * encrypted by now, and whether a peer that is not trusted any more is out.
 */
const PEER_ROOMS_ROUND_MS = 60_000;

/**
 * What the shell seals the Matrix keys the brain holds for. Unchanged since
 * the brain sealed them itself, so keys stored then still open.
 */
const SEALING_PURPOSE = "matrix-server held keys";

/** How often the brain looks whether each person's device runs. */
const DEVICES_ROUND_MS = 2_000;

/** How often the team's room is put in step with the brain's people. */
const KEPT_ROOMS_ROUND_MS = 60_000;

export interface MatrixServerState {
  routes: WebRouteDefinition[];
  /** What Studio's Matrix page and the agent's tools run; none in a job worker. */
  matrix?: MatrixHandlers | undefined;
  askRemoval?: ((asker: ActorRef) => Promise<boolean>) | undefined;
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
        const requireAuth = (): AuthBackend => {
          const auth = runtime.auth();
          if (!auth) throw new Error("This brain runs without sign-in");
          return auth;
        };
        // A person's Matrix accounts on other servers.
        const { links, linked } = linkedAccounts({
          runtime,
          config,
          deps,
          publicBaseUrl,
          botUserId,
          botSession,
          requireAuth,
        });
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
          otherKeys: deps.otherKeys ?? {
            take: (userId, key) => requirePeople().takeKeys(userId, key),
            startOver: (userId) => requirePeople().startOver(userId),
          },
          links,
          linked,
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
              store: storedValue(brainChats, userId),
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
        const peerRooms = botSession.then(
          (bot) =>
            bot &&
            new PeerRooms({
              bot,
              serverName: config.serverName,
              botUserId,
              chatDeviceId: (): string | undefined =>
                chatEncryption?.value?.deviceId,
              logger: runtime.logger,
            }),
        );
        const trustedPeers = async (): Promise<string[]> =>
          ((await runtime.auth()?.listA2APeerTrust()) ?? [])
            .filter(({ grantedLevel }) => grantedLevel === "trusted")
            .map(({ domain }) => domain);
        let tendRooms: (() => Promise<void>) | undefined;
        let withdrawFrom: ((teamId: string) => Promise<void>) | undefined;
        const peerTrust = new PeerRoomTrust({
          rooms: (): Promise<PeerRooms | undefined> => peerRooms,
          trusted: trustedPeers,
          withdraw: async (domain): Promise<void> => withdrawFrom?.(domain),
          logger: runtime.logger,
        });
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
            await peerTrust.changed(
              payload.domain,
              payload.level === "trusted",
            );
            // Whom people can share a room with.
            void tendRooms?.();
          },
          { mode: "observe" },
        );

        const { nameBot, cleanName } = accountNames({
          runtime,
          config,
          deps,
          botUserId,
          botSession,
          requireAuth,
        });
        // The bot shows as the brain, by the name the brain has now.
        runtime.listen(SYSTEM_CHANNELS.identityChanged, nameBot, {
          mode: "observe",
        });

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
          await startBotAccount({
            runtime,
            config,
            deps,
            held,
            botUserId,
            botSession,
            nameBot,
            botExists,
          });

          // Without sign-in nothing says whom the brain trusts.
          if (runtime.auth()) {
            setInterval(
              () => void peerTrust.round(),
              deps.peerRoomsRoundMs ?? PEER_ROOMS_ROUND_MS,
            ).unref();
          }

          // The chat bot's encryption: its keys, set up once, and a fresh
          // chat device for this start, signed once the chat brings it up.
          const homeserverBase = `${config.homeserverUrl.replace(/\/+$/, "")}/_matrix/client/v3`;
          const fetchForBot = deps.fetch ?? fetch;
          if (!sealer) {
            runtime.logger.warn(
              "BRAIN_ENCRYPTION_KEY is not set, so the brain holds no Matrix keys: the bot chats without encryption and people set up their own keys",
            );
            // The chat still waits for the bot's account to be in order.
            void botAccount.then(() => chatEncryptionReady(undefined));
            return;
          }
          startBotEncryption({
            runtime,
            config,
            deps,
            held,
            sealer,
            homeserverBase,
            fetchForBot,
            botSession,
            botAccount,
            chatEncryptionReady,
          });

          // Rooms from before peers' rooms were encrypted, and those whose
          // peer could not read an encrypted one when it was trusted.
          const encryptPeerRooms = async (): Promise<void> => {
            const rooms = await peerRooms;
            if (!rooms) return;
            await Promise.all(
              (await trustedPeers()).map((domain) =>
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
          const team = await startTeam({
            runtime,
            config,
            auth,
            held,
            sealer,
            deviceProcess,
            fetchFn,
            homeserverBase,
            botUserId,
            botSession,
            peopleRows,
            peopleState,
            brainChats,
            doorStore,
            accountPage: (): string => workspacePath,
            onStarted: (userId, session): void => {
              void cleanName(userId, session);
              openChat(userId, session);
            },
          });
          const { devices, visiting, tendKeptRooms } = team;
          doors = team.doors;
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
          // Someone whose keys are elsewhere has no device to wait for.
          void tendKeptRooms();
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

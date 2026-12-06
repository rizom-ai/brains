import {
  defineServicePlugin,
  type ServicePackageDefinition,
} from "@brains/sdk/services";
import type { WebRouteDefinition } from "@brains/sdk/internal/interface-runtime";
import {
  serviceRuntime,
  withWebRoutes,
} from "@brains/sdk/internal/service-runtime";
import {
  a2aPeerTrustChangedChannel,
  BRAIN_BOT_LOCALPART,
  matrixBotCredentialsContract,
  notificationsSendContract,
} from "@brains/contracts";
import { z } from "@brains/utils/zod";
import { ensureBotAccount, type MatrixFetch } from "./bot-account";
import { BotSession } from "./bot-session";
import {
  HOMESERVER_CLIENT_ID,
  homeserverCallbackUrl,
} from "./homeserver-config";
import {
  ensureHomeserverConfig,
  readHomeserverSecrets,
  type HomeserverSecrets,
} from "./homeserver-secrets";
import { DeviceApprovals } from "./device-approvals";
import {
  linkRouteHandler,
  MATRIX_LINK_PATH,
  MatrixLinks,
  matrixLinkStateSchema,
} from "./matrix-links";
import {
  registerMatrixWorkspace,
  type ApprovalsLike,
  type LinkedAccount,
} from "./matrix-workspace";
import { PeerRooms } from "./peer-rooms";
import {
  PersonDevices,
  personStateSchema,
  type RunningDevice,
} from "./person-devices";
import {
  setUpPersonKeys,
  watchVerificationRequests,
  type PersonDevice,
  type PersonKeysOutcome,
  type SetUpPersonKeysOptions,
} from "./person-keys";
import { signInAsPerson, type PersonSession } from "./person-sign-in";
import { forwardingRoutes, wellKnownRoutes } from "./routes";
import { inviteToSharedRooms } from "./shared-room-invites";

/** How long to wait before asking a homeserver that is still starting again. */
const BOT_RETRY_DELAY_MS = 15_000;

/** How long a link to a Matrix account on another server stays valid. */
const LINK_TTL_MS = 30 * 60_000;

/** Where Studio serves the Matrix workspace, until it says otherwise. */
const MATRIX_WORKSPACE_PATH = "/studio/workspaces/matrix-server%3Amatrix";

/** The auth backend as a service plugin reaches it. */
type ServiceAuth = NonNullable<
  ReturnType<ReturnType<typeof serviceRuntime>["auth"]>
>;

/** How long a person's new device waits for them to compare emoji. */
const APPROVAL_TIMEOUT_MS = 5 * 60_000;

/** How often the brain looks for people whose Matrix keys it has not set up. */
const PEOPLE_ROUND_MS = 60_000;

export const matrixServerConfigSchema: z.ZodObject<{
  homeserverUrl: z.ZodURL;
  serverName: z.ZodString;
  publicBaseUrl: z.ZodOptional<z.ZodURL>;
  dataDir: z.ZodString;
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
});

export type MatrixServerConfig = z.output<typeof matrixServerConfigSchema>;

export interface MatrixServerState {
  routes: WebRouteDefinition[];
}

export interface MatrixServerDeps {
  fetch?: MatrixFetch | undefined;
  /** Replaces the bot's direct message that carries a link. */
  sendMatrixMessage?:
    ((matrixUserId: string, body: string) => Promise<void>) | undefined;
  /** Replaces the device approvals the Matrix workspace reads and settles. */
  approvals?: ApprovalsLike | undefined;
  /** Replaces the Matrix key set-up, which needs a real homeserver. */
  setUpPersonKeys?:
    | ((input: SetUpPersonKeysOptions) => Promise<{
        outcome: PersonKeysOutcome;
        device: RunningDevice;
      }>)
    | undefined;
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
  const service = defineServicePlugin({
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
        runtime.logger.error("Homeserver configuration unavailable", { error }),
      );
      const requireSecrets = async (): Promise<HomeserverSecrets> => {
        const held = await secrets;
        if (!held)
          throw new Error("The homeserver configuration is not written yet");
        return held;
      };

      runtime.answer(
        matrixBotCredentialsContract,
        async () => ({
          userId: botUserId,
          password: (await requireSecrets()).botPassword,
        }),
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

      // What the brain keeps for each person's Matrix account.
      const peopleState = runtime.classRuntimeState.scoped({
        namespace: "matrix-server.people",
        schema: personStateSchema,
      });
      // A person's new devices wait here for them to compare emoji.
      const approvals = new DeviceApprovals({
        pollMs: 500,
        timeoutMs: APPROVAL_TIMEOUT_MS,
        now: Date.now,
        logger: runtime.logger,
      });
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
            if (result.status !== "answered" || result.data.status !== "sent") {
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
          // The new account picks up where the person already is. A room it
          // misses can still invite it; the link stands either way.
          try {
            const bot = await botSession;
            if (!bot) return;
            const accounts = (await requireAuth().listUserIdentities(userId))
              .filter(
                (identity) =>
                  identity.type === "matrix" &&
                  !identity.revokedAt &&
                  identity.label !== undefined &&
                  identity.label !== matrixUserId,
              )
              .map((identity) => identity.label ?? "");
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
        },
      });
      const requireAuth = (): ServiceAuth => {
        const auth = runtime.auth();
        if (!auth) throw new Error("This brain runs without sign-in");
        return auth;
      };
      let workspacePath = MATRIX_WORKSPACE_PATH;
      runtime.registered(async () => {
        workspacePath =
          (await registerMatrixWorkspace(runtime.studio, {
            store: peopleState,
            approvals: deps.approvals ?? approvals,
            links,
            linked: {
              list: async (userId): Promise<LinkedAccount[]> =>
                (await requireAuth().listUserIdentities(userId))
                  .filter(
                    (identity) =>
                      identity.type === "matrix" &&
                      !identity.revokedAt &&
                      identity.label !== undefined &&
                      !identity.label.endsWith(`:${config.serverName}`),
                  )
                  .map((identity) => ({
                    id: identity.id,
                    matrixUserId: identity.label ?? "",
                  })),
              unlink: (userId, id): Promise<void> =>
                requireAuth().detachOwnIdentity({ userId, identityId: id }),
            },
          })) ?? MATRIX_WORKSPACE_PATH;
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
            ...(deps.fetch ? { fetch: deps.fetch } : {}),
          }),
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
          } catch (error) {
            // The homeserver may still be starting; the chat adapter retries
            // its own login, and this asks again until the bot exists.
            runtime.logger.warn("Matrix bot account not ready yet", { error });
            setTimeout(() => void ensureBot(), BOT_RETRY_DELAY_MS).unref();
          }
        };
        await ensureBot();

        // The brain's device on each person's account sets up their keys
        // before their own Matrix app does, so the app asks them to confirm
        // their identity instead of to create a recovery key.
        const auth = runtime.auth();
        if (!auth) return;
        const fetchFn = deps.fetch ?? fetch;
        const people = new PersonDevices({
          listPeople: async (): Promise<{ userId: string; status: string }[]> =>
            (await auth.listUsers()).map((person) => ({
              userId: person.userId,
              status: person.status,
            })),
          store: peopleState,
          signIn: (userId): Promise<PersonSession> =>
            signInAsPerson({
              homeserverUrl: config.homeserverUrl,
              userId,
              authorize: (input) => auth.authorizeForUser(input),
              deviceName: "your brain",
              fetch: fetchFn,
            }),
          setUpKeys: ({
            session,
            recoveryKey,
          }): Promise<{ outcome: PersonKeysOutcome; device: RunningDevice }> =>
            (deps.setUpPersonKeys ?? setUpPersonKeys)({
              homeserverUrl: config.homeserverUrl,
              session,
              recoveryKey,
            }),
          logout: async (accessToken): Promise<void> => {
            await fetchFn(
              `${config.homeserverUrl.replace(/\/+$/, "")}/_matrix/client/v3/logout`,
              {
                method: "POST",
                headers: { authorization: `Bearer ${accessToken}` },
              },
            );
          },
          logger: runtime.logger,
          onStarted: (userId, device): void => {
            if (isPersonDevice(device)) {
              watchVerificationRequests(device, (request) =>
                approvals.received(userId, request),
              );
            }
          },
        });
        const round = async (): Promise<void> => {
          try {
            await people.ensureAll();
          } catch (error) {
            runtime.logger.warn("Could not list people for Matrix keys", {
              error,
            });
          }
        };
        await round();
        setInterval(() => void round(), PEOPLE_ROUND_MS).unref();
      });

      return {
        routes: [
          ...wellKnownRoutes({ serverName: config.serverName, publicBaseUrl }),
          // Public so a signed-out visitor reaches it; it sends them to sign in.
          {
            path: MATRIX_LINK_PATH,
            method: "GET",
            public: true,
            handler: (request): Promise<Response> => linkPage(request),
          },
          ...forwardingRoutes({
            homeserverUrl: config.homeserverUrl,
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
  });

  return withWebRoutes<typeof matrixServerConfigSchema, MatrixServerState>(
    service,
    ({ state }) => state.routes,
  );
}

export const matrixServerPackage: ServicePackageDefinition<
  typeof matrixServerConfigSchema
> = createMatrixServerPackage();

function isPersonDevice(device: RunningDevice): device is PersonDevice {
  return "client" in device;
}

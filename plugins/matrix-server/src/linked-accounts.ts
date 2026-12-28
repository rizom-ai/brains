import {
  authIdentityLinkedChannel,
  notificationsSendContract,
  type AuthIdentitySummary,
} from "@brains/contracts";
import type {
  AuthBackend,
  ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import type { BotSession } from "./bot-session";
import { matrixIdOf, MatrixLinks, matrixLinkStateSchema } from "./matrix-links";
import type {
  MatrixServerConfig,
  MatrixServerDeps,
} from "./matrix-server-config";
import type { LinkedAccount, MatrixWorkspaceDeps } from "./matrix-workspace";
import { inviteToSharedRooms } from "./shared-room-invites";

/** How long a link to a Matrix account on another server stays valid. */
const LINK_TTL_MS = 30 * 60_000;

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

export interface LinkedAccountsInput {
  runtime: Pick<
    ServiceRuntime,
    "classRuntimeState" | "listen" | "logger" | "messaging"
  >;
  config: Pick<MatrixServerConfig, "serverName">;
  deps: Pick<MatrixServerDeps, "sendMatrixMessage">;
  publicBaseUrl: string;
  botUserId: string;
  botSession: Promise<BotSession | undefined>;
  requireAuth(): AuthBackend;
}

export interface LinkedAccounts {
  links: MatrixLinks;
  linked: MatrixWorkspaceDeps["linked"];
}

/** People's Matrix accounts on other servers: linked, listed and let go. */
export function linkedAccounts(input: LinkedAccountsInput): LinkedAccounts {
  const {
    runtime,
    config,
    deps,
    publicBaseUrl,
    botUserId,
    botSession,
    requireAuth,
  } = input;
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
          throw new Error("The brain could not send a message to that account");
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
      if (matrixUserId) await inviteLinkedAccount(payload.userId, matrixUserId);
    },
    { mode: "observe" },
  );
  return {
    links,
    linked: {
      list: async (userId): Promise<LinkedAccount[]> => {
        const identities = await requireAuth().listUserIdentities(userId);
        return identities.flatMap((identity) => {
          const matrixUserId = matrixIdOf(identity);
          if (!matrixUserId || matrixUserId.endsWith(`:${config.serverName}`))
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
}

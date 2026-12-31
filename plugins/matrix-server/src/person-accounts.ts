import type { AuthBackend } from "@brains/sdk/internal/service-runtime";
import type { MatrixMediaSession } from "@brains/utils/matrix-media";
import { z } from "@brains/utils/zod";
import { accountRooms, type AccountRoom } from "./account-rooms";
import type { MatrixFetch } from "./bot-account";
import type { BotSession } from "./bot-session";
import type { GroupMember } from "./group-rooms";
import { matrixIdOf } from "./matrix-links";
import type { MatrixServerConfig } from "./matrix-server-config";
import type { PersonStateStore } from "./person-devices";
import { personRequest } from "./person-request";
import type { PersonSession } from "./person-sign-in";
import type { ActingAccount } from "./room-making";
import type { TeamRoomsDeps } from "./team-rooms-deps";

const readMarkSchema = z.object({ event_id: z.string() });

export interface PersonAccountsInput {
  config: Pick<MatrixServerConfig, "homeserverUrl">;
  auth: Pick<AuthBackend, "listUserIdentities">;
  peopleState: Pick<PersonStateStore, "get">;
  fetchFn: MatrixFetch;
}

export interface PersonAccounts {
  teamMember(person: {
    userId: string;
    personId: string;
    displayName: string;
    status: string;
    role: string;
  }): Promise<GroupMember>;
  mediaAs(userId: string): Promise<MatrixMediaSession & { fetch: MatrixFetch }>;
  actAs(userId: string): Promise<ActingAccount | undefined>;
  roomsOf(userId: string): Promise<AccountRoom[]>;
  readMark: TeamRoomsDeps["readMark"];
}

/** People's Matrix accounts, used with the session the brain holds of each. */
export function personAccounts(input: PersonAccountsInput): PersonAccounts {
  const { config, auth, peopleState, fetchFn } = input;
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
    const linked = identities.flatMap((identity) => matrixIdOf(identity) ?? []);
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
  const actAs = async (userId: string): Promise<ActingAccount | undefined> => {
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
  const readMark: TeamRoomsDeps["readMark"] = {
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
  };
  return { teamMember, mediaAs, actAs, roomsOf, readMark };
}

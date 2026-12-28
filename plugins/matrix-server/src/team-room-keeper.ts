import type {
  AuthBackend,
  ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import { SerialQueue } from "@brains/utils/serial-queue";
import type { BotSession } from "./bot-session";
import { groupRoomSchema, keepGroupRooms } from "./group-rooms";
import {
  claimRoomMaking,
  EVERYONE_ROOM,
  InviteWaits,
  keepRoom,
  roomClaimSchema,
} from "./kept-room";
import type { MatrixServerConfig } from "./matrix-server-config";
import type { PersonAccounts } from "./person-accounts";
import type { EveryoneRoom, TeamPerson } from "./team-rooms";
import { introductions, trustedTeams } from "./trusted-teams";

export interface TeamRoomKeeperInput {
  runtime: Pick<ServiceRuntime, "classRuntimeState" | "logger" | "messaging">;
  config: Pick<MatrixServerConfig, "serverName">;
  auth: Pick<AuthBackend, "listA2APeerTrust" | "listUsers" | "peopleGroups">;
  botUserId: string;
  botSession: Promise<BotSession | undefined>;
  teamMember: PersonAccounts["teamMember"];
  /** Whether an account stands for a connected channel, or someone in it. */
  isDoor(matrixUserId: string): boolean;
}

/** The rooms the brain keeps for the team, and the team as it last knew it. */
export interface TeamRoomKeeper {
  everyone(): EveryoneRoom | undefined;
  /** Each group's room, with its group. */
  groupRooms(): ReadonlyMap<string, string>;
  team(): TeamPerson[];
  /** The other teams to share rooms with: their names by domain. */
  otherTeams(): ReadonlyMap<string, string>;
  /** Put the rooms in step with the team. */
  tendKeptRooms(): Promise<void>;
}

export function teamRoomKeeper(input: TeamRoomKeeperInput): TeamRoomKeeper {
  const { runtime, config, auth, botUserId, botSession, teamMember, isDoor } =
    input;
  const roomClaims = runtime.classRuntimeState.scoped({
    namespace: "matrix-server.everyone-room",
    schema: roomClaimSchema,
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
        runtime.logger.warn("Could not keep a room in step with the team", {
          error,
        });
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
          isDoor,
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
  return {
    everyone: () => everyone,
    groupRooms: () => groupRooms,
    team: () => team,
    otherTeams: () => otherTeams,
    tendKeptRooms,
  };
}

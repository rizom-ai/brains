import {
  permissionToVisibilityScope,
  ROOM_FILE_MAX_BYTES,
  studioEntryContextContract,
  type RoomDoorPlate,
  type RoomPerson,
} from "@brains/contracts";
import type {
  AuthBackend,
  Sealer,
  ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import {
  downloadMatrixMedia,
  uploadMatrixMedia,
} from "@brains/utils/matrix-media";
import { z } from "@brains/utils/zod";
import { openedSecrets, type OpenedSecrets } from "./account-secrets";
import { answerRooms } from "./answer-rooms";
import type { MatrixFetch } from "./bot-account";
import type { BotSession } from "./bot-session";
import type { DeviceProcess } from "./devices/device-client";
import { DoorAccounts } from "./doors/door-accounts";
import type { DoorStore } from "./doors/door-store";
import { doorAccountsOf, plateOf, type RoomDoors } from "./doors/room-doors";
import { startDoors } from "./doors/start-doors";
import { HOMESERVER_CLIENT_ID } from "./homeserver-config";
import type { HomeserverSecrets } from "./homeserver-secrets";
import type { MatrixServerConfig } from "./matrix-server-config";
import { personAccounts } from "./person-accounts";
import {
  PERSON_SECRETS,
  PersonDevices,
  personStateSchema,
  type PersonStateStore,
} from "./person-devices";
import {
  confirmAsPerson,
  signInAsPerson,
  type PersonSession,
} from "./person-sign-in";
import { replaceAccountKeys } from "./replace-account-keys";
import type { ActingAccount } from "./room-making";
import { sealedFields } from "./sealed-state";
import { teamRoomKeeper } from "./team-room-keeper";
import { TeamRooms, type TeamPerson } from "./team-rooms";
import type { EveryoneRoom, RoomAccount } from "./team-rooms-deps";
import { acceptedInvitationSchema } from "./visit-machine";
import { leftRoomSchema, VisitingTeams } from "./visiting-teams";

export interface StartTeamInput {
  runtime: ServiceRuntime;
  config: Pick<MatrixServerConfig, "homeserverUrl" | "serverName">;
  auth: AuthBackend;
  held: HomeserverSecrets;
  sealer: Sealer;
  deviceProcess: DeviceProcess;
  fetchFn: MatrixFetch;
  /** The homeserver's client API. */
  homeserverBase: string;
  botUserId: string;
  botSession: Promise<BotSession | undefined>;
  /** What the brain keeps for each person's account, as it is stored. */
  peopleRows: {
    list(): Promise<{ key: string }[]>;
    delete(userId: string): Promise<boolean>;
  };
  /** The same, with its secrets opened. */
  peopleState: Pick<
    PersonStateStore,
    "get" | "setIfNotExists" | "compareAndSet"
  >;
  brainChats: { delete(userId: string): Promise<boolean> };
  doorStore: DoorStore;
  /** Where in Studio a person sees to their own Matrix account. */
  accountPage(): string;
  /** Told once of each person's device, when it first runs. */
  onStarted(userId: string, session: PersonSession): void;
}

export interface StartedTeam {
  devices: PersonDevices;
  /** None where the brain has no bot. */
  doors: RoomDoors | undefined;
  tendKeptRooms(): Promise<void>;
  visiting: VisitingTeams;
}

/**
 * The team on Matrix: a device on each person's account, the rooms people
 * have together and with other teams, and the channels connected to them.
 */
export async function startTeam(input: StartTeamInput): Promise<StartedTeam> {
  const {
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
    accountPage,
    onStarted,
  } = input;
  const logout = async (
    accessToken: string,
    everywhere = false,
  ): Promise<void> => {
    const response = await fetchFn(
      `${homeserverBase}/logout${everywhere ? "/all" : ""}`,
      {
        method: "POST",
        headers: { authorization: `Bearer ${accessToken}` },
      },
    );
    // 401: the session is gone already.
    if (!response.ok && response.status !== 401) {
      throw new Error(`Matrix logout failed: ${response.status}`);
    }
  };
  // A sign-in tells the brain whom it was for, not which account they got.
  const recordAccount = async (
    userId: string,
    account: () => Promise<string | undefined>,
  ): Promise<void> => {
    try {
      const matrixUserId = await account();
      if (!matrixUserId) return;
      await auth.recordSignInAccount({
        clientId: HOMESERVER_CLIENT_ID,
        userId,
        account: matrixUserId,
      });
    } catch (error) {
      runtime.logger.warn("Could not record a person's Matrix account", {
        error,
        userId,
      });
    }
  };
  // People who had an account before the brain asked which one it was.
  await Promise.all(
    (await peopleRows.list()).map(({ key: userId }) =>
      recordAccount(
        userId,
        async () => (await peopleState.get(userId))?.matrixUserId,
      ),
    ),
  );
  const devices = new PersonDevices({
    homeserverUrl: config.homeserverUrl,
    process: deviceProcess,
    now: Date.now,
    listPeople: async (): Promise<{ userId: string; status: string }[]> =>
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
    signIn: async (userId): Promise<PersonSession> => {
      const session = await signInAsPerson({
        homeserverUrl: config.homeserverUrl,
        userId,
        authorize: (input) => auth.authorizeForUser(input),
        deviceName: "your brain",
        fetch: fetchFn,
      });
      await recordAccount(userId, async () => session.userId);
      return session;
    },
    logout,
    otherKeys: {
      openedBy: (session, recoveryKey): Promise<OpenedSecrets> =>
        openedSecrets({
          homeserverUrl: config.homeserverUrl,
          session,
          recoveryKey,
        }),
      replace: ({ userId, session, recoveryKey }): Promise<void> =>
        replaceAccountKeys({
          homeserverUrl: config.homeserverUrl,
          session,
          recoveryKey,
          confirm: (uiaSession) =>
            confirmAsPerson({
              homeserverUrl: config.homeserverUrl,
              userId,
              authorize: (input) => auth.authorizeForUser(input),
              uiaSession,
              fetch: fetchFn,
            }),
        }),
    },
    logger: runtime.logger,
    onStarted: (userId, session): void => {
      onStarted(userId, session);
      void tendKeptRooms();
    },
  });
  const { teamMember, mediaAs, actAs, roomsOf, readMark } = personAccounts({
    config,
    auth,
    peopleState,
    fetchFn,
  });
  const projectRooms = runtime.classRuntimeState.scoped({
    namespace: "matrix-server.project-rooms",
    schema: z.string().min(1).max(512),
  });
  const leftRooms = runtime.classRuntimeState.scoped({
    namespace: "matrix-server.left-rooms",
    schema: leftRoomSchema,
  });
  const acceptedInvitations = runtime.classRuntimeState.scoped({
    namespace: "matrix-server.accepted-invitations",
    schema: acceptedInvitationSchema,
  });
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
      ...sealedFields(doorRows, sealer, PERSON_SECRETS, personStateSchema),
      delete: (account): Promise<boolean> => doorRows.delete(account),
      userIds: async (): Promise<string[]> =>
        (await doorRows.list()).map(({ key }) => key),
    },
    wanted: (): ReturnType<typeof doorAccountsOf> => doorAccountsOf(doorStore),
    logout,
    now: Date.now,
    wait: (ms): Promise<void> => Bun.sleep(ms),
    fetch: fetchFn,
    logger: runtime.logger,
  });
  const keeper = teamRoomKeeper({
    runtime,
    config,
    auth,
    botUserId,
    botSession,
    teamMember,
    isDoor: (id: string): boolean => doorAccounts.isOurs(id),
  });
  const { tendKeptRooms } = keeper;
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
    people: (): TeamPerson[] => keeper.team(),
    teams: (): ReadonlyMap<string, string> => keeper.otherTeams(),
    actAs,
    accountRooms: roomsOf,
    wait: (ms): Promise<void> => Bun.sleep(ms),
    devices: deviceProcess,
    left: leftRooms,
    accepted: acceptedInvitations,
    failed: (error): void =>
      runtime.logger.warn("Could not do all of it in a shared room", {
        error,
      }),
    now: Date.now,
  });
  const rooms = new TeamRooms({
    teams: (): ReadonlyMap<string, string> => keeper.otherTeams(),
    visiting,
    brain: (): RoomPerson => ({
      id: botUserId,
      name: runtime.identity.get().name,
    }),
    people: (): TeamPerson[] => keeper.team(),
    everyone: (): EveryoneRoom | undefined => keeper.everyone(),
    accountPage,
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
    isGroupRoom: (roomId): boolean => keeper.groupRooms().has(roomId),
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
      download: async (userId, source): Promise<Uint8Array<ArrayBuffer>> =>
        Uint8Array.from(
          await downloadMatrixMedia(source, {
            ...(await mediaAs(userId)),
            maxBytes: ROOM_FILE_MAX_BYTES,
          }),
        ),
    },
    readMark,
  });
  answerRooms({
    runtime,
    auth,
    rooms,
    visiting,
    keeper,
    projectRooms,
    doorStore,
    doorAccounts,
    teamMember,
  });
  let doors: RoomDoors | undefined;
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
      people: (): TeamPerson[] => keeper.team(),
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
      link: async ({ by, userId, platform, account, name }): Promise<void> => {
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
  return { devices, doors, tendKeptRooms, visiting };
}

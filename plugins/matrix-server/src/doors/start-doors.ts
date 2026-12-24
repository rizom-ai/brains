import {
  ROOM_FILE_MAX_BYTES,
  roomDoorChangeContract,
  roomDoorsContract,
  roomForgetContract,
} from "@brains/contracts";
import type { ServiceRuntime } from "@brains/sdk/internal/service-runtime";
import {
  downloadMatrixMedia,
  uploadMatrixMedia,
  type MatrixMediaSession,
} from "@brains/utils/matrix-media";
import { z } from "@brains/utils/zod";
import type { AccountRoom } from "../account-rooms";
import type { MatrixFetch } from "../bot-account";
import type { DeviceProcess } from "../devices/device-client";
import type { ActingAccount } from "../room-making";
import type { TeamPerson } from "../team-rooms";
import { doorApp } from "./door-app";
import { channelAccount, type DoorAccounts } from "./door-accounts";
import { DoorRelay, type RoomMember } from "./door-relay";
import type { DoorStore } from "./door-store";
import { RoomDoors, type RoomDoorsDeps } from "./room-doors";

export interface StartDoorsInput {
  runtime: Pick<
    ServiceRuntime,
    "answer" | "messaging" | "operationalHealth" | "logger" | "identity"
  >;
  store: DoorStore;
  accounts: DoorAccounts;
  devices: DeviceProcess;
  /** The brain's bot. */
  brain: ActingAccount;
  people(): TeamPerson[];
  /** Whether the brain's device on their account runs. */
  runs(userId: string): boolean;
  actAs(userId: string): Promise<ActingAccount | undefined>;
  accountRooms(userId: string): Promise<AccountRoom[]>;
  /** Who here has this account of another chat app. */
  userOf(platform: string, account: string): Promise<string | undefined>;
  link: RoomDoorsDeps["link"];
  mediaAs(userId: string): Promise<MatrixMediaSession & { fetch: MatrixFetch }>;
}

/** How often a channel is looked at without being told of news. */
const DOORS_ROUND_MS = 10_000;
/** How often the brain looks whether each door's accounts run. */
const ACCOUNTS_ROUND_MS = 2_000;

const membersSchema = z.object({
  chunk: z.array(
    z.object({
      state_key: z.string(),
      content: z.object({ membership: z.string() }),
    }),
  ),
});

/** Keep the doors in step from now on, and answer Studio about them. */
export function startDoors(input: StartDoorsInput): RoomDoors {
  const { runtime, store, accounts, devices, brain, people, actAs } = input;
  const seenByDoor = async (roomId: string, path: string): Promise<unknown> => {
    const door = await store.door(roomId);
    const account =
      door &&
      (await accounts.act(channelAccount(door.platform, door.channelId)));
    return account?.request("GET", path, undefined, [403, 404]);
  };
  const members = async (roomId: string): Promise<RoomMember[]> => {
    const path = `/rooms/${encodeURIComponent(roomId)}/members`;
    // Refused where the brain is not in the room: it sees nobody there.
    const answer =
      (await brain.request("GET", path, undefined, [403, 404])) ??
      // The channel's own account may still be there, and has to get out.
      (await seenByDoor(roomId, path));
    return membersSchema
      .parse(answer ?? { chunk: [] })
      .chunk.flatMap(({ state_key: id, content: { membership } }) =>
        membership === "join" || membership === "invite"
          ? [{ id, isJoined: membership === "join" }]
          : [],
      );
  };
  const mediaOf = async ({
    matrixUserId,
  }: ActingAccount): ReturnType<StartDoorsInput["mediaAs"]> => {
    if (accounts.isOurs(matrixUserId)) return accounts.media(matrixUserId);
    const person = people().find((one) => one.accounts.includes(matrixUserId));
    if (!person) throw new Error("Nobody on the team has that account");
    return input.mediaAs(person.userId);
  };
  const shared = {
    app: doorApp(runtime.messaging, () => runtime.identity.get().name),
    store,
    accounts,
    devices,
    people,
    now: Date.now,
    failed: (message: string, error: unknown): void =>
      runtime.logger.warn(message, { error }),
  };
  const relay = new DoorRelay({
    ...shared,
    brain,
    members,
    actAs: async (userId): Promise<ActingAccount | undefined> =>
      input.runs(userId) ? actAs(userId) : undefined,
    personOf: async (platform, account): Promise<TeamPerson | undefined> => {
      const userId = await input.userOf(platform, account);
      return people().find((person) => person.userId === userId);
    },
    media: {
      upload: async (account, data): Promise<string> =>
        uploadMatrixMedia(data, await mediaOf(account)),
      download: async (account, source): Promise<Uint8Array<ArrayBuffer>> =>
        Uint8Array.from(
          await downloadMatrixMedia(source, {
            ...(await mediaOf(account)),
            maxBytes: ROOM_FILE_MAX_BYTES,
          }),
        ),
    },
    forget: async (messageIds): Promise<void> => {
      const answer = await runtime.messaging.request(roomForgetContract, {
        messageIds,
      });
      // A brain without its chat remembers nothing of the rooms.
      if (answer.status === "failed") throw new Error(answer.error.message);
    },
  });
  const doors = new RoomDoors({
    ...shared,
    brain,
    relay,
    actAs,
    userOf: input.userOf,
    link: input.link,
    accountRooms: input.accountRooms,
    follow: (room, signal): ReturnType<typeof devices.watch> =>
      devices.watch(room, signal),
  });
  runtime.answer(roomDoorsContract, ({ request }) =>
    doors.view(request.userId, request.roomId),
  );
  runtime.answer(roomDoorChangeContract, async ({ request }) => ({
    ...(await doors.change(request.userId, request.roomId, request.change)),
  }));
  runtime.operationalHealth("matrix-doors", () => doors.health());
  const every = (ms: number, work: () => Promise<void>): void => {
    setInterval(
      () =>
        void work().catch((error: unknown) =>
          runtime.logger.warn("Could not look after connected channels", {
            error,
          }),
        ),
      ms,
    ).unref();
  };
  every(ACCOUNTS_ROUND_MS, () => accounts.round());
  every(DOORS_ROUND_MS, () => doors.tend());
  return doors;
}

import type { MatrixMediaSource } from "@brains/utils/matrix-media";
import type { RoomDoorPlate, RoomEntry, RoomPerson } from "@brains/contracts";
import type { AccountRoom } from "./account-rooms";
import type { DeviceProcess } from "./devices/device-client";
import type { ActingAccount } from "./room-making";
import type { TeamPerson } from "./team-person";
import type { VisitingTeams } from "./visiting-teams";

/** The room of everyone, as the brain last put it in step with its people. */
export interface EveryoneRoom {
  roomId: string;
  /** The Matrix ids that left it, or declined, by themselves. */
  left: readonly string[];
}

export interface RoomAccount {
  matrixUserId: string;
  access: "ready" | "starting" | "keys-elsewhere";
}

export interface TeamRoomsDeps {
  brain(): RoomPerson;
  /** Everyone active on the team, as the brain last knew them. */
  people(): TeamPerson[];
  /** Nothing until the room was first seen to. */
  everyone(): EveryoneRoom | undefined;
  /** Where someone whose keys are elsewhere can bring them here. */
  accountPage(): string;
  /** Whether an account stands for a connected channel, or someone in it. */
  isDoor(matrixUserId: string): boolean;
  /** The channel of another app each room is connected to. */
  doors(): Promise<ReadonlyMap<string, RoomDoorPlate>>;
  /** Other teams' brains this one trusts: their names by domain. */
  teams(): ReadonlyMap<string, string>;
  /** Rooms shared with them. */
  visiting: Pick<
    VisitingTeams,
    "require" | "invite" | "takeBack" | "invitations" | "leave" | "leftBy"
  >;
  /** Whether a room follows who is in a group. */
  isGroupRoom(roomId: string): boolean;
  /** The person's account here, and whether the brain can read with it. */
  account(userId: string): Promise<RoomAccount | undefined>;
  /** Act as them on the homeserver, where the brain holds their session. */
  actAs(userId: string): Promise<ActingAccount | undefined>;
  /** Every room their account is in or invited to. */
  accountRooms(userId: string): Promise<AccountRoom[]>;
  /** Whether an entry is there to read for people of a level. */
  keepProject?(roomId: string, projectId: string): Promise<void>;
  isReadable(about: RoomEntry, level: TeamPerson["level"]): Promise<boolean>;
  /** Told of what did not work out and is tried again later. */
  failed(error: unknown): void;
  devices: Pick<DeviceProcess, "send" | "read" | "find" | "watch">;
  /** Files as the homeserver keeps them, fetched and given as the person. */
  media: {
    upload(userId: string, data: Uint8Array<ArrayBuffer>): Promise<string>;
    /** Opened too, where its message has a key. */
    download(
      userId: string,
      source: MatrixMediaSource,
    ): Promise<Uint8Array<ArrayBuffer>>;
  };
  /** How far they read a room, which all their Matrix apps share. */
  readMark: {
    get(userId: string, roomId: string): Promise<string | undefined>;
    set(userId: string, roomId: string, messageId: string): Promise<void>;
  };
  /** How long a wait lasts without news. */
  waitMs?: number;
  /** How long a room is followed after the last wait. */
  lingerMs?: number;
  /** How long before following again what stopped. */
  retryMs?: number;
}

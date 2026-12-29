import {
  ROOM_ENTRY_STATE,
  roomEntrySchema,
  type RoomEntry,
} from "@brains/contracts";
import { z } from "@brains/utils/zod";
import type { BotSession } from "./bot-session";

export interface AccountRoomMember {
  id: string;
  name?: string | undefined;
  /** In the room, or invited to it. */
  present: boolean;
  /** Only invited so far. */
  invited?: boolean | undefined;
}

/** A room as the homeserver lists it for one account. */
export function presentIn(room: AccountRoom): Set<string> {
  return new Set(
    room.members.filter(({ present }) => present).map(({ id }) => id),
  );
}
export function localpart(matrixUserId: string): string {
  return matrixUserId.replace(/^@/, "").split(":")[0] ?? matrixUserId;
}
export interface AccountRoom {
  id: string;
  /** Whether the account is in it, or only invited. */
  joined: boolean;
  /** Who invited them, for a room they are not in yet. */
  invitedBy?: string | undefined;
  /** What its people call it; a chat of two usually has no name. */
  name?: string | undefined;
  /** The entry it was opened about. */
  about?: RoomEntry | undefined;
  /** Everyone who is or was in it. */
  members: AccountRoomMember[];
  /** The newest event, which changes with anything in the room. */
  newest?: { id: string; sentAt: number } | undefined;
}

/** More rooms than a person has; the homeserver answers for those there are. */
const MOST_ROOMS = 1000;

const stateEventSchema = z.object({
  type: z.string(),
  state_key: z.string(),
  sender: z.string(),
  content: z.record(z.string(), z.unknown()),
});
/** What other servers send is looked at one by one: the rest still counts. */
const events = z
  .array(z.unknown())
  .transform((all) =>
    all.flatMap((one) => stateEventSchema.safeParse(one).data ?? []),
  );
const roomSchema = z.object({
  membership: z.string().optional(),
  required_state: events.default([]),
  invite_state: events.optional(),
  timeline: z
    .array(z.object({ event_id: z.string(), origin_server_ts: z.number() }))
    .default([]),
});
const answerSchema = z.object({
  rooms: z.record(z.string(), z.unknown()).default({}),
});

/**
 * Every room an account is in or invited to, in one request.
 *
 * It asks the homeserver's room list and not its sync: a second sync on the
 * device's session would take the keys that are waiting for the device.
 */
export async function accountRooms(
  matrixUserId: string,
  /** Requests as the account, on the unstable part of the API. */
  request: BotSession["request"],
): Promise<AccountRoom[]> {
  const { rooms } = answerSchema.parse(
    await request("POST", "/org.matrix.simplified_msc3575/sync?timeout=0", {
      conn_id: "brain-rooms",
      lists: {
        all: {
          ranges: [[0, MOST_ROOMS - 1]],
          timeline_limit: 1,
          required_state: [
            ["m.room.create", ""],
            ["m.room.name", ""],
            ["m.room.tombstone", ""],
            [ROOM_ENTRY_STATE, ""],
            ["m.room.member", "*"],
          ],
        },
      },
    }),
  );
  return Object.entries(rooms).flatMap(([id, answer]): AccountRoom[] => {
    const { data: room } = roomSchema.safeParse(answer);
    if (!room) return [];
    const state = room.invite_state ?? room.required_state;
    const content = (type: string): Record<string, unknown> | undefined =>
      state.find((event) => event.type === type)?.content;
    // A space holds rooms, and a replaced room goes on in another one.
    if (content("m.room.create")?.["type"] || content("m.room.tombstone")) {
      return [];
    }
    const own = state.find(
      (event) =>
        event.type === "m.room.member" && event.state_key === matrixUserId,
    );
    const membership = own?.content["membership"];
    if (membership !== "join" && membership !== "invite") return [];
    const name = text(content("m.room.name")?.["name"]);
    const about = roomEntrySchema.safeParse(content(ROOM_ENTRY_STATE)).data;
    const [newest] = room.timeline.slice(-1);
    return [
      {
        id,
        joined: membership === "join",
        ...(membership === "invite" && { invitedBy: own?.sender }),
        ...(name && { name }),
        ...(about && { about }),
        members: state
          .filter(({ type }) => type === "m.room.member")
          .map((event) => ({
            id: event.state_key,
            name: text(event.content["displayname"]),
            present: ["join", "invite"].includes(
              String(event.content["membership"]),
            ),
            ...(event.content["membership"] === "invite" && { invited: true }),
          })),
        ...(newest && {
          newest: { id: newest.event_id, sentAt: newest.origin_server_ts },
        }),
      },
    ];
  });
}

const text = (value: unknown): string | undefined =>
  typeof value === "string"
    ? value.trim().slice(0, 200) || undefined
    : undefined;

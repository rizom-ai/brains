import { z } from "@brains/utils/zod";
import { defineBusContract, type BusContract } from "./bus-contract";

/**
 * Rooms where people talk, as Studio shows them. Whoever carries the rooms
 * answers; the asker knows nothing of how. Every request names the brain's
 * own id of the person who asks, and shows only what that person may read.
 */

export interface RoomPerson {
  /** What messages name their sender by. */
  id: string;
  name: string;
  /** `you` is the person who asks, `brain` the brain itself. */
  is?: "you" | "brain" | undefined;
}
const roomPersonSchema: z.ZodType<RoomPerson, RoomPerson> = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  is: z.enum(["you", "brain"]).optional(),
});

/**
 * - `ready`: they can read and write.
 * - `starting`: soon; ask again.
 * - `left`: they left the room by themselves.
 * - `keys-elsewhere`: another app holds the keys to their messages, so the
 *   room can be read there and not here.
 */
export type RoomAccess = "ready" | "starting" | "left" | "keys-elsewhere";

export interface Room {
  id: string;
  name: string;
  access: RoomAccess;
  people: RoomPerson[];
}
export const roomSchema: z.ZodType<Room, Room> = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  access: z.enum(["ready", "starting", "left", "keys-elsewhere"]),
  people: z.array(roomPersonSchema),
});

export interface RoomMessageView {
  id: string;
  /** A person's id; someone not among the room's people has left it. */
  from: string;
  sentAt: number;
  body:
    | { kind: "text"; text: string; edited?: boolean | undefined }
    | { kind: "file"; name: string }
    | { kind: "removed" }
    /** Its key has not come in; it may be readable later. */
    | { kind: "unreadable" };
}
const roomMessageSchema: z.ZodType<RoomMessageView, RoomMessageView> = z.object(
  {
    id: z.string().min(1),
    from: z.string().min(1),
    sentAt: z.number(),
    body: z.discriminatedUnion("kind", [
      z.object({
        kind: z.literal("text"),
        text: z.string(),
        edited: z.boolean().optional(),
      }),
      z.object({ kind: z.literal("file"), name: z.string() }),
      z.object({ kind: z.literal("removed") }),
      z.object({ kind: z.literal("unreadable") }),
    ]),
  },
);

export interface RoomPageView {
  /** Oldest first. */
  messages: RoomMessageView[];
  /** Where the messages before these are; absent at the room's start. */
  before?: string | undefined;
}
export const roomPageSchema: z.ZodType<RoomPageView, RoomPageView> = z.object({
  messages: z.array(roomMessageSchema),
  before: z.string().optional(),
});

export const ROOM_MESSAGE_MAX_LENGTH = 20_000;

const userId = z.string().min(1);
const roomId = z.string().min(1).max(500);

export interface RoomSendInput {
  roomId: string;
  /** Made once per message: sent again with it, a message arrives once. */
  sendId: string;
  text: string;
}
const sendShape = {
  roomId,
  sendId: z.uuid(),
  text: z.string().trim().min(1).max(ROOM_MESSAGE_MAX_LENGTH),
};
export const roomSendInputSchema: z.ZodType<RoomSendInput, RoomSendInput> =
  z.object(sendShape);

type RoomsRequest = z.ZodType<{ userId: string }, { userId: string }>;
type RoomsAnswer = z.ZodType<{ rooms: Room[] }, { rooms: Room[] }>;
export const roomsListContract: BusContract<
  RoomsRequest,
  RoomsAnswer,
  "request"
> = defineBusContract({
  channel: "rooms:list",
  request: z.object({ userId }),
  response: z.object({ rooms: z.array(roomSchema) }),
  delivery: "request",
});

export interface RoomReadRequest {
  userId: string;
  roomId: string;
  before?: string | undefined;
}
export const roomReadContract: BusContract<
  z.ZodType<RoomReadRequest, RoomReadRequest>,
  typeof roomPageSchema,
  "request"
> = defineBusContract({
  channel: "rooms:read",
  request: z.object({
    userId,
    roomId,
    before: z.string().max(500).optional(),
  }),
  response: roomPageSchema,
  delivery: "request",
});

export type RoomSendRequest = RoomSendInput & { userId: string };
export const roomSendContract: BusContract<
  z.ZodType<RoomSendRequest, RoomSendRequest>,
  z.ZodType<{ messageId: string }, { messageId: string }>,
  "request"
> = defineBusContract({
  channel: "rooms:send",
  request: z.object({ userId, ...sendShape }),
  response: z.object({ messageId: z.string().min(1) }),
  delivery: "request",
});

export interface RoomWaitRequest {
  userId: string;
  roomId: string;
  /** What the last answer gave; without it, the answer comes at once. */
  seen?: string | undefined;
}
/**
 * Answers when the room has something new since `seen`, or after a while
 * with the same `seen`. Take `seen` before reading the room, so nothing falls
 * between the two.
 */
export const roomWaitContract: BusContract<
  z.ZodType<RoomWaitRequest, RoomWaitRequest>,
  z.ZodType<{ seen: string }, { seen: string }>,
  "request"
> = defineBusContract({
  channel: "rooms:wait",
  request: z.object({ userId, roomId, seen: z.string().max(100).optional() }),
  response: z.object({ seen: z.string().min(1) }),
  delivery: "request",
});

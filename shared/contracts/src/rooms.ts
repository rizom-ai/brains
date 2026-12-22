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
  /**
   * How many messages of others are new to them, at most a page; absent
   * where the brain cannot tell.
   */
  unread?: number | undefined;
}
export const roomSchema: z.ZodType<Room, Room> = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  access: z.enum(["ready", "starting", "left", "keys-elsewhere"]),
  people: z.array(roomPersonSchema),
  unread: z.number().int().min(0).optional(),
});

export interface RoomMessageView {
  id: string;
  /** A person's id; someone not among the room's people has left it. */
  from: string;
  sentAt: number;
  /** The message it answers. */
  replyTo?: string | undefined;
  body:
    | { kind: "text"; text: string; edited?: boolean | undefined }
    | {
        kind: "file";
        name: string;
        /** What its sender says it is; absent where they do not. */
        mediaType?: string | undefined;
        bytes?: number | undefined;
      }
    | { kind: "removed" }
    /** Its key has not come in; it may be readable later. */
    | { kind: "unreadable" };
}
const roomMessageSchema: z.ZodType<RoomMessageView, RoomMessageView> = z.object(
  {
    id: z.string().min(1),
    from: z.string().min(1),
    sentAt: z.number(),
    replyTo: z.string().optional(),
    body: z.discriminatedUnion("kind", [
      z.object({
        kind: z.literal("text"),
        text: z.string(),
        edited: z.boolean().optional(),
      }),
      z.object({
        kind: z.literal("file"),
        name: z.string(),
        mediaType: z.string().optional(),
        bytes: z.number().min(0).optional(),
      }),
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
const messageId = z.string().min(1).max(500);

export interface RoomSendInput {
  roomId: string;
  /** Made once per message: sent again with it, a message arrives once. */
  sendId: string;
  text: string;
  /** The ids of the room's people it is meant for. */
  mentions?: string[] | undefined;
  /** The message it answers. */
  replyTo?: string | undefined;
}
const sendShape = {
  roomId,
  sendId: z.uuid(),
  text: z.string().trim().min(1).max(ROOM_MESSAGE_MAX_LENGTH),
  mentions: z.array(z.string().min(1).max(300)).max(100).optional(),
  replyTo: messageId.optional(),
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

/** The largest file in a room: what the homeserver takes unless told otherwise. */
export const ROOM_FILE_MAX_BYTES: number = 24 * 1024 * 1024;

/** The files a page shows in place. Any other could be a page of its own. */
export const ROOM_IMAGE_TYPES: readonly string[] = [
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
];

export interface RoomFile {
  name: string;
  mediaType: string;
  data: Uint8Array<ArrayBuffer>;
}
const fileShape = {
  name: z.string().trim().min(1).max(255),
  mediaType: z.string().max(200),
  data: z
    .instanceof(Uint8Array<ArrayBuffer>)
    .refine(({ byteLength }) => byteLength <= ROOM_FILE_MAX_BYTES),
};
export type RoomFileSendRequest = RoomFile & {
  userId: string;
  roomId: string;
  /** As for a message: sent again with it, the file arrives once. */
  sendId: string;
};
export const roomFileSendContract: BusContract<
  z.ZodType<RoomFileSendRequest, RoomFileSendRequest>,
  z.ZodType<{ messageId: string }, { messageId: string }>,
  "request"
> = defineBusContract({
  channel: "rooms:send-file",
  request: z.object({ userId, roomId, sendId: z.uuid(), ...fileShape }),
  response: z.object({ messageId }),
  delivery: "request",
});

export interface RoomFileRequest {
  userId: string;
  roomId: string;
  messageId: string;
}
/** The file of a message; nothing where it has none, or a larger one. */
export const roomFileContract: BusContract<
  z.ZodType<RoomFileRequest, RoomFileRequest>,
  z.ZodType<{ file?: RoomFile | undefined }, { file?: RoomFile | undefined }>,
  "request"
> = defineBusContract({
  channel: "rooms:file",
  request: z.object({ userId, roomId, messageId }),
  response: z.object({ file: z.object(fileShape).optional() }),
  delivery: "request",
});

export interface RoomSeenInput {
  roomId: string;
  /** The newest message they saw. */
  messageId: string;
}
const seenShape = { roomId, messageId };
export const roomSeenInputSchema: z.ZodType<RoomSeenInput, RoomSeenInput> =
  z.object(seenShape);
export type RoomSeenRequest = RoomSeenInput & { userId: string };
/** They saw the room up to a message, wherever else they read it too. */
export const roomSeenContract: BusContract<
  z.ZodType<RoomSeenRequest, RoomSeenRequest>,
  z.ZodType<{ marked: true }, { marked: true }>,
  "request"
> = defineBusContract({
  channel: "rooms:seen",
  request: z.object({ userId, ...seenShape }),
  response: z.object({ marked: z.literal(true) }),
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

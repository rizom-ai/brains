import { z } from "@brains/utils/zod";
import { defineBusContract, type BusContract } from "./bus-contract";
import { ROOM_FILE_MAX_BYTES, type RoomFile } from "./rooms";

/**
 * A door leads from a room to a channel of another chat app: what is said in
 * either is said in both. Whoever carries the rooms decides what goes over;
 * whoever has the bot in that app reads and writes the channel for it.
 */

export type DoorPlatform = "discord" | "slack";
export const doorPlatformSchema: z.ZodType<DoorPlatform, DoorPlatform> = z.enum(
  ["discord", "slack"],
);
/** What people call each app. */
export const DOOR_PLATFORM_NAMES: Record<DoorPlatform, string> = {
  discord: "Discord",
  slack: "Slack",
};

export interface DoorPlace {
  platform: DoorPlatform;
  channelId: string;
}
const placeShape = {
  platform: doorPlatformSchema,
  channelId: z.string().min(1).max(200),
};

export interface DoorChannel extends DoorPlace {
  name: string;
  /** Whether an admin says that only the team reads it. */
  isTeams: boolean;
}

export interface DoorFile {
  id: string;
  name: string;
  mediaType?: string | undefined;
  bytes: number;
}
/** What somebody said in the channel. */
export interface DoorMessage {
  id: string;
  sentAt: number;
  author: {
    id: string;
    name: string;
    /** Written by the brain's own bot, also under someone's name. */
    isOwn: boolean;
  };
  /** With names where the app has ids. */
  text: string;
  /** Changes with every edit; absent before the first. */
  edited?: string | undefined;
  replyTo?: string | undefined;
  /** Whom it mentions or answers, as the text names them. */
  mentions: { id: string; name: string; isBrain: boolean }[];
  files: DoorFile[];
}
const doorMessageSchema: z.ZodType<DoorMessage, DoorMessage> = z.object({
  id: z.string().min(1),
  sentAt: z.number(),
  author: z.object({
    id: z.string().min(1),
    name: z.string().min(1),
    isOwn: z.boolean(),
  }),
  text: z.string(),
  edited: z.string().optional(),
  replyTo: z.string().optional(),
  mentions: z.array(
    z.object({ id: z.string(), name: z.string(), isBrain: z.boolean() }),
  ),
  files: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      mediaType: z.string().optional(),
      bytes: z.number(),
    }),
  ),
});

/**
 * `closed`: the bot is not in that channel, or it is no longer the team's.
 * Nothing goes over any more. An app out of reach fails the request instead.
 */
export type DoorAnswer<T> = { status: "closed" } | ({ status: "open" } & T);
const closed = z.object({ status: z.literal("closed") });

type Request<T> = z.ZodType<T, T>;

/** The channels the brain's bots are in. */
export const doorChannelsContract: BusContract<
  Request<Record<string, never>>,
  Request<{ channels: DoorChannel[] }>,
  "request"
> = defineBusContract({
  channel: "doors:channels",
  request: z.object({}),
  response: z.object({
    channels: z.array(
      z.object({
        ...placeShape,
        name: z.string().min(1),
        isTeams: z.boolean(),
      }),
    ),
  }),
  delivery: "request",
});

/**
 * `not-allowed`: the bot may not write there under people's names, or not
 * read it back. `missing` is what to give it, in the app's own words.
 */
export type DoorOpenAnswer =
  | DoorAnswer<{ name: string; newest?: string | undefined }>
  | { status: "not-allowed"; missing: string[] };
const missing = z.array(z.string().min(1).max(100)).max(20);
/** Make a channel ready; answers where it is now, so only news goes over. */
export const doorOpenContract: BusContract<
  Request<DoorPlace>,
  Request<DoorOpenAnswer>,
  "request"
> = defineBusContract({
  channel: "doors:open",
  request: z.object(placeShape),
  response: z.discriminatedUnion("status", [
    closed,
    z.object({ status: z.literal("not-allowed"), missing }),
    z.object({
      status: z.literal("open"),
      name: z.string().min(1),
      newest: z.string().optional(),
    }),
  ]),
  delivery: "request",
});

export interface DoorReadRequest extends DoorPlace {
  /** Only what came after it; without it, the newest. */
  after?: string | undefined;
}
/** A page of the channel, oldest first. */
export const doorReadContract: BusContract<
  Request<DoorReadRequest>,
  Request<DoorAnswer<{ messages: DoorMessage[] }>>,
  "request"
> = defineBusContract({
  channel: "doors:read",
  request: z.object({ ...placeShape, after: z.string().optional() }),
  response: z.discriminatedUnion("status", [
    closed,
    z.object({
      status: z.literal("open"),
      messages: z.array(doorMessageSchema),
    }),
  ]),
  delivery: "request",
});

/** One message; without it where it is gone. */
export const doorFindContract: BusContract<
  Request<DoorPlace & { messageId: string }>,
  Request<DoorAnswer<{ message?: DoorMessage | undefined }>>,
  "request"
> = defineBusContract({
  channel: "doors:find",
  request: z.object({ ...placeShape, messageId: z.string().min(1) }),
  response: z.discriminatedUnion("status", [
    closed,
    z.object({
      status: z.literal("open"),
      message: doorMessageSchema.optional(),
    }),
  ]),
  delivery: "request",
});

export interface DoorWords {
  /** Whose name it carries; without it, it is the bot's own. */
  as?: string | undefined;
  text: string;
  /** What it answers in the channel, and what that said. */
  answers?: { messageId: string; name: string; text: string } | undefined;
  /** People of the app the text names, who then hear of it. */
  mentions: { id: string; name: string }[];
}
const wordsShape = {
  as: z.string().min(1).optional(),
  text: z.string(),
  answers: z
    .object({ messageId: z.string(), name: z.string(), text: z.string() })
    .optional(),
  mentions: z.array(z.object({ id: z.string(), name: z.string() })),
};
const fileSchema: z.ZodType<RoomFile, RoomFile> = z.object({
  name: z.string().min(1),
  mediaType: z.string(),
  data: z
    .instanceof(Uint8Array<ArrayBuffer>)
    .refine(({ byteLength }) => byteLength <= ROOM_FILE_MAX_BYTES),
});
const written = z.discriminatedUnion("status", [
  closed,
  z.object({ status: z.literal("open"), messageIds: z.array(z.string()) }),
]);

export interface DoorWriteRequest extends DoorPlace, DoorWords {
  file?: RoomFile | undefined;
  /** How many of the messages it becomes are there already. */
  sent?: number | undefined;
}
export interface DoorWritten {
  /** Those written now, in order. */
  messageIds: string[];
  /** Whether that was the rest of it; if not, ask again for what is left. */
  isAll: boolean;
}
/** Say something in the channel; a long text becomes several messages. */
export const doorWriteContract: BusContract<
  Request<DoorWriteRequest>,
  Request<DoorAnswer<DoorWritten>>,
  "request"
> = defineBusContract({
  channel: "doors:write",
  request: z.object({
    ...placeShape,
    ...wordsShape,
    file: fileSchema.optional(),
    sent: z.number().int().min(0).optional(),
  }),
  response: z.discriminatedUnion("status", [
    closed,
    z.object({
      status: z.literal("open"),
      messageIds: z.array(z.string()),
      isAll: z.boolean(),
    }),
  ]),
  delivery: "request",
});

/** Put other words in the place of what was written; answers where it is now. */
export const doorEditContract: BusContract<
  Request<DoorPlace & DoorWords & { messageIds: string[] }>,
  Request<DoorAnswer<{ messageIds: string[] }>>,
  "request"
> = defineBusContract({
  channel: "doors:edit",
  request: z.object({
    ...placeShape,
    ...wordsShape,
    messageIds: z.array(z.string()).min(1),
  }),
  response: written,
  delivery: "request",
});

/** Take back what was written; what is gone already is no failure. */
export const doorDeleteContract: BusContract<
  Request<DoorPlace & { as?: string | undefined; messageIds: string[] }>,
  Request<DoorAnswer<{ messageIds: string[] }>>,
  "request"
> = defineBusContract({
  channel: "doors:delete",
  request: z.object({
    ...placeShape,
    as: z.string().min(1).optional(),
    messageIds: z.array(z.string()),
  }),
  response: written,
  delivery: "request",
});

/** The file of a message; nothing where it is gone or too large. */
export const doorFileContract: BusContract<
  Request<DoorPlace & { messageId: string; fileId: string }>,
  Request<DoorAnswer<{ file?: RoomFile | undefined }>>,
  "request"
> = defineBusContract({
  channel: "doors:file",
  request: z.object({
    ...placeShape,
    messageId: z.string().min(1),
    fileId: z.string().min(1),
  }),
  response: z.discriminatedUnion("status", [
    closed,
    z.object({ status: z.literal("open"), file: fileSchema.optional() }),
  ]),
  delivery: "request",
});

/** Take what these messages of a room said out of what the brain remembers. */
export const roomForgetContract: BusContract<
  Request<{ messageIds: string[] }>,
  Request<{ forgotten: number }>,
  "request"
> = defineBusContract({
  channel: "rooms:forget",
  request: z.object({ messageIds: z.array(z.string().min(1)) }),
  response: z.object({ forgotten: z.number().int().min(0) }),
  delivery: "request",
});

/**
 * Something happened in a channel. Answers whether it is a room's: then what
 * is said there is answered in the room, and the bot leaves it alone.
 */
export const doorNewsContract: BusContract<
  Request<DoorPlace & { changed?: string[] | undefined }>,
  Request<{ connected: boolean }>,
  "request"
> = defineBusContract({
  channel: "doors:news",
  request: z.object({
    ...placeShape,
    /** Messages that were edited or deleted. */
    changed: z.array(z.string()).optional(),
  }),
  response: z.object({ connected: z.boolean() }),
  delivery: "request",
});

const roomId = z.string().min(1).max(500);
const userId = z.string().min(1);

/** Someone who wrote in the room from the other app. */
export interface DoorPerson {
  id: string;
  name: string;
  /** The person here whose account there it is, if anyone's. */
  linkedTo?: string | undefined;
  /** They asked the brain to have their messages removed. */
  hasAsked: boolean;
  /** How many messages of theirs the room has. */
  messages: number;
}
export interface RoomDoorView {
  /**
   * - `open`: what is said goes both ways.
   * - `stopped`: by the brain, since more than the team can read along.
   * - `ended`: disconnected, with messages from there still in the room.
   */
  state: "open" | "stopped" | "ended";
  platform: DoorPlatform;
  /** The name of the channel. */
  channel: string;
  people: DoorPerson[];
}
export interface RoomDoorsView {
  door?: RoomDoorView | undefined;
  /** Where a door could lead; none while one is open. */
  channels: (DoorChannel & { isTaken: boolean })[];
  /** Why this room can have none, if it cannot. */
  shut?: "no-brain" | "outsiders" | undefined;
}
/** The door of a room, for an admin who is in it. */
export const roomDoorsContract: BusContract<
  Request<{ userId: string; roomId: string }>,
  Request<RoomDoorsView>,
  "request"
> = defineBusContract({
  channel: "rooms:doors",
  request: z.object({ userId, roomId }),
  response: z.object({
    door: z
      .object({
        state: z.enum(["open", "stopped", "ended"]),
        platform: doorPlatformSchema,
        channel: z.string(),
        people: z.array(
          z.object({
            id: z.string(),
            name: z.string(),
            linkedTo: z.string().optional(),
            hasAsked: z.boolean(),
            messages: z.number().int().min(0),
          }),
        ),
      })
      .optional(),
    channels: z.array(
      z.object({
        ...placeShape,
        name: z.string(),
        isTeams: z.boolean(),
        isTaken: z.boolean(),
      }),
    ),
    shut: z.enum(["no-brain", "outsiders"]).optional(),
  }),
  delivery: "request",
});

export type RoomDoorChange =
  | ({ kind: "connect" } & DoorPlace)
  /** What came from there stays in the room, or all of it goes. */
  | { kind: "disconnect"; keep: boolean }
  /** Everything one person wrote there. */
  | { kind: "remove-person"; person: string }
  /** That account there is this person's, who has the Matrix account here. */
  | { kind: "link-person"; person: string; account: string };
export interface RoomDoorChangeInput {
  roomId: string;
  change: RoomDoorChange;
}
const changeShape = {
  roomId,
  change: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("connect"), ...placeShape }),
    z.object({ kind: z.literal("disconnect"), keep: z.boolean() }),
    z.object({
      kind: z.literal("link-person"),
      person: z.string().min(1).max(200),
      account: z.string().min(1).max(500),
    }),
    z.object({
      kind: z.literal("remove-person"),
      person: z.string().min(1).max(200),
    }),
  ]),
};
export const roomDoorChangeInputSchema: z.ZodType<
  RoomDoorChangeInput,
  RoomDoorChangeInput
> = z.object(changeShape);
/**
 * - `not-allowed`: the bot may not write there under people's names.
 * - `closed`: it is not the team's channel, or already leads to a room.
 * - `partly`: some messages could not be removed yet; ask again.
 */
export type RoomDoorOutcome = "done" | "not-allowed" | "closed" | "partly";
export interface RoomDoorChanged {
  outcome: RoomDoorOutcome;
  /** What the bot is not allowed, in the other app's own words. */
  missing?: string[] | undefined;
}
export const roomDoorChangeContract: BusContract<
  Request<RoomDoorChangeInput & { userId: string }>,
  Request<RoomDoorChanged>,
  "request"
> = defineBusContract({
  channel: "rooms:change-door",
  request: z.object({ userId, ...changeShape }),
  response: z.object({
    outcome: z.enum(["done", "not-allowed", "closed", "partly"]),
    missing: missing.optional(),
  }),
  delivery: "request",
});

/** Someone who writes from a connected channel, as that app knows them. */
export interface DoorSpeaker extends DoorPlace {
  person: string;
}
/**
 * Who a door's account in a room speaks for, while the channel is connected.
 * What they may do is what they may do in that channel.
 */
export const doorSpeakerContract: BusContract<
  Request<{ roomId: string; account: string }>,
  Request<{ speaker?: DoorSpeaker | undefined }>,
  "request"
> = defineBusContract({
  channel: "rooms:door-speaker",
  request: z.object({ roomId, account: z.string().min(1) }),
  response: z.object({
    speaker: z.object({ ...placeShape, person: z.string().min(1) }).optional(),
  }),
  delivery: "request",
});

/**
 * On what the brain says in a room: the message it answers. No Matrix app
 * shows it; a door puts the answer where the question was asked.
 */
export const ROOM_ANSWER_MARK = "ai.rizom.answers";

/** Marks a room's message as one that came through a door. */
export const ROOM_DOOR_MARK = "ai.rizom.door";
export interface RoomDoorMark {
  platform: DoorPlatform;
  /** What its writer is called there. */
  name: string;
  /** Not something anyone said, but what became of the door. */
  isNote?: boolean | undefined;
}
export const roomDoorMarkSchema: z.ZodType<RoomDoorMark, RoomDoorMark> =
  z.object({
    platform: doorPlatformSchema,
    name: z.string().min(1),
    isNote: z.boolean().optional(),
  });

/**
 * The accounts the brain holds for its doors begin so. The homeserver gives
 * accounts to nobody but the brain and its people, whose names do not begin
 * with an underscore.
 */
export const DOOR_ACCOUNT_PREFIX = "_door_";
/** Whether a Matrix id is a door's by its name; its homeserver still counts. */
export function isDoorAccount(matrixUserId: string): boolean {
  return matrixUserId.startsWith(`@${DOOR_ACCOUNT_PREFIX}`);
}

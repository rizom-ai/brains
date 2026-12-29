import {
  spaceNoticeContentSchema,
  type SpaceNoticeContent,
} from "./space-notice";
import { z } from "@brains/utils/zod";
import { defineBusContract, type BusContract } from "./bus-contract";
import { studioEntryContextRequestSchema } from "./studio-entry-context";

/**
 * Rooms where people talk, as Studio shows them. Whoever carries the rooms
 * answers; the asker knows nothing of how. Every request names the brain's
 * own id of the person who asks, and shows only what that person may read.
 */

export interface RoomPerson {
  /** What messages name their sender by. */
  id: string;
  name: string;
  /**
   * `you` is the person who asks, `brain` the brain itself, and
   * `their-brain` that of another team.
   */
  is?: "you" | "brain" | "their-brain" | undefined;
  /** The other team they are here for, by its id; absent for this one. */
  team?: string | undefined;
}
export const roomPersonSchema: z.ZodType<RoomPerson, RoomPerson> = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  is: z.enum(["you", "brain", "their-brain"]).optional(),
  team: z.string().optional(),
});

/** Another team, with a brain of its own that this one trusts. */
export interface RoomTeam {
  id: string;
  name: string;
}
const roomTeamSchema: z.ZodType<RoomTeam, RoomTeam> = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
});

/**
 * - `ready`: they can read and write.
 * - `starting`: soon; ask again.
 * - `left`: they left the room by themselves.
 * - `keys-elsewhere`: another app holds the keys to their messages, so the
 *   room can be read there and not here.
 * - `over`: their team left it, and they can read what was said until then.
 */
export type RoomAccess =
  "ready" | "starting" | "left" | "keys-elsewhere" | "over";

/**
 * - `team`: everyone on the team, kept in step by the brain.
 * - `room`: some people about something.
 * - `group`: follows who is in a people group.
 * - `person`: one other person, without the brain.
 * - `brain`: the person's ongoing chat with the brain.
 */
export type RoomKind = "team" | "group" | "room" | "person" | "brain";

/** The entry a room is about. */
export interface RoomEntry {
  /** Explicitly chosen when opening a project room, never inferred from an entry. */
  projectPickup?: true | undefined;
  entityType: string;
  entityId: string;
}
export const roomEntrySchema: z.ZodType<RoomEntry, RoomEntry> = z.object({
  projectPickup: z.literal(true).optional(),
  entityType: studioEntryContextRequestSchema.shape.entityType,
  entityId: studioEntryContextRequestSchema.shape.entityId,
});
/** What a room's own state says it is about, as a `RoomEntry`. */
export const ROOM_ENTRY_STATE = "ai.rizom.entry";

/** The channel of another chat app a room is connected to. */
export interface RoomDoorPlate {
  /** What the app is called. */
  app: string;
  channel: string;
}

export interface Room {
  id: string;
  kind: RoomKind;
  /** For a chat with one person or the brain, their name. */
  name: string;
  access: RoomAccess;
  /** Confirmed one-to-one audience, excluding invitations. */
  directRecipient?: string | undefined;
  /** The entry it is about, which not everyone here may still read. */
  about?: RoomEntry | undefined;
  /** Whoever reads this channel reads along, and can write here. */
  door?: RoomDoorPlate | undefined;
  /** The other teams in it, each through its own brain. */
  teams?: RoomTeam[] | undefined;
  /** Everyone who can read it; without the brain where it is left out. */
  people: RoomPerson[];
  /**
   * Personal attention window, newest first: the newest messages of others,
   * and those further back on the page that name the reader. Never a room
   * history count.
   */
  recent?:
    | {
        id: string;
        from: string;
        sentAt: number;
        preview: string;
        mentioned: boolean;
        fresh: boolean;
        replyTo?: string | undefined;
        thread?: string | undefined;
      }[]
    | undefined;
  /** What they wrote themselves in that window, newest first, without its words. */
  own?:
    | {
        id: string;
        sentAt: number;
        thread?: string | undefined;
        replyTo?: string | undefined;
      }[]
    | undefined;
  /** The newest thing said, where the brain can tell. */
  last?: RoomMessageView | undefined;
  /**
   * How many messages of others are new to them, at most a page; absent
   * where the brain cannot tell.
   */
  unread?: number | undefined;
  /** While something is new: how far they read, and the first new message. */
  readTo?: string | undefined;
  firstNew?: string | undefined;
}
export interface RoomMessageView {
  pickup?: SpaceNoticeContent | undefined;
  pickupBefore?: string | undefined;
  id: string;
  /** A person's id; someone not among the room's people has left it. */
  from: string;
  /** Its sender's name, where they are no person of the room. */
  name?: string | undefined;
  /** The app it came from, if it was not written in the room. */
  via?: string | undefined;
  sentAt: number;
  thread?: string | undefined;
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
    /** What happened to the room, rather than what somebody said. */
    | { kind: "note"; text: string }
    /** Its key has not come in; it may be readable later. */
    | { kind: "unreadable" };
}
const roomMessageSchema: z.ZodType<RoomMessageView, RoomMessageView> = z.object(
  {
    id: z.string().min(1),
    from: z.string().min(1),
    pickup: spaceNoticeContentSchema.optional(),
    pickupBefore: z.string().optional(),
    name: z.string().optional(),
    via: z.string().optional(),
    sentAt: z.number(),
    thread: z.string().optional(),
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
      z.object({ kind: z.literal("note"), text: z.string() }),
      z.object({ kind: z.literal("unreadable") }),
    ]),
  },
);

/** The newest messages of a room its list entry is made from. */
export const ROOM_WINDOW = 60;

export const roomSchema: z.ZodType<Room, Room> = z.object({
  id: z.string().min(1),
  kind: z.enum(["team", "group", "room", "person", "brain"]),
  name: z.string().min(1),
  access: z.enum(["ready", "starting", "left", "keys-elsewhere", "over"]),
  directRecipient: z.string().optional(),
  about: roomEntrySchema.optional(),
  door: z.object({ app: z.string(), channel: z.string() }).optional(),
  teams: z.array(roomTeamSchema).optional(),
  people: z.array(roomPersonSchema),
  recent: z
    .array(
      z.object({
        id: z.string(),
        from: z.string(),
        sentAt: z.number(),
        preview: z.string().max(240),
        mentioned: z.boolean(),
        fresh: z.boolean(),
        replyTo: z.string().optional(),
        thread: z.string().optional(),
      }),
    )
    .max(ROOM_WINDOW)
    .optional(),
  own: z
    .array(
      z.object({
        id: z.string(),
        sentAt: z.number(),
        thread: z.string().optional(),
        replyTo: z.string().optional(),
      }),
    )
    .max(ROOM_WINDOW)
    .optional(),
  last: roomMessageSchema.optional(),
  unread: z.number().int().min(0).optional(),
  readTo: z.string().optional(),
  firstNew: z.string().optional(),
});

export interface ProjectNoticeRequest {
  roomId: string;
  messageIds: string[];
  undo?: { by: string; value: string } | undefined;
}
export const projectNoticesContract: BusContract<
  z.ZodType<ProjectNoticeRequest, ProjectNoticeRequest>,
  z.ZodType<
    { id: string; notice: SpaceNoticeContent }[],
    { id: string; notice: SpaceNoticeContent }[]
  >,
  "request"
> = defineBusContract({
  channel: "conversation-memory:project-notices",
  delivery: "request",
  request: z.object({
    roomId: z.string().min(1),
    messageIds: z.array(z.string().min(1)).min(1).max(500),
    undo: z
      .object({ value: z.string().min(1), by: z.string().min(1) })
      .optional(),
  }),
  response: z.array(
    z.object({ id: z.string().min(1), notice: spaceNoticeContentSchema }),
  ),
});

export const ROOM_MARKS: readonly ["👍", "❤️", "🎉", "👀", "✅", "pin"] = [
  "👍",
  "❤️",
  "🎉",
  "👀",
  "✅",
  "pin",
];
export interface RoomMark {
  target: string;
  symbol: (typeof ROOM_MARKS)[number];
  on: boolean;
}
export type RoomMarkEvent = RoomMark & { id: string; from: string };
const markFields = {
  target: z.string().min(1).max(500),
  symbol: z.enum(ROOM_MARKS),
  on: z.boolean(),
};
export const roomMarkSchema: z.ZodType<RoomMark, RoomMark> =
  z.object(markFields);
/** New words for a message on an earlier page. Only its writer can edit one. */
export interface RoomEditView {
  target: string;
  from: string;
  text: string;
}
export interface RoomPageView {
  /** Edits on messages that are not on this page, newest first. */
  edits?: RoomEditView[] | undefined;
  /** Studio reaction and pin changes, newest first. */
  marks?: RoomMarkEvent[] | undefined;
  /** Oldest first. */
  messages: RoomMessageView[];
  /** Where the messages before these are; absent at the room's start. */
  before?: string | undefined;
}
export const roomPageSchema: z.ZodType<RoomPageView, RoomPageView> = z.object({
  edits: z
    .array(
      z.object({
        target: z.string().min(1),
        from: z.string().min(1),
        text: z.string(),
      }),
    )
    .optional(),
  marks: z
    .array(
      z.object({
        ...markFields,
        id: z.string().min(1),
        from: z.string().min(1),
      }),
    )
    .optional(),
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
  /** Resolved by the server against the sender's joined room at send time. */
  audience?: "everyone" | "here" | undefined;
  thread?: string | undefined;
  /** The ids of the room's people it is meant for. */
  mentions?: string[] | undefined;
  /** The message it answers. */
  replyTo?: string | undefined;
}
const sendShape = {
  roomId,
  sendId: z.uuid(),
  text: z.string().trim().min(1).max(ROOM_MESSAGE_MAX_LENGTH),
  audience: z.enum(["everyone", "here"]).optional(),
  mentions: z.array(z.string().min(1).max(300)).max(100).optional(),
  thread: messageId.optional(),
  replyTo: messageId.optional(),
};
export const roomSendInputSchema: z.ZodType<RoomSendInput, RoomSendInput> =
  z.object(sendShape);

type RoomsRequest = z.ZodType<{ userId: string }, { userId: string }>;
export interface RoomsView {
  /** The team's first, then the ones last written in. */
  rooms: Room[];
  /** The others on the team, whom this person can write to or bring in. */
  people: RoomPerson[];
  /** Other teams they can share a room with. */
  teams: RoomTeam[];
  /** To this team, for an admin to answer. */
  invitations: RoomInvitation[];
  /**
   * Why their rooms cannot be told yet; absent when `rooms` is all of them.
   * While it is there, a room that is missing says nothing.
   */
  waitsFor?: "starting" | "keys-elsewhere" | undefined;
}
/** Another team asks this one into a room. */
export interface RoomInvitation {
  roomId: string;
  name: string;
  /** The person there who asks. */
  from: string;
  team: RoomTeam;
}
type RoomsAnswer = z.ZodType<RoomsView, RoomsView>;
export const roomsListContract: BusContract<
  RoomsRequest,
  RoomsAnswer,
  "request"
> = defineBusContract({
  channel: "rooms:list",
  request: z.object({ userId }),
  response: z.object({
    rooms: z.array(roomSchema),
    people: z.array(roomPersonSchema),
    teams: z.array(roomTeamSchema),
    invitations: z.array(
      z.object({
        roomId: z.string().min(1),
        name: z.string().min(1),
        from: z.string().min(1),
        team: roomTeamSchema,
      }),
    ),
    waitsFor: z.enum(["starting", "keys-elsewhere"]).optional(),
  }),
  delivery: "request",
});

export interface RoomInvitationInput {
  roomId: string;
  /** Who of the team comes in, with the brain; nobody declines it. */
  people: string[];
}
const invitationShape = {
  roomId,
  people: z.array(z.string().min(1).max(300)).max(200),
};
export const roomInvitationInputSchema: z.ZodType<
  RoomInvitationInput,
  RoomInvitationInput
> = z.object(invitationShape);
export type RoomInvitationRequest = RoomInvitationInput & { userId: string };
/** Answer another team's invitation, as an admin. */
export const roomInvitationContract: BusContract<
  z.ZodType<RoomInvitationRequest, RoomInvitationRequest>,
  z.ZodType<{ answered: true }, { answered: true }>,
  "request"
> = defineBusContract({
  channel: "rooms:invitation",
  request: z.object({ userId, ...invitationShape }),
  response: z.object({ answered: z.literal(true) }),
  delivery: "request",
});

/** On a message that says what became of the room, not what someone said. */
export const ROOM_NOTE_MARK = "ai.rizom.note";

export interface RoomGroupRequest {
  roomId: string;
  /** Everyone in the room or invited to it, but the brain. */
  present: string[];
}
type RoomGroupAnswer = z.ZodObject<
  {
    groupId: z.ZodOptional<z.ZodString>;
    projectPickupId: z.ZodOptional<z.ZodString>;
    kept: z.ZodBoolean;
    doorAccounts: z.ZodArray<z.ZodString>;
  },
  z.core.$strict
>;
/**
 * The people group a room belongs to, only while everyone in it is in it; and
 * whether the team, a group or a confirmed project keeps the room. Only
 * what is said in those becomes memory. `doorAccounts` are those of the
 * present that stand for a connected channel, which only the team reads, and
 * for people who write from it.
 */
export const roomGroupContract: BusContract<
  z.ZodType<RoomGroupRequest, RoomGroupRequest>,
  RoomGroupAnswer,
  "request"
> = defineBusContract({
  channel: "rooms:group",
  request: z.object({
    roomId: z.string().min(1),
    present: z.array(z.string().min(1)),
  }),
  response: z.strictObject({
    groupId: z.string().min(1).optional(),
    projectPickupId: z.string().min(1).max(512).optional(),
    kept: z.boolean(),
    doorAccounts: z.array(z.string()),
  }),
  delivery: "request",
});

export interface RoomMissedInput {
  roomId: string;
  /** How far they had read; without it, from where they may read. */
  after?: string | undefined;
}
const missedShape = { roomId, after: messageId.optional() };
export const roomMissedInputSchema: z.ZodType<
  RoomMissedInput,
  RoomMissedInput
> = z.object(missedShape);
export interface RoomMissedView {
  /** Whether the brain is in the room; if not, it is told nothing. */
  hasBrain: boolean;
  /** The name of the person who asks, as others write it. */
  you: string;
  /** What was said since, oldest first, by name. */
  said: {
    id?: string | undefined;
    from: string;
    /** Whether the person who asks said it themselves. */
    own?: boolean | undefined;
    sentAt: number;
    text: string;
  }[];
  /** Whether that is everything since. */
  isAll: boolean;
  /**
   * When the oldest event it looked at happened. What was said before that
   * was not looked at, rather than gone. Absent where it looked at nothing.
   */
  reaches?: number | undefined;
}
export type RoomMissedRequest = RoomMissedInput & { userId: string };
/** What was said in a room since they last read it, for the brain to tell. */
export const roomMissedContract: BusContract<
  z.ZodType<RoomMissedRequest, RoomMissedRequest>,
  z.ZodType<RoomMissedView, RoomMissedView>,
  "request"
> = defineBusContract({
  channel: "rooms:missed",
  request: z.object({ userId, ...missedShape }),
  response: z.object({
    hasBrain: z.boolean(),
    you: z.string(),
    said: z.array(
      z.object({
        id: z.string().optional(),
        from: z.string(),
        own: z.boolean().optional(),
        sentAt: z.number(),
        text: z.string(),
      }),
    ),
    isAll: z.boolean(),
    reaches: z.number().optional(),
  }),
  delivery: "request",
});

export const ROOM_NAME_MAX_LENGTH = 100;

const personId = z.string().min(1).max(300);
const personIds = z.array(personId).max(200);
const teamIds = z.array(z.string().min(1).max(253)).max(10).optional();
const someone = ({
  people,
  teams = [],
}: {
  people: string[];
  teams?: string[] | undefined;
}): boolean => people.length + teams.length > 0;

/** What to open: the chat with one person, or a new room. */
export type RoomOpenInput =
  | { kind: "person"; person: string }
  | {
      kind: "room";
      name: string;
      people: string[];
      /** Other teams to invite, who say themselves who comes. */
      teams?: string[] | undefined;
      /** Whether the brain is in it; always, with another team. */
      brain: boolean;
      /** The entry it is about: only who can read that comes in. */
      about?: RoomEntry | undefined;
    };
export const roomOpenInputSchema: z.ZodType<RoomOpenInput, RoomOpenInput> =
  z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("person"), person: personId }),
    z
      .object({
        kind: z.literal("room"),
        name: z.string().trim().min(1).max(ROOM_NAME_MAX_LENGTH),
        people: personIds,
        teams: teamIds,
        brain: z.boolean(),
        about: roomEntrySchema.optional(),
      })
      .refine(someone)
      // An entry is this brain's, and others cannot read it.
      .refine(({ about, teams }) => !about || !teams?.length),
  ]);
export interface RoomOpenRequest {
  userId: string;
  open: RoomOpenInput;
}
export interface RoomInvitedView {
  /** The teams whose brain could not be reached. */
  unreached: string[];
}
export type RoomOpenedView = RoomInvitedView & { roomId: string };
/** The chat two people already have is opened again, not made twice. */
export const roomOpenContract: BusContract<
  z.ZodType<RoomOpenRequest, RoomOpenRequest>,
  z.ZodType<RoomOpenedView, RoomOpenedView>,
  "request"
> = defineBusContract({
  channel: "rooms:open",
  request: z.object({ userId, open: roomOpenInputSchema }),
  response: z.object({
    roomId: z.string().min(1),
    unreached: z.array(z.string()),
  }),
  delivery: "request",
});

export interface RoomReadersView {
  /** The others on the team who can read the entry. */
  people: RoomPerson[];
  /** Whether the brain can read it where the team reads along. */
  brainReads: boolean;
}
export interface RoomReadersRequest {
  userId: string;
  about: RoomEntry;
}
/** Who can be in a room about an entry the asker can read. */
export const roomReadersContract: BusContract<
  z.ZodType<RoomReadersRequest, RoomReadersRequest>,
  z.ZodType<RoomReadersView, RoomReadersView>,
  "request"
> = defineBusContract({
  channel: "rooms:readers",
  request: z.object({ userId, about: roomEntrySchema }),
  response: z.object({
    people: z.array(roomPersonSchema),
    brainReads: z.boolean(),
  }),
  delivery: "request",
});

export interface RoomAddInput {
  roomId: string;
  people: string[];
  teams?: string[] | undefined;
}
const addShape = { roomId, people: personIds, teams: teamIds };
export const roomAddInputSchema: z.ZodType<RoomAddInput, RoomAddInput> = z
  .object(addShape)
  .refine(someone);
export type RoomAddRequest = RoomAddInput & { userId: string };
/** Bring people into a room. They read it from then on, not from before. */
export const roomAddContract: BusContract<
  z.ZodType<RoomAddRequest, RoomAddRequest>,
  z.ZodType<RoomInvitedView, RoomInvitedView>,
  "request"
> = defineBusContract({
  channel: "rooms:add",
  request: z.object({ userId, ...addShape }).refine(someone),
  response: z.object({ unreached: z.array(z.string()) }),
  delivery: "request",
});

export interface RoomLeaveInput {
  roomId: string;
  /** With everyone of the team and the brain, as an admin. */
  withTeam?: boolean | undefined;
}
const leaveShape = { roomId, withTeam: z.boolean().optional() };
export const roomLeaveInputSchema: z.ZodType<RoomLeaveInput, RoomLeaveInput> =
  z.object(leaveShape);
export type RoomLeaveRequest = RoomLeaveInput & { userId: string };
export const roomLeaveContract: BusContract<
  z.ZodType<RoomLeaveRequest, RoomLeaveRequest>,
  z.ZodType<{ left: true }, { left: true }>,
  "request"
> = defineBusContract({
  channel: "rooms:leave",
  request: z.object({ userId, ...leaveShape }),
  response: z.object({ left: z.literal(true) }),
  delivery: "request",
});

/** Take back what another team was asked and did not answer yet. */
export interface RoomWithdrawInput {
  roomId: string;
  teamId: string;
}
const withdrawShape = { roomId, teamId: z.string().min(1).max(255) };
export const roomWithdrawInputSchema: z.ZodType<
  RoomWithdrawInput,
  RoomWithdrawInput
> = z.object(withdrawShape);
export type RoomWithdrawRequest = RoomWithdrawInput & { userId: string };
export const roomWithdrawContract: BusContract<
  z.ZodType<RoomWithdrawRequest, RoomWithdrawRequest>,
  z.ZodType<{ withdrawn: true }, { withdrawn: true }>,
  "request"
> = defineBusContract({
  channel: "rooms:withdraw",
  request: z.object({ userId, ...withdrawShape }),
  response: z.object({ withdrawn: z.literal(true) }),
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

export interface RoomMarkInput {
  roomId: string;
  sendId: string;
  mark: RoomMark;
}
const markShape = { roomId, sendId: z.uuid(), mark: roomMarkSchema };
export const roomMarkContract: BusContract<
  z.ZodType<
    RoomMarkInput & { userId: string },
    RoomMarkInput & { userId: string }
  >,
  z.ZodType<{ messageId: string }, { messageId: string }>,
  "request"
> = defineBusContract({
  channel: "rooms:mark",
  request: z.object({ userId, ...markShape }),
  response: z.object({ messageId: z.string().min(1) }),
  delivery: "request",
});
export type RoomSendRequest = RoomSendInput & {
  userId: string;
  directRecipient?: string | undefined;
};
export interface SelectedReplyRequest {
  userId: string;
  roomId: string;
  recipient: string;
  receipt: string;
  messageId: string;
}
/** Only after an explicit private selection. Never a room page. */
export const selectedReplyContract: BusContract<
  z.ZodType<SelectedReplyRequest, SelectedReplyRequest>,
  z.ZodType<{ text: string } | null, { text: string } | null>,
  "request"
> = defineBusContract({
  channel: "rooms:selected-reply",
  delivery: "request",
  request: z.strictObject({
    userId,
    roomId,
    recipient: messageId,
    receipt: messageId,
    messageId,
  }),
  response: z.strictObject({ text: z.string().min(1).max(8000) }).nullable(),
});
export const roomSendContract: BusContract<
  z.ZodType<RoomSendRequest, RoomSendRequest>,
  z.ZodType<{ messageId: string }, { messageId: string }>,
  "request"
> = defineBusContract({
  channel: "rooms:send",
  request: z.object({
    userId,
    directRecipient: z.string().min(1).optional(),
    ...sendShape,
  }),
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

const liveFields = {
  status: z.enum(["active", "away"]).optional(),
  typing: z.literal(true).optional(),
  read: messageId.optional(),
};
const activityShape = {
  roomId,
  expectedPerson: z.string().min(1).max(300),
  update: z.object({ tab: z.uuid(), ...liveFields }).optional(),
};
export interface RoomActivityState {
  status?: "active" | "away" | undefined;
  typing?: true | undefined;
  read?: string | undefined;
}
export type RoomActivityView = RoomActivityState & { id: string };
export interface RoomActivityInput {
  roomId: string;
  expectedPerson: string;
  /** Omit to observe. An empty tab update withdraws all its signals. */
  update?: (RoomActivityState & { tab: string }) | undefined;
}
export const roomActivityInputSchema: z.ZodType<
  RoomActivityInput,
  RoomActivityInput
> = z.object(activityShape);
export const roomActivityContract: BusContract<
  z.ZodType<
    RoomActivityInput & { userId: string },
    RoomActivityInput & { userId: string }
  >,
  z.ZodType<RoomActivityView[], RoomActivityView[]>,
  "request"
> = defineBusContract({
  channel: "rooms:activity",
  request: z.object({ userId, ...activityShape }),
  response: z.array(z.object({ id: z.string().min(1), ...liveFields })),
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

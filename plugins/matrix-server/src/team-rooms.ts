import {
  encryptMatrixMedia,
  type MatrixMediaSource,
} from "@brains/utils/matrix-media";
import { ROOM_FILE_MAX_BYTES } from "@brains/contracts";
import type {
  Room,
  RoomFile,
  RoomFileRequest,
  RoomFileSendRequest,
  RoomMessageView,
  RoomPageView,
  RoomPerson,
  RoomReadRequest,
  RoomSeenRequest,
  RoomSendRequest,
  RoomWaitRequest,
} from "@brains/contracts";
import { z } from "@brains/utils/zod";
import type { DeviceProcess } from "./devices/device-client";
import type { RoomMessage } from "./devices/protocol";

/** The team's room, as the brain last put it in step with its people. */
export interface Team {
  roomId: string;
  /** The Matrix ids that left it, or declined, by themselves. */
  left: readonly string[];
  people: { userId: string; name: string; accounts: string[] }[];
}

export interface RoomAccount {
  matrixUserId: string;
  access: "ready" | "starting" | "keys-elsewhere";
}

export interface TeamRoomsDeps {
  brain(): RoomPerson;
  /** Nothing until the room was first seen to. */
  team(): Team | undefined;
  /** The person's account here, and whether the brain can read with it. */
  account(userId: string): Promise<RoomAccount | undefined>;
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

const ROOM_NAME = "Everyone";
const PAGE_SIZE = 50;
/** Well under the time after which a proxy gives up on a silent request. */
const WAIT_MS = 25_000;
const LINGER_MS = 60_000;
const RETRY_MS = 1_000;

/**
 * The team's room for the people of this brain. Everything goes through the
 * asker's own device, so the homeserver decides what they may read, and what
 * they write is theirs.
 */
export class TeamRooms {
  private readonly deps: TeamRoomsDeps;
  private readonly feeds = new Map<string, RoomFeed>();

  constructor(deps: TeamRoomsDeps) {
    this.deps = deps;
  }

  /** How many people's rooms are followed now. */
  get following(): number {
    return this.feeds.size;
  }

  async list(userId: string): Promise<Room[]> {
    const team = this.deps.team();
    const asker = team?.people.find((person) => person.userId === userId);
    if (!team || !asker) return [];
    const account = await this.deps.account(userId);
    const access = account?.access ?? "starting";
    const left = account && team.left.includes(account.matrixUserId);
    const unread =
      account && access === "ready" && !left
        ? await this.unread(userId, account.matrixUserId, team)
        : undefined;
    const brain = this.deps.brain();
    return [
      {
        id: team.roomId,
        name: ROOM_NAME,
        access: left && access !== "keys-elsewhere" ? "left" : access,
        ...(unread !== undefined && { unread }),
        people: [
          { ...brain, is: "brain" },
          ...team.people.flatMap((person): RoomPerson[] => {
            const [id] = person.accounts;
            if (id === undefined) return [];
            const you = person.userId === userId && { is: "you" as const };
            return [{ id, name: person.name, ...you }];
          }),
        ],
      },
    ];
  }

  async read({
    userId,
    roomId,
    before,
  }: RoomReadRequest): Promise<RoomPageView> {
    const { matrixUserId, team } = await this.enter(userId, roomId);
    const page = await this.deps.devices.read({
      matrixUserId,
      roomId,
      limit: PAGE_SIZE,
      before,
    });
    const messages = messagesOf(page.messages, team);
    // A page of nothing but people coming and going shows nothing.
    return messages.length === 0 && page.before
      ? this.read({ userId, roomId, before: page.before })
      : { messages, before: page.before };
  }

  async send(input: RoomSendRequest): Promise<string> {
    const { userId, roomId, sendId, text, mentions = [], replyTo } = input;
    const { matrixUserId, team } = await this.enter(userId, roomId);
    const brain = this.deps.brain().id;
    const mentioned = mentions.flatMap(
      (id) =>
        team.people.find(({ accounts }) => accounts.includes(id))?.accounts ??
        (id === brain ? [id] : []),
    );
    return this.deps.devices.send({
      matrixUserId,
      roomId,
      transactionId: `studio-${sendId}`,
      type: "m.room.message",
      content: {
        msgtype: "m.text",
        body: text,
        // Also when there is nobody: without it, apps guess from the text.
        "m.mentions": mentioned.length > 0 ? { user_ids: mentioned } : {},
        ...(replyTo && {
          "m.relates_to": { "m.in_reply_to": { event_id: replyTo } },
        }),
      },
    });
  }

  async sendFile(input: RoomFileSendRequest): Promise<string> {
    const { userId, roomId, sendId, name, mediaType, data } = input;
    const { matrixUserId } = await this.enter(userId, roomId);
    const sealed = await encryptMatrixMedia(data);
    const url = await this.deps.media.upload(userId, sealed.data);
    return this.deps.devices.send({
      matrixUserId,
      roomId,
      transactionId: `studio-${sendId}`,
      type: "m.room.message",
      content: {
        msgtype: fileType(mediaType),
        body: name,
        filename: name,
        info: { mimetype: mediaType, size: data.byteLength },
        file: { ...sealed.file, url },
        "m.mentions": {},
      },
    });
  }

  /** Nothing for a message without a file, or with one that is too large. */
  async file({
    userId,
    roomId,
    messageId,
  }: RoomFileRequest): Promise<RoomFile | undefined> {
    const { matrixUserId } = await this.enter(userId, roomId);
    const message = await this.deps.devices.find({
      matrixUserId,
      roomId,
      eventId: messageId,
    });
    const file = fileOf(message);
    if (!file || (file.view.bytes ?? 0) > ROOM_FILE_MAX_BYTES) return undefined;
    const { name, mediaType = "application/octet-stream" } = file.view;
    const data = await this.deps.media.download(userId, file.source);
    return { name, mediaType, data };
  }

  async seen({ userId, roomId, messageId }: RoomSeenRequest): Promise<void> {
    await this.enter(userId, roomId);
    await this.deps.readMark.set(userId, roomId, messageId);
  }

  /** What others said since they last looked or wrote, at most a page. */
  private async unread(
    userId: string,
    matrixUserId: string,
    team: Team,
  ): Promise<number | undefined> {
    const { devices, readMark } = this.deps;
    const { roomId } = team;
    try {
      const [mark, page] = await Promise.all([
        readMark.get(userId, roomId),
        devices.read({ matrixUserId, roomId, limit: PAGE_SIZE }),
      ]);
      const own =
        team.people.find((person) => person.userId === userId)?.accounts ?? [];
      const read = page.messages.findIndex(
        ({ eventId, sender }) => eventId === mark || own.includes(sender),
      );
      const since = read < 0 ? page.messages : page.messages.slice(0, read);
      return messagesOf(since, team).length;
    } catch {
      // Opening the room says why it cannot be reached; the list is still
      // worth showing without a count.
      return undefined;
    }
  }

  async wait({ userId, roomId, seen }: RoomWaitRequest): Promise<string> {
    const { matrixUserId } = await this.enter(userId, roomId);
    const key = JSON.stringify([matrixUserId, roomId]);
    const { devices, lingerMs = LINGER_MS, retryMs = RETRY_MS } = this.deps;
    const feed =
      this.feeds.get(key) ??
      new RoomFeed({
        follow: (signal): AsyncIterable<unknown> =>
          devices.watch({ matrixUserId, roomId }, signal),
        lingerMs,
        retryMs,
        stopped: (): void => void this.feeds.delete(key),
      });
    this.feeds.set(key, feed);
    return feed.wait(seen, this.deps.waitMs ?? WAIT_MS);
  }

  /** The room as this person may use it; any other room is not theirs here. */
  private async enter(
    userId: string,
    roomId: string,
  ): Promise<{ matrixUserId: string; team: Team }> {
    const team = this.deps.team();
    const isMember = team?.people.some((person) => person.userId === userId);
    const account =
      team?.roomId === roomId && isMember
        ? await this.deps.account(userId)
        : undefined;
    if (!team || !account) throw new Error("This room is not open to you");
    return { matrixUserId: account.matrixUserId, team };
  }
}

/** Counts the news of one room for one person, while someone asks for it. */
class RoomFeed {
  private readonly id = crypto.randomUUID();
  private readonly options: {
    follow(signal: AbortSignal): AsyncIterable<unknown>;
    lingerMs: number;
    retryMs: number;
    stopped(): void;
  };
  private readonly stopping = new AbortController();
  private readonly waiting = new Set<() => void>();
  private count = 0;
  private linger: ReturnType<typeof setTimeout> | undefined;

  constructor(options: RoomFeed["options"]) {
    this.options = options;
    void this.follow();
  }

  /** Another feed's `seen` counts as old: what came in between is unknown. */
  async wait(seen: string | undefined, limitMs: number): Promise<string> {
    clearTimeout(this.linger);
    if (seen === this.seen) {
      const news = Promise.withResolvers<void>();
      const timer = setTimeout(news.resolve, limitMs);
      this.waiting.add(news.resolve);
      await news.promise;
      clearTimeout(timer);
      this.waiting.delete(news.resolve);
    }
    if (this.waiting.size === 0) {
      clearTimeout(this.linger);
      this.linger = setTimeout(() => {
        this.options.stopped();
        this.stopping.abort();
      }, this.options.lingerMs);
      this.linger.unref();
    }
    return this.seen;
  }

  private get seen(): string {
    return `${this.id}:${this.count}`;
  }

  private async follow(): Promise<void> {
    const { signal } = this.stopping;
    try {
      for await (const _ of this.options.follow(signal)) this.tell();
    } catch {
      // The devices are away; health says so if they stay away.
    }
    if (signal.aborted) return;
    await Bun.sleep(this.options.retryMs);
    // What came while nobody followed is news too.
    this.tell();
    return this.follow();
  }

  private tell(): void {
    this.count += 1;
    for (const wake of this.waiting) wake();
  }
}

const contentSchema = z.object({
  msgtype: z.string().optional(),
  body: z.string().optional(),
  filename: z.string().optional().catch(undefined),
  url: z.string().optional().catch(undefined),
  file: z.looseObject({ url: z.string() }).optional().catch(undefined),
  info: z
    .object({
      mimetype: z.string().optional().catch(undefined),
      size: z.number().min(0).optional().catch(undefined),
    })
    .optional()
    .catch(undefined),
  "m.new_content": z.object({ body: z.string() }).optional().catch(undefined),
  "m.relates_to": z
    .object({
      rel_type: z.string().optional(),
      event_id: z.string().optional(),
      "m.in_reply_to": z.object({ event_id: z.string() }).optional(),
    })
    .optional()
    .catch(undefined),
});
const FILE_TYPES = ["m.file", "m.image", "m.video", "m.audio"];

function fileType(mediaType: string): string {
  const [kind] = mediaType.split("/");
  const type = `m.${kind}`;
  return FILE_TYPES.includes(type) ? type : "m.file";
}

/** A name from someone else's app, cut short without half a character. */
function fileName(name = ""): string {
  return Buffer.from(name.trim().slice(0, 255)).toString() || "file";
}

/** The file a message carries: what to show of it, and where it is kept. */
function fileOf({ type, content }: RoomMessage):
  | {
      view: Extract<RoomMessageView["body"], { kind: "file" }>;
      source: MatrixMediaSource;
    }
  | undefined {
  const { data } = contentSchema.safeParse(content);
  if (type !== "m.room.message" || !FILE_TYPES.includes(data?.msgtype ?? "")) {
    return undefined;
  }
  const { mimetype, size } = data?.info ?? {};
  return {
    view: {
      kind: "file",
      // Beside a file name, the body is what the sender says about it.
      name: fileName(data?.filename ?? data?.body),
      ...(mimetype && { mediaType: mimetype.slice(0, 200) }),
      ...(size !== undefined && { bytes: size }),
    },
    source: {
      url: data?.file?.url ?? data?.url ?? "",
      ...(data?.file && { file: data.file }),
    },
  };
}

/** A page of the homeserver's, newest first, as people read it. */
function messagesOf(page: RoomMessage[], team: Team): RoomMessageView[] {
  const from = (sender: string): string =>
    team.people.find(({ accounts }) => accounts.includes(sender))
      ?.accounts[0] ?? sender;
  const edits = new Map<string, string>();
  const shown = page.flatMap((message): RoomMessageView[] => {
    const { eventId: id, sender, sentAt, type } = message;
    const view = (
      body: RoomMessageView["body"],
      replyTo?: string,
    ): RoomMessageView[] => [
      { id, from: from(sender), sentAt, body, ...(replyTo && { replyTo }) },
    ];
    if (type === "m.room.encrypted") return view({ kind: "unreadable" });
    if (type !== "m.room.message") return [];
    const { data } = contentSchema.safeParse(message.content);
    const relation = data?.["m.relates_to"];
    if (data && relation?.rel_type === "m.replace") {
      const text = data["m.new_content"]?.body;
      const target = relation.event_id;
      // The page starts with the newest, and that edit counts.
      if (text !== undefined && target && !edits.has(`${sender} ${target}`)) {
        edits.set(`${sender} ${target}`, text);
      }
      return [];
    }
    if (data?.body === undefined) return view({ kind: "removed" });
    const file = fileOf(message);
    if (file) return view(file.view);
    // Only its writer can edit a message.
    const edit = edits.get(`${sender} ${id}`);
    const answers =
      relation?.rel_type === undefined
        ? relation?.["m.in_reply_to"]?.event_id
        : undefined;
    const text = edit ?? data.body;
    return view(
      {
        kind: "text",
        // Older apps begin an answer with a copy of what it answers.
        text: answers ? text.replace(/^(?:>.*\n)+\n?/, "") : text,
        ...(edit !== undefined && { edited: true }),
      },
      answers,
    );
  });
  return shown.reverse();
}

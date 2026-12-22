import type {
  Room,
  RoomMessageView,
  RoomPageView,
  RoomPerson,
  RoomReadRequest,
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
  devices: Pick<DeviceProcess, "send" | "read" | "watch">;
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
    const brain = this.deps.brain();
    return [
      {
        id: team.roomId,
        name: ROOM_NAME,
        access: left && access !== "keys-elsewhere" ? "left" : access,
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
    const { userId, roomId, sendId, text } = input;
    const { matrixUserId } = await this.enter(userId, roomId);
    return this.deps.devices.send({
      matrixUserId,
      roomId,
      transactionId: `studio-${sendId}`,
      type: "m.room.message",
      content: { msgtype: "m.text", body: text },
    });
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
  "m.new_content": z.object({ body: z.string() }).optional().catch(undefined),
  "m.relates_to": z
    .object({
      rel_type: z.string().optional(),
      event_id: z.string().optional(),
    })
    .optional()
    .catch(undefined),
});
const FILE_TYPES = ["m.file", "m.image", "m.video", "m.audio"];

/** A page of the homeserver's, newest first, as people read it. */
function messagesOf(page: RoomMessage[], team: Team): RoomMessageView[] {
  const from = (sender: string): string =>
    team.people.find(({ accounts }) => accounts.includes(sender))
      ?.accounts[0] ?? sender;
  const edits = new Map<string, string>();
  const shown = page.flatMap((message): RoomMessageView[] => {
    const { eventId: id, sender, sentAt, type } = message;
    const view = (body: RoomMessageView["body"]): RoomMessageView[] => [
      { id, from: from(sender), sentAt, body },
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
    if (FILE_TYPES.includes(data.msgtype ?? "")) {
      return view({ kind: "file", name: data.body });
    }
    // Only its writer can edit a message.
    const edit = edits.get(`${sender} ${id}`);
    return view(
      edit === undefined
        ? { kind: "text", text: data.body }
        : { kind: "text", text: edit, edited: true },
    );
  });
  return shown.reverse();
}

import {
  doorPlatformSchema,
  type DoorPlace,
  type DoorPlatform,
} from "@brains/contracts";
import { writeStored } from "@brains/utils/write-stored";
import { z } from "@brains/utils/zod";
import { claimSchema, type Claim, type ClaimStore } from "../claim";
import { storedValue } from "../stored-value";
import { channelAccount } from "./door-accounts";
import { doorMachine, type DoorState } from "./door-machine";

/** Why the brain stopped a door by itself. */
export type DoorStop = "closed" | "outsiders" | "no-brain";

/** The door of a room. */
export interface Door {
  /** `ended`: disconnected, with messages from there still in the room. */
  state: Exclude<DoorState, "none">;
  platform: DoorPlatform;
  channelId: string;
  /** What the channel is called. */
  channel: string;
  /** The last message of the channel that was seen to. */
  after?: string | undefined;
  /** The last event of the room that was seen to. */
  heard?: string | undefined;
  /** Why it stopped, until the room was told. */
  untold?: DoorStop | undefined;
  /** When the channel was last told that it is missing something. */
  toldMissing?: number | undefined;
}
const doorSchema: z.ZodType<Door, Door> = z.object({
  state: z.enum(["open", "stopped", "ended"]),
  platform: doorPlatformSchema,
  channelId: z.string().min(1),
  channel: z.string().min(1),
  after: z.string().optional(),
  heard: z.string().optional(),
  untold: z.enum(["closed", "outsiders", "no-brain"]).optional(),
  toldMissing: z.number().optional(),
});

/** Someone who wrote from the channel. */
export interface DoorWriter {
  name: string;
  /** Whether the brain holds an account for them. */
  hasAccount: boolean;
  /** Who they are here, if their account there is connected. */
  userId?: string | undefined;
  hasAsked?: boolean | undefined;
}
const writerSchema: z.ZodType<DoorWriter, DoorWriter> = z.object({
  name: z.string().min(1),
  hasAccount: z.boolean(),
  userId: z.string().optional(),
  hasAsked: z.boolean().optional(),
});

/** A message of the channel, as it came into the room. */
export interface CameIn {
  way: "in";
  person: string;
  /** The Matrix account that sent it. */
  sender: string;
  /** Its events; the text, if it has one, is `text`. */
  events: string[];
  text?: string | undefined;
  edited?: string | undefined;
}
/** A message of the room, as it went to the channel. */
export interface WentOut {
  way: "out";
  /** The Matrix account that wrote it. */
  sender: string;
  /** Whose name it carries; the bot's own without it. */
  as?: string | undefined;
  /** When it was first tried, before it could have arrived. */
  startedAt: number;
  /** Absent until all of it is known to have arrived. */
  messages?: string[] | undefined;
  /** What of it arrived, while there is more. */
  partly?: string[] | undefined;
}
const crossingSchema: z.ZodType<CameIn | WentOut, CameIn | WentOut> =
  z.discriminatedUnion("way", [
    z.object({
      way: z.literal("in"),
      person: z.string(),
      sender: z.string(),
      events: z.array(z.string()),
      text: z.string().optional(),
      edited: z.string().optional(),
    }),
    z.object({
      way: z.literal("out"),
      sender: z.string(),
      as: z.string().optional(),
      startedAt: z.number(),
      messages: z.array(z.string()).optional(),
      partly: z.array(z.string()).optional(),
    }),
  ]);
const linkSchema = z.object({ id: z.string() });

interface Rows<T> {
  get(key: string): Promise<T | null>;
  set(key: string, value: T): Promise<void>;
  setIfNotExists(key: string, value: T): Promise<boolean>;
  /** Replace the value only while it still equals `expected`. */
  compareAndSet(key: string, expected: T, value: T): Promise<boolean>;
  delete(key: string): Promise<unknown>;
  /** In key order. */
  list(options?: {
    keyPrefix?: string;
    afterKey?: string;
    limit?: number;
  }): Promise<readonly { key: string; value: T }[]>;
  clear(options: { keyPrefix: string }): Promise<unknown>;
}
export type OpenRows = <T>(options: {
  namespace: string;
  schema: z.ZodType<T, T>;
}) => Rows<T>;

/** Message ids of a channel grow in number; so do these keys. */
const inOrder = (messageId: string): string => messageId.padStart(24, "0");
const PAGE = 500;
/** In the place of the event a message is. */
const NOTICE = "";

/** What the brain keeps of its doors, and which message is which on each side. */
export class DoorStore {
  private readonly doorRows: Rows<Door>;
  private readonly writerRows: Rows<DoorWriter>;
  private readonly crossings: Rows<CameIn | WentOut>;
  private readonly links: Rows<{ id: string }>;
  private readonly claimRows: Rows<Claim>;

  constructor(open: OpenRows) {
    this.doorRows = open({
      namespace: "matrix-server.doors",
      schema: doorSchema,
    });
    this.writerRows = open({
      namespace: "matrix-server.door-writers",
      schema: writerSchema,
    });
    this.crossings = open({
      namespace: "matrix-server.door-crossings",
      schema: crossingSchema,
    });
    this.links = open({
      namespace: "matrix-server.door-links",
      schema: linkSchema,
    });
    this.claimRows = open({
      namespace: "matrix-server.door-claims",
      schema: claimSchema,
    });
  }

  /** By room. */
  async doors(): Promise<ReadonlyMap<string, Door>> {
    const rows = await this.doorRows.list();
    return new Map(rows.map(({ key, value }) => [key, value]));
  }
  door(roomId: string): Promise<Door | null> {
    return this.doorRows.get(roomId);
  }

  /** The claim on connecting a channel, which leads to one room. */
  claimOn({ platform, channelId }: DoorPlace): ClaimStore {
    return storedValue(this.claimRows, channelAccount(platform, channelId));
  }

  /** Open a door in the room; false when it has an open one by now. */
  async openDoor(roomId: string, door: Omit<Door, "state">): Promise<boolean> {
    const kept = storedValue(this.doorRows, roomId);
    const before = await kept.get();
    const state = doorMachine.next(before?.state ?? "none", "connect");
    return (
      state !== undefined &&
      kept.swap(before, doorSchema.parse({ ...door, state }))
    );
  }

  /** The door after that step; undefined when it was not one to take it. */
  moveDoor(
    roomId: string,
    step: "stop" | "disconnect",
    more: Partial<Omit<Door, "state">> = {},
  ): Promise<Door | undefined> {
    return this.changeDoor(roomId, (door) => {
      const state = doorMachine.next(door.state, step);
      return state && doorSchema.parse({ ...door, ...more, state });
    });
  }

  /** Keep more of a door, while it still is as it was and leads there. */
  noteOnDoor(
    roomId: string,
    known: Door,
    more: Partial<Pick<Door, "after" | "heard" | "untold" | "toldMissing">>,
  ): Promise<Door | undefined> {
    return this.changeDoor(roomId, (door) =>
      door.state === known.state &&
      door.platform === known.platform &&
      door.channelId === known.channelId
        ? { ...door, ...more }
        : undefined,
    );
  }

  private async changeDoor(
    roomId: string,
    change: (door: Door) => Door | undefined,
  ): Promise<Door | undefined> {
    const result = await writeStored(this.doorRows, roomId, change);
    return result.outcome === "written" ? result.value : undefined;
  }

  /** Forget a door that is not open, and everything that went through it. */
  async drop(roomId: string): Promise<void> {
    const door = await this.door(roomId);
    if (door && !doorMachine.can(door.state, "drop")) return;
    const keyPrefix = `${roomId}|`;
    await Promise.all(
      [this.writerRows, this.crossings, this.links].map((rows) =>
        rows.clear({ keyPrefix }),
      ),
    );
    await this.doorRows.delete(roomId);
  }

  async writers(
    roomId: string,
  ): Promise<{ person: string; writer: DoorWriter }[]> {
    const keyPrefix = `${roomId}|`;
    return (await this.writerRows.list({ keyPrefix })).map(
      ({ key, value }) => ({
        person: key.slice(keyPrefix.length),
        writer: value,
      }),
    );
  }
  writer(roomId: string, person: string): Promise<DoorWriter | null> {
    return this.writerRows.get(`${roomId}|${person}`);
  }
  /** Someone who was not known yet. */
  async addWriter(
    roomId: string,
    person: string,
    writer: DoorWriter,
  ): Promise<void> {
    await this.writerRows.setIfNotExists(`${roomId}|${person}`, writer);
  }
  /** Change what is known of someone, unless they were removed. */
  async changeWriter(
    roomId: string,
    person: string,
    more: Partial<DoorWriter>,
  ): Promise<void> {
    await writeStored(this.writerRows, `${roomId}|${person}`, (writer) => ({
      ...writer,
      ...more,
    }));
  }
  async dropWriter(roomId: string, person: string): Promise<void> {
    await this.writerRows.delete(`${roomId}|${person}`);
  }

  async cameIn(roomId: string, messageId: string): Promise<CameIn | undefined> {
    const row = await this.crossings.get(`${roomId}|in|${inOrder(messageId)}`);
    return row?.way === "in" ? row : undefined;
  }
  async setCameIn(
    roomId: string,
    messageId: string,
    row: CameIn,
  ): Promise<void> {
    await this.crossings.set(`${roomId}|in|${inOrder(messageId)}`, row);
    await this.link(roomId, messageId, row.events);
  }
  async dropCameIn(
    roomId: string,
    messageId: string,
    { events }: CameIn,
  ): Promise<void> {
    await this.unlink(roomId, [messageId], events);
    await this.crossings.delete(`${roomId}|in|${inOrder(messageId)}`);
  }
  /** What came in, from a message on, oldest first. */
  async allCameIn(
    roomId: string,
    from?: string,
  ): Promise<{ messageId: string; row: CameIn }[]> {
    const keyPrefix = `${roomId}|in|`;
    const page = async (
      afterKey?: string,
    ): Promise<{ messageId: string; row: CameIn }[]> => {
      const rows = await this.crossings.list({
        keyPrefix,
        limit: PAGE,
        ...(afterKey && { afterKey }),
      });
      const found = rows.flatMap(({ key, value }) =>
        value.way === "in"
          ? [
              {
                messageId: key.slice(keyPrefix.length).replace(/^0+/, ""),
                row: value,
              },
            ]
          : [],
      );
      const last = rows.length === PAGE ? rows.at(-1)?.key : undefined;
      return last ? [...found, ...(await page(last))] : found;
    };
    const first = from && (await this.cameIn(roomId, from));
    const after = await page(from && `${keyPrefix}${inOrder(from)}`);
    return first ? [{ messageId: from, row: first }, ...after] : after;
  }

  async wentOut(roomId: string, eventId: string): Promise<WentOut | undefined> {
    const row = await this.crossings.get(`${roomId}|out|${eventId}`);
    return row?.way === "out" ? row : undefined;
  }
  async setWentOut(
    roomId: string,
    eventId: string,
    row: WentOut,
  ): Promise<void> {
    await this.crossings.set(`${roomId}|out|${eventId}`, row);
    const [first, ...more] = row.messages ?? [];
    if (first) await this.link(roomId, first, [eventId]);
    for (const id of more)
      await this.links.set(`${roomId}|message|${id}`, { id: eventId });
  }
  async dropWentOut(
    roomId: string,
    eventId: string,
    { messages = [] }: WentOut,
  ): Promise<void> {
    await this.unlink(roomId, messages, [eventId]);
    await this.crossings.delete(`${roomId}|out|${eventId}`);
  }

  /** The event a message of the channel is in the room. */
  async eventOf(
    roomId: string,
    messageId: string,
  ): Promise<string | undefined> {
    const link = await this.links.get(`${roomId}|message|${messageId}`);
    return link && link.id !== NOTICE ? link.id : undefined;
  }
  /** Whether a message of the channel is one the brain can account for. */
  async isKnown(roomId: string, messageId: string): Promise<boolean> {
    return (await this.links.get(`${roomId}|message|${messageId}`)) !== null;
  }
  /** What the brain said of the door itself, which is nothing of the room. */
  async setNotices(roomId: string, messageIds: string[]): Promise<void> {
    for (const id of messageIds)
      await this.links.set(`${roomId}|message|${id}`, { id: NOTICE });
  }
  /** The message an event of the room is in the channel. */
  async messageOf(
    roomId: string,
    eventId: string,
  ): Promise<string | undefined> {
    return (await this.links.get(`${roomId}|event|${eventId}`))?.id;
  }

  private async link(
    roomId: string,
    messageId: string,
    events: string[],
  ): Promise<void> {
    const [first] = events;
    if (first)
      await this.links.set(`${roomId}|message|${messageId}`, { id: first });
    for (const id of events)
      await this.links.set(`${roomId}|event|${id}`, { id: messageId });
  }
  private async unlink(
    roomId: string,
    messages: string[],
    events: string[],
  ): Promise<void> {
    await Promise.all([
      ...messages.map((id) => this.links.delete(`${roomId}|message|${id}`)),
      ...events.map((id) => this.links.delete(`${roomId}|event|${id}`)),
    ]);
  }
}

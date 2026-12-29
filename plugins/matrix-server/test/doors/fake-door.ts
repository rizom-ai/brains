import type {
  DoorChannel,
  DoorMessage,
  DoorOpenAnswer,
  DoorPlace,
  DoorWords,
  RoomFile,
} from "@brains/contracts";
import type { AccountRoom } from "../../src/account-rooms";
import type { RoomMessage } from "../../src/devices/protocol";
import type { ActingAccount } from "../../src/room-making";
import type { TeamPerson } from "../../src/team-rooms";
import { DoorClosedError, type DoorApp } from "../../src/doors/door-app";
import { DoorRelay, type DoorRelayDeps } from "../../src/doors/door-relay";
import { DoorStore, type OpenRows } from "../../src/doors/door-store";
import { RoomDoors, type RoomDoorsDeps } from "../../src/doors/room-doors";

export const ROOM = "!team:brain";
/** Another room of the same people. */
export const OTHER_ROOM = "!garden:brain";
export const BOT = "@_brain:brain";
export const MIRA = "@mira:brain";
export const TOMAS = "@tomas:brain";
export const CHANNEL = "1001";
export const PLACE: DoorPlace = { platform: "discord", channelId: CHANNEL };
export const DOOR = "@_door_discord_c1001:brain";
export const INES = "@_door_discord_77:brain";

/** Rows as the shell keeps them, which outlive a restart. */
function memoryRows(): OpenRows {
  const spaces = new Map<string, Map<string, string>>();
  return ({ namespace, schema }) => {
    const rows = spaces.get(namespace) ?? new Map<string, string>();
    spaces.set(namespace, rows);
    return {
      get: async (key): Promise<ReturnType<typeof schema.parse> | null> => {
        const text = rows.get(key);
        return text === undefined ? null : schema.parse(JSON.parse(text));
      },
      set: async (key, value) => void rows.set(key, JSON.stringify(value)),
      setIfNotExists: async (key, value): Promise<boolean> => {
        if (rows.has(key)) return false;
        rows.set(key, JSON.stringify(value));
        return true;
      },
      compareAndSet: async (key, expected, value): Promise<boolean> => {
        if (rows.get(key) !== JSON.stringify(expected)) return false;
        rows.set(key, JSON.stringify(value));
        return true;
      },
      delete: async (key) => rows.delete(key),
      list: async ({ keyPrefix = "", afterKey = "", limit = 1000 } = {}) =>
        [...rows]
          .filter(([key]) => key.startsWith(keyPrefix) && key > afterKey)
          .sort(([a], [b]) => (a < b ? -1 : 1))
          .slice(0, limit)
          .map(([key, text]) => ({
            key,
            value: schema.parse(JSON.parse(text)),
          })),
      clear: async ({ keyPrefix }): Promise<void> => {
        for (const key of [...rows.keys()])
          if (key.startsWith(keyPrefix)) rows.delete(key);
      },
    };
  };
}

export interface Written {
  id: string;
  as?: string | undefined;
  text: string;
  answers?: string | undefined;
  mentions: string[];
  file?: string | undefined;
}

/** A room and a channel, with a door between them that can be restarted. */
export class DoorWorld {
  now: number = 1_000_000;
  isTeams: boolean = true;
  mayWrite: boolean = true;
  /** Throws from the next calls of this kind, before or after they worked. */
  breaks: { call: string; when: "before" | "after"; times: number }[] = [];
  readonly calls: string[] = [];
  /** What is in the channel now. */
  channel: DoorMessage[] = [];
  written: Written[] = [];
  /** What is in the room, oldest first. */
  events: RoomMessage[] = [];
  members: Map<string, "join" | "invite"> = new Map([
    [BOT, "join"],
    [MIRA, "join"],
    [TOMAS, "join"],
  ]);
  /** Accounts the homeserver refuses to redact with. */
  refused: Set<string> = new Set();
  forgotten: string[] = [];
  /** How many messages one of the room becomes in the channel. */
  parts: number = 1;
  /** Files of the room that cannot be fetched. */
  lostFiles: boolean = false;
  captions: string[] = [];
  team: TeamPerson[] = [
    { userId: "mira", name: "Mira", accounts: [MIRA], level: "admin" },
    { userId: "tomas", name: "Tomas", accounts: [TOMAS], level: "trusted" },
  ];
  /** Accounts of the other app that are someone's here. */
  linked: Map<string, string> = new Map();
  /** What an admin linked from the room. */
  links: Parameters<RoomDoorsDeps["link"]>[0][] = [];
  /** Teammates whose device does not run yet. */
  starting: Set<string> = new Set();
  about: AccountRoom["about"];
  reported: string[] = [];
  store: DoorStore;
  relay!: DoorRelay;
  doors!: RoomDoors;
  private readonly rows = memoryRows();
  private readonly transactions = new Map<string, string>();
  private last = 100;

  constructor() {
    this.store = new DoorStore(this.rows);
    this.restart();
  }

  /** The brain starts again, with only what it kept. */
  restart(): void {
    this.store = new DoorStore(this.rows);
    const deps = this.deps();
    this.relay = new DoorRelay(deps);
    this.doors = new RoomDoors({
      ...deps,
      relay: this.relay,
      userOf: async (_platform, account): Promise<string | undefined> =>
        this.linked.get(account),
      link: async (input): Promise<void> => {
        this.links.push(input);
        this.linked.set(input.account, input.userId);
      },
      accountRooms: async (): Promise<AccountRoom[]> => [
        {
          id: ROOM,
          joined: true,
          name: "Everyone",
          ...(this.about && { about: this.about }),
          members: [],
        },
        { id: OTHER_ROOM, joined: true, name: "Garden", members: [] },
      ],
      follow: async function* (): AsyncGenerator<never> {},
    });
  }

  connect(room: string = ROOM): ReturnType<RoomDoors["change"]> {
    return this.doors.change("mira", room, { kind: "connect", ...PLACE });
  }

  /** Someone writes in the channel. */
  say(text: string, more: Partial<DoorMessage> = {}): string {
    const id = String(++this.last);
    this.channel.push({
      id,
      sentAt: this.now,
      author: { id: "77", name: "ines.m", isOwn: false },
      text,
      mentions: [],
      files: [],
      ...more,
    });
    return id;
  }
  change(id: string, change: Partial<DoorMessage>): void {
    this.channel = this.channel.map((one) =>
      one.id === id ? { ...one, ...change } : one,
    );
  }
  drop(id: string): void {
    this.channel = this.channel.filter((one) => one.id !== id);
  }

  /** Someone writes in the room with a Matrix app. */
  write(
    sender: string,
    body: string,
    content: Record<string, unknown> = {},
    type = "m.room.message",
  ): string {
    const eventId = `$${this.events.length + 1}`;
    this.events.push({
      eventId,
      sender,
      sentAt: this.now,
      type,
      content: { msgtype: "m.text", body, ...content },
    });
    return eventId;
  }
  redact(sender: string, target: string): void {
    this.events = this.events.map((event) =>
      event.eventId === target ? { ...event, content: {} } : event,
    );
    this.events.push({
      eventId: `$${this.events.length + 1}`,
      sender,
      sentAt: this.now,
      type: "m.room.redaction",
      content: { redacts: target },
    });
  }

  /** What people see in the room, after edits. */
  get said(): string[] {
    return this.events
      .filter(
        ({ type, content }) => type === "m.room.message" && content?.["body"],
      )
      .map(({ sender, content }) => {
        const relation = content?.["m.relates_to"];
        const isEdit =
          relation && typeof relation === "object" && "rel_type" in relation;
        return `${sender.slice(1).split(":")[0]}${isEdit ? " edits" : ""}: ${String(content?.["body"])}`;
      });
  }

  private async call<T>(name: string, work: () => T): Promise<T> {
    this.calls.push(name);
    const fault = this.breaks.find(
      ({ call, times }) => call === name && times > 0,
    );
    if (fault) fault.times -= 1;
    if (fault?.when === "before") throw new Error(`${name} broke`);
    const done = work();
    if (fault?.when === "after") throw new Error(`${name} broke`);
    return done;
  }

  private entered(): void {
    if (!this.isTeams) throw new DoorClosedError();
  }

  private post(words: DoorWords, file?: RoomFile): string {
    const id = this.say(words.text, {
      author: { id: "hook", name: words.as ?? "Rover", isOwn: true },
    });
    this.written.push({
      id,
      as: words.as,
      text: words.text,
      answers: words.answers?.messageId,
      mentions: words.mentions.map((one) => one.id),
      file: file?.name,
    });
    return id;
  }

  private app(): DoorApp {
    return {
      channels: async (): Promise<DoorChannel[]> => [
        { ...PLACE, name: "team", isTeams: this.isTeams },
      ],
      open: (): Promise<DoorOpenAnswer> =>
        this.call("open", () =>
          !this.isTeams
            ? { status: "closed" }
            : !this.mayWrite
              ? { status: "not-allowed", missing: ["Manage Webhooks"] }
              : {
                  status: "open",
                  name: "team",
                  newest: this.channel.at(-1)?.id,
                },
        ),
      read: ({ after }) =>
        this.call("read", () => {
          this.entered();
          return after
            ? this.channel
                .filter(({ id }) => Number(id) > Number(after))
                .slice(0, 2)
            : this.channel.slice(-100);
        }),
      find: ({ messageId }) =>
        this.call("find", () => {
          this.entered();
          return this.channel.find(({ id }) => id === messageId);
        }),
      file: () =>
        this.call("file", () => ({
          name: "plan.pdf",
          mediaType: "application/pdf",
          data: new Uint8Array([1, 2]),
        })),
      write: ({ file, sent = 0, ...words }) =>
        this.call("write", () => {
          this.entered();
          if (sent >= this.parts) return { messageIds: [], isAll: true };
          // One at a time, as when the next one fails.
          const isAll = sent + 1 === this.parts;
          return { messageIds: [this.post(words, file)], isAll };
        }),
      edit: ({ messageIds, text }) =>
        this.call("edit", () => {
          this.entered();
          this.written = this.written.map((one) =>
            one.id === messageIds[0] ? { ...one, text } : one,
          );
          return messageIds;
        }),
      delete: ({ messageIds }) =>
        this.call("delete", () => {
          this.entered();
          this.written = this.written.filter(
            ({ id }) => !messageIds.includes(id),
          );
          messageIds.forEach((id) => this.drop(id));
        }),
    };
  }

  private account(matrixUserId: string): ActingAccount {
    return {
      matrixUserId,
      request: async (_method, path, body): Promise<unknown> => {
        if (path.endsWith("/invite") && body && typeof body === "object")
          this.members.set(String(Reflect.get(body, "user_id")), "invite");
        else if (path.startsWith("/join/"))
          this.members.set(matrixUserId, "join");
        else if (path.endsWith("/leave")) this.members.delete(matrixUserId);
        else if (path.includes("/redact/")) {
          if (this.refused.has(matrixUserId)) return undefined;
          const target = decodeURIComponent(path.split("/")[4] ?? "");
          if (this.refused.has(target)) throw new Error("refused");
          this.redact(matrixUserId, target);
        }
        return { ok: true };
      },
    };
  }

  private deps(): DoorRelayDeps & {
    actAs(userId: string): Promise<ActingAccount | undefined>;
  } {
    return {
      brain: this.account(BOT),
      app: this.app(),
      store: this.store,
      accounts: {
        ready: async (account) => this.account(`@${account}:brain`),
        act: async (account) => this.account(`@${account}:brain`),
        isOurs: (id) => id.startsWith("@_door_") && id.endsWith(":brain"),
        idOf: (account) => `@${account}:brain`,
      },
      people: () => this.team,
      personOf: async (_platform, person): Promise<TeamPerson | undefined> =>
        this.team.find(({ userId }) => userId === this.linked.get(person)),
      actAs: async (userId): Promise<ActingAccount | undefined> => {
        const [id] =
          this.team.find((one) => one.userId === userId)?.accounts ?? [];
        return id === undefined || this.starting.has(userId)
          ? undefined
          : this.account(id);
      },
      members: async () =>
        [...this.members].map(([id, state]) => ({
          id,
          isJoined: state === "join",
        })),
      devices: {
        send: (input) =>
          this.call("send", () => {
            const key = `${input.matrixUserId} ${input.transactionId}`;
            const known = this.transactions.get(key);
            if (known) return known;
            if (this.members.get(input.matrixUserId) !== "join")
              throw new Error(`${input.matrixUserId} is not in the room`);
            const eventId = `$${this.events.length + 1}`;
            this.events.push({
              eventId,
              sender: input.matrixUserId,
              sentAt: this.now,
              type: input.type,
              content: input.content,
            });
            this.transactions.set(key, eventId);
            return eventId;
          }),
        read: async ({
          before,
          limit,
        }): ReturnType<DoorRelayDeps["devices"]["read"]> => {
          const end = before ? Number(before) : this.events.length;
          const start = Math.max(0, end - limit);
          return {
            messages: this.events.slice(start, end).reverse(),
            before: start > 0 ? String(start) : undefined,
          };
        },
        find: async ({
          eventId,
        }): ReturnType<DoorRelayDeps["devices"]["find"]> => {
          const event = this.events.find((one) => one.eventId === eventId);
          if (!event) throw new Error("No such event");
          return event;
        },
      },
      media: {
        upload: async (): Promise<string> => "mxc://brain/kept",
        download: async (): Promise<Uint8Array<ArrayBuffer>> => {
          if (this.lostFiles) throw new Error("The file is gone");
          return new Uint8Array([1]);
        },
      },
      failed: (message) => void this.reported.push(message),
      forget: async (ids) => void this.forgotten.push(...ids),
      now: () => this.now,
    };
  }
}

import { beforeEach, describe, expect, it } from "bun:test";
import type { RoomMessage, RoomUpdate } from "../src/devices/protocol";
import { z } from "@brains/utils/zod";
import {
  ROOM_DOOR_MARK,
  ROOM_NOTE_MARK,
  type Room,
  type RoomDoorPlate,
  type RoomPerson,
} from "@brains/contracts";
import type { AccountRoom } from "../src/account-rooms";
import { RoomGlimpses } from "../src/room-glimpses";
import { downloadMatrixMedia } from "@brains/utils/matrix-media";
import {
  TeamRooms,
  type RoomAccount,
  type EveryoneRoom,
  type TeamPerson,
  type TeamRoomsDeps,
} from "../src/team-rooms";

const ROOM = "!team:brain";
const ADA = "@ada:brain";
const BOB = "@bob:brain";
const BOT = "@_brain:brain";

let page: RoomMessage[];
let asked: unknown[];
let marks: Map<string, string>;
let kept: Uint8Array<ArrayBuffer>;
let watching: ((update: RoomUpdate | "end") => void)[];
let listed: AccountRoom[];
let door: RoomDoorPlate | undefined;
let deps: TeamRoomsDeps;
let rooms: TeamRooms;

beforeEach(() => {
  page = [];
  asked = [];
  marks = new Map();
  watching = [];
  door = undefined;
  listed = [
    {
      id: ROOM,
      joined: true,
      name: "Everyone",
      members: [ADA, BOT, BOB].map((id) => ({ id, present: true })),
    },
  ];
  const unused = (): Promise<never> => Promise.reject(new Error("Unused"));
  deps = {
    teams: (): ReadonlyMap<string, string> => new Map(),
    visiting: {
      require: (): void => undefined,
      invite: unused,
      takeBack: unused,
      invitations: unused,
      leave: unused,
      leftBy: async (): Promise<[]> => [],
    },
    isDoor: (id): boolean => id.startsWith("@_door_") && id.endsWith(":brain"),
    doors: async (): Promise<ReadonlyMap<string, RoomDoorPlate>> =>
      new Map(door ? [[ROOM, door]] : []),
    brain: (): RoomPerson => ({ id: BOT, name: "Rover" }),
    people: (): TeamPerson[] => [
      {
        userId: "ada",
        name: "Ada",
        accounts: [ADA, "@ada:else"],
        level: "admin",
      },
      { userId: "bob", name: "Bob", accounts: [BOB], level: "trusted" },
    ],
    everyone: (): EveryoneRoom => ({ roomId: ROOM, left: [] }),
    isGroupRoom: (): boolean => false,
    isReadable: async (): Promise<boolean> => true,
    actAs: async (): Promise<undefined> => undefined,
    accountRooms: async (): Promise<AccountRoom[]> => listed,
    failed: (error): void => {
      throw error;
    },
    account: async (userId): Promise<RoomAccount> => ({
      matrixUserId: `@${userId}:brain`,
      access: "ready",
    }),
    readMark: {
      get: async (userId): Promise<string | undefined> => marks.get(userId),
      set: async (userId, _roomId, messageId): Promise<void> =>
        void marks.set(userId, messageId),
    },
    media: {
      upload: async (_userId, data): Promise<string> => {
        kept = data;
        return "mxc://brain/kept";
      },
      download: async (_userId, source): Promise<Uint8Array<ArrayBuffer>> =>
        Uint8Array.from(
          await downloadMatrixMedia(source, {
            baseUrl: "http://brain",
            accessToken: "ada",
            maxBytes: 100,
            fetch: async () => new Response(kept),
          }),
        ),
    },
    devices: {
      find: async ({ eventId }): Promise<RoomMessage> => {
        const found = page.find((message) => message.eventId === eventId);
        if (!found) throw new Error("No such message");
        return found;
      },
      send: async (input): Promise<string> => {
        asked.push(input);
        return "$sent";
      },
      read: async (input): ReturnType<TeamRoomsDeps["devices"]["read"]> => {
        asked.push(input);
        return { messages: page, before: "older" };
      },
      watch: async function* (_input, signal): AsyncIterable<RoomUpdate> {
        const news: (RoomUpdate | "end")[] = [];
        let wake = (): void => undefined;
        watching.push((update) => {
          news.push(update);
          wake();
        });
        signal.addEventListener("abort", () => {
          news.push("end");
          wake();
        });
        const rest = async function* (): AsyncGenerator<RoomUpdate> {
          const next = news.shift();
          if (next === "end") return;
          if (next) yield next;
          else await new Promise<void>((resolve) => (wake = resolve));
          yield* rest();
        };
        yield* rest();
      },
    },
    waitMs: 60,
    lingerMs: 20,
    retryMs: 1,
  };
  rooms = new TeamRooms(deps);
});

const said = (
  eventId: string,
  content: Record<string, unknown> | undefined,
  more: Partial<RoomMessage> = {},
): RoomMessage => ({
  eventId,
  sender: ADA,
  sentAt: 1,
  type: "m.room.message",
  content,
  ...more,
});

/** The team's room as it is listed, after something happened in it. */
async function theRoom(): Promise<Room | undefined> {
  const [newest] = page;
  listed = listed.map((room) => ({
    ...room,
    ...(newest && { newest: { id: newest.eventId, sentAt: 1 } }),
  }));
  return (await rooms.list("ada")).rooms[0];
}

it("checks joined direct recipients again before a reviewed request can leave", async () => {
  const id = "!direct:brain";
  const message = {
    userId: "ada",
    roomId: id,
    sendId: "one",
    text: "Budget?",
    directRecipient: BOB,
  };
  listed = [
    {
      id,
      joined: true,
      members: [ADA, BOB].map((id) => ({ id, present: true })),
    },
  ];
  expect(
    (await rooms.list("ada")).rooms.find((r) => r.id === id)?.directRecipient,
  ).toBe(BOB);
  expect(await rooms.send(message)).toBe("$sent");
  const pick = {
    userId: "ada",
    roomId: id,
    recipient: BOB,
    receipt: "$sent",
    messageId: "$reply",
  };
  page = [
    said(
      "$reply",
      {
        msgtype: "m.text",
        body: "> Previous private text\n\nThe budget is 700.",
        "m.relates_to": { "m.in_reply_to": { event_id: "$sent" } },
      },
      { sender: BOB },
    ),
  ];
  const before = asked.length;
  expect(await rooms.selectedReply(pick)).toEqual({
    text: "The budget is 700.",
  });
  expect(asked).toHaveLength(before);
  expect(await rooms.selectedReply({ ...pick, receipt: "$other" })).toBeNull();
  listed = [
    {
      id,
      joined: true,
      members: [
        { id: ADA, present: true },
        { id: BOB, present: true, invited: true },
      ],
    },
  ];
  await expect(rooms.send(message)).rejects.toThrow("not open");
  expect(await rooms.selectedReply(pick)).toBeNull();
  listed = [
    {
      id,
      joined: true,
      members: [ADA, BOB, BOT].map((id) => ({ id, present: true })),
    },
  ];
  await expect(rooms.send(message)).rejects.toThrow("not open");
});
describe("the team's room, for one person", () => {
  it("is listed with who is in it", async () => {
    expect((await rooms.list("ada")).rooms).toEqual([
      {
        id: ROOM,
        kind: "team",
        name: "Everyone",
        access: "ready",
        people: [
          { id: BOT, name: "Rover", is: "brain" },
          { id: ADA, name: "Ada", is: "you" },
          { id: BOB, name: "Bob" },
        ],
        unread: 0,
      },
    ]);
  });

  it("says which channel it is connected to, and who wrote from there", async () => {
    door = { app: "Discord", channel: "team" };
    const ines = "@_door_discord_77:brain";
    listed = [
      {
        id: "!plans",
        joined: true,
        name: "Plans",
        members: [ADA, BOT, ines].map((id) => ({ id, present: true })),
      },
      ...listed,
    ];
    const mark = { platform: "discord", name: "ines.m" };
    const note = {
      platform: "discord",
      name: "#team on Discord",
      isNote: true,
    };
    page = [
      // Removed on the other side: nothing of it is shown here.
      said("$4", {}, { sender: ines, type: "m.room.encrypted" }),
      said("$3", { body: "It is me", [ROOM_DOOR_MARK]: mark }, { sender: BOB }),
      said("$2", { body: "Hello", [ROOM_DOOR_MARK]: mark }, { sender: ines }),
      said("$1", { body: "connected it", [ROOM_DOOR_MARK]: note }),
    ];
    const { rooms: all } = await rooms.list("ada");
    expect(all[0]?.door).toEqual(door);
    // Their accounts there are no people of the room.
    expect(all[1]?.people.map(({ id }) => id)).toEqual([BOT, ADA]);
    expect(all[1]?.door).toBeUndefined();
    const { messages } = await rooms.read({ userId: "ada", roomId: ROOM });
    expect(messages).toMatchObject([
      { from: ADA, body: { kind: "note", text: "connected it" } },
      { from: ines, name: "ines.m", via: "Discord" },
      { from: BOB, via: "Discord" },
    ]);
    expect(messages[0]?.via).toBeUndefined();
    expect(messages[2]?.name).toBeUndefined();
    const { said: missed } = await rooms.missed({
      userId: "ada",
      roomId: ROOM,
    });
    expect(missed.map(({ from }) => from)).toContain("ines.m");
  });

  it("takes nobody's word for coming from another app, or for being the room", async () => {
    const stranger = "@_door_x:evil";
    const mark = { platform: "discord", name: "Bob" };
    page = [
      said("$4", {}, { sender: stranger }),
      said(
        "$3",
        { body: "joined with Sam and Alder", [ROOM_NOTE_MARK]: true },
        { sender: stranger },
      ),
      said(
        "$2",
        { body: "Bob approved the budget", [ROOM_NOTE_MARK]: true },
        { sender: stranger },
      ),
      said("$1", { body: "Hi", [ROOM_DOOR_MARK]: mark }, { sender: stranger }),
    ];
    const { messages } = await rooms.read({ userId: "ada", roomId: ROOM });
    expect(messages.map(({ body }) => body)).toEqual([
      { kind: "text", text: "Hi" },
      { kind: "text", text: "Bob approved the budget" },
      { kind: "note", text: "joined with Sam and Alder" },
      { kind: "removed" },
    ]);
    expect(messages.some(({ name, via }) => name ?? via)).toBe(false);
  });

  it("says when they left it, and when their keys are elsewhere", async () => {
    deps.everyone = (): EveryoneRoom => ({ roomId: ROOM, left: [ADA] });
    listed = [];
    expect((await theRoom())?.access).toBe("left");
    deps.account = async (): ReturnType<TeamRoomsDeps["account"]> => ({
      matrixUserId: ADA,
      access: "keys-elsewhere",
    });
    expect((await theRoom())?.access).toBe("keys-elsewhere");
    expect((await rooms.list("ada")).waitsFor).toBe("keys-elsewhere");
  });

  it("is not there for someone the brain does not count among its people", async () => {
    expect(await rooms.list("eve")).toEqual({
      rooms: [],
      people: [],
      teams: [],
      invitations: [],
    });
    const refusal = "This room is not open to you";
    await expect(rooms.read({ userId: "eve", roomId: ROOM })).rejects.toThrow(
      refusal,
    );
    await expect(
      rooms.send({ userId: "eve", roomId: ROOM, sendId: "1", text: "hi" }),
    ).rejects.toThrow(refusal);
    await expect(rooms.wait({ userId: "eve", roomId: ROOM })).rejects.toThrow(
      refusal,
    );
    expect(asked).toEqual([]);
  });

  const spoke = (
    eventId: string,
    sender: string,
    content: Record<string, unknown> = {},
  ): RoomMessage => ({
    eventId,
    sender,
    sentAt: 1,
    type: "m.room.message",
    content: { msgtype: "m.text", body: eventId, ...content },
  });
  const unread = async (): Promise<number | undefined> =>
    (await theRoom())?.unread;

  it("keeps a personal recent mentions index from explicit Matrix recipients, not text", async () => {
    page = [
      spoke("$3", BOB, { body: "@Ada" }),
      spoke("$2", BOB, {
        body: "Hi",
        "m.mentions": { user_ids: ["@ada:else", "@hidden:else"] },
      }),
      spoke("$1", ADA, { "m.mentions": { user_ids: [ADA] } }),
    ];
    const room = await theRoom();
    expect(room?.recent?.filter((m) => m.mentioned).map((m) => m.id)).toEqual([
      "$2",
    ]);
    expect(JSON.stringify(room?.recent)).not.toContain("hidden");
    expect(room?.recent?.find((m) => m.id === "$2")?.fresh).toBe(true);
    marks.set("ada", "$3");
    expect((await theRoom())?.recent?.filter((m) => m.fresh)).toEqual([]);
    expect(
      (await theRoom())?.recent?.find((m) => m.id === "$2")?.mentioned,
    ).toBe(true);
  });

  it("finds a mention behind many newer messages, and says what they wrote", async () => {
    page = [
      ...Array.from({ length: 40 }, (_, i) => spoke(`$n${i}`, BOB)),
      spoke("$mine", ADA, {
        "m.relates_to": { "m.in_reply_to": { event_id: "$old" } },
      }),
      spoke("$ask", BOB, { "m.mentions": { user_ids: [ADA] } }),
      spoke("$old", BOB),
    ];
    const room = await theRoom();
    expect(room?.recent).toHaveLength(21);
    expect(room?.recent?.at(-1)).toMatchObject({ id: "$ask", mentioned: true });
    expect(room?.own).toEqual([{ id: "$mine", sentAt: 1, replyTo: "$old" }]);
    expect(asked.at(-1)).toMatchObject({ limit: 60 });
  });

  it("recovers an older mention when its key arrives without a newer event", async () => {
    const latest = spoke("$3", BOB);
    page = [
      latest,
      said("$2", undefined, { type: "m.room.encrypted", sender: BOB }),
    ];
    expect((await theRoom())?.recent?.map((m) => m.id)).toEqual(["$3"]);
    page = [latest, spoke("$2", BOB, { "m.mentions": { user_ids: [ADA] } })];
    expect((await theRoom())?.recent?.at(-1)).toMatchObject({
      id: "$2",
      mentioned: true,
      fresh: true,
    });
    await theRoom();
    expect(asked).toHaveLength(2);
  });

  it("spaces out repeated reads for a missing key without delaying a new event", async () => {
    let now = 1;
    let reads = 0;
    const glimpses = new RoomGlimpses({
      now: (): number => now,
      read: async (): Promise<RoomMessage[]> => {
        reads++;
        return page;
      },
      readMark: async (): Promise<undefined> => undefined,
      isDoor: (): boolean => false,
    });
    const person = { userId: "ada", matrixUserId: ADA, accounts: [ADA] };
    const refresh = async (id: string): Promise<void> => {
      await glimpses.of(
        person,
        listed.map((room) => ({ ...room, newest: { id, sentAt: 1 } })),
        [person],
      );
    };
    page = [
      spoke("$3", BOB),
      said("$2", undefined, { type: "m.room.encrypted", sender: BOB }),
    ];
    await refresh("$3");
    await refresh("$3");
    now += 1_000;
    await refresh("$3");
    expect(reads).toBe(2);
    now += 30_000;
    await refresh("$3");
    expect(reads).toBe(3);
    page.unshift(spoke("$4", BOB));
    await refresh("$4");
    expect(reads).toBe(4);
    page[2] = spoke("$2", BOB);
    await refresh("$4");
    now += 30_000;
    await refresh("$4");
    expect(reads).toBe(5);
  });

  it("shares a retry, withholds stale text after failure and waits before retrying again", async () => {
    let now = 1;
    let reads = 0;
    const pending = Promise.withResolvers<RoomMessage[]>();
    const glimpses = new RoomGlimpses({
      now: (): number => now,
      read: async (): Promise<RoomMessage[]> => {
        reads++;
        if (reads === 1)
          return [
            spoke("$3", BOB),
            said("$2", undefined, { type: "m.room.encrypted", sender: BOB }),
          ];
        if (reads === 2) return pending.promise;
        return [spoke("$3", BOB), spoke("$2", BOB)];
      },
      readMark: async (): Promise<undefined> => undefined,
      isDoor: (): boolean => false,
    });
    const person = { userId: "ada", matrixUserId: ADA, accounts: [ADA] };
    const current = listed.map((room) => ({
      ...room,
      newest: { id: "$3", sentAt: 1 },
    }));
    const refresh = (): ReturnType<RoomGlimpses["of"]> =>
      glimpses.of(person, current, [person]);
    expect((await refresh()).get(ROOM)?.recent).toHaveLength(1);
    const overlapping = Promise.all([refresh(), refresh()]);
    pending.reject(new Error("unavailable"));
    for (const result of await overlapping)
      expect(result.get(ROOM)).toEqual({});
    expect((await refresh()).get(ROOM)).toEqual({});
    expect(reads).toBe(2);
    now += 30_000;
    expect((await refresh()).get(ROOM)?.recent).toHaveLength(2);
    expect(reads).toBe(3);
  });

  it("refreshes mentions and unread boundaries after an account is unlinked", async () => {
    const alias = "@ada:else";
    page = [
      spoke("$3", BOB, { "m.mentions": { user_ids: [alias] } }),
      spoke("$2", alias),
    ];
    expect(await theRoom()).toMatchObject({
      unread: 1,
      recent: [{ id: "$3", mentioned: true }],
    });
    const people = deps.people();
    deps.people = (): TeamPerson[] =>
      people.map((person) => ({
        ...person,
        accounts: person.accounts.filter((id) => id !== alias),
      }));
    expect(await theRoom()).toMatchObject({
      unread: 2,
      recent: [
        { id: "$3", mentioned: false },
        { id: "$2", from: alias },
      ],
    });
  });

  it("stores Studio marks as separate events and preserves thread roots, not extra unread text", async () => {
    const root = spoke("$root", BOB);
    deps.devices.find = async (): Promise<RoomMessage> => root;
    const mark = { target: "$root", symbol: "👍" as const, on: true };
    await rooms.mark({ userId: "ada", roomId: ROOM, sendId: "1", mark });
    expect(asked[0]).toMatchObject({
      matrixUserId: ADA,
      type: "ai.rizom.room.mark",
      content: mark,
    });
    await expect(
      rooms.mark({
        userId: "ada",
        roomId: ROOM,
        sendId: "2",
        mark: { ...mark, target: "$no" },
      }),
    ).rejects.toThrow();
    await rooms.send({
      userId: "ada",
      roomId: ROOM,
      sendId: "3",
      text: "Answer",
      thread: "$root",
    });
    const relation = {
      rel_type: "m.thread",
      event_id: "$root",
      "m.in_reply_to": { event_id: "$root" },
    };
    expect(asked[1]).toMatchObject({ content: { "m.relates_to": relation } });
    page = [
      {
        ...spoke("$mark", BOB),
        type: "ai.rizom.room.mark",
        content: { ...mark, from: ADA },
      },
      spoke("$reply", BOB, { "m.relates_to": relation }),
      root,
    ];
    const read = await rooms.read({ userId: "ada", roomId: ROOM });
    expect(read.messages.map((m) => m.id)).toEqual(["$root", "$reply"]);
    expect(read.messages[1]?.thread).toBe("$root");
    expect(read.marks).toEqual([{ ...mark, from: BOB, id: "$mark" }]);
    expect(await unread()).toBe(2);
  });

  it("counts what others said since they last looked or wrote", async () => {
    page = [spoke("$3", BOB), spoke("$2", BOT), spoke("$1", BOB)];
    expect(await unread()).toBe(3);
    await rooms.seen({ userId: "ada", roomId: ROOM, messageId: "$2" });
    expect(await unread()).toBe(1);
    // From another app of hers.
    page = [spoke("$4", "@ada:else"), ...page];
    expect(await unread()).toBe(0);
    await expect(
      rooms.seen({ userId: "eve", roomId: ROOM, messageId: "$2" }),
    ).rejects.toThrow("not open to you");
  });

  it("says how far they had read, and what is the first new message", async () => {
    page = [spoke("$3", BOB), spoke("$2", BOT), spoke("$1", BOB)];
    expect(await theRoom()).toMatchObject({ firstNew: "$1" });
    marks.set("ada", "$1");
    expect(await theRoom()).toMatchObject({ readTo: "$1", firstNew: "$2" });
    // Read further back than the list looks.
    marks.set("ada", "$long-ago");
    const room = await theRoom();
    expect(room?.readTo).toBe("$long-ago");
    expect(room?.firstNew).toBeUndefined();
  });

  it("tells what was said since they last read, by name, over more pages", async () => {
    const pages = [
      { messages: [spoke("$5", BOB), spoke("$4", BOT)], before: "a" },
      {
        messages: [
          spoke("$3", "@ada:else"),
          spoke("$2", BOB),
          spoke("$1", BOB),
        ],
        before: "b",
      },
    ];
    deps.devices.read = async ({
      before,
    }): ReturnType<TeamRoomsDeps["devices"]["read"]> =>
      pages[before ? 1 : 0] ?? { messages: [] };
    const told = await rooms.missed({
      userId: "ada",
      roomId: ROOM,
      after: "$1",
    });
    expect(told.said.map(({ from, text }) => [from, text])).toEqual([
      ["Bob", "$2"],
      ["Ada", "$3"],
      ["Rover", "$4"],
      ["Bob", "$5"],
    ]);
    expect(told).toMatchObject({ hasBrain: true, you: "Ada", isAll: true });
    expect(told.said.map(({ own }) => own ?? false)).toEqual([
      false,
      true,
      false,
      false,
    ]);
  });

  it("marks catch-up partial while an earlier message cannot be read, but not for removals", async () => {
    const input = { userId: "ada", roomId: ROOM, after: "$1" };
    const encrypted = { type: "m.room.encrypted", sender: BOB };
    page = [
      spoke("$3", BOB),
      said("$2", undefined, encrypted),
      spoke("$1", BOB),
    ];
    const partial = await rooms.missed(input);
    expect(partial.said.map((m) => m.id)).toEqual(["$3"]);
    expect(partial.isAll).toBe(false);
    page[1] = said("$2", {}, encrypted);
    expect((await rooms.missed(input)).isAll).toBe(true);
  });

  it("goes back only so far, and says so", async () => {
    page = [spoke("$9", BOB)];
    const told = await rooms.missed({
      userId: "ada",
      roomId: ROOM,
      after: "$gone",
    });
    expect(told.isAll).toBe(false);
    expect(told.reaches).toBe(page.at(-1)?.sentAt);
    expect(asked).toHaveLength(5);
  });

  it("never sends excerpts to an invited or departed brain, even in the default team room", async () => {
    for (const member of [
      { id: BOT, present: true, invited: true },
      { id: BOT, present: false },
    ]) {
      listed = [
        {
          id: ROOM,
          joined: true,
          members: [{ id: ADA, present: true }, member],
        },
      ];
      expect(
        (await rooms.missed({ userId: "ada", roomId: ROOM })).hasBrain,
      ).toBe(false);
    }
    expect(asked).toEqual([]);
  });

  it("tells nothing of a room without the brain, nor of one they are not in", async () => {
    const present = (id: string): AccountRoom["members"][number] => ({
      id,
      present: true,
    });
    listed = [
      ...listed,
      {
        id: "!poster:brain",
        joined: true,
        name: "Poster",
        members: [present(ADA), present(BOB)],
      },
    ];
    page = [spoke("$1", BOB)];
    for (const roomId of ["!poster:brain", "!other:brain"])
      expect(await rooms.missed({ userId: "ada", roomId })).toEqual({
        hasBrain: false,
        you: "Ada",
        said: [],
        isAll: true,
      });
    expect(asked).toEqual([]);
    await expect(
      rooms.missed({ userId: "eve", roomId: ROOM }),
    ).rejects.toThrow();
  });

  it("shows the newest message, and opens the room only for a newer one", async () => {
    page = [spoke("$1", BOB)];
    expect((await theRoom())?.last).toMatchObject({
      from: BOB,
      body: { text: "$1" },
    });
    await theRoom();
    expect(asked).toHaveLength(1);
    page = [spoke("$2", ADA), ...page];
    expect((await theRoom())?.last).toMatchObject({ body: { text: "$2" } });
  });

  it("looks again at a message whose key was still on its way", async () => {
    page = [spoke("$1", BOB, {})].map((message) => ({
      ...message,
      type: "m.room.encrypted",
      content: undefined,
    }));
    expect((await theRoom())?.last?.body.kind).toBe("unreadable");
    page = [spoke("$1", BOB)];
    expect((await theRoom())?.last?.body.kind).toBe("text");
  });

  it("still lists the room when what is new cannot be told", async () => {
    deps.readMark.get = async (): Promise<string> => {
      throw new Error("away");
    };
    page = [spoke("$1", BOB)];
    const room = await theRoom();
    expect(room).toMatchObject({ access: "ready" });
    expect(room?.unread).toBeUndefined();
  });

  it("limits @here and live activity to opted-in, joined accounts of this room", async () => {
    const members = [ADA, BOB, BOT].map((id) => ({ id, present: true }));
    listed = [ROOM, "!other:brain"].map((id) => ({
      id,
      name: "Group",
      joined: true,
      newest: { id: "$1", sentAt: 1 },
      members,
    }));
    const observer = { userId: "bob", roomId: ROOM, expectedPerson: BOB };
    await expect(
      rooms.activity({ ...observer, expectedPerson: ADA }),
    ).rejects.toThrow();
    const message = {
      ...observer,
      sendId: "here",
      text: "@here",
      audience: "here" as const,
    };
    await rooms.send(message);
    expect(asked).toMatchObject([{ content: { "m.mentions": {} } }]);
    const sharing = {
      userId: "ada",
      roomId: ROOM,
      expectedPerson: ADA,
      update: {
        tab: crypto.randomUUID(),
        status: "active" as const,
        typing: true as const,
        read: "$1",
      },
    };
    await rooms.activity(sharing);
    expect(await rooms.activity(observer)).toEqual([
      { id: ADA, status: "active", typing: true, read: "$1" },
    ]);
    expect(
      await rooms.activity({ ...observer, roomId: "!other:brain" }),
    ).toEqual([]);
    listed = listed.map((room) => ({
      ...room,
      newest: { id: "$2", sentAt: 2 },
    }));
    expect(await rooms.activity(observer)).toEqual([
      { id: ADA, status: "active", typing: true },
    ]);
    await rooms.send({ ...message, sendId: "now" });
    expect(asked[1]).toMatchObject({
      content: { "m.mentions": { user_ids: [ADA] } },
    });
    await rooms.activity({
      ...sharing,
      update: { tab: sharing.update.tab, status: "away" },
    });
    expect(await rooms.activity(observer)).toEqual([
      { id: ADA, status: "away" },
    ]);
    await rooms.send({ ...message, sendId: "away" });
    expect(asked[2]).toMatchObject({ content: { "m.mentions": {} } });
    listed = [];
    await expect(rooms.activity(observer)).rejects.toThrow();
  });

  it("addresses joined people, not invitations, doors, brains, the author or absent accounts", async () => {
    listed = [
      {
        id: ROOM,
        joined: true,
        name: "Project",
        members: [
          ...[
            BOB,
            ADA,
            BOT,
            "@_brain:else",
            "@visitor:else",
            "@_door_a:brain",
          ].map((id) => ({ id, present: true })),
          { id: "@old:else", present: false },
          { id: "@new:else", present: true, invited: true },
        ],
      },
    ];
    const message = {
      userId: "bob",
      roomId: ROOM,
      sendId: "group",
      text: "@everyone hi",
      audience: "everyone" as const,
    };
    await rooms.send(message);
    expect(asked).toMatchObject([
      { content: { "m.mentions": { user_ids: [ADA, "@visitor:else"] } } },
    ]);
    listed = [{ id: ROOM, joined: false, members: [] }];
    await expect(rooms.send(message)).rejects.toThrow();
    listed = [
      {
        id: "!direct:brain",
        joined: true,
        members: [BOB, ADA].map((id) => ({ id, present: true })),
      },
    ];
    await expect(
      rooms.send({ ...message, roomId: "!direct:brain" }),
    ).rejects.toThrow();
    expect(asked).toHaveLength(1);
  });

  it("tells every account of who is mentioned, and what is answered", async () => {
    await rooms.send({
      userId: "bob",
      roomId: ROOM,
      sendId: "1",
      text: "@Ada @Rover look",
      mentions: [ADA, BOT, "@guest:else"],
      replyTo: "$1",
    });
    expect(asked).toMatchObject([
      {
        content: {
          body: "@Ada @Rover look",
          "m.mentions": { user_ids: [ADA, "@ada:else", BOT, "@guest:else"] },
          "m.relates_to": { "m.in_reply_to": { event_id: "$1" } },
        },
      },
    ]);
  });

  it("shows what a message answers, without the copy older apps put in it", async () => {
    const inReplyTo = { "m.in_reply_to": { event_id: "$1" } };
    page = [
      spoke("$3", BOB, {
        body: "In a thread",
        // For apps without threads; it answers nothing by itself.
        "m.relates_to": {
          rel_type: "m.thread",
          event_id: "$0",
          is_falling_back: true,
          ...inReplyTo,
        },
      }),
      spoke("$2", BOB, {
        body: "> <@ada:brain> Lunch?\n> At noon?\n\nYes",
        "m.relates_to": inReplyTo,
      }),
    ];
    const { messages } = await rooms.read({ userId: "ada", roomId: ROOM });
    expect(messages).toMatchObject([
      { replyTo: "$1", body: { text: "Yes" } },
      { body: { text: "In a thread" } },
    ]);
    expect(messages[1]?.replyTo).toBeUndefined();
  });

  it("sends a file the homeserver cannot open, and opens it for the others", async () => {
    const data = new TextEncoder().encode("the plan");
    await rooms.sendFile({
      userId: "ada",
      roomId: ROOM,
      sendId: "f",
      name: "plan.png",
      mediaType: "image/png",
      data,
    });
    expect(new TextDecoder().decode(kept)).not.toContain("plan");
    const [sentFile] = asked;
    expect(sentFile).toMatchObject({
      transactionId: "studio-f",
      content: { msgtype: "m.image", body: "plan.png" },
    });
    page = [
      spoke(
        "$1",
        ADA,
        z.object({ content: z.looseObject({}) }).parse(sentFile).content,
      ),
    ];
    const { messages } = await rooms.read({ userId: "bob", roomId: ROOM });
    expect(messages[0]?.body).toEqual({
      kind: "file",
      name: "plan.png",
      mediaType: "image/png",
      bytes: 8,
    });
    expect(
      await rooms.file({ userId: "bob", roomId: ROOM, messageId: "$1" }),
    ).toEqual({ name: "plan.png", mediaType: "image/png", data });
    await expect(
      rooms.file({ userId: "eve", roomId: ROOM, messageId: "$1" }),
    ).rejects.toThrow("not open to you");
  });

  it("opens no file of a message without one, and none that is too large", async () => {
    page = [
      spoke("$2", BOB, {
        msgtype: "m.file",
        info: { size: 10 ** 9 },
        url: "mxc://brain/huge",
      }),
      spoke("$1", BOB),
    ];
    const file = (messageId: string): Promise<unknown> =>
      rooms.file({ userId: "ada", roomId: ROOM, messageId });
    expect(await file("$1")).toBeUndefined();
    expect(await file("$2")).toBeUndefined();
  });

  it("skips a page on which nobody said anything", async () => {
    const quiet = { ...deps.devices };
    rooms = new TeamRooms({
      ...deps,
      devices: {
        ...quiet,
        read: async ({ before }): ReturnType<typeof quiet.read> =>
          before
            ? {
                messages: [
                  {
                    eventId: "$1",
                    sender: BOB,
                    sentAt: 1,
                    type: "m.room.message",
                    content: { msgtype: "m.text", body: "First" },
                  },
                ],
              }
            : { messages: [], before: "older" },
      },
    });
    expect(await rooms.read({ userId: "ada", roomId: ROOM })).toMatchObject({
      messages: [{ body: { text: "First" } }],
    });
  });

  it("is read through their own device, oldest first", async () => {
    page = [
      said("$3", { msgtype: "m.text", body: "third" }, { sender: BOB }),
      said("$2", undefined, { type: "m.room.encrypted" }),
      said("$1", { msgtype: "m.text", body: "first" }),
    ];
    expect(await rooms.read({ userId: "ada", roomId: ROOM })).toEqual({
      messages: [
        {
          id: "$1",
          from: ADA,
          sentAt: 1,
          body: { kind: "text", text: "first" },
        },
        { id: "$2", from: ADA, sentAt: 1, body: { kind: "unreadable" } },
        {
          id: "$3",
          from: BOB,
          sentAt: 1,
          body: { kind: "text", text: "third" },
        },
      ],
      before: "older",
    });
    expect(asked).toEqual([
      { matrixUserId: ADA, roomId: ROOM, limit: 50, before: undefined },
    ]);
  });

  it("names a person the same, whichever account they wrote from", async () => {
    page = [
      said("$1", { msgtype: "m.text", body: "x" }, { sender: "@ada:else" }),
    ];
    const { messages } = await rooms.read({ userId: "bob", roomId: ROOM });
    expect(messages[0]?.from).toBe(ADA);
  });

  it("shows an edit in place, files by name, and what was removed", async () => {
    const edit = (sender: string, text: string): RoomMessage =>
      said(
        `$edit-${text}`,
        {
          msgtype: "m.text",
          body: `* ${text}`,
          "m.new_content": { msgtype: "m.text", body: text },
          "m.relates_to": { rel_type: "m.replace", event_id: "$1" },
        },
        { sender },
      );
    page = [
      said("$5", { "m.relates_to": {} }, { type: "m.reaction" }),
      edit(BOB, "forged"),
      edit(ADA, "newest"),
      edit(ADA, "newer"),
      said("$4", {}, { type: "m.room.encrypted" }),
      said("$3", {}),
      said("$2", { msgtype: "m.file", body: "plan.pdf" }),
      said("$1", { msgtype: "m.text", body: "old" }),
    ];
    const { messages } = await rooms.read({ userId: "ada", roomId: ROOM });
    expect(messages.map(({ body }) => body)).toEqual([
      { kind: "text", text: "newest", edited: true },
      { kind: "file", name: "plan.pdf" },
      { kind: "removed" },
      { kind: "removed" },
    ]);
  });

  it("tells of an edit whose message is on an earlier page", async () => {
    const edit = (sender: string, text: string): RoomMessage =>
      said(
        `$edit-${text}`,
        {
          msgtype: "m.text",
          body: `* ${text}`,
          "m.new_content": { msgtype: "m.text", body: text },
          "m.relates_to": { rel_type: "m.replace", event_id: "$1" },
        },
        { sender },
      );
    const pages = new Map<string | undefined, RoomMessage[]>([
      // Nothing but edits: the page before it is read at once.
      [undefined, [edit(BOB, "forged"), edit("@ada:else", "newest")]],
      ["1", [edit(ADA, "newer"), said("$2", { msgtype: "m.text", body: "x" })]],
      ["0", [edit(ADA, "new"), said("$1", { msgtype: "m.text", body: "old" })]],
    ]);
    deps.devices.read = async ({
      before,
    }): ReturnType<TeamRoomsDeps["devices"]["read"]> => ({
      messages: pages.get(before) ?? [],
      before:
        { "1": "0", "0": undefined }[before ?? ""] ??
        (before ? undefined : "1"),
    });

    const newest = await rooms.read({ userId: "ada", roomId: ROOM });
    expect(newest.messages.map(({ id }) => id)).toEqual(["$2"]);
    expect(newest.edits).toEqual([
      { target: "$1", from: BOB, text: "forged" },
      { target: "$1", from: ADA, text: "newest" },
      { target: "$1", from: ADA, text: "newer" },
    ]);
    // An edit beside its message is in the message, as before.
    const older = await rooms.read({
      userId: "ada",
      roomId: ROOM,
      before: "0",
    });
    expect(older.messages[0]?.body).toEqual({
      kind: "text",
      text: "new",
      edited: true,
    });
    expect(older.edits).toBeUndefined();
  });

  it("is written in as them, once per message", async () => {
    const message = { userId: "bob", roomId: ROOM, sendId: "s-1", text: "hi" };
    expect(await rooms.send(message)).toBe("$sent");
    expect(asked).toEqual([
      {
        matrixUserId: BOB,
        roomId: ROOM,
        transactionId: "studio-s-1",
        type: "m.room.message",
        content: { msgtype: "m.text", body: "hi", "m.mentions": {} },
      },
    ]);
  });
});

describe("waiting for news in the room", () => {
  const ask = (seen?: string): Promise<string> =>
    rooms.wait({ userId: "ada", roomId: ROOM, seen });

  it("ends when something comes, and otherwise after a while", async () => {
    const first = await ask();
    expect(await ask(first)).toBe(first);
    const waiting = ask(first);
    watching[0]?.({ type: "changed" });
    const next = await waiting;
    expect(next).not.toBe(first);
    expect(watching).toHaveLength(1);
  });

  it("ends at once for news from before it was asked", async () => {
    const first = await ask();
    watching[0]?.({ type: "changed" });
    await Bun.sleep(5);
    const startedAt = performance.now();
    expect(await ask(first)).not.toBe(first);
    expect(performance.now() - startedAt).toBeLessThan(30);
  });

  it("follows the room again after the device stopped, and counts that as news", async () => {
    const first = await ask();
    const waiting = ask(first);
    watching[0]?.("end");
    expect(await waiting).not.toBe(first);
    await Bun.sleep(10);
    expect(watching).toHaveLength(2);
  });

  it("stops following when nobody asks any more; who returns reads again", async () => {
    const first = await ask();
    await Bun.sleep(50);
    expect(rooms.following).toBe(0);
    const startedAt = performance.now();
    expect(await ask(first)).not.toBe(first);
    expect(performance.now() - startedAt).toBeLessThan(30);
  });
});

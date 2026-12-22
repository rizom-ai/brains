import { beforeEach, describe, expect, it } from "bun:test";
import type { RoomMessage, RoomUpdate } from "../src/devices/protocol";
import type { RoomPerson } from "@brains/contracts";
import {
  TeamRooms,
  type RoomAccount,
  type Team,
  type TeamRoomsDeps,
} from "../src/team-rooms";

const ROOM = "!team:brain";
const ADA = "@ada:brain";
const BOB = "@bob:brain";
const BOT = "@_brain:brain";

let page: RoomMessage[];
let asked: unknown[];
let watching: ((update: RoomUpdate | "end") => void)[];
let deps: TeamRoomsDeps;
let rooms: TeamRooms;

beforeEach(() => {
  page = [];
  asked = [];
  watching = [];
  deps = {
    brain: (): RoomPerson => ({ id: BOT, name: "Rover" }),
    team: (): Team => ({
      roomId: ROOM,
      left: [],
      people: [
        { userId: "ada", name: "Ada", accounts: [ADA, "@ada:else"] },
        { userId: "bob", name: "Bob", accounts: [BOB] },
      ],
    }),
    account: async (userId): Promise<RoomAccount> => ({
      matrixUserId: `@${userId}:brain`,
      access: "ready",
    }),
    devices: {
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

describe("the team's room, for one person", () => {
  it("is listed with who is in it", async () => {
    expect(await rooms.list("ada")).toEqual([
      {
        id: ROOM,
        name: "Everyone",
        access: "ready",
        people: [
          { id: BOT, name: "Rover", is: "brain" },
          { id: ADA, name: "Ada", is: "you" },
          { id: BOB, name: "Bob" },
        ],
      },
    ]);
  });

  it("says when they left it, and when their keys are elsewhere", async () => {
    deps.team = (): ReturnType<TeamRoomsDeps["team"]> => ({
      roomId: ROOM,
      left: [ADA],
      people: [{ userId: "ada", name: "Ada", accounts: [ADA] }],
    });
    expect((await rooms.list("ada"))[0]?.access).toBe("left");
    deps.account = async (): ReturnType<TeamRoomsDeps["account"]> => ({
      matrixUserId: ADA,
      access: "keys-elsewhere",
    });
    expect((await rooms.list("ada"))[0]?.access).toBe("keys-elsewhere");
  });

  it("is not there for someone the brain does not count among its people", async () => {
    expect(await rooms.list("eve")).toEqual([]);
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
    // Nor is any other room of theirs, such as their chat with someone.
    await expect(
      rooms.read({ userId: "ada", roomId: "!dm:brain" }),
    ).rejects.toThrow(refusal);
    expect(asked).toEqual([]);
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
      said("$3", {}),
      said("$2", { msgtype: "m.file", body: "plan.pdf" }),
      said("$1", { msgtype: "m.text", body: "old" }),
    ];
    const { messages } = await rooms.read({ userId: "ada", roomId: ROOM });
    expect(messages.map(({ body }) => body)).toEqual([
      { kind: "text", text: "newest", edited: true },
      { kind: "file", name: "plan.pdf" },
      { kind: "removed" },
    ]);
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
        content: { msgtype: "m.text", body: "hi" },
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

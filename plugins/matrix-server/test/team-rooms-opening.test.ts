import { beforeEach, describe, expect, it } from "bun:test";
import {
  ROOM_ENTRY_STATE,
  roomEntrySchema,
  type Room,
  type RoomEntry,
  type RoomPerson,
} from "@brains/contracts";
import { z } from "@brains/utils/zod";
import type { AccountRoom } from "../src/account-rooms";
import type { ActingAccount } from "../src/room-making";
import { TeamRooms, type TeamPerson } from "../src/team-rooms";
import type { EveryoneRoom, RoomAccount } from "../src/team-rooms-deps";

const BOT = "@_brain:brain";
const ADA = "@ada:brain";
const BOB = "@bob:brain";
const CY = "@cy:brain";
const TEAM = "!team";
const people: TeamPerson[] = [
  { userId: "ada", name: "Ada", accounts: [ADA], level: "admin" },
  {
    userId: "bob",
    name: "Bob",
    accounts: [BOB, "@bob:else"],
    level: "trusted",
  },
  { userId: "cy", name: "Cy", accounts: [CY], level: "admin" },
];

interface HeldRoom {
  name?: string | undefined;
  members: Map<string, { membership: string; by: string }>;
  created: Record<string, unknown>;
}
let held: Map<string, HeldRoom>;
let direct: Map<string, unknown>;
let failures: unknown[];
/** Those the brain cannot act for, as another app holds their keys. */
let elsewhere: Set<string>;
let rooms: TeamRooms;
let groupRoom: string | undefined;
/** Who can read the entry a room is about. */
let readers: TeamPerson["level"][];
const NOTE: RoomEntry = { entityType: "note", entityId: "lantern-night" };
const stateSchema = z.object({
  initial_state: z.array(z.object({ type: z.string(), content: z.unknown() })),
});

const created = z.looseObject({
  name: z.string().optional(),
  invite: z.array(z.string()).default([]),
});
const invited = z.object({ user_id: z.string() });

/** As much of a homeserver as rooms need, asked as one account. */
function homeserver(as: string): ActingAccount["request"] {
  return async (method, path, body): Promise<unknown> => {
    if (path === "/createRoom") {
      const { invite, name, ...rest } = created.parse(body);
      const id = `!room${held.size}`;
      held.set(id, {
        name,
        created: rest,
        members: new Map([
          [as, { membership: "join", by: as }],
          ...invite.map((one): [string, { membership: string; by: string }] => [
            one,
            { membership: "invite", by: as },
          ]),
        ]),
      });
      return { room_id: id };
    }
    if (path.endsWith("/m.direct")) {
      if (method === "GET") return direct.get(as);
      direct.set(as, body);
      return {};
    }
    const [, room = "", step] =
      /^\/(?:rooms|join)\/([^/]+)(?:\/(\w+))?$/.exec(path) ?? [];
    const members = held.get(decodeURIComponent(room))?.members;
    if (!members) throw new Error(`Not there: ${path}`);
    if (step === "invite") {
      if (members.get(as)?.membership !== "join") throw new Error("403");
      const { user_id: id } = invited.parse(body);
      members.set(id, { membership: "invite", by: as });
    } else if (step === "leave") {
      members.set(as, { membership: "leave", by: as });
    } else {
      if (members.get(as)?.membership !== "invite") throw new Error("403");
      members.set(as, { membership: "join", by: as });
    }
    return {};
  };
}

const accountOf = (userId: string): string => `@${userId}:brain`;

function aboutOf(room: HeldRoom): RoomEntry | undefined {
  const state = stateSchema.safeParse(room.created).data?.initial_state;
  return roomEntrySchema.safeParse(
    state?.find(({ type }) => type === ROOM_ENTRY_STATE)?.content,
  ).data;
}

function listedFor(account: string): AccountRoom[] {
  return [...held].flatMap(([id, room]) => {
    const { name, members } = room;
    const about = aboutOf(room);
    const own = members.get(account);
    if (!own || own.membership === "leave") return [];
    const joined = own.membership === "join";
    return [
      {
        id,
        joined,
        ...(!joined && { invitedBy: own.by }),
        name,
        ...(about && { about }),
        members: [...members].map(([member, { membership }]) => ({
          id: member,
          present: membership !== "leave",
        })),
      },
    ];
  });
}

beforeEach(() => {
  held = new Map();
  direct = new Map();
  failures = [];
  elsewhere = new Set();
  groupRoom = undefined;
  readers = ["trusted", "admin"];
  const unused = async (): Promise<never> => {
    throw new Error("Not used here");
  };
  keptProjects.clear();
  rooms = new TeamRooms({
    keepProject: async (roomId, id): Promise<void> => {
      keptProjects.set(roomId, id);
    },
    teams: (): ReadonlyMap<string, string> => new Map(),
    visiting: {
      require: (): void => undefined,
      invite: unused,
      takeBack: unused,
      invitations: unused,
      leave: unused,
      leftBy: async (): Promise<[]> => [],
    },
    accountPage: (): string => "/studio/my-account",
    isDoor: (): boolean => false,
    doors: async (): Promise<Map<string, never>> => new Map<string, never>(),
    brain: (): RoomPerson => ({ id: BOT, name: "Rover" }),
    people: (): TeamPerson[] => people,
    everyone: (): EveryoneRoom => ({ roomId: TEAM, left: [] }),
    isGroupRoom: (roomId): boolean => roomId === groupRoom,
    isReadable: async (_about, level): Promise<boolean> =>
      readers.includes(level),
    account: async (userId): Promise<RoomAccount> => ({
      matrixUserId: accountOf(userId),
      access: elsewhere.has(userId) ? "keys-elsewhere" : "ready",
    }),
    actAs: async (userId): Promise<ActingAccount | undefined> =>
      elsewhere.has(userId)
        ? undefined
        : {
            matrixUserId: accountOf(userId),
            request: homeserver(accountOf(userId)),
          },
    accountRooms: async (userId): Promise<AccountRoom[]> =>
      listedFor(accountOf(userId)),
    failed: (error): void => void failures.push(error),
    devices: {
      send: unused,
      find: unused,
      read: unused,
      watch: (): never => {
        throw new Error("Not used here");
      },
    },
    media: { upload: unused, download: unused },
    readMark: { get: unused, set: unused },
  });
});

const opened = async (userId: string): Promise<Room[]> =>
  (await rooms.list(userId)).rooms.filter(({ kind }) => kind !== "team");
const openRoom = async (
  more: {
    people?: string[];
    teams?: string[];
    brain?: boolean;
    about?: RoomEntry;
  } = {},
): Promise<string> => {
  const { roomId } = await rooms.open({
    userId: "ada",
    open: {
      kind: "room",
      name: "Festival",
      people: [BOB],
      brain: true,
      ...more,
    },
  });
  return roomId;
};
const write = async (userId: string, person: string): Promise<string> =>
  (await rooms.open({ userId, open: { kind: "person", person } })).roomId;

describe("a direct message", () => {
  it("is a chat of two, each seeing the other, without the brain", async () => {
    const id = await write("ada", BOB);
    expect(await opened("ada")).toMatchObject([
      {
        id,
        kind: "person",
        name: "Bob",
        people: [{ id: ADA, is: "you" }, { id: BOB }],
      },
    ]);
    expect(await opened("bob")).toMatchObject([
      { id, kind: "person", name: "Ada" },
    ]);
    expect(await opened("cy")).toEqual([]);
    expect(direct.get(ADA)).toEqual({ [BOB]: [id] });
    expect(direct.get(BOB)).toEqual({ [ADA]: [id] });
    expect(failures).toEqual([]);
  });

  it("is the same one when either writes again, also both at once", async () => {
    const [first, second] = await Promise.all([
      write("ada", BOB),
      write("bob", ADA),
    ]);
    expect(second).toBe(first);
    expect(held.size).toBe(1);
  });

  it("brings back who left it, and keeps their name meanwhile", async () => {
    const id = await write("ada", BOB);
    await homeserver(BOB)("POST", `/rooms/${id}/leave`, {});
    await homeserver("@bob:else")("POST", `/rooms/${id}/leave`, {});
    expect(await opened("ada")).toMatchObject([
      { kind: "person", name: "Bob", people: [{ id: ADA }] },
    ]);
    expect(await write("ada", BOB)).toBe(id);
    expect((await opened("ada"))[0]?.people).toHaveLength(2);
  });

  it("is not a room to add people to or leave", async () => {
    const roomId = await write("ada", BOB);
    const refusal = "not theirs to change";
    await expect(
      rooms.add({ userId: "ada", roomId, people: [CY] }),
    ).rejects.toThrow(refusal);
    await expect(rooms.leave({ userId: "ada", roomId })).rejects.toThrow(
      refusal,
    );
  });

  it("opened in another Matrix app is there too", async () => {
    await homeserver(BOB)("POST", "/createRoom", { invite: [ADA] });
    expect(await opened("ada")).toMatchObject([
      { kind: "person", name: "Bob", access: "ready" },
    ]);
    expect(direct.get(ADA)).toEqual({ [BOB]: ["!room0"] });
  });
});

describe("a room", () => {
  it("is private, encrypted, and read from the invitation on", async () => {
    await openRoom();
    expect([...held.values()][0]?.created).toMatchObject({
      preset: "private_chat",
      initial_state: [
        { type: "m.room.encryption" },
        { type: "m.room.join_rules", content: { join_rule: "invite" } },
        {
          type: "m.room.history_visibility",
          content: { history_visibility: "invited" },
        },
        { type: "m.room.guest_access" },
      ],
    });
  });

  it("has the brain in it, unless it is left out", async () => {
    await openRoom();
    expect(await opened("bob")).toMatchObject([
      { kind: "room", name: "Festival", people: [{ is: "brain" }, {}, {}] },
    ]);
    held.clear();
    await openRoom({ brain: false });
    const [room] = await opened("bob");
    // With a name it is a room, however few are in it.
    expect(room?.kind).toBe("room");
    expect(room?.people.some(({ is }) => is === "brain")).toBe(false);
  });

  it("waits for who has to accept by themselves", async () => {
    elsewhere.add("cy");
    const id = await openRoom({ people: [BOB, CY] });
    const membership = (who: string): string | undefined =>
      held.get(id)?.members.get(who)?.membership;
    expect([membership(BOB), membership(CY)]).toEqual(["join", "invite"]);
    // Their account elsewhere accepts there.
    expect(membership("@bob:else")).toBe("invite");
  });

  it("takes only people of the team", async () => {
    await expect(openRoom({ people: ["@eve:else"] })).rejects.toThrow(
      "Not someone on the team",
    );
    expect(held.size).toBe(0);
    const roomId = await openRoom();
    await expect(
      rooms.add({ userId: "ada", roomId, people: [BOT] }),
    ).rejects.toThrow("Not someone on the team");
  });

  it("lets any member bring someone in, and nobody from outside", async () => {
    const roomId = await openRoom();
    await expect(
      rooms.add({ userId: "cy", roomId, people: [CY] }),
    ).rejects.toThrow("not theirs to change");
    await rooms.add({ userId: "bob", roomId, people: [CY, BOB] });
    expect(await opened("cy")).toMatchObject([{ id: roomId }]);
    expect(failures).toEqual([]);
  });

  it("is gone for who leaves, until somebody adds them again", async () => {
    const roomId = await openRoom();
    await rooms.leave({ userId: "bob", roomId });
    expect(await opened("bob")).toEqual([]);
    await rooms.add({ userId: "ada", roomId, people: [BOB] });
    expect(await opened("bob")).toMatchObject([{ id: roomId }]);
  });

  it("from a stranger is not entered", async () => {
    await homeserver("@eve:else")("POST", "/createRoom", { invite: [ADA] });
    expect(await opened("ada")).toEqual([]);
    expect(held.get("!room0")?.members.get(ADA)?.membership).toBe("invite");
  });
});

describe("the list", () => {
  it("has the chat with the brain, and whom one can write to", async () => {
    await homeserver(ADA)("POST", "/createRoom", { invite: [BOT] });
    expect(await opened("ada")).toMatchObject([
      { kind: "brain", name: "Rover" },
    ]);
    expect((await rooms.list("ada")).people).toEqual([
      { id: BOB, name: "Bob" },
      { id: CY, name: "Cy" },
    ]);
  });

  it("is nobody else's to open rooms in", async () => {
    await expect(write("eve", BOB)).rejects.toThrow("not open to you");
  });
});

const keptProjects = new Map<string, string>();
describe("a room about an entry", () => {
  it("only keeps an explicitly opted-in team-readable project room with the brain", async () => {
    const about = { entityType: "project", entityId: "work-harbor" };
    await openRoom({ about });
    expect(keptProjects.size).toBe(0);
    const confirmed = { ...about, projectPickup: true as const };
    await expect(
      openRoom({ about: confirmed, teams: ["other.team"] }),
    ).rejects.toThrow("only this team");
    const id = await openRoom({ about: confirmed });
    expect(keptProjects.get(id)).toBe(about.entityId);
    await expect(
      openRoom({ about: confirmed, brain: false }),
    ).rejects.toThrow();
    await expect(
      openRoom({ about: { ...confirmed, entityType: "note" } }),
    ).rejects.toThrow();
    readers = ["admin"];
    await expect(
      openRoom({ about: confirmed, people: [CY] }),
    ).rejects.toThrow();
    expect(keptProjects.size).toBe(1);
  });
  const refusal = "Not everyone reads this entry";

  it("says which, to everyone in it", async () => {
    await openRoom({ about: NOTE });
    expect(await opened("bob")).toMatchObject([{ kind: "room", about: NOTE }]);
  });

  it("offers only people who can read the entry", async () => {
    expect(await rooms.readers({ userId: "ada", about: NOTE })).toEqual({
      people: [
        { id: BOB, name: "Bob" },
        { id: CY, name: "Cy" },
      ],
      brainReads: true,
    });
    readers = ["admin"];
    expect(await rooms.readers({ userId: "ada", about: NOTE })).toEqual({
      people: [{ id: CY, name: "Cy" }],
      brainReads: false,
    });
    await expect(rooms.readers({ userId: "bob", about: NOTE })).rejects.toThrow(
      "not open to you",
    );
  });

  it("takes nobody who cannot read it, at the start or later", async () => {
    readers = ["admin"];
    await expect(openRoom({ about: NOTE })).rejects.toThrow(refusal);
    expect(held.size).toBe(0);
    const roomId = await openRoom({ about: NOTE, people: [CY] });
    await expect(
      rooms.add({ userId: "ada", roomId, people: [BOB] }),
    ).rejects.toThrow(refusal);
    expect(await opened("bob")).toEqual([]);
  });

  it("is not opened by who cannot read it", async () => {
    readers = ["admin"];
    await expect(
      rooms.open({
        userId: "bob",
        open: {
          kind: "room",
          name: "Lantern night",
          people: [CY],
          brain: true,
          about: NOTE,
        },
      }),
    ).rejects.toThrow(refusal);
  });
});

describe("a group's room", () => {
  it("says so, and is not its members' to change", async () => {
    groupRoom = await openRoom();
    expect(await opened("ada")).toMatchObject([{ kind: "group" }]);
    await expect(
      rooms.add({ userId: "ada", roomId: groupRoom, people: [CY] }),
    ).rejects.toThrow("not theirs to change");
    await expect(
      rooms.leave({ userId: "ada", roomId: groupRoom }),
    ).rejects.toThrow("not theirs to change");
  });
});

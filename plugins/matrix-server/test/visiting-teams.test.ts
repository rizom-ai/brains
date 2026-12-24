import { beforeEach, describe, expect, it } from "bun:test";
import {
  ROOM_NOTE_MARK,
  type Room,
  type RoomDoorPlate,
  type RoomPerson,
} from "@brains/contracts";
import { z } from "@brains/utils/zod";
import type { AccountRoom } from "../src/account-rooms";
import type { ActingAccount } from "../src/room-making";
import {
  TeamRooms,
  type RoomAccount,
  type TeamPerson,
} from "../src/team-rooms";
import { VisitingTeams, type LeftRoom } from "../src/visiting-teams";

const JUNIPER = "juniper.test";
const ALDER = "alder.test";

interface HeldRoom {
  name: string;
  members: Map<string, { membership: string; by: string }>;
}
const createSchema = z.looseObject({
  name: z.string(),
  invite: z.array(z.string()),
});

/** Two homeservers that know each other, as far as rooms need them. */
class Federation {
  readonly rooms = new Map<string, HeldRoom>();
  readonly said: string[] = [];
  readonly away = new Set<string>();
  now = 0;

  as(id: string): ActingAccount {
    const request: ActingAccount["request"] = async (method, path, body) => {
      if (path.startsWith("/sync")) return this.invitesOf(id);
      if (path === "/createRoom") {
        const { name, invite } = createSchema.parse(body);
        const roomId = `!room${this.rooms.size}`;
        const members: HeldRoom["members"] = new Map([
          [id, { membership: "join", by: id }],
        ]);
        for (const one of invite)
          members.set(one, { membership: "invite", by: id });
        this.rooms.set(roomId, { name, members });
        return { room_id: roomId };
      }
      const [, room = "", step] =
        /^\/(?:rooms|join)\/([^/?]+)(?:\/(\w+))?(?:\?.*)?$/.exec(path) ?? [];
      const via = path.split("?")[1];
      const members = this.rooms.get(decodeURIComponent(room))?.members;
      const own = members?.get(id)?.membership;
      if (!members || !own) throw new Error(`403 ${method} ${path}`);
      if (step === "invite") {
        if (own !== "join") throw new Error("403");
        const { user_id: other } = z
          .object({ user_id: z.string() })
          .parse(body);
        if (this.away.has(other.split(":")[1] ?? "")) throw new Error("500");
        members.set(other, { membership: "invite", by: id });
      } else if (step === "leave") {
        members.set(id, { membership: "leave", by: id });
      } else if (own === "invite" || own === "join") {
        const server = id.split(":")[1] ?? "";
        const isKnown = [...members].some(
          ([one, { membership }]) =>
            membership === "join" && one.endsWith(`:${server}`),
        );
        if (!isKnown && !via?.startsWith("via=")) throw new Error("404");
        members.set(id, { membership: "join", by: id });
      } else throw new Error("403");
      return {};
    };
    return { matrixUserId: id, request };
  }

  private invitesOf(id: string): unknown {
    const invite = [...this.rooms].flatMap(([roomId, { name, members }]) => {
      const own = members.get(id);
      if (own?.membership !== "invite") return [];
      const event = (
        type: string,
        state_key: string,
        content: object,
      ): object => ({ type, state_key, sender: own.by, content });
      return [
        [
          roomId,
          {
            invite_state: {
              events: [
                event("m.room.name", "", { name }),
                event("m.room.member", own.by, { displayname: "Mara Quist" }),
                event("m.room.member", id, { membership: "invite" }),
              ],
            },
          },
        ],
      ];
    });
    return { rooms: { invite: Object.fromEntries(invite) } };
  }

  roomsOf(id: string): AccountRoom[] {
    return [...this.rooms].flatMap(([roomId, { name, members }]) => {
      const own = members.get(id);
      if (!own || own.membership === "leave") return [];
      const joined = own.membership === "join";
      return [
        {
          id: roomId,
          name,
          joined,
          ...(!joined && { invitedBy: own.by }),
          members: [...members].map(([member, { membership }]) => ({
            id: member,
            present: membership !== "leave",
          })),
        },
      ];
    });
  }
  inRoom(roomId: string): string[] {
    return [...(this.rooms.get(roomId)?.members ?? [])].flatMap(
      ([id, { membership }]) => (membership === "join" ? [id] : []),
    );
  }
}

let net: Federation;

/** One team's brain. */
class Side {
  readonly failures: unknown[] = [];
  readonly left = new Map<string, LeftRoom>();
  readonly visiting: VisitingTeams;
  readonly rooms: TeamRooms;
  readonly people: TeamPerson[];
  readonly domain: string;
  teams: Map<string, string>;

  constructor(domain: string, brain: string, trusted: [string, string][]) {
    this.domain = domain;
    this.teams = new Map(trusted);
    const names = domain === JUNIPER ? ["Mara", "Noor"] : ["Lena", "Sam"];
    this.people = names.map((name, index) => ({
      userId: name.toLowerCase(),
      name,
      accounts: [`@${name.toLowerCase()}:${domain}`],
      level: index === 0 ? "admin" : "trusted",
    }));
    const bot = `@_brain:${domain}`;
    const actAs = async (userId: string): Promise<ActingAccount> =>
      net.as(`@${userId}:${domain}`);
    const failed = (error: unknown): void => void this.failures.push(error);
    const unused = (): Promise<never> => Promise.reject(new Error("Unused"));
    const devices = {
      send: async ({
        matrixUserId,
        content,
      }: {
        matrixUserId: string;
        content: Record<string, unknown>;
      }): Promise<string> => {
        expect(content[ROOM_NOTE_MARK]).toBe(true);
        net.said.push(`${matrixUserId} ${String(content["body"])}`);
        return "$1";
      },
      read: async (): Promise<{ messages: [] }> => ({ messages: [] }),
      find: unused,
      watch: (): never => {
        throw new Error("Unused");
      },
    };
    this.visiting = new VisitingTeams({
      bot: async (): Promise<ActingAccount> => net.as(bot),
      brainName: (): string => brain,
      people: (): TeamPerson[] => this.people,
      teams: (): ReadonlyMap<string, string> => this.teams,
      actAs,
      devices,
      left: {
        get: async (roomId): Promise<LeftRoom | null> =>
          this.left.get(roomId) ?? null,
        set: async (roomId, value): Promise<void> =>
          void this.left.set(roomId, value),
        list: async (): Promise<{ key: string; value: LeftRoom }[]> =>
          [...this.left].map(([key, value]) => ({ key, value })),
      },
      failed,
      now: (): number => net.now,
    });
    this.rooms = new TeamRooms({
      teams: (): ReadonlyMap<string, string> => this.teams,
      visiting: this.visiting,
      brain: (): RoomPerson => ({ id: bot, name: brain }),
      people: (): TeamPerson[] => this.people,
      everyone: (): undefined => undefined,
      isDoor: (): boolean => false,
      doors: async (): Promise<ReadonlyMap<string, RoomDoorPlate>> => new Map(),
      isGroupRoom: (): boolean => false,
      account: async (userId): Promise<RoomAccount> => ({
        matrixUserId: `@${userId}:${domain}`,
        access: "ready",
      }),
      actAs,
      accountRooms: async (userId): Promise<AccountRoom[]> =>
        net.roomsOf(`@${userId}:${domain}`),
      isReadable: async (): Promise<boolean> => true,
      failed,
      devices,
      media: { upload: unused, download: unused },
      readMark: { get: async (): Promise<undefined> => undefined, set: unused },
    });
  }
  async room(userId: string): Promise<Room | undefined> {
    return (await this.rooms.list(userId)).rooms[0];
  }
}

let juniper: Side;
let alder: Side;
const invite = (): Promise<{ roomId: string; unreached: string[] }> =>
  juniper.rooms.open({
    userId: "mara",
    open: {
      kind: "room",
      name: "Lantern night",
      people: ["@noor:juniper.test"],
      teams: [ALDER],
      brain: false,
    },
  });
const accept = async (roomId: string, people: string[]): Promise<void> => {
  net.now += 60_000;
  await alder.visiting.answer({ userId: "lena", roomId, people });
};
const LENA = "@lena:alder.test";
const SAM = "@sam:alder.test";

beforeEach(() => {
  net = new Federation();
  juniper = new Side(JUNIPER, "Juniper", [[ALDER, "Marrow Quay"]]);
  alder = new Side(ALDER, "Alder", [[JUNIPER, "Harbor Studio"]]);
});

describe("a room with another team", () => {
  it("waits at their brain until an admin there says who comes", async () => {
    const { roomId, unreached } = await invite();
    expect(unreached).toEqual([]);
    expect(net.inRoom(roomId)).toEqual([
      "@mara:juniper.test",
      "@noor:juniper.test",
    ]);
    const { invitations } = await alder.rooms.list("lena");
    expect(invitations).toEqual([
      {
        roomId,
        name: "Lantern night",
        from: "Mara Quist",
        team: { id: JUNIPER, name: "Harbor Studio" },
      },
    ]);
    expect((await alder.rooms.list("sam")).invitations).toEqual([]);
    const bySam = { userId: "sam", roomId, people: [SAM] };
    await expect(alder.visiting.answer(bySam)).rejects.toThrow("An admin");

    await accept(roomId, [SAM, LENA]);
    expect(net.inRoom(roomId)).toEqual([
      "@mara:juniper.test",
      "@noor:juniper.test",
      "@_brain:alder.test",
      LENA,
      SAM,
    ]);
    expect((await alder.rooms.list("lena")).invitations).toEqual([]);
    expect(net.said).toEqual([
      "@mara:juniper.test invited Marrow Quay",
      "@lena:alder.test joined with Sam and Alder",
    ]);
  });

  it("shows each side who is there for which team", async () => {
    const { roomId } = await invite();
    await accept(roomId, [LENA]);
    expect(await juniper.room("mara")).toMatchObject({
      kind: "room",
      teams: [{ id: ALDER, name: "Marrow Quay" }],
      people: [
        { name: "Juniper", is: "brain" },
        { name: "Mara", is: "you" },
        { name: "Noor" },
        { is: "their-brain", team: ALDER },
        { id: LENA, team: ALDER },
      ],
    });
    expect((await alder.room("lena"))?.teams).toEqual([
      { id: JUNIPER, name: "Harbor Studio" },
    ]);
    // Without trust, they are strangers like any other.
    alder.teams = new Map();
    const { rooms } = await alder.rooms.list("lena");
    expect(rooms.map(({ name, teams }) => ({ name, teams }))).toEqual([
      { name: "Lantern night", teams: undefined },
    ]);
    expect(
      rooms[0]?.people.map(({ id, team }) => ({ id, team })),
    ).toContainEqual({ id: "@noor:juniper.test", team: undefined });
  });

  it("can be declined, and is nobody's to send but a trusted team's", async () => {
    const { roomId } = await invite();
    alder.teams = new Map();
    expect(await alder.visiting.invitations()).toEqual([]);
    alder.teams = new Map([[JUNIPER, "Harbor Studio"]]);
    await accept(roomId, []);
    expect(await alder.visiting.invitations()).toEqual([]);
    expect(net.inRoom(roomId)).toHaveLength(2);
    juniper.teams = new Map();
    await expect(invite()).rejects.toThrow("Not a team");
  });

  it("says whose brain could not be reached, and asks again", async () => {
    net.away.add(ALDER);
    const { roomId, unreached } = await invite();
    expect(unreached).toEqual([ALDER]);
    expect(net.said).toEqual([]);
    net.away.clear();
    const again = { userId: "noor", roomId, people: [], teams: [ALDER] };
    expect(await juniper.rooms.add(again)).toEqual({ unreached: [] });
    await accept(roomId, [LENA]);
    expect(net.inRoom(roomId)).toContain(LENA);
  });

  it("is left by a whole team at once, which can still read it", async () => {
    const { roomId } = await invite();
    await accept(roomId, [LENA, SAM]);
    const leave = { roomId, withTeam: true };
    await expect(
      juniper.rooms.leave({ ...leave, userId: "noor" }),
    ).rejects.toThrow("An admin");
    await juniper.rooms.leave({ ...leave, userId: "mara" });
    expect(net.inRoom(roomId)).toEqual(["@_brain:alder.test", LENA, SAM]);
    expect(net.said.at(-1)).toBe(
      "@mara:juniper.test left this room with everyone from Juniper",
    );
    for (const one of ["mara", "noor"])
      expect(await juniper.room(one)).toMatchObject({
        id: roomId,
        name: "Lantern night",
        access: "over",
        teams: [{ id: ALDER, name: "Marrow Quay" }],
        people: expect.arrayContaining([
          expect.objectContaining({ id: LENA, team: ALDER }),
        ]),
      });
    expect(juniper.failures).toEqual([]);
    // What cannot be read back takes no other room with it.
    juniper.visiting.leftBy = (): Promise<never> =>
      Promise.reject(new Error("damaged"));
    expect((await juniper.rooms.list("mara")).rooms).toEqual([]);
    expect(juniper.failures).toHaveLength(1);
  });
});

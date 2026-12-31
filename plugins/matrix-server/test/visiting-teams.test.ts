import { beforeEach, describe, expect, it } from "bun:test";
import {
  ROOM_NOTE_MARK,
  type Room,
  type RoomDoorPlate,
  type RoomInvitation,
  type RoomPerson,
} from "@brains/contracts";
import { z } from "@brains/utils/zod";
import type { AccountRoom } from "../src/account-rooms";
import type { ActingAccount } from "../src/room-making";
import { TeamRooms, type TeamPerson } from "../src/team-rooms";
import type { RoomAccount } from "../src/team-rooms-deps";
import { VisitingTeams, type LeftRoom } from "../src/visiting-teams";

const JUNIPER = "juniper.test";
const ALDER = "alder.test";

interface HeldRoom {
  name: string;
  members: Map<string, { membership: string; by: string }>;
  maker: string;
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
  /** A brain that stopped: from this request on, it asks nothing any more. */
  stopsAt: ((matrixUserId: string, path: string) => boolean) | undefined;
  /** Accounts nobody can invite. */
  readonly shut = new Set<string>();
  now = 0;

  as(id: string): ActingAccount {
    const request: ActingAccount["request"] = async (method, path, body) => {
      if (this.stopsAt?.(id, path)) {
        const server = id.split(":")[1] ?? "";
        this.stopsAt = (other): boolean => other.endsWith(`:${server}`);
        throw new Error("the brain stopped here");
      }
      if (path.startsWith("/sync")) return this.invitesOf(id);
      if (path === "/createRoom") {
        const { name, invite } = createSchema.parse(body);
        const roomId = `!room${this.rooms.size}`;
        const members: HeldRoom["members"] = new Map([
          [id, { membership: "join", by: id }],
        ]);
        for (const one of invite)
          members.set(one, { membership: "invite", by: id });
        this.rooms.set(roomId, { name, members, maker: id });
        return { room_id: roomId };
      }
      const [, room = "", step] =
        /^\/(?:rooms|join)\/([^/?]+)(?:\/(\w+))?(?:\?.*)?$/.exec(path) ?? [];
      const via = path.split("?")[1];
      const held = this.rooms.get(decodeURIComponent(room));
      const members = held?.members;
      const own = members?.get(id)?.membership;
      if (!members || !own) throw new Error(`403 ${method} ${path}`);
      const target = z.object({ user_id: z.string() }).safeParse(body).data;
      const other = target?.user_id ?? "";
      if (step === "members") {
        const chunk = [...members].map(([state_key, { membership }]) => ({
          state_key,
          content: { membership },
        }));
        return { chunk };
      }
      if (step === "kick") {
        if (held.maker !== id) return undefined;
        members.set(other, { membership: "leave", by: id });
      } else if (step === "invite") {
        if (own !== "join" || this.shut.has(other)) throw new Error("403");
        if (members.get(other)?.membership === "join")
          throw new Error("403: already joined");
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
          // Of a room one is only invited to, a homeserver tells just this.
          members: [...members]
            .filter(([member]) => joined || member === id || member === own.by)
            .map(([member, { membership }]) => ({
              id: member,
              present: membership !== "leave",
              ...(membership === "invite" && { invited: true }),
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
  /** Those the brain cannot act for. */
  readonly elsewhere = new Set<string>();
  readonly left = new Map<string, LeftRoom>();
  readonly accepted = new Map<string, RoomInvitation>();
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
    const actAs = async (userId: string): Promise<ActingAccount | undefined> =>
      this.elsewhere.has(userId) ? undefined : net.as(`@${userId}:${domain}`);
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
      accountRooms: async (userId): Promise<AccountRoom[]> =>
        net.roomsOf(`@${userId}:${domain}`),
      wait: async (): Promise<void> => undefined,
      bot: async (): Promise<ActingAccount> => net.as(bot),
      brainName: (): string => brain,
      people: (): TeamPerson[] => this.people,
      teams: (): ReadonlyMap<string, string> => this.teams,
      actAs,
      devices,
      accepted: {
        get: async (roomId): Promise<RoomInvitation | null> =>
          this.accepted.get(roomId) ?? null,
        set: async (roomId, value): Promise<void> =>
          void this.accepted.set(roomId, value),
        delete: async (roomId): Promise<boolean> =>
          this.accepted.delete(roomId),
        list: async (): Promise<{ key: string; value: RoomInvitation }[]> =>
          [...this.accepted].map(([key, value]) => ({ key, value })),
      },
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
      accountPage: (): string => "/studio/my-account",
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

  it("lets others in when one of them cannot come, or is there already", async () => {
    const { roomId } = await invite();
    net.rooms.get(roomId)?.members.set(LENA, { membership: "join", by: LENA });
    net.shut.add(SAM);
    await accept(roomId, [LENA, SAM]);
    expect(net.inRoom(roomId)).toContain(LENA);
    expect(net.said.at(-1)).toBe("@lena:alder.test joined with Alder");
  });

  it("is not where the brain stays by itself", async () => {
    const { roomId } = await invite();
    net.shut.add(LENA);
    await expect(accept(roomId, [LENA])).rejects.toThrow("Nobody");
    expect(net.inRoom(roomId)).not.toContain("@_brain:alder.test");
  });

  it("can still be answered when the brain stopped before anyone came in", async () => {
    const { roomId } = await invite();
    net.stopsAt = (_, path): boolean => path.endsWith("/members");
    await expect(accept(roomId, [LENA])).rejects.toThrow();
    expect(net.inRoom(roomId)).toContain("@_brain:alder.test");
    expect(net.inRoom(roomId)).not.toContain(LENA);

    net.stopsAt = undefined;
    net.now += 60_000;
    expect(await alder.visiting.invitations()).toEqual([
      {
        roomId,
        name: "Lantern night",
        from: "Mara Quist",
        team: { id: JUNIPER, name: "Harbor Studio" },
      },
    ]);
    await accept(roomId, [LENA]);
    expect(net.inRoom(roomId)).toContain(LENA);
    expect(alder.accepted.size).toBe(0);
    net.now += 60_000;
    expect(await alder.visiting.invitations()).toEqual([]);
  });

  it("can be declined when the brain stopped before anyone came in", async () => {
    const { roomId } = await invite();
    net.stopsAt = (_, path): boolean => path.endsWith("/members");
    await expect(accept(roomId, [LENA])).rejects.toThrow();
    net.stopsAt = undefined;
    await accept(roomId, []);
    expect(net.inRoom(roomId).join()).not.toContain("alder");
    expect(alder.accepted.size).toBe(0);
    net.now += 60_000;
    expect(await alder.visiting.invitations()).toEqual([]);
  });

  it("is no question any more when the brain stopped after someone came in", async () => {
    const { roomId } = await invite();
    const [invitation] = await alder.visiting.invitations();
    await accept(roomId, [LENA]);
    if (invitation) alder.accepted.set(roomId, invitation);
    net.now += 60_000;
    expect(await alder.visiting.invitations()).toEqual([]);
    expect(alder.accepted.size).toBe(0);
  });

  it("is there later for whoever could not come in at once", async () => {
    const { roomId } = await invite();
    alder.elsewhere.add("sam");
    await accept(roomId, [LENA, SAM]);
    expect(net.inRoom(roomId)).not.toContain(SAM);
    alder.elsewhere.clear();
    expect((await alder.room("sam"))?.id).toBe(roomId);
  });

  it("can be taken back until the other team answers", async () => {
    const { roomId } = await invite();
    const people = ["@noor:juniper.test"];
    await juniper.rooms.add({ userId: "mara", roomId, people });
    // Noor did not make the room, and is in it.
    const noor = { userId: "noor", roomId, teamId: ALDER };
    await juniper.rooms.list("noor");
    await juniper.rooms.withdraw(noor);
    net.now += 60_000;
    expect(await alder.visiting.invitations()).toEqual([]);
    expect(net.said.at(-1)).toBe(
      "@noor:juniper.test withdrew the invitation to Marrow Quay",
    );
    await expect(juniper.rooms.withdraw(noor)).rejects.toThrow("no open");
    await juniper.rooms.add({
      userId: "mara",
      roomId,
      people: [],
      teams: [ALDER],
    });
    await accept(roomId, [LENA]);
    await expect(juniper.rooms.withdraw(noor)).rejects.toThrow("no open");
    expect(net.inRoom(roomId)).toContain("@_brain:alder.test");
  });

  it("is no more a question once the trust ends", async () => {
    const { roomId } = await invite();
    await juniper.visiting.withdraw(ALDER);
    net.now += 60_000;
    expect(await alder.visiting.invitations()).toEqual([]);
    // Who is in one by then stays.
    const again = { userId: "mara", roomId, people: [], teams: [ALDER] };
    await juniper.rooms.add(again);
    await accept(roomId, [LENA]);
    await juniper.visiting.withdraw(ALDER);
    expect(net.inRoom(roomId)).toContain("@_brain:alder.test");
  });

  it("is not what a colleague's other account makes of a room", async () => {
    juniper.people[1]?.accounts.push("@noor:alder.test");
    await juniper.rooms.open({
      userId: "mara",
      open: {
        kind: "room",
        name: "Ours",
        people: ["@noor:juniper.test"],
        brain: true,
      },
    });
    expect(await juniper.room("mara")).toMatchObject({ name: "Ours" });
    expect((await juniper.room("mara"))?.teams ?? []).toEqual([]);
  });

  it("leaves no room behind when the team is not trusted", async () => {
    juniper.teams = new Map();
    await expect(invite()).rejects.toThrow("Not a team");
    expect(net.rooms.size).toBe(0);
  });

  it("is not left by the brain while someone of the team is still in it", async () => {
    const { roomId } = await invite();
    await accept(roomId, [LENA, SAM]);
    alder.elsewhere.add("sam");
    const leave = { roomId, withTeam: true, userId: "lena" };
    await expect(alder.rooms.leave(leave)).rejects.toThrow(SAM);
    expect(net.inRoom(roomId)).toContain(LENA);
    expect(net.inRoom(roomId)).toContain("@_brain:alder.test");
    // Whoever made the room can take them out.
    juniper.elsewhere.add("noor");
    await juniper.rooms.leave({ roomId, withTeam: true, userId: "mara" });
    expect(net.inRoom(roomId).join()).not.toContain("juniper");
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

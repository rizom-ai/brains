import { beforeEach, describe, expect, it } from "bun:test";
import { z } from "@brains/utils/zod";
import {
  allInGroup,
  keepGroupRooms,
  type GroupMember,
} from "../src/group-rooms";
import {
  claimRoomMaking,
  EVERYONE_ROOM,
  InviteWaits,
  type StuckInvite,
  keepRoom,
  type RoomClaim,
  type TeamMember,
} from "../src/kept-room";

const BOT = "@_brain:brain";
const ALIAS = "#everyone:brain";

interface Member {
  membership: string;
  sender: string;
}
interface Room {
  creator: string;
  members: Map<string, Member>;
  created: Record<string, unknown>;
  state: Map<string, unknown>;
}

/** The homeserver's rooms, as the brain's bot meets them. */
class Homeserver {
  readonly rooms = new Map<string, Room>();
  readonly aliases = new Map<string, string>();
  readonly requests: string[] = [];
  refuseInvite: string | undefined;
  /** What it answers when it refuses. */
  refusal = 500;

  addRoom(
    alias: string,
    creator: string,
    created: { name?: string; power_level_content_override?: object } = {},
  ): Room {
    const id = `!room${this.rooms.size + 1}:brain`;
    const room: Room = {
      creator,
      created,
      state: new Map<string, unknown>([
        ["m.room.name", { name: created.name }],
        [
          "m.room.power_levels",
          {
            users: { [creator]: 100 },
            ...created.power_level_content_override,
          },
        ],
      ]),
      members: new Map([[creator, { membership: "join", sender: creator }]]),
    };
    this.rooms.set(id, room);
    this.aliases.set(alias, id);
    return room;
  }

  readonly asBot = async (
    method: "GET" | "POST" | "PUT",
    path: string,
    body?: unknown,
    allowed: readonly number[] = [],
  ): Promise<unknown> => {
    const refuse = (status: number): undefined => {
      if (!allowed.includes(status)) throw new Error(`${path}: ${status}`);
    };
    const parts = path.split("/").slice(1).map(decodeURIComponent);
    if (parts[0] === "directory") {
      const id = this.aliases.get(parts[2] ?? "");
      return id ? { room_id: id } : refuse(404);
    }
    this.requests.push(`${method} ${parts.at(-1)}`);
    if (parts[0] === "createRoom") {
      const { room_alias_name: name } = z
        .looseObject({ room_alias_name: z.string() })
        .parse(body);
      // The homeserver lets two that ask at once both have the name.
      const alias = `#${name}:brain`;
      this.addRoom(
        alias,
        BOT,
        z
          .looseObject({
            name: z.string(),
            power_level_content_override: z.looseObject({}),
          })
          .parse(body),
      );
      return { room_id: this.aliases.get(alias) };
    }
    const room = this.rooms.get(parts[1] ?? "");
    if (room?.members.get(BOT)?.membership !== "join") return refuse(403);
    const type = parts[3];
    if (parts[2] === "state" && type) {
      if (method === "GET") return room.state.get(type);
      room.state.set(type, body);
      return {};
    }
    if (parts[2] === "state") {
      return [
        ...[...room.state].map(([kind, content]) => ({
          type: kind,
          state_key: "",
          sender: room.creator,
          content,
        })),
        {
          type: "m.room.create",
          state_key: "",
          sender: room.creator,
          content: {},
        },
        ...[...room.members].map(([id, { membership, sender }]) => ({
          type: "m.room.member",
          state_key: id,
          sender,
          content: { membership },
        })),
      ];
    }
    const { user_id: who } = z.looseObject({ user_id: z.string() }).parse(body);
    if (parts[2] === "invite" && this.refuseInvite === who)
      return refuse(this.refusal);
    room.members.set(who, {
      membership: parts[2] === "invite" ? "invite" : "leave",
      sender: BOT,
    });
    return {};
  };
}

let server: Homeserver;
beforeEach(() => {
  server = new Homeserver();
});

/** Someone of the team, whose brain device joins what it is invited to. */
function member(name: string, more: Partial<TeamMember> = {}): TeamMember {
  const id = `@${name}:brain`;
  return {
    name,
    active: true,
    accounts: [id],
    device: {
      matrixUserId: id,
      join: async (roomId): Promise<void> => {
        server.rooms.get(roomId)?.members.set(id, {
          membership: "join",
          sender: id,
        });
      },
    },
    ...more,
  };
}

let claim: RoomClaim | null;
const claims = {
  get: async (): Promise<RoomClaim | null> => claim,
  swap: async (
    expected: RoomClaim | null,
    value: RoomClaim,
  ): Promise<boolean> => {
    if (claim?.id !== expected?.id) return false;
    claim = value;
    return true;
  },
};
let now: number;
beforeEach(() => {
  claim = null;
  now = 1_000_000;
});

const problems: unknown[] = [];
let waits: InviteWaits;
let stuck: StuckInvite[];
beforeEach(() => {
  stuck = [];
  waits = new InviteWaits(
    () => now,
    (invite) => void stuck.push(invite),
  );
});
let left: string[] | undefined;
const keep = async (...people: TeamMember[]): Promise<string | undefined> => {
  const kept = await keepRoom({
    isDoor: (id) => id.startsWith("@_door_"),
    room: EVERYONE_ROOM,
    request: server.asBot,
    botUserId: BOT,
    serverName: "brain",
    people,
    mayMake: () => claimRoomMaking(claims, () => now),
    waits,
    failed: (error) => void problems.push(error),
  });
  left = kept?.left;
  return kept?.roomId;
};

const membership = (id: string): string | undefined =>
  server.rooms.get(server.aliases.get(ALIAS) ?? "")?.members.get(id)
    ?.membership;

describe("the team's room", () => {
  beforeEach(() => void problems.splice(0));

  it("is made once, encrypted, by invitation, and read from there on", async () => {
    const roomId = await keep(member("ada"), member("bob"));
    expect(await keep(member("ada"), member("bob"))).toBe(roomId);
    expect(server.rooms.size).toBe(1);
    expect(membership("@ada:brain")).toBe("join");
    expect(membership("@bob:brain")).toBe("join");
    const created = server.rooms.get(roomId ?? "")?.created;
    expect(created).toMatchObject({
      name: "Everyone",
      preset: "private_chat",
      // Only the brain says who is in it.
      power_level_content_override: { invite: 100, kick: 100, ban: 100 },
    });
    expect(created?.["initial_state"]).toEqual([
      {
        type: "m.room.encryption",
        state_key: "",
        content: { algorithm: "m.megolm.v1.aes-sha2" },
      },
      {
        type: "m.room.join_rules",
        state_key: "",
        content: { join_rule: "invite" },
      },
      {
        type: "m.room.history_visibility",
        state_key: "",
        content: { history_visibility: "invited" },
      },
      {
        type: "m.room.guest_access",
        state_key: "",
        content: { guest_access: "forbidden" },
      },
    ]);
  });

  it("is made by one brain when two start at once", async () => {
    await Promise.all([keep(member("ada")), keep(member("ada"))]);
    expect(server.rooms.size).toBe(1);
    await keep(member("ada"));
    expect(membership("@ada:brain")).toBe("join");
    expect(problems).toEqual([]);
  });

  it("is made by the next brain when the first stopped halfway", async () => {
    await claimRoomMaking(claims, () => now);
    expect(await keep(member("ada"))).toBeUndefined();
    now += 60_000;
    expect(await keep(member("ada"))).toBeDefined();
  });

  it("asks nothing of the homeserver but its state when all is well", async () => {
    await keep(member("ada"));
    server.requests.splice(0);
    await keep(member("ada"));
    expect(server.requests).toEqual(["GET state"]);
  });

  it("takes in who joins the team, on every account of theirs", async () => {
    await keep(member("ada"));
    await keep(
      member("ada"),
      member("bob", { accounts: ["@bob:brain", "@bob:elsewhere"] }),
    );
    expect(membership("@bob:brain")).toBe("join");
    expect(membership("@bob:elsewhere")).toBe("invite");
  });

  it("invites someone whose keys another app holds, who joins there", async () => {
    await keep(member("ada", { device: undefined }));
    expect(membership("@ada:brain")).toBe("invite");
  });

  it("lets go of who is suspended or removed, on every account", async () => {
    const accounts = ["@bob:brain", "@bob:elsewhere"];
    await keep(member("ada"), member("bob", { accounts }), member("eve"));
    await keep(member("ada"), member("bob", { accounts, active: false }));
    expect(membership("@bob:brain")).toBe("leave");
    expect(membership("@bob:elsewhere")).toBe("leave");
    expect(membership("@eve:brain")).toBe("leave");
    expect(membership("@ada:brain")).toBe("join");
    expect(membership(BOT)).toBe("join");

    // Back in the team is back in the room.
    await keep(member("ada"), member("bob", { accounts }));
    expect(membership("@bob:brain")).toBe("join");
  });

  it("leaves the accounts of a connected channel in it", async () => {
    const roomId = await keep(member("ada"));
    const members = server.rooms.get(roomId ?? "")?.members;
    for (const id of ["@_door_discord_77:brain", "@guest:brain"])
      members?.set(id, { membership: "join", sender: BOT });
    await keep(member("ada"));
    expect(membership("@_door_discord_77:brain")).toBe("join");
    expect(membership("@guest:brain")).toBe("leave");
  });

  it("does not fetch back who left by themselves", async () => {
    const roomId = await keep(member("ada"), member("bob"));
    server.rooms.get(roomId ?? "")?.members.set("@bob:brain", {
      membership: "leave",
      sender: "@bob:brain",
    });
    await keep(member("ada"), member("bob"));
    expect(membership("@bob:brain")).toBe("leave");
    expect(left).toEqual(["@bob:brain"]);
  });

  it("brings nobody into a room of the same name that is someone else's", async () => {
    const theirs = server.addRoom(ALIAS, "@eve:brain");
    expect(await keep(member("ada"))).toBeUndefined();
    // Not even when they let the bot in.
    theirs.members.set(BOT, { membership: "join", sender: BOT });
    expect(await keep(member("ada"))).toBeUndefined();
    expect(theirs.members.has("@ada:brain")).toBe(false);
    expect(problems).toHaveLength(2);
  });

  it("goes on with the others when one person cannot be brought in", async () => {
    server.refuseInvite = "@ada:brain";
    await keep(member("ada"), member("bob"));
    expect(membership("@bob:brain")).toBe("join");
    expect(problems).toHaveLength(1);
    server.refuseInvite = undefined;
    now += 60_000;
    await keep(member("ada"), member("bob"));
    expect(membership("@ada:brain")).toBe("join");
  });

  const MINUTE = 60_000;
  const elsewhere = "@ada:no-such.server";
  const invitesIn = async (
    minutes: number,
    ada: TeamMember,
  ): Promise<number[]> => {
    const asked: number[] = [];
    for (const minute of Array.from({ length: minutes }, (_, at) => at)) {
      server.requests.splice(0);
      await keep(ada);
      if (server.requests.includes("POST invite")) asked.push(minute);
      now += MINUTE;
    }
    return asked;
  };

  for (const status of [400, 403, 429, 500])
    it(`waits twice as long after each invitation answered with ${status}`, async () => {
      server.refuseInvite = elsewhere;
      server.refusal = status;
      const ada = member("ada", { accounts: [elsewhere, "@ada:brain"] });
      await keep(ada);
      // Her other account comes in all the same.
      expect(membership("@ada:brain")).toBe("join");
      now += MINUTE;
      expect(await invitesIn(31, ada)).toEqual([0, 2, 6, 14, 30]);
      // Each is logged, and nothing between them.
      expect(problems).toHaveLength(6);
    });

  it("says once who cannot be invited, when it is down to once a day", async () => {
    server.refuseInvite = elsewhere;
    const ada = member("ada", { accounts: [elsewhere] });
    const days = 6 * 24 * 60;
    const asked = await invitesIn(days, ada);
    expect(
      asked.slice(-3).map((at, i, all) => at - (all[i - 1] ?? at)),
    ).toEqual([0, 24 * 60, 24 * 60]);
    expect(stuck).toEqual([
      expect.objectContaining({ person: "ada", account: elsewhere }),
    ]);
    // That line stands for the attempt it was about.
    expect(problems).toHaveLength(asked.length - 1);
  });

  it("starts over once the account came in, or was changed", async () => {
    server.refuseInvite = elsewhere;
    const ada = member("ada", { accounts: [elsewhere] });
    await invitesIn(40, ada);
    waits.keepOnly(["@ada:some.server"]);
    server.requests.splice(0);
    await keep(ada);
    expect(server.requests).toContain("POST invite");

    server.refuseInvite = undefined;
    now += MINUTE;
    await keep(ada);
    expect(membership(elsewhere)).toBe("invite");
    server.rooms
      .get(server.aliases.get(ALIAS) ?? "")
      ?.members.delete(elsewhere);
    server.refuseInvite = elsewhere;
    expect(await invitesIn(4, ada)).toEqual([0, 1, 3]);
  });

  it("keeps everyone when the list of people comes back empty", async () => {
    await keep(member("ada"));
    await keep();
    expect(membership("@ada:brain")).toBe("join");
  });
});

describe("a group's room", () => {
  beforeEach(() => void problems.splice(0));

  let kept: Map<string, { roomId: string }>;
  beforeEach(() => {
    kept = new Map();
  });
  const ada: GroupMember = { ...member("ada"), personId: "p-ada" };
  const bob: GroupMember = { ...member("bob"), personId: "p-bob" };
  const board = { id: "grp_1", name: "Board", hasRoom: true };
  const tend = (
    group: Partial<typeof board> | undefined,
    ...memberPersonIds: string[]
  ): Promise<ReadonlyMap<string, string>> =>
    keepGroupRooms({
      request: server.asBot,
      botUserId: BOT,
      serverName: "brain",
      groups: group ? [{ ...board, ...group, memberPersonIds }] : [],
      people: [ada, bob],
      kept: {
        list: async () => [...kept].map(([key, value]) => ({ key, value })),
        set: async (key, value) => void kept.set(key, value),
        delete: async (key) => void kept.delete(key),
      },
      mayMake: async () => true,
      waits,
      failed: (error) => void problems.push(error),
    });
  const room = (): Room => {
    const found = server.rooms.get("!room1:brain");
    if (!found) throw new Error("There is no room");
    return found;
  };
  const inviting = (): unknown =>
    z
      .looseObject({ invite: z.number() })
      .parse(room().state.get("m.room.power_levels")).invite;

  it("is there once the group is given one, for its members alone", async () => {
    expect([...(await tend({ hasRoom: false }, "p-ada"))]).toEqual([]);
    expect(server.rooms.size).toBe(0);
    expect([...(await tend({}, "p-ada"))]).toEqual([["!room1:brain", "grp_1"]]);
    expect(room().state.get("m.room.name")).toEqual({ name: "Board" });
    expect([...room().members.keys()]).toEqual([BOT, "@ada:brain"]);
    expect(inviting()).toBe(100);
  });

  it("follows who is in the group, and its name", async () => {
    await tend({}, "p-ada");
    await tend({ name: "Council" }, "p-bob");
    expect(room().state.get("m.room.name")).toEqual({ name: "Council" });
    expect(room().members.get("@ada:brain")?.membership).toBe("leave");
    expect(room().members.get("@bob:brain")?.membership).toBe("join");
    // Taken out by the brain, so the way back is through the group.
    await tend({ name: "Council" }, "p-ada", "p-bob");
    expect(room().members.get("@ada:brain")?.membership).toBe("join");
    expect(server.rooms.size).toBe(1);
  });

  it("reads as the group only while everyone there is in it", () => {
    const group = { ...board, memberPersonIds: ["p-ada", "p-bob"] };
    const both = ["@ada:brain", "@bob:brain"];
    expect(allInGroup(group, [ada, bob], both)).toBe(true);
    expect(allInGroup(group, [ada, bob], [...both, "@x:else"])).toBe(false);
    expect(allInGroup(group, [ada, { ...bob, active: false }], both)).toBe(
      false,
    );
    expect(
      allInGroup({ ...group, memberPersonIds: ["p-ada"] }, [ada, bob], both),
    ).toBe(false);
    expect(allInGroup(group, [ada, bob], [])).toBe(false);
  });

  it("becomes its people's own when the group is gone or lets it go", async () => {
    await tend({}, "p-ada", "p-bob");
    expect([...(await tend(undefined))]).toEqual([]);
    expect(room().members.get("@ada:brain")?.membership).toBe("join");
    expect(inviting()).toBe(0);
    server.requests.splice(0);
    await tend(undefined);
    expect(server.requests).toEqual([]);
  });

  it("is the same room when the group takes it back", async () => {
    await tend({}, "p-ada");
    await tend({ hasRoom: false }, "p-ada");
    await tend({}, "p-ada");
    expect(server.rooms.size).toBe(1);
    expect(inviting()).toBe(100);
    expect(problems).toEqual([]);
  });
});

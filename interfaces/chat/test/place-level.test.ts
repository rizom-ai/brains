import { describe, expect, it } from "bun:test";
import type { AuthPrincipal } from "@brains/contracts";
import type { ChannelIdentityAccess } from "@brains/plugins";
import {
  PlaceLevels,
  contentLevel,
  stillFits,
  type KeptRoom,
  type Place,
  type PlacedThread,
} from "../src/place-level";

const BOT = "@_brain:brain.example.com";
const MIRA = "@mira:brain.example.com";
const JO = "@jo:brain.example.com";
const STRANGER = "@sam:elsewhere.example";

function event(
  type: string,
  key: string,
  content: Record<string, unknown>,
): Record<string, unknown> {
  return { type, state_key: key, content };
}

function room(
  members: Record<string, string>,
  options: { joinRule?: string; history?: string } = {},
): Record<string, unknown>[] {
  return [
    event("m.room.join_rules", "", { join_rule: options.joinRule ?? "invite" }),
    event("m.room.history_visibility", "", {
      history_visibility: options.history ?? "shared",
    }),
    event("m.room.member", BOT, { membership: "join" }),
    ...Object.entries(members).map(([id, membership]) =>
      event("m.room.member", id, { membership }),
    ),
  ];
}

function principal(
  userId: string,
  permissionLevel: AuthPrincipal["permissionLevel"],
): AuthPrincipal {
  return {
    userId,
    personId: userId,
    displayName: userId,
    role: permissionLevel,
    status: "active",
    permissionLevel,
    isAnchor: false,
  };
}

const LINKED: Record<string, AuthPrincipal["permissionLevel"]> = {
  [MIRA]: "admin",
  [JO]: "trusted",
};

interface Setup {
  linked?: Record<string, AuthPrincipal["permissionLevel"]>;
  denied?: string[];
  spaces?: string[];
  teamChannels?: string[];
  /** What the permission rules say of everyone. */
  rules?: "public" | "trusted";
  policy?: false;
  /** The group the room is given to, and who asked about it. */
  group?: (roomId: string, present: string[]) => Promise<KeptRoom>;
}

function levels(setup: Setup = {}): PlaceLevels {
  const linked = setup.linked ?? LINKED;
  return new PlaceLevels({
    policyOf: () =>
      setup.policy === false
        ? undefined
        : {
            allowDMs: true,
            userId: BOT,
            ...(setup.teamChannels ? { teamChannels: setup.teamChannels } : {}),
          },
    spaces: () => setup.spaces ?? [],
    permissions: {
      // A configured space trusts whoever speaks in it, known or not.
      getUserLevel: (_type, _id, context) =>
        context?.channelId ? "trusted" : (setup.rules ?? "public"),
      isAnchor: () => false,
    },
    identityAccess: (): ChannelIdentityAccess => ({
      resolveIdentityAccess: async ({
        subject,
      }): ReturnType<ChannelIdentityAccess["resolveIdentityAccess"]> => {
        if (setup.denied?.includes(subject)) return { state: "denied" };
        const level = linked[subject];
        return level
          ? { state: "resolved", principal: principal(subject, level) }
          : { state: "unbound" };
      },
    }),
    roomOf:
      setup.group ??
      (async (): Promise<KeptRoom> => ({
        kept: false,
        doorAccounts: [],
      })),
    logger: { debug: (): void => {} },
  });
}

function matrixThread(
  roomState: () => Promise<unknown>,
  isDM = false,
): PlacedThread {
  const id = `matrix:${encodeURIComponent("!room:brain.example.com")}`;
  return {
    id,
    channelId: id,
    isDM,
    adapter: Object.assign(
      { name: "matrix" },
      {
        getClient: () => ({
          roomState,
          getJoinedRooms: async () => ({ joined_rooms: [] }),
          sendStateEvent: async () => ({}),
          sendTyping: async () => ({}),
        }),
      },
    ),
  };
}

function inRoom(state: unknown, setup?: Setup, isDM?: boolean): Promise<Place> {
  return levels(setup).of(matrixThread(async () => state, isDM));
}

const PUBLIC: Place = {
  kind: "shared",
  audience: { permissionLevel: "public", directMessages: true },
};
const TEAM: Place = {
  kind: "shared",
  audience: { permissionLevel: "trusted", directMessages: true },
};

describe("the level of a Matrix room", () => {
  it("is the team's while everyone in it is known, and never higher", async () => {
    expect(await inRoom(room({ [MIRA]: "join", [JO]: "join" }))).toEqual(TEAM);
    expect(
      await inRoom(room({ [MIRA]: "join", [JO]: "join" }), {
        linked: { [MIRA]: "admin", [JO]: "admin" },
      }),
    ).toEqual(TEAM);
  });

  it("is a group's when everyone in it is in the group", async () => {
    const asked: unknown[] = [];
    const group = async (...args: unknown[]): Promise<KeptRoom> => {
      asked.push(args);
      return { groupId: "grp_board", kept: true, doorAccounts: [] };
    };
    const state = room({ [MIRA]: "join", [JO]: "invite" });
    const board = await inRoom(state, { group });
    expect(board).toMatchObject({
      audience: { groupId: "grp_board" },
      kept: true,
    });
    expect(asked).toEqual([["!room:brain.example.com", [MIRA, JO]]]);
    // Someone unknown there: whose room it is no longer matters.
    const open = room({ [MIRA]: "join", [JO]: "join", [STRANGER]: "invite" });
    expect(await inRoom(open, { group })).toEqual(PUBLIC);
    expect(asked).toHaveLength(1);
    // Nobody to ask is no reason not to answer.
    const away = async (): Promise<never> => {
      throw new Error("away");
    };
    expect(await inRoom(state, { group: away })).toEqual(TEAM);
    // An answer for the group is not shown once the room is the team's.
    expect(stillFits(TEAM, board)).toBe(false);
    expect(stillFits(board, board)).toBe(true);
    expect(stillFits(board, TEAM)).toBe(true);
  });

  it("stays the team's with a door the brain vouches for", async () => {
    const door = "@_door_discord_c7:brain.example.com";
    const state = room({ [MIRA]: "join", [door]: "join" });
    const vouches =
      (doorAccounts: string[]) => async (): Promise<KeptRoom> => ({
        kept: true,
        doorAccounts,
      });
    expect(await inRoom(state, { group: vouches([door]) })).toEqual({
      ...TEAM,
      kept: true,
    });
    // An account that only has such a name, and one of another server.
    expect(await inRoom(state, { group: vouches([]) })).toEqual(PUBLIC);
    const elsewhere = "@_door_discord_c7:elsewhere.example";
    expect(
      await inRoom(room({ [MIRA]: "join", [elsewhere]: "join" }), {
        group: vouches([elsewhere]),
      }),
    ).toEqual(PUBLIC);
  });

  it("drops to public for one unknown member, joined or only invited", async () => {
    for (const membership of ["join", "invite"]) {
      expect(
        await inRoom(
          room({ [MIRA]: "join", [JO]: "join", [STRANGER]: membership }),
        ),
      ).toEqual(PUBLIC);
    }
  });

  it("rises again once the unknown member left or was removed", async () => {
    for (const membership of ["leave", "ban"]) {
      expect(
        await inRoom(
          room({ [MIRA]: "join", [JO]: "join", [STRANGER]: membership }),
        ),
      ).toEqual(TEAM);
    }
  });

  it("counts people from other servers and other brains as unknown until linked", async () => {
    const peer = "@_brain:peer.example";
    for (const other of [STRANGER, peer]) {
      const state = room({ [MIRA]: "join", [other]: "join" });
      expect(await inRoom(state, { rules: "trusted" })).toEqual(PUBLIC);
      expect(
        await inRoom(state, {
          linked: { [MIRA]: "admin", [other]: "trusted" },
        }),
      ).toEqual(TEAM);
    }
  });

  it("takes the permission rules' word for people on its own server", async () => {
    const state = room({ [MIRA]: "join", "@kai:brain.example.com": "join" });
    expect(await inRoom(state)).toEqual(PUBLIC);
    expect(await inRoom(state, { rules: "trusted" })).toEqual(TEAM);
  });

  it("does not count a suspended or unlinked account as known", async () => {
    expect(
      await inRoom(room({ [MIRA]: "join", [JO]: "join" }), {
        denied: [JO],
        rules: "trusted",
      }),
    ).toEqual(PUBLIC);
  });

  it("is public when people may join or read the history by themselves", async () => {
    const members = { [MIRA]: "join", [JO]: "join" };
    for (const options of [
      { joinRule: "public" },
      { joinRule: "restricted" },
      { history: "world_readable" },
    ]) {
      expect(await inRoom(room(members, options))).toEqual(PUBLIC);
      expect(await inRoom(room({ [MIRA]: "join" }, options))).toEqual(PUBLIC);
    }
  });

  it("is public while an invitation by email is open", async () => {
    const invited = [
      ...room({ [MIRA]: "join", [JO]: "join" }),
      event("m.room.third_party_invite", "token-1", { display_name: "s...@e" }),
    ];
    expect(await inRoom(invited)).toEqual(PUBLIC);
    const accepted = [
      ...room({ [MIRA]: "join" }),
      event("m.room.member", JO, {
        membership: "join",
        third_party_invite: { signed: { token: "token-1" } },
      }),
      event("m.room.third_party_invite", "token-1", { display_name: "s...@e" }),
    ];
    expect(await inRoom(accepted)).toEqual(TEAM);
  });

  it("is private only for the bot and one person, whatever the room is marked as", async () => {
    expect(await inRoom(room({ [MIRA]: "join" }))).toEqual({
      kind: "private",
      person: MIRA,
    });
    expect(
      await inRoom(room({ [MIRA]: "join", [JO]: "join" }), undefined, true),
    ).toEqual(TEAM);
  });

  it("is public when the room cannot be read", async () => {
    expect(
      await levels().of(
        matrixThread(() => Promise.reject(new Error("homeserver away"))),
      ),
    ).toEqual(PUBLIC);
    expect(await inRoom("not a room's state")).toEqual(PUBLIC);
    expect(await inRoom([])).toEqual(PUBLIC);
    const noClient = {
      ...matrixThread(async () => []),
      adapter: { name: "matrix" },
    };
    expect(await levels().of(noClient)).toEqual(PUBLIC);
  });

  it("reads the members again for every answer", async () => {
    const members: Record<string, string> = { [MIRA]: "join", [JO]: "join" };
    const thread = matrixThread(async () => room(members));
    const places = levels();
    expect(await places.of(thread)).toEqual(TEAM);
    members[STRANGER] = "invite";
    expect(await places.of(thread)).toEqual(PUBLIC);
  });
});

describe("the level of a Discord or Slack channel", () => {
  const discord: PlacedThread = {
    id: "discord:guild-1:channel-1:thread-1",
    channelId: "discord:guild-1:channel-1",
    isDM: false,
    adapter: { name: "discord" },
  };
  const slack: PlacedThread = {
    id: "slack:C1:171.1",
    channelId: "slack:C1",
    isDM: false,
    adapter: { name: "slack" },
  };

  it("is public until an admin or a configured space says otherwise", async () => {
    for (const thread of [discord, slack])
      expect(await levels().of(thread)).toEqual(PUBLIC);
  });

  it("is the team's in a configured space, threads included", async () => {
    const places = levels({ spaces: ["discord:channel-1", "slack:C1"] });
    for (const thread of [discord, slack])
      expect(await places.of(thread)).toEqual(TEAM);
  });

  it("is what the admin's list says once there is one, over the spaces", async () => {
    const listed = levels({ teamChannels: ["channel-1", "C1"] });
    for (const thread of [discord, slack])
      expect(await listed.of(thread)).toEqual(TEAM);
    const unlisted = levels({
      teamChannels: ["channel-2"],
      spaces: ["discord:channel-1"],
    });
    expect(await unlisted.of(discord)).toEqual(PUBLIC);
    const emptied = levels({ teamChannels: [], spaces: ["discord:channel-1"] });
    expect(await emptied.of(discord)).toEqual(TEAM);
  });

  it("is private only in a direct message", async () => {
    expect(
      await levels().of({ ...discord, id: "discord:@me:dm-1", isDM: true }),
    ).toEqual({ kind: "private" });
    // Slack gives a group message a channel's id.
    expect(
      await levels().of({ ...slack, id: "slack:G1:1", channelId: "slack:G1" }),
    ).toEqual(PUBLIC);
  });

  it("is public for a platform the brain no longer serves", async () => {
    expect(
      await levels({ policy: false, spaces: ["discord:channel-1"] }).of(
        discord,
      ),
    ).toEqual({
      kind: "shared",
      audience: { permissionLevel: "public", directMessages: false },
    });
  });
});

describe("what a place shows", () => {
  it("is the lower of the asker's level and the place's", () => {
    const admin = { userId: MIRA, permissionLevel: "admin" as const };
    const stranger = { userId: STRANGER, permissionLevel: "public" as const };
    expect(contentLevel(PUBLIC, admin)).toBe("public");
    expect(contentLevel(TEAM, admin)).toBe("trusted");
    expect(contentLevel(TEAM, stranger)).toBe("public");
    expect(contentLevel({ kind: "private", person: MIRA }, admin)).toBe(
      "admin",
    );
    expect(contentLevel({ kind: "private", person: JO }, admin)).toBe("public");
  });

  it("no longer fits once more people can read along", () => {
    const mira: Place = { kind: "private", person: MIRA };
    expect(stillFits(mira, mira)).toBe(true);
    expect(stillFits({ kind: "private", person: JO }, mira)).toBe(false);
    expect(stillFits(TEAM, mira)).toBe(false);
    expect(stillFits(PUBLIC, TEAM)).toBe(false);
    expect(stillFits(TEAM, TEAM)).toBe(true);
    expect(stillFits(TEAM, PUBLIC)).toBe(true);
  });
});

import { describe, expect, it } from "bun:test";
import {
  BRAIN_CHAT_CLAIM_MS,
  keepOpening,
  openBrainChat,
  type BrainChatState,
  type BrainChatStore,
} from "../src/brain-chat";
import { z } from "@brains/utils/zod";

const ADA = "@ada:brain.example.com";
const BOT = "@_brain:brain.example.com";
const MINUTE = 60_000;

interface Room {
  members: Record<string, string>;
  brainMade?: boolean;
  /** Who invited Ada. */
  invitedBy?: string;
  encrypted?: boolean;
}

const createSchema = z.looseObject({
  invite: z.array(z.string()),
  creation_content: z.record(z.string(), z.unknown()).optional(),
});

/** A homeserver holding Ada's rooms, and the direct chats of Ada and the bot. */
function homeserver(
  rooms: Record<string, Room> = {},
  botDirect: string[] = [],
): {
  rooms: Record<string, Room>;
  direct: { value: unknown };
  created: unknown[];
  request: Parameters<typeof openBrainChat>[0]["request"];
  botRequest: Parameters<typeof openBrainChat>[0]["request"];
  /** What was changed, by whom, in order. */
  changes: string[];
  failNext: (path: string) => void;
} {
  const direct: { value: unknown } = { value: undefined };
  const created: unknown[] = [];
  const changes: string[] = [];
  let failing: string | undefined;
  const members = (id: string): unknown => ({
    chunk: Object.entries(rooms[id]?.members ?? {}).map(
      ([state_key, membership]) => ({
        state_key,
        sender:
          membership === "invite" ? (rooms[id]?.invitedBy ?? BOT) : state_key,
        content: { membership },
      }),
    ),
  });
  return {
    changes,
    botRequest: async (
      method,
      encoded,
      _body,
      allowed = [],
    ): Promise<unknown> => {
      const path = decodeURIComponent(encoded);
      if (path === `/user/${BOT}/account_data/m.direct`) {
        return botDirect.length > 0 ? { [ADA]: botDirect } : undefined;
      }
      const [, id = "", rest = ""] =
        /^\/rooms\/([^/]+)\/(.*)$/.exec(path) ?? [];
      const room = rooms[id];
      if (rest === "members") {
        if (room?.members[BOT] === "join") return members(id);
        if (allowed.includes(403)) return undefined;
      }
      if (rest === "state/m.room.encryption/" && room) {
        if (method === "PUT") {
          room.encrypted = true;
          changes.push("bot encrypts");
          return {};
        }
        return room.encrypted ? { algorithm: "megolm" } : undefined;
      }
      throw new Error(`unexpected bot ${method} ${path}`);
    },
    rooms,
    direct,
    created,
    failNext: (path): void => {
      failing = path;
    },
    request: async (method, encoded, body): Promise<unknown> => {
      const path = decodeURIComponent(encoded);
      if (failing && path.includes(failing)) {
        failing = undefined;
        throw new Error("the brain stopped here");
      }
      if (path === "/joined_rooms") {
        return {
          joined_rooms: Object.keys(rooms).filter(
            (id) => rooms[id]?.members[ADA] === "join",
          ),
        };
      }
      const [, id = "", rest = ""] =
        /^\/rooms\/([^/]+)\/(.*)$/.exec(path) ?? [];
      if (rest === "members") return members(id);
      if (path.startsWith("/join/")) {
        const joined = rooms[path.slice("/join/".length)];
        if (!joined?.members[ADA]) throw new Error("not invited");
        joined.members[ADA] = "join";
        changes.push("ada joins");
        return {};
      }
      if (rest === "state/m.room.create/") {
        return rooms[id]?.brainMade ? { "ai.rizom.brain_chat": true } : {};
      }
      if (path === `/user/${ADA}/account_data/m.direct`) {
        if (method === "GET") return direct.value;
        direct.value = body;
        changes.push("ada lists");
        return {};
      }
      if (path === "/createRoom") {
        const parsed = createSchema.parse(body);
        created.push(parsed);
        const room = `!new${created.length}:brain.example.com`;
        rooms[room] = {
          members: { [ADA]: "join", [parsed.invite[0] ?? ""]: "invite" },
          brainMade: parsed.creation_content?.["ai.rizom.brain_chat"] === true,
        };
        return { room_id: room };
      }
      throw new Error(`unexpected ${method} ${path}`);
    },
  };
}

function memoryStore(): BrainChatStore {
  let row: BrainChatState | null = null;
  return {
    get: async () => row,
    swap: async (expected, value): Promise<boolean> => {
      if (JSON.stringify(row) !== JSON.stringify(expected)) return false;
      row = value;
      return true;
    },
  };
}

function open(
  server: ReturnType<typeof homeserver>,
  store: BrainChatStore,
  now = 0,
): Promise<"done" | "busy"> {
  return openBrainChat({
    request: server.request,
    botRequest: server.botRequest,
    personUserId: ADA,
    botUserId: BOT,
    store,
    now: () => now,
  });
}

describe("a person's ready-made chat with their brain", () => {
  it("is opened from their account, private and encrypted, and listed as direct", async () => {
    const server = homeserver();
    server.direct.value = { "@bob:x": ["!bob:x"] };

    expect(await open(server, memoryStore())).toBe("done");

    expect(server.created).toEqual([
      {
        is_direct: true,
        invite: [BOT],
        preset: "trusted_private_chat",
        creation_content: { "ai.rizom.brain_chat": true },
        initial_state: [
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
        ],
      },
    ]);
    expect(server.direct.value).toEqual({
      "@bob:x": ["!bob:x"],
      [BOT]: ["!new1:brain.example.com"],
    });
  });

  it("is opened once, and does not come back when the person leaves it", async () => {
    const server = homeserver();
    const store = memoryStore();
    await open(server, store);
    delete server.rooms["!new1:brain.example.com"];

    expect(await open(server, store, MINUTE * 60)).toBe("done");
    expect(server.created).toHaveLength(1);
  });

  it("is not opened beside a chat they already have with the bot alone", async () => {
    const server = homeserver({
      "!group:x": { members: { [ADA]: "join", [BOT]: "join", "@b:x": "join" } },
      "!mine:x": { members: { [ADA]: "join", [BOT]: "join", "@b:x": "leave" } },
    });

    expect(await open(server, memoryStore())).toBe("done");
    expect(server.created).toHaveLength(0);
    // Their own room keeps the place they gave it.
    expect(server.direct.value).toBeUndefined();
  });

  it("is opened when the bot is only in a room with others", async () => {
    const server = homeserver({
      "!group:x": { members: { [ADA]: "join", [BOT]: "join", "@b:x": "join" } },
    });

    await open(server, memoryStore());
    expect(server.created).toHaveLength(1);
  });

  it("is finished, not repeated, after the brain stopped between making and listing it", async () => {
    const server = homeserver();
    const store = memoryStore();
    server.failNext("m.direct");
    const stopped = await open(server, store).then(
      () => undefined,
      (error: unknown) => error,
    );
    expect(stopped).toBeInstanceOf(Error);

    // The one that stopped may still be at it, until its claim runs out.
    expect(await open(server, store, 1000)).toBe("busy");
    expect(await open(server, store, 2 * MINUTE)).toBe("done");
    expect(server.created).toHaveLength(1);
    expect(server.direct.value).toEqual({
      [BOT]: ["!new1:brain.example.com"],
    });
  });

  it("is opened by one of two brains running at once during a deploy", async () => {
    const server = homeserver();
    const store = memoryStore();

    const outcomes = await Promise.all([
      open(server, store),
      open(server, store),
    ]);
    expect(outcomes.sort()).toEqual(["busy", "done"]);
    expect(server.created).toHaveLength(1);
  });
});

it("a chat with the brain is not made twice when the one making it took too long", async () => {
  const server = homeserver();
  const store = memoryStore();
  const stalled: typeof server = {
    ...server,
    request: async (method, path, body, allowed): Promise<unknown> => {
      const answer = await server.request(method, path, body, allowed);
      // Another brain counts this one as stopped, and goes ahead.
      if (path === "/joined_rooms")
        expect(await open(server, store, 2 * MINUTE)).toBe("done");
      return answer;
    },
  };

  expect(await open(stalled, store)).toBe("busy");
  expect(server.created).toHaveLength(1);
  expect(await open(server, store, 3 * MINUTE)).toBe("done");
  expect(server.created).toHaveLength(1);
});

describe("a chat the bot already invited the person to", () => {
  const INVITED = "!notice:x";

  it("is encrypted, listed and accepted for them instead of opening a second", async () => {
    const server = homeserver(
      { [INVITED]: { members: { [ADA]: "invite", [BOT]: "join" } } },
      ["!left:x", INVITED],
    );

    expect(await open(server, memoryStore())).toBe("done");
    expect(server.created).toEqual([]);
    expect(server.direct.value).toEqual({ [BOT]: [INVITED] });
    // Joined last: a brain that stops before finds the invitation again.
    expect(server.changes).toEqual(["bot encrypts", "ada lists", "ada joins"]);
  });

  it("keeps the encryption it has", async () => {
    const server = homeserver(
      {
        [INVITED]: {
          members: { [ADA]: "invite", [BOT]: "join" },
          encrypted: true,
        },
      },
      [INVITED],
    );

    await open(server, memoryStore());
    expect(server.changes).toEqual(["ada lists", "ada joins"]);
  });

  it("is finished after the brain stopped before joining", async () => {
    const server = homeserver(
      { [INVITED]: { members: { [ADA]: "invite", [BOT]: "join" } } },
      [INVITED],
    );
    const store = memoryStore();
    server.failNext("/join/");
    await open(server, store).catch(() => undefined);

    expect(await open(server, store, 2 * MINUTE)).toBe("done");
    expect(server.created).toEqual([]);
    expect(server.rooms[INVITED]?.members[ADA]).toBe("join");
  });

  it.each([
    [
      "holds someone else",
      { members: { [ADA]: "invite", [BOT]: "join", "@b:x": "join" } },
    ],
    [
      "invites someone else",
      { members: { [ADA]: "invite", [BOT]: "join", "@b:x": "invite" } },
    ],
    [
      "came from someone else",
      { members: { [ADA]: "invite", [BOT]: "join" }, invitedBy: "@b:x" },
    ],
    ["they turned down", { members: { [ADA]: "leave", [BOT]: "join" } }],
  ] satisfies [string, Room][])(
    "is left alone when it %s",
    async (_why, room) => {
      const server = homeserver({ [INVITED]: room }, [INVITED]);
      const before = room.members[ADA];

      await open(server, memoryStore());
      expect(server.rooms[INVITED]?.members[ADA]).toBe(before);
      expect(server.created).toHaveLength(1);
    },
  );
});

describe("a chat that could not be opened", () => {
  /** Opening with the outcomes given in turn, and time run by hand. */
  function opening(outcomes: ("done" | "busy" | "fails")[]): {
    start: (userId: string, session: string) => void;
    sessions: string[];
    warnings: unknown[];
    delays: number[];
    pass: () => Promise<void>;
  } {
    const sessions: string[] = [];
    const warnings: unknown[] = [];
    const delays: number[] = [];
    const timers: (() => void)[] = [];
    return {
      sessions,
      warnings,
      delays,
      start: keepOpening<string>({
        open: async (_userId, session) => {
          sessions.push(session);
          const outcome = outcomes.shift() ?? "done";
          if (outcome === "fails") throw new Error("homeserver away");
          return outcome;
        },
        failed: (error) => warnings.push(error),
        later: (run, ms) => {
          delays.push(ms);
          timers.push(run);
        },
      }),
      pass: async (): Promise<void> => {
        for (const run of timers.splice(0)) run();
        await Bun.sleep(1);
      },
    };
  }

  it("is tried again in the same run, ever less often, with one warning", async () => {
    const chat = opening(["fails", "fails", "fails", "done"]);
    chat.start("usr_ada", "first");
    await Bun.sleep(1);
    await chat.pass();
    await chat.pass();
    await chat.pass();
    await chat.pass();

    expect(chat.sessions).toHaveLength(4);
    expect(chat.warnings).toHaveLength(1);
    expect(chat.delays).toEqual([
      BRAIN_CHAT_CLAIM_MS,
      2 * BRAIN_CHAT_CLAIM_MS,
      4 * BRAIN_CHAT_CLAIM_MS,
    ]);
  });

  it("waits at most an hour between tries", async () => {
    const chat = opening(Array.from({ length: 12 }, () => "fails" as const));
    chat.start("usr_ada", "first");
    await Bun.sleep(1);
    for (const _ of Array.from({ length: 11 })) await chat.pass();

    expect(Math.max(...chat.delays)).toBe(60 * MINUTE);
  });

  it("keeps one timer when their device starts again meanwhile, and uses its session", async () => {
    const chat = opening(["fails", "busy", "done"]);
    chat.start("usr_ada", "first");
    await Bun.sleep(1);
    chat.start("usr_ada", "second");
    chat.start("usr_ada", "third");
    await chat.pass();
    await chat.pass();

    expect(chat.sessions).toEqual(["first", "third", "third"]);
    expect(chat.delays).toHaveLength(2);
  });
});

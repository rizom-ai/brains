import { describe, expect, it } from "bun:test";
import {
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
}

const createSchema = z.looseObject({
  invite: z.array(z.string()),
  creation_content: z.record(z.string(), z.unknown()).optional(),
});

/** A homeserver holding Ada's rooms and her direct-chat list. */
function homeserver(rooms: Record<string, Room> = {}): {
  rooms: Record<string, Room>;
  direct: { value: unknown };
  created: unknown[];
  request: Parameters<typeof openBrainChat>[0]["request"];
  failNext: (path: string) => void;
} {
  const direct: { value: unknown } = { value: undefined };
  const created: unknown[] = [];
  let failing: string | undefined;
  return {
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
      if (rest === "members") {
        return {
          chunk: Object.entries(rooms[id]?.members ?? {}).map(
            ([state_key, membership]) => ({
              state_key,
              content: { membership },
            }),
          ),
        };
      }
      if (rest === "state/m.room.create/") {
        return rooms[id]?.brainMade ? { "ai.rizom.brain_chat": true } : {};
      }
      if (path === `/user/${ADA}/account_data/m.direct`) {
        if (method === "GET") return direct.value;
        direct.value = body;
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
    claim: async (expected, value): Promise<boolean> => {
      if (JSON.stringify(row) !== JSON.stringify(expected)) return false;
      row = value;
      return true;
    },
    set: async (value): Promise<void> => {
      row = value;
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
            content: { history_visibility: "shared" },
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

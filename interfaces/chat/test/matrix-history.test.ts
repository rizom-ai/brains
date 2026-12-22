import { describe, expect, it } from "bun:test";
import {
  limitEveryRoomHistory,
  limitRoomHistory,
  type MatrixHistoryClient,
} from "../src/matrix-history";

const BOT = "@_brain:brain.example.com";
const MIRA = "@mira:brain.example.com";
const ROOM = "!room:brain.example.com";

type State = Record<string, unknown>[];

function room(
  options: {
    history?: string | undefined;
    joinRule?: string;
    power?: Record<string, unknown> | undefined;
    create?: Record<string, unknown>;
    creator?: string;
  } = {},
): State {
  const history = "history" in options ? options.history : "shared";
  const power =
    "power" in options ? options.power : { users: { [MIRA]: 100, [BOT]: 100 } };
  const event = (
    type: string,
    content: Record<string, unknown>,
    sender = MIRA,
  ): Record<string, unknown> => ({ type, state_key: "", sender, content });
  return [
    event(
      "m.room.create",
      options.create ?? { room_version: "11" },
      options.creator,
    ),
    event("m.room.join_rules", { join_rule: options.joinRule ?? "invite" }),
    ...(history
      ? [event("m.room.history_visibility", { history_visibility: history })]
      : []),
    ...(power ? [event("m.room.power_levels", power)] : []),
  ];
}

function client(rooms: Record<string, State | Error>): {
  client: MatrixHistoryClient;
  set: unknown[][];
} {
  const set: unknown[][] = [];
  return {
    set,
    client: {
      getJoinedRooms: async () => ({ joined_rooms: Object.keys(rooms) }),
      roomState: async (roomId): Promise<unknown> => {
        const state = rooms[roomId];
        if (state instanceof Error) throw state;
        return state;
      },
      sendStateEvent: async (...sent): Promise<unknown> => {
        set.push(sent);
        return {};
      },
    },
  };
}

const LIMITED = [
  ROOM,
  "m.room.history_visibility",
  { history_visibility: "invited" },
  "",
];

async function changes(state: State): Promise<unknown[][]> {
  const server = client({ [ROOM]: state });
  await limitRoomHistory(server.client, ROOM, BOT);
  return server.set;
}

describe("what people invited to a Matrix room later can read", () => {
  it("is only what comes after, where the bot may set that", async () => {
    expect(await changes(room())).toEqual([LIMITED]);
    // Without the setting, a homeserver reads it as shared.
    expect(await changes(room({ history: undefined }))).toEqual([LIMITED]);
    expect(await changes(room({ joinRule: "knock" }))).toEqual([LIMITED]);
  });

  it("is left alone where it is as narrow already, or the room is open to all", async () => {
    expect(await changes(room({ history: "invited" }))).toEqual([]);
    expect(await changes(room({ history: "joined" }))).toEqual([]);
    expect(await changes(room({ history: "world_readable" }))).toEqual([]);
    expect(await changes(room({ joinRule: "public" }))).toEqual([]);
  });

  it("is left alone where the bot lacks the power", async () => {
    expect(await changes(room({ power: { users: { [MIRA]: 100 } } }))).toEqual(
      [],
    );
    expect(
      await changes(
        room({
          power: {
            users: { [BOT]: 50 },
            events: { "m.room.history_visibility": 100 },
          },
        }),
      ),
    ).toEqual([]);
  });

  it("takes the power a room gives everyone, or its creators", async () => {
    expect(await changes(room({ power: { users_default: 50 } }))).toEqual([
      LIMITED,
    ]);
    const creators = {
      room_version: "12",
      additional_creators: [BOT],
    };
    expect(
      await changes(room({ create: creators, power: { users: {} } })),
    ).toEqual([LIMITED]);
    expect(
      await changes(
        room({
          create: { room_version: "12" },
          creator: BOT,
          power: { users: {} },
        }),
      ),
    ).toEqual([LIMITED]);
  });

  it("is set in every room the bot is in, whatever goes wrong in one", async () => {
    const other = "!other:brain.example.com";
    const server = client({ "!gone:x": new Error("no"), [other]: room() });
    const failed: unknown[] = [];
    await limitEveryRoomHistory(server.client, BOT, (error) =>
      failed.push(error),
    );
    expect(server.set).toEqual([[other, ...LIMITED.slice(1)]]);
    expect(failed).toHaveLength(1);
  });
});

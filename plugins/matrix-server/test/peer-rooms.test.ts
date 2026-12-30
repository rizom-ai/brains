import { describe, expect, it } from "bun:test";
import { z } from "@brains/utils/zod";
import { BotSession } from "../src/bot-session";
import { PeerRooms } from "../src/peer-rooms";

const SERVER = "host.example";
const PEER = "team.rizom.ai";
const ALIAS = `#team-rizom-ai:${SERVER}`;
/** The room the peer keeps for this brain, on the peer's server. */
const PEER_ROOM_FOR_US = `#host-example:${PEER}`;
const JOIN_PEER_ROOM = {
  method: "POST",
  path: `/join/${PEER_ROOM_FOR_US}`,
  body: {},
};

interface Call {
  method: string;
  path: string;
  body: unknown;
}

const jsonBody = z.record(z.string(), z.unknown());
const initialStateSchema = z.object({
  initial_state: z.array(z.object({ type: z.string(), content: z.unknown() })),
});

/** A homeserver that keeps rooms by alias and records each call. */
function fakeHomeserver(
  options: {
    joinStatus?: number;
    /** Refuses an invite, with the peer's bot in the room this way. */
    inviteRefusedTo?: "join" | "ban";
    /** Refuses a kick, with the peer's bot in the room this way. */
    kickRefusedTo?: "join" | "leave";
    /** The devices with encryption keys, by user, as they are now. */
    devices?: Record<string, string[]>;
  } = {},
): {
  fetch: (
    input: string | URL | Request,
    init?: RequestInit,
  ) => Promise<Response>;
  calls: Call[];
} {
  const calls: Call[] = [];
  const aliases = new Map<string, string>();
  const encryption = new Map<string, unknown>();
  const acls = new Map<string, unknown>();
  const fetch = async (
    input: string | URL | Request,
    init?: RequestInit,
  ): Promise<Response> => {
    const url = new URL(String(input));
    const path = decodeURIComponent(url.pathname).replace(
      "/_matrix/client/v3",
      "",
    );
    const method = init?.method ?? "GET";
    const body: unknown =
      typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
    if (path !== "/login") calls.push({ method, path, body });
    if (path === "/login") return Response.json({ access_token: "token" });
    const alias = path.match(/^\/directory\/room\/(.+)$/)?.[1];
    if (alias && method === "GET") {
      const roomId = aliases.get(alias);
      return roomId
        ? Response.json({ room_id: roomId })
        : Response.json({ errcode: "M_NOT_FOUND" }, { status: 404 });
    }
    if (path === "/keys/query") {
      return Response.json({
        device_keys: Object.fromEntries(
          Object.entries(options.devices ?? {}).map(([user, ids]) => [
            user,
            Object.fromEntries(ids.map((id) => [id, { device_id: id }])),
          ]),
        ),
      });
    }
    if (path.endsWith("/state/m.room.encryption/")) {
      if (method === "PUT") encryption.set(path, body);
      return encryption.has(path)
        ? Response.json(encryption.get(path))
        : Response.json({ errcode: "M_NOT_FOUND" }, { status: 404 });
    }
    if (path.startsWith("/join/") && options.joinStatus) {
      return Response.json(
        { errcode: "M_FORBIDDEN" },
        { status: options.joinStatus },
      );
    }
    if (path.endsWith("/invite") && options.inviteRefusedTo) {
      return Response.json({ errcode: "M_FORBIDDEN" }, { status: 403 });
    }
    if (path.endsWith("/kick") && options.kickRefusedTo) {
      return Response.json({ errcode: "M_FORBIDDEN" }, { status: 403 });
    }
    if (path.includes("/state/m.room.member/")) {
      return Response.json({
        membership: options.inviteRefusedTo ?? options.kickRefusedTo,
      });
    }
    if (path === "/joined_rooms") {
      return Response.json({
        joined_rooms: [...aliases.values(), "!chat:host.example"],
      });
    }
    if (path.endsWith("/state/m.room.canonical_alias/")) {
      const kept = [...aliases].find(([, roomId]) => path.includes(roomId));
      return kept
        ? Response.json({ alias: kept[0] })
        : Response.json({ errcode: "M_NOT_FOUND" }, { status: 404 });
    }
    if (path.endsWith("/state/m.room.server_acl/")) {
      if (method === "PUT") acls.set(path, body);
      return acls.has(path)
        ? Response.json(acls.get(path))
        : Response.json({ errcode: "M_NOT_FOUND" }, { status: 404 });
    }
    if (path === "/createRoom") {
      const roomId = `!peer${aliases.size + 1}:${SERVER}`;
      const localAlias = jsonBody.parse(body)["room_alias_name"];
      aliases.set(`#${String(localAlias)}:${SERVER}`, roomId);
      acls.set(
        `/rooms/${roomId}/state/m.room.server_acl/`,
        initialStateSchema
          .parse(body)
          .initial_state.find(({ type }) => type === "m.room.server_acl")
          ?.content,
      );
      return Response.json({ room_id: roomId });
    }
    return Response.json({});
  };
  return { fetch, calls };
}

function peerRooms(
  server: ReturnType<typeof fakeHomeserver>,
  chatDeviceId?: string,
  warnings: string[] = [],
): PeerRooms {
  return new PeerRooms({
    chatDeviceId: (): string | undefined => chatDeviceId,
    logger: {
      info: (): void => undefined,
      warn: (message): void => void warnings.push(message),
    },
    serverName: SERVER,
    botUserId: `@_brain:${SERVER}`,
    bot: new BotSession({
      homeserverUrl: "http://homeserver.internal:8008",
      botUserId: `@_brain:${SERVER}`,
      botPassword: "bot-password-0123456789",
      fetch: server.fetch,
    }),
  });
}

describe("rooms for trusted peers", () => {
  it("creates the peer's room, open only to this server and the peer's, and invites the peer's bot", async () => {
    const server = fakeHomeserver();

    await peerRooms(server).trusted(PEER);

    expect(server.calls).toEqual([
      { method: "GET", path: `/directory/room/${ALIAS}`, body: undefined },
      {
        method: "POST",
        path: "/createRoom",
        body: {
          room_alias_name: "team-rizom-ai",
          name: PEER,
          preset: "private_chat",
          invite: [`@_brain:${PEER}`],
          initial_state: [
            {
              type: "m.room.server_acl",
              state_key: "",
              content: {
                allow: [SERVER, PEER],
                deny: [],
                allow_ip_literals: false,
              },
            },
            {
              type: "m.room.history_visibility",
              state_key: "",
              content: { history_visibility: "invited" },
            },
          ],
        },
      },
      JOIN_PEER_ROOM,
    ]);
  });

  it("reopens an existing room to a peer trusted again, and invites its bot", async () => {
    const server = fakeHomeserver();
    const rooms = peerRooms(server);
    await rooms.trusted(PEER);
    server.calls.splice(0);

    await rooms.trusted(PEER);

    expect(server.calls).toEqual([
      { method: "GET", path: `/directory/room/${ALIAS}`, body: undefined },
      {
        method: "PUT",
        path: `/rooms/!peer1:${SERVER}/state/m.room.server_acl/`,
        body: { allow: [SERVER, PEER], deny: [], allow_ip_literals: false },
      },
      {
        method: "POST",
        path: `/rooms/!peer1:${SERVER}/invite`,
        body: { user_id: `@_brain:${PEER}` },
      },
      JOIN_PEER_ROOM,
    ]);
  });

  it("goes on to join the peer's room when the peer's bot is in this one already", async () => {
    const server = fakeHomeserver({ inviteRefusedTo: "join" });
    const rooms = peerRooms(server);
    await rooms.trusted(PEER);
    server.calls.splice(0);

    await rooms.trusted(PEER);

    expect(server.calls.at(-1)).toEqual(JOIN_PEER_ROOM);
  });

  it("does not take another refused invite for a peer that is in the room", async () => {
    const server = fakeHomeserver({ inviteRefusedTo: "ban" });
    const rooms = peerRooms(server);
    await rooms.trusted(PEER);

    await expect(rooms.trusted(PEER)).rejects.toThrow("refused to invite");
  });

  it("joins the room the peer keeps for this brain, whichever brain granted trust first", async () => {
    const server = fakeHomeserver();

    await peerRooms(server).trusted(PEER);

    expect(server.calls.at(-1)).toEqual(JOIN_PEER_ROOM);
  });

  it.each([403, 404])(
    "still trusts the peer when the peer has no room for this brain yet (%i)",
    async (joinStatus) => {
      const server = fakeHomeserver({ joinStatus });

      await peerRooms(server).trusted(PEER);

      expect(server.calls.at(-1)).toEqual(JOIN_PEER_ROOM);
    },
  );

  it("removes the peer's bot and closes the room to its server on a revoke, keeping the history", async () => {
    const server = fakeHomeserver();
    const rooms = peerRooms(server);
    await rooms.trusted(PEER);
    server.calls.splice(0);

    await rooms.revoked(PEER);

    expect(server.calls).toEqual([
      { method: "GET", path: `/directory/room/${ALIAS}`, body: undefined },
      {
        method: "POST",
        path: `/rooms/!peer1:${SERVER}/kick`,
        body: {
          user_id: `@_brain:${PEER}`,
          reason: "This brain no longer trusts the peer.",
        },
      },
      {
        method: "PUT",
        path: `/rooms/!peer1:${SERVER}/state/m.room.server_acl/`,
        body: { allow: [SERVER], deny: [], allow_ip_literals: false },
      },
    ]);
  });

  it("closes the room on a revoke when the peer's bot left it by itself", async () => {
    const server = fakeHomeserver({ kickRefusedTo: "leave" });
    const rooms = peerRooms(server);
    await rooms.trusted(PEER);

    await rooms.revoked(PEER);

    expect(server.calls.at(-1)).toEqual({
      method: "PUT",
      path: `/rooms/!peer1:${SERVER}/state/m.room.server_acl/`,
      body: { allow: [SERVER], deny: [], allow_ip_literals: false },
    });
  });

  it("fails a revoke that leaves the peer's bot in the room, which stays listed as open", async () => {
    const server = fakeHomeserver({ kickRefusedTo: "join" });
    const rooms = peerRooms(server);
    await rooms.trusted(PEER);

    await expect(rooms.revoked(PEER)).rejects.toThrow("refused to remove");

    expect(await rooms.admitted()).toEqual([PEER]);
  });

  it("lists the peers whose room is open to them", async () => {
    const server = fakeHomeserver();
    const rooms = peerRooms(server);
    expect(await rooms.admitted()).toEqual([]);

    await rooms.trusted(PEER);
    await rooms.trusted("other-brain.example");
    await rooms.revoked("other-brain.example");

    expect(await rooms.admitted()).toEqual([PEER]);
  });

  it("does nothing on a revoke for a peer that never had a room", async () => {
    const server = fakeHomeserver();

    await peerRooms(server).revoked(PEER);

    expect(server.calls).toEqual([
      { method: "GET", path: `/directory/room/${ALIAS}`, body: undefined },
    ]);
  });
});

describe("encryption in the room for a trusted peer", () => {
  const US = `@_brain:${SERVER}`;
  const THEM = `@_brain:${PEER}`;
  const ENCRYPT = {
    method: "PUT",
    path: `/rooms/!peer1:${SERVER}/state/m.room.encryption/`,
    body: { algorithm: "m.megolm.v1.aes-sha2" },
  };
  const turnedOn = (server: ReturnType<typeof fakeHomeserver>): Call[] =>
    server.calls.filter(
      ({ method, path }) =>
        method === "PUT" && path.endsWith("/m.room.encryption/"),
    );

  it("is on from the start when both brains' bots can read it", async () => {
    const server = fakeHomeserver({
      devices: { [US]: ["brain-chat-1"], [THEM]: ["brain-chat-9"] },
    });

    await peerRooms(server, "brain-chat-1").trusted(PEER);

    expect(turnedOn(server)).toEqual([ENCRYPT]);
  });

  it("is turned on once in a room made before, and stays on", async () => {
    const devices: Record<string, string[]> = {};
    const server = fakeHomeserver({ devices });
    await peerRooms(server).trusted(PEER);
    expect(turnedOn(server)).toEqual([]);

    Object.assign(devices, {
      [US]: ["brain-chat-1"],
      [THEM]: ["brain-chat-9"],
    });
    const updated = peerRooms(server, "brain-chat-1");
    await updated.encrypt(PEER);
    await updated.encrypt(PEER);
    // Another start finds it on already.
    await peerRooms(server, "brain-chat-2").encrypt(PEER);

    expect(turnedOn(server)).toEqual([ENCRYPT]);
  });

  it.each([
    ["the peer's bot holds no keys", { [US]: ["brain-chat-1"] }],
    [
      "only another app of the peer's bot does",
      { [US]: ["brain-chat-1"], [THEM]: ["ELEMENT"] },
    ],
  ])("waits, and says so once, while %s", async (_case, devices) => {
    const now: Record<string, string[]> = { ...devices };
    const server = fakeHomeserver({ devices: now });
    const warnings: string[] = [];
    const rooms = peerRooms(server, "brain-chat-1", warnings);

    await rooms.trusted(PEER);
    await rooms.encrypt(PEER);

    expect(turnedOn(server)).toEqual([]);
    expect(warnings).toHaveLength(1);

    Object.assign(now, { [US]: ["brain-chat-1"], [THEM]: ["brain-chat-9"] });
    await rooms.encrypt(PEER);
    expect(turnedOn(server)).toEqual([ENCRYPT]);
  });

  it("waits for this start's own chat to come up, which is no news", async () => {
    const now = { [US]: ["brain-chat-0"], [THEM]: ["brain-chat-9"] };
    const server = fakeHomeserver({ devices: now });
    const warnings: string[] = [];
    const rooms = peerRooms(server, "brain-chat-1", warnings);

    await rooms.trusted(PEER);
    expect(turnedOn(server)).toEqual([]);

    now[US] = ["brain-chat-0", "brain-chat-1"];
    await rooms.encrypt(PEER);
    expect(turnedOn(server)).toEqual([ENCRYPT]);
    expect(warnings).toEqual([]);
  });

  it("makes no room of its own accord", async () => {
    const server = fakeHomeserver({
      devices: { [US]: ["brain-chat-1"], [THEM]: ["brain-chat-9"] },
    });

    await peerRooms(server, "brain-chat-1").encrypt(PEER);

    expect(server.calls).toEqual([
      { method: "GET", path: `/directory/room/${ALIAS}`, body: undefined },
    ]);
  });
});

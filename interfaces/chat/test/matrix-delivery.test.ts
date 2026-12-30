import { describe, expect, it } from "bun:test";
import { z } from "@brains/utils/zod";
import type { MatrixEncryptAnswer } from "@brains/contracts";
import {
  MatrixDelivery,
  type MatrixDeliveryEncryption,
} from "../src/matrix-delivery";

const BASE_URL = "https://brain.example.com";
const BOT = "@_brain:brain.example.com";

interface Sent {
  roomId: string;
  type: string;
  txnId: string;
  content: Record<string, unknown>;
}

interface FakeHomeserver {
  fetch: (
    input: string | URL | Request,
    init?: RequestInit,
  ) => Promise<Response>;
  logins: Array<Record<string, unknown>>;
  createdRooms: Array<Record<string, unknown>>;
  sent: Sent[];
  stateReads: string[];
  direct: Record<string, string[]>;
  /** Forgets the token it gave out last. */
  signOut(): void;
  /** Runs once, after a room was made and before that is answered. */
  onceCreated: (() => void) | undefined;
  /** Refuses this many changes to the list of direct rooms. */
  refusedWrites: number;
}

/** A homeserver with just the endpoints delivery uses, recording each call. */
function fakeHomeserver(
  options: {
    expireFirstToken?: boolean;
    refuseLogin?: boolean;
    direct?: Record<string, string[]>;
    joinRule?: string;
    history?: string;
    extraMember?: string;
    /** Rooms that are encrypted; "unknown" when the homeserver will not say. */
    encrypted?: boolean | "unknown";
    /** The recipient's membership in recorded rooms. */
    recipientMembership?: string;
    /** State of rooms this delivery creates; the recipient is invited. */
    fresh?: { joinRule?: string; history?: string; extraMember?: string };
    /** Rooms the bot is in already, by id: who made them, and marked how. */
    rooms?: Record<string, { creator: string; mark?: string }>;
  } = {},
): FakeHomeserver {
  const logins: Array<Record<string, unknown>> = [];
  const createdRooms: Array<Record<string, unknown>> = [];
  const sent: Sent[] = [];
  const stateReads: string[] = [];
  const created = new Map<string, Record<string, unknown>>();
  let direct: Record<string, string[]> | undefined = options.direct;
  let tokenCount = 0;
  const expired = new Set<string>();

  const json = (body: unknown, status = 200): Response =>
    Response.json(body, { status });

  /** What a room was made with, and by whom. */
  const creationOf = (roomId: string): Record<string, unknown> => {
    const { creator, mark } = options.rooms?.[roomId] ?? {};
    return (
      created.get(roomId) ?? {
        sender: creator ?? BOT,
        ...(mark && { "ai.rizom.direct": mark }),
      }
    );
  };

  const fetch = async (
    input: string | URL | Request,
    init?: RequestInit,
  ): Promise<Response> => {
    const url = new URL(typeof input === "string" ? input : input.toString());
    const method = init?.method ?? "GET";
    const body: Record<string, unknown> =
      typeof init?.body === "string" ? JSON.parse(init.body) : {};
    const path = decodeURIComponent(url.pathname);

    if (path === "/_matrix/client/v3/login" && method === "POST") {
      logins.push(body);
      if (options.refuseLogin) {
        return json({ errcode: "M_FORBIDDEN", error: "Invalid password" }, 403);
      }
      tokenCount += 1;
      const token = `token-${tokenCount}`;
      // As a homeserver does: a device has one token, the last.
      expired.add(`token-${tokenCount - 1}`);
      if (options.expireFirstToken && tokenCount === 1) expired.add(token);
      return json({
        access_token: token,
        user_id: BOT,
        device_id: "brain-delivery",
      });
    }

    const token = new Headers(init?.headers).get("authorization")?.slice(7);
    if (!token || expired.has(token)) {
      return json({ errcode: "M_UNKNOWN_TOKEN", error: "Unknown token" }, 401);
    }

    if (path === `/_matrix/client/v3/user/${BOT}/account_data/m.direct`) {
      if (method === "GET") {
        return direct
          ? json(direct)
          : json({ errcode: "M_NOT_FOUND", error: "Not found" }, 404);
      }
      if (server.refusedWrites > 0) {
        server.refusedWrites -= 1;
        return json({ errcode: "M_UNKNOWN", error: "Try later" }, 500);
      }
      server.direct = z.record(z.string(), z.array(z.string())).parse(body);
      return json({});
    }

    if (path === "/_matrix/client/v3/createRoom" && method === "POST") {
      createdRooms.push(body);
      const roomId = `!dm${createdRooms.length}:brain.example.com`;
      created.set(roomId, {
        ...z
          .record(z.string(), z.unknown())
          .parse(body["creation_content"] ?? {}),
        sender: BOT,
        invited: z.array(z.string()).parse(body["invite"])[0],
      });
      server.onceCreated?.();
      server.onceCreated = undefined;
      return json({ room_id: roomId });
    }

    if (path === "/_matrix/client/v3/joined_rooms" && method === "GET") {
      return json({
        joined_rooms: [
          ...created.keys(),
          ...Object.keys(options.rooms ?? {}),
          ...Object.values(direct ?? {}).flat(),
        ],
      });
    }

    const creation = path.match(
      /^\/_matrix\/client\/v3\/rooms\/([^/]+)\/state\/m\.room\.create\/$/,
    );
    if (creation && method === "GET") {
      const { sender: _sender, ...content } = creationOf(creation[1] ?? "");
      return json(content);
    }

    const state = path.match(/^\/_matrix\/client\/v3\/rooms\/([^/]+)\/state$/);
    if (state && method === "GET") {
      stateReads.push(state[1] ?? "");
      const fresh = created.has(state[1] ?? "");
      const room = fresh ? (options.fresh ?? {}) : options;
      const { sender, invited, ...content } = creationOf(state[1] ?? "");
      return json([
        { type: "m.room.create", state_key: "", sender, content },
        {
          type: "m.room.join_rules",
          state_key: "",
          content: { join_rule: room.joinRule ?? "invite" },
        },
        {
          type: "m.room.history_visibility",
          state_key: "",
          content: { history_visibility: room.history ?? "shared" },
        },
        {
          type: "m.room.member",
          state_key: BOT,
          content: { membership: "join" },
        },
        {
          type: "m.room.member",
          state_key: invited ?? "@alice:other.example",
          content: {
            membership: fresh
              ? "invite"
              : (options.recipientMembership ?? "join"),
          },
        },
        ...(room.extraMember
          ? [
              {
                type: "m.room.member",
                state_key: "@other:example.com",
                content: { membership: room.extraMember },
              },
            ]
          : []),
      ]);
    }

    const encryption = path.match(
      /^\/_matrix\/client\/v3\/rooms\/([^/]+)\/state\/m\.room\.encryption\/$/,
    );
    if (encryption && method === "GET") {
      if (options.encrypted === "unknown") {
        return json({ errcode: "M_FORBIDDEN", error: "Not in room" }, 403);
      }
      const madeEncrypted = createdRooms.some((room) =>
        JSON.stringify(room).includes("m.megolm.v1.aes-sha2"),
      );
      return options.encrypted || madeEncrypted
        ? json({ algorithm: "m.megolm.v1.aes-sha2" })
        : json({ errcode: "M_NOT_FOUND", error: "Not found" }, 404);
    }

    const send = path.match(
      /^\/_matrix\/client\/v3\/rooms\/([^/]+)\/send\/([^/]+)\/(.+)$/,
    );
    if (send && method === "PUT") {
      const [, roomId = "", type = "", txnId = ""] = send;
      // As a homeserver does: one event per transaction id.
      const known = sent.findIndex((event) => event.txnId === txnId);
      if (known >= 0) return json({ event_id: `$event${known + 1}` });
      sent.push({ roomId, type, txnId, content: body });
      return json({ event_id: `$event${sent.length}` });
    }

    return json({ errcode: "M_UNRECOGNIZED", error: path }, 404);
  };

  const server: FakeHomeserver = {
    fetch,
    logins,
    createdRooms,
    sent,
    stateReads,
    get direct(): Record<string, string[]> {
      return direct ?? {};
    },
    set direct(rooms: Record<string, string[]>) {
      direct = rooms;
    },
    signOut: (): void => {
      expired.add(`token-${tokenCount}`);
    },
    onceCreated: undefined,
    refusedWrites: 0,
  };
  return server;
}

function delivery(
  server: FakeHomeserver,
  encryption?: MatrixDeliveryEncryption,
  warnings: unknown[] = [],
): MatrixDelivery {
  return new MatrixDelivery({
    ...(encryption ? { encryption } : {}),
    warn: (message, context): void => {
      warnings.push([message, context]);
    },
    baseUrl: BASE_URL,
    userId: BOT,
    password: "bot-password",
    fetch: server.fetch,
  });
}

const INPUT = {
  recipient: "@alice:other.example",
  subject: "Your invitation",
  text: "Open the link to set up your account.",
  idempotencyKey: "delivery-1",
  sensitivity: "secret" as const,
};

describe("MatrixDelivery", () => {
  it("opens a direct room with the recipient and sends the message once", async () => {
    const server = fakeHomeserver();

    const result = await delivery(server).send(INPUT);

    expect(result).toEqual({ status: "sent", providerDeliveryId: "$event1" });
    expect(server.logins).toEqual([
      {
        type: "m.login.password",
        identifier: { type: "m.id.user", user: "_brain" },
        password: "bot-password",
        device_id: "brain-delivery",
        initial_device_display_name: "Brain delivery",
      },
    ]);
    expect(server.createdRooms).toEqual([
      {
        is_direct: true,
        invite: ["@alice:other.example"],
        preset: "trusted_private_chat",
        creation_content: { "ai.rizom.direct": "@alice:other.example" },
        initial_state: [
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
        ],
      },
    ]);
    expect(server.direct).toEqual({
      "@alice:other.example": ["!dm1:brain.example.com"],
    });
    // A secret is sent only after the new room's audience is read back.
    expect(server.stateReads).toEqual(["!dm1:brain.example.com"]);
    expect(server.sent).toEqual([
      {
        roomId: "!dm1:brain.example.com",
        type: "m.room.message",
        txnId: "delivery-1",
        content: {
          msgtype: "m.text",
          body: "Your invitation\n\nOpen the link to set up your account.",
        },
      },
    ]);
  });

  it("reuses the direct room and the login for the next message", async () => {
    const server = fakeHomeserver();
    const matrix = delivery(server);

    await matrix.send(INPUT);
    await matrix.send({ ...INPUT, idempotencyKey: "delivery-2" });

    expect(server.logins).toHaveLength(1);
    expect(server.createdRooms).toHaveLength(1);
    expect(server.sent.map((message) => message.roomId)).toEqual([
      "!dm1:brain.example.com",
      "!dm1:brain.example.com",
    ]);
  });

  it("uses the most recently recorded direct room, as the chat adapter appends them", async () => {
    const server = fakeHomeserver({
      direct: {
        "@alice:other.example": [
          "!old:brain.example.com",
          "!new:brain.example.com",
        ],
      },
    });

    await delivery(server).send(INPUT);

    expect(server.createdRooms).toHaveLength(0);
    expect(server.sent[0]?.roomId).toBe("!new:brain.example.com");
  });

  it.each([
    { extraMember: "join" },
    { extraMember: "invite" },
    { joinRule: "public" },
    { history: "world_readable" },
    { recipientMembership: "leave" },
  ])(
    "sends a secret to a fresh private room when the recorded DM no longer qualifies: %j",
    async (options) => {
      const server = fakeHomeserver({
        direct: { [INPUT.recipient]: ["!dm:brain.example.com"] },
        ...options,
      });
      expect(await delivery(server).send(INPUT)).toEqual({
        status: "sent",
        providerDeliveryId: "$event1",
      });
      expect(server.createdRooms).toHaveLength(1);
      // Recorded last, so the chat adapter's openDM uses the same room.
      expect(server.direct).toEqual({
        [INPUT.recipient]: ["!dm:brain.example.com", "!dm1:brain.example.com"],
      });
      expect(server.stateReads).toEqual([
        "!dm:brain.example.com",
        "!dm1:brain.example.com",
      ]);
      expect(server.sent.map((message) => message.roomId)).toEqual([
        "!dm1:brain.example.com",
      ]);
    },
  );

  it.each([
    { extraMember: "join" },
    { joinRule: "public" },
    { history: "world_readable" },
  ])(
    "never sends a secret to a new room that does not verify as private: %j",
    async (fresh) => {
      const server = fakeHomeserver({ fresh });
      expect(await delivery(server).send(INPUT)).toEqual({
        status: "failed",
        failureCode: "matrix:unverified-audience",
      });
      expect(server.sent).toEqual([]);
    },
  );

  it("keeps using a recorded DM for messages that are not secret", async () => {
    const server = fakeHomeserver({
      direct: { [INPUT.recipient]: ["!dm:brain.example.com"] },
      extraMember: "join",
    });
    const { sensitivity: _secret, ...ordinary } = INPUT;
    await delivery(server).send(ordinary);
    expect(server.createdRooms).toHaveLength(0);
    expect(server.stateReads).toEqual([]);
    expect(server.sent[0]?.roomId).toBe("!dm:brain.example.com");
  });

  it("appends a new direct room after the ones already recorded", async () => {
    const server = fakeHomeserver({
      direct: { "@bob:other.example": ["!bob:brain.example.com"] },
    });

    await delivery(server).send(INPUT);

    expect(server.direct).toEqual({
      "@bob:other.example": ["!bob:brain.example.com"],
      "@alice:other.example": ["!dm1:brain.example.com"],
    });
  });

  it("logs in again once when the token has expired", async () => {
    const server = fakeHomeserver({ expireFirstToken: true });

    const result = await delivery(server).send(INPUT);

    expect(result.status).toBe("sent");
    expect(server.logins).toHaveLength(2);
    expect(server.sent).toHaveLength(1);
  });

  describe("with two messages at the same time", () => {
    const BOB = "@bob:other.example";
    const both = (
      matrix: MatrixDelivery,
      second: Partial<typeof INPUT> = {},
    ): Promise<unknown[]> =>
      Promise.all([
        matrix.send(INPUT),
        matrix.send({ ...INPUT, idempotencyKey: "delivery-2", ...second }),
      ]);

    it("logs in once, so that neither ends the other's session", async () => {
      const server = fakeHomeserver();
      const matrix = delivery(server);
      expect(await both(matrix, { recipient: BOB })).toEqual([
        expect.objectContaining({ status: "sent" }),
        expect.objectContaining({ status: "sent" }),
      ]);
      expect(server.logins).toHaveLength(1);

      server.signOut();
      await both(matrix, { idempotencyKey: "delivery-3" });
      expect(server.logins).toHaveLength(2);
      expect(server.sent).toHaveLength(3);
    });

    it("opens one room for one person", async () => {
      const server = fakeHomeserver();
      await both(delivery(server));
      expect(server.createdRooms).toHaveLength(1);
      expect(server.sent.map(({ roomId }) => roomId)).toEqual([
        "!dm1:brain.example.com",
        "!dm1:brain.example.com",
      ]);
      expect(server.direct).toEqual({
        [INPUT.recipient]: ["!dm1:brain.example.com"],
      });
    });

    it("records the rooms of both people", async () => {
      const server = fakeHomeserver();
      await both(delivery(server), { recipient: BOB });
      expect(server.direct).toEqual({
        [INPUT.recipient]: ["!dm1:brain.example.com"],
        [BOB]: ["!dm2:brain.example.com"],
      });
    });
  });

  it("keeps what the chat recorded while the room was being made", async () => {
    const server = fakeHomeserver();
    server.onceCreated = (): void => {
      server.direct = { "@bob:other.example": ["!bob:brain.example.com"] };
    };
    await delivery(server).send(INPUT);
    expect(server.direct).toEqual({
      "@bob:other.example": ["!bob:brain.example.com"],
      [INPUT.recipient]: ["!dm1:brain.example.com"],
    });
  });

  describe("a direct room that was made and not recorded", () => {
    it("is recorded and used by the next try, also after a restart", async () => {
      const server = fakeHomeserver();
      server.refusedWrites = 1;
      expect(await delivery(server).send(INPUT)).toMatchObject({
        status: "failed",
      });
      expect(server.direct).toEqual({});

      expect(await delivery(server).send(INPUT)).toMatchObject({
        status: "sent",
      });
      expect(server.createdRooms).toHaveLength(1);
      expect(server.direct).toEqual({
        [INPUT.recipient]: ["!dm1:brain.example.com"],
      });
    });

    const LEFT = "!left:brain.example.com";
    const OURS = { [LEFT]: { creator: BOT, mark: INPUT.recipient } };
    it.each([
      ["someone else is in it", { rooms: OURS, extraMember: "join" }, 1],
      ["someone else is invited", { rooms: OURS, extraMember: "invite" }, 1],
      ["anyone may join it", { rooms: OURS, joinRule: "public" }, 1],
      ["the person left it", { rooms: OURS, recipientMembership: "leave" }, 1],
      [
        "someone else made it, with our mark",
        { rooms: { [LEFT]: { creator: "@eve:x.y", mark: INPUT.recipient } } },
        1,
      ],
      [
        "it is another person's",
        { rooms: { [LEFT]: { creator: BOT, mark: "@bob:other.example" } } },
        0,
      ],
      ["nothing says what it is", { rooms: { [LEFT]: { creator: BOT } } }, 0],
    ])("is left alone when %s", async (_why, options, warned) => {
      const server = fakeHomeserver(options);
      const warnings: unknown[] = [];
      await delivery(server, undefined, warnings).send(INPUT);
      expect(server.sent.map(({ roomId }) => roomId)).toEqual([
        "!dm1:brain.example.com",
      ]);
      expect(server.direct).toEqual({
        [INPUT.recipient]: ["!dm1:brain.example.com"],
      });
      expect(warnings).toEqual(
        Array(warned).fill([
          "The Matrix bot has a direct room that was never recorded. It is left as it is, since it may not be private",
          { roomId: LEFT },
        ]),
      );
    });
  });

  it("reports a refused login as a failure, without the password", async () => {
    const server = fakeHomeserver({ refuseLogin: true });

    const result = await delivery(server).send(INPUT);

    expect(result).toEqual({
      status: "failed",
      failureCode: "matrix:login:M_FORBIDDEN",
    });
  });

  it("refuses a recipient that is not a Matrix user id", async () => {
    const server = fakeHomeserver();

    const result = await delivery(server).send({
      ...INPUT,
      recipient: "alice@example.com",
    });

    expect(result).toEqual({
      status: "failed",
      failureCode: "matrix:invalid-recipient",
    });
    expect(server.logins).toHaveLength(0);
  });

  describe("in an encrypted room", () => {
    const NORMAL = { ...INPUT, sensitivity: "normal" as const };
    const ROOM = { "@alice:other.example": ["!enc:brain.example.com"] };

    /** The process that holds the bot's crypto, answering as told. */
    function holder(
      answer: (ask: number) => MatrixEncryptAnswer | "failed",
    ): MatrixDeliveryEncryption & { asked: unknown[] } {
      const asked: unknown[] = [];
      return {
        asked,
        encrypt: async (request): Promise<MatrixEncryptAnswer | undefined> => {
          asked.push(request);
          const given = answer(asked.length);
          return given === "failed" ? undefined : given;
        },
      };
    }

    it("sends what the bot's crypto made of the message, once per key", async () => {
      const server = fakeHomeserver({ direct: ROOM, encrypted: true });
      const crypto = holder((ask) => ({
        status: "encrypted",
        content: { ciphertext: `sealed-${ask}` },
      }));
      const matrix = delivery(server, crypto);

      const first = await matrix.send(NORMAL);
      // The answer was lost and the job runs again: another ciphertext, the
      // same delivery.
      const again = await matrix.send(NORMAL);

      expect(first).toEqual({ status: "sent", providerDeliveryId: "$event1" });
      expect(again).toEqual(first);
      expect(server.sent).toEqual([
        {
          roomId: "!enc:brain.example.com",
          type: "m.room.encrypted",
          txnId: "delivery-1",
          content: { ciphertext: "sealed-1" },
        },
      ]);
      expect(crypto.asked[0]).toEqual({
        recipient: "@alice:other.example",
        message: {
          roomId: "!enc:brain.example.com",
          content: {
            msgtype: "m.text",
            body: "Your invitation\n\nOpen the link to set up your account.",
          },
        },
      });
    });

    it.each([
      ["the bot has no encryption", { status: "off" }, "matrix:encrypted-room"],
      [
        "the person has no device to read it",
        { status: "no-device" },
        "matrix:recipient-no-device",
      ],
    ] as const)(
      "fails and sends nothing when %s",
      async (_why, answer, failureCode) => {
        const server = fakeHomeserver({ direct: ROOM, encrypted: true });

        const result = await delivery(
          server,
          holder(() => answer),
        ).send(NORMAL);

        expect(result).toEqual({ status: "failed", failureCode });
        expect(server.sent).toEqual([]);
      },
    );

    it.each([
      ["in the room they share", ROOM],
      ["before opening one", {}],
    ])(
      "throws while the bot's encryption is not ready, so the job tries again (%s)",
      async (_where, direct) => {
        const server = fakeHomeserver({ direct, encrypted: true });
        const outcome = await delivery(
          server,
          holder(() => "failed"),
        )
          .send(NORMAL)
          .then(
            () => "settled",
            (error: unknown) => String(error),
          );

        expect(outcome).toContain("encryption is not ready");
        expect(server.sent).toEqual([]);
        expect(server.createdRooms).toEqual([]);
      },
    );

    it("fails without a holder of the bot's crypto", async () => {
      const server = fakeHomeserver({ direct: ROOM, encrypted: true });

      expect(await delivery(server).send(NORMAL)).toEqual({
        status: "failed",
        failureCode: "matrix:encrypted-room",
      });
      expect(server.sent).toEqual([]);
    });

    it("sends nothing when the homeserver will not say whether it is encrypted", async () => {
      const server = fakeHomeserver({ direct: ROOM, encrypted: "unknown" });

      expect(await delivery(server).send(NORMAL)).toEqual({
        status: "failed",
        failureCode: "matrix:M_FORBIDDEN",
      });
      expect(server.sent).toEqual([]);
    });

    it("opens new rooms encrypted when the bot has encryption", async () => {
      const server = fakeHomeserver();
      const crypto = holder((ask) =>
        ask === 1
          ? { status: "ready" }
          : { status: "encrypted", content: { ciphertext: "sealed" } },
      );

      const result = await delivery(server, crypto).send(INPUT);

      expect(result).toMatchObject({ status: "sent" });
      expect(server.createdRooms[0]?.["initial_state"]).toContainEqual({
        type: "m.room.encryption",
        state_key: "",
        content: { algorithm: "m.megolm.v1.aes-sha2" },
      });
      // A secret's audience is still read back first.
      expect(server.stateReads).toEqual(["!dm1:brain.example.com"]);
      expect(server.sent.map(({ type }) => type)).toEqual(["m.room.encrypted"]);
    });

    it.each([[{ status: "no-device" }, "matrix:recipient-no-device"]] as const)(
      "opens no room it could not write to (%p)",
      async (answer, failureCode) => {
        const server = fakeHomeserver();

        const result = await delivery(
          server,
          holder(() => answer),
        ).send(INPUT);

        expect(result).toEqual({ status: "failed", failureCode });
        expect(server.createdRooms).toEqual([]);
      },
    );
  });
});

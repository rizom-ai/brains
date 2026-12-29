import { describe, expect, it } from "bun:test";
import {
  encryptAsBot,
  type EncryptingMatrixClient,
} from "../src/matrix-encryption";

const ADA = "@ada:brain.example.com";
const ROOM = "!dm:brain.example.com";
const CONTENT = { msgtype: "m.text", body: "Hello" };

/** The bot's running client: which rooms and devices it knows, and when. */
function client(
  options: { devices?: string[]; knowsRoomAfter?: number } = {},
): EncryptingMatrixClient & { encrypted: unknown[] } {
  const encrypted: unknown[] = [];
  let looks = 0;
  const known = (): boolean => {
    looks += 1;
    return looks > (options.knowsRoomAfter ?? 0);
  };
  return {
    encrypted,
    getCrypto: () => ({
      getUserDeviceInfo: async () =>
        new Map([
          [ADA, new Map((options.devices ?? ["PHONE"]).map((id) => [id, {}]))],
        ]),
      isEncryptionEnabledInRoom: async () => true,
      encryptEvent: async (event: unknown, room: unknown): Promise<void> => {
        encrypted.push({ event, room });
      },
    }),
    getRoom: (roomId) => (known() ? { roomId } : null),
    getEventMapper: () => (raw) => ({
      raw,
      getWireContent: () => ({ algorithm: "megolm", ciphertext: "sealed" }),
    }),
  };
}

const quick = { waitMs: 60, pollMs: 5 };

describe("encryptAsBot", () => {
  it("gives the encrypted form of a message the recipient can read", async () => {
    const bot = client();

    expect(
      await encryptAsBot(
        bot,
        { recipient: ADA, message: { roomId: ROOM, content: CONTENT } },
        quick,
      ),
    ).toEqual({
      status: "encrypted",
      content: { algorithm: "megolm", ciphertext: "sealed" },
    });
    expect(bot.encrypted).toHaveLength(1);
    expect(JSON.stringify(bot.encrypted)).toContain('"body":"Hello"');
  });

  it("says whether it could encrypt to someone, before there is a room", async () => {
    expect(await encryptAsBot(client(), { recipient: ADA }, quick)).toEqual({
      status: "ready",
    });
    expect(
      await encryptAsBot(client({ devices: [] }), { recipient: ADA }, quick),
    ).toEqual({ status: "no-device" });
  });

  it("waits for a room another process has just made", async () => {
    const answer = await encryptAsBot(
      client({ knowsRoomAfter: 3 }),
      { recipient: ADA, message: { roomId: ROOM, content: CONTENT } },
      quick,
    );
    expect(answer.status).toBe("encrypted");
  });

  it("fails when the room does not arrive in time", async () => {
    const outcome = await encryptAsBot(
      client({ knowsRoomAfter: 1000 }),
      { recipient: ADA, message: { roomId: ROOM, content: CONTENT } },
      quick,
    ).then(
      () => "answered",
      (error: unknown) => String(error),
    );
    expect(outcome).toContain("does not know the room yet");
  });
});

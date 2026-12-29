import type {
  MatrixEncryptAnswer,
  MatrixEncryptRequest,
} from "@brains/contracts";

interface MatrixCrypto {
  getUserDeviceInfo(
    userIds: string[],
    downloadUncached: boolean,
  ): Promise<ReadonlyMap<string, ReadonlyMap<string, unknown>>>;
  isEncryptionEnabledInRoom(roomId: string): Promise<boolean>;
}

/**
 * The SDK's crypto encrypts an event in place. It is how its own client sends,
 * but its public type leaves it out.
 */
interface EventEncryptor {
  encryptEvent(event: unknown, room: unknown): Promise<void>;
}

/** What encrypting takes of the bot's running matrix-js-sdk client. */
export interface EncryptingMatrixClient {
  getCrypto(): MatrixCrypto | undefined;
  getRoom(roomId: string): object | null;
  getEventMapper(options: { preventReEmit: boolean; decrypt: boolean }): (
    event: Record<string, unknown>,
  ) => {
    getWireContent(): Record<string, unknown>;
  };
}

function encryptsEvents(crypto: object): crypto is EventEncryptor {
  return "encryptEvent" in crypto && typeof crypto.encryptEvent === "function";
}

/**
 * Encrypt a message as the brain's bot, sharing its key with the devices of
 * everyone in the room, or only say whether a message to the recipient could
 * be. The recipient needs a device now: nobody can hand the key to one that
 * appears later, except through a backup an existing device writes.
 */
export async function encryptAsBot(
  client: EncryptingMatrixClient,
  { recipient, message }: MatrixEncryptRequest,
  timing: { waitMs: number; pollMs: number } = { waitMs: 15_000, pollMs: 250 },
): Promise<MatrixEncryptAnswer> {
  const crypto = client.getCrypto();
  if (!crypto) return { status: "off" };
  if (!encryptsEvents(crypto)) {
    throw new Error("This matrix-js-sdk cannot encrypt a single event");
  }
  const devices = await crypto.getUserDeviceInfo([recipient], true);
  if (!devices.get(recipient)?.size) return { status: "no-device" };
  if (!message) return { status: "ready" };

  const room = await knownRoom(client, crypto, message.roomId, timing);
  const event = client.getEventMapper({ preventReEmit: true, decrypt: false })({
    type: "m.room.message",
    room_id: message.roomId,
    content: message.content,
  });
  await crypto.encryptEvent(event, room);
  return { status: "encrypted", content: event.getWireContent() };
}

/** The room once a sync has brought it, with its encryption. */
async function knownRoom(
  client: EncryptingMatrixClient,
  crypto: MatrixCrypto,
  roomId: string,
  timing: { waitMs: number; pollMs: number },
): Promise<object> {
  const deadline = Date.now() + timing.waitMs;
  const look = async (): Promise<object> => {
    const room = client.getRoom(roomId);
    if (room && (await crypto.isEncryptionEnabledInRoom(roomId))) return room;
    if (Date.now() >= deadline) {
      throw new Error("The Matrix bot does not know the room yet");
    }
    await new Promise((resolve) => setTimeout(resolve, timing.pollMs));
    return look();
  };
  return look();
}

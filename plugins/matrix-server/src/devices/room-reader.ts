import {
  DecryptionSettings,
  MegolmDecryptionError,
  RoomId,
  TrustRequirement,
} from "@matrix-org/matrix-sdk-crypto-wasm";
import { z } from "@brains/utils/zod";
import type { AccountKeys } from "./account-keys";
import type { CryptoMachine } from "./crypto-machine";
import type { HomeserverApi } from "./homeserver-api";
import type { RoomMessage, RoomPage } from "./protocol";

/** How long before the key backup is asked again for the same missing key. */
const BACKUP_RETRY_MS = 5 * 60_000;

export interface RoomEvent {
  event_id: string;
  type: string;
  sender: string;
  origin_server_ts: number;
  state_key?: string | undefined;
  content: Record<string, unknown>;
}
export const roomEventSchema: z.ZodType<RoomEvent> = z.looseObject({
  event_id: z.string(),
  type: z.string(),
  sender: z.string(),
  origin_server_ts: z.number(),
  state_key: z.string().optional(),
  content: z.record(z.string(), z.unknown()),
});

const decryptedSchema = z.object({
  type: z.string(),
  content: z.record(z.string(), z.unknown()),
});
const pageSchema = z.object({
  chunk: z.array(roomEventSchema),
  end: z.string().optional(),
});

/**
 * Reads rooms as the person. Nothing read is kept: the homeserver has the
 * messages, and this device the keys to them.
 */
export class RoomReader {
  private readonly machine: CryptoMachine;
  private readonly api: HomeserverApi;
  private readonly accountKeys: AccountKeys;
  private readonly askedBackup = new Map<string, number>();

  constructor(
    machine: CryptoMachine,
    api: HomeserverApi,
    accountKeys: AccountKeys,
  ) {
    this.machine = machine;
    this.api = api;
    this.accountKeys = accountKeys;
  }

  async page(input: {
    roomId: string;
    limit: number;
    before?: string | undefined;
  }): Promise<RoomPage> {
    const page = pageSchema.parse(
      await this.api.request("GET", ["rooms", input.roomId, "messages"], {
        query: {
          dir: "b",
          limit: String(input.limit),
          from: input.before,
        },
      }),
    );
    const events = page.chunk.filter((event) => event.state_key === undefined);
    const messages = await events.reduce<Promise<RoomMessage[]>>(
      async (read, event) => [
        ...(await read),
        await this.message(input.roomId, event),
      ],
      Promise.resolve([]),
    );
    // The homeserver names a place before the room's first event too.
    const isStart =
      page.chunk.length === 0 ||
      page.chunk.some(({ type }) => type === "m.room.create");
    return { messages, before: isStart ? undefined : page.end };
  }

  async find(roomId: string, eventId: string): Promise<RoomMessage> {
    const event = roomEventSchema.parse(
      await this.api.request("GET", ["rooms", roomId, "event", eventId]),
    );
    return this.message(roomId, event);
  }

  async message(roomId: string, event: RoomEvent): Promise<RoomMessage> {
    const { event_id: eventId, sender, origin_server_ts: sentAt } = event;
    const clear =
      event.type === "m.room.encrypted" && event.content["ciphertext"]
        ? known(await this.decrypt(roomId, event))
        : event;
    return {
      eventId,
      sender,
      sentAt,
      type: clear?.type ?? event.type,
      content: clear?.content,
    };
  }

  private async decrypt(
    roomId: string,
    event: RoomEvent,
  ): Promise<z.output<typeof decryptedSchema> | undefined> {
    const read = await this.tryDecrypt(roomId, event);
    if (read) return read;
    const sessionId = event.content["session_id"];
    if (typeof sessionId !== "string" || !this.mayAskBackup(sessionId)) {
      return undefined;
    }
    return (await this.accountKeys.importSession(roomId, sessionId))
      ? this.tryDecrypt(roomId, event)
      : undefined;
  }

  private async tryDecrypt(
    roomId: string,
    event: RoomEvent,
  ): Promise<z.output<typeof decryptedSchema> | undefined> {
    try {
      const decrypted = await this.machine.call((machine) =>
        machine.decryptRoomEvent(
          JSON.stringify(event),
          new RoomId(roomId),
          decryptionSettings(),
        ),
      );
      return decryptedSchema.parse(JSON.parse(decrypted.event));
    } catch (error) {
      if (error instanceof MegolmDecryptionError) return undefined;
      throw error;
    }
  }

  private mayAskBackup(sessionId: string): boolean {
    const now = Date.now();
    for (const [asked, at] of this.askedBackup) {
      if (now - at > BACKUP_RETRY_MS) this.askedBackup.delete(asked);
    }
    if (this.askedBackup.has(sessionId)) return false;
    this.askedBackup.set(sessionId, now);
    return true;
  }
}

/** Messages from devices their owner did not confirm are read all the same. */
export function decryptionSettings(): DecryptionSettings {
  return new DecryptionSettings(TrustRequirement.Untrusted);
}

/**
 * The homeserver decides who may remove a message, and cannot look inside an
 * encrypted event: one that says so in there removes nothing.
 */
function known<T extends { type: string }>(
  clear: T | undefined,
): T | undefined {
  return clear?.type === "m.room.redaction" ? undefined : clear;
}

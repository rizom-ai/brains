import {
  CollectStrategy,
  EncryptionSettings,
  HistoryVisibility,
  RoomId,
} from "@matrix-org/matrix-sdk-crypto-wasm";
import { KeyedSerialQueue } from "@brains/utils/serial-queue";
import { z } from "@brains/utils/zod";
import { userIds, type CryptoMachine } from "./crypto-machine";
import type { HomeserverApi } from "./homeserver-api";

const encryptionSchema = z.object({
  rotation_period_ms: z.number().int().positive().optional().catch(undefined),
  rotation_period_msgs: z.number().int().positive().optional().catch(undefined),
});
const visibilitySchema = z.object({ history_visibility: z.string() });
const membersSchema = z.object({
  chunk: z.array(
    z.object({
      state_key: z.string(),
      content: z.object({ membership: z.string() }),
    }),
  ),
});
const sentSchema = z.object({ event_id: z.string().min(1) });

const VISIBILITIES = new Map([
  ["invited", HistoryVisibility.Invited],
  ["joined", HistoryVisibility.Joined],
  ["shared", HistoryVisibility.Shared],
  ["world_readable", HistoryVisibility.WorldReadable],
]);

/** What must be known of a room to write in it. */
interface RoomFacts {
  readers: string[];
  /** Absent for a room without encryption. */
  settings?: (() => EncryptionSettings) | undefined;
}

/** State events that change who reads a room, or how it is encrypted. */
export const ROOM_FACT_TYPES: readonly string[] = [
  "m.room.encryption",
  "m.room.history_visibility",
  "m.room.member",
];

/** Writes in rooms as the person, encrypted for whoever may read there. */
export class RoomEncryption {
  private readonly machine: CryptoMachine;
  private readonly api: HomeserverApi;
  private readonly facts = new Map<string, Promise<RoomFacts>>();
  private readonly writing = new KeyedSerialQueue();
  /** Rooms written in since this store was opened. */
  private readonly keyed = new Set<string>();

  constructor(machine: CryptoMachine, api: HomeserverApi) {
    this.machine = machine;
    this.api = api;
  }

  /** The room changed: learn about it again before the next message. */
  forget(roomId: string): void {
    this.facts.delete(roomId);
  }

  /**
   * Send one event. Under the same transaction id the homeserver keeps it
   * once, so a caller that got no answer sends it again with that id.
   */
  send(input: {
    roomId: string;
    transactionId: string;
    type: string;
    content: Record<string, unknown>;
  }): Promise<string> {
    const { roomId, transactionId, type, content } = input;
    return this.writing.run(roomId, async () => {
      const facts = await this.factsOf(roomId);
      const event = facts.settings
        ? {
            type: "m.room.encrypted",
            content: await this.encrypt(
              roomId,
              facts.readers,
              facts.settings(),
              type,
              content,
            ),
          }
        : { type, content };
      const answer = await this.api.request(
        "PUT",
        ["rooms", roomId, "send", event.type, transactionId],
        { body: event.content },
      );
      return sentSchema.parse(answer).event_id;
    });
  }

  private async encrypt(
    roomId: string,
    readers: string[],
    settings: EncryptionSettings,
    type: string,
    content: Record<string, unknown>,
  ): Promise<string> {
    await this.machine.call((machine) =>
      machine.updateTrackedUsers(userIds(readers)),
    );
    await this.machine.openSessions(readers);
    const first = !this.keyed.has(roomId);
    this.keyed.add(roomId);
    const shares = await this.machine.call(async (machine) => {
      // A store put back from an earlier copy would repeat the places of
      // messages already sent, so no key outlives the time a store is open.
      if (first) await machine.invalidateGroupSession(new RoomId(roomId));
      return machine.shareRoomKey(
        new RoomId(roomId),
        userIds(readers),
        settings,
      );
    });
    for (const share of shares) await this.machine.send(share);
    return this.machine.call((machine) =>
      machine.encryptRoomEvent(
        new RoomId(roomId),
        type,
        JSON.stringify(content),
      ),
    );
  }

  private factsOf(roomId: string): Promise<RoomFacts> {
    const known = this.facts.get(roomId);
    if (known) return known;
    const learned = this.learn(roomId);
    this.facts.set(roomId, learned);
    learned.catch(() => {
      if (this.facts.get(roomId) === learned) this.facts.delete(roomId);
    });
    return learned;
  }

  private async learn(roomId: string): Promise<RoomFacts> {
    const state = (type: string): Promise<unknown> =>
      this.api.find(["rooms", roomId, "state", type, ""]);
    const [encryption, visibility, members] = await Promise.all([
      state("m.room.encryption"),
      state("m.room.history_visibility"),
      this.api.request("GET", ["rooms", roomId, "members"], {
        query: { not_membership: "leave" },
      }),
    ]);
    const historyVisibility =
      VISIBILITIES.get(
        visibilitySchema.safeParse(visibility).data?.history_visibility ?? "",
      ) ?? HistoryVisibility.Shared;
    const reads =
      historyVisibility === HistoryVisibility.Joined
        ? ["join"]
        : ["join", "invite"];
    const readers = membersSchema
      .parse(members)
      .chunk.filter(({ content }) => reads.includes(content.membership))
      .map((member) => member.state_key);
    if (encryption === undefined) return { readers };
    const rotation = encryptionSchema.parse(encryption);
    return {
      readers,
      settings: (): EncryptionSettings => {
        const settings = new EncryptionSettings();
        settings.historyVisibility = historyVisibility;
        settings.sharingStrategy = CollectStrategy.allDevices();
        if (rotation.rotation_period_ms) {
          // The library counts in microseconds.
          settings.rotationPeriod = BigInt(rotation.rotation_period_ms) * 1000n;
        }
        if (rotation.rotation_period_msgs) {
          settings.rotationPeriodMessages = BigInt(
            rotation.rotation_period_msgs,
          );
        }
        return settings;
      },
    };
  }
}

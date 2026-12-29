import type { Room } from "@brains/contracts";
import {
  preferenceSchema,
  type RoomPreference,
} from "./room-preference-contract";
import type { RoomVault } from "./room-vault";
const entries = preferenceSchema.array().max(1000);
const admitted = (rooms: Room[], entry: RoomPreference): boolean =>
  rooms.some(
    (room) =>
      room.access === "ready" &&
      room.id === entry.roomId &&
      room.people.some((p) => p.is === "you" && p.id === entry.expectedPerson),
  );
export class RoomPreferences {
  private readonly vault: RoomVault;
  constructor(vault: RoomVault) {
    this.vault = vault;
  }
  async list(scope: string, rooms: Room[]): Promise<RoomPreference[]> {
    const { data } = await this.vault.read(
      this.vault.key("preferences", scope),
      entries,
    );
    return data?.filter((entry) => admitted(rooms, entry)) ?? [];
  }
  async save(
    scope: string,
    rooms: Room[],
    input: RoomPreference,
  ): Promise<RoomPreference | null> {
    if (!admitted(rooms, input)) return null;
    const key = this.vault.key("preferences", scope);
    const { token, data } = await this.vault.read(key, entries);
    const same = (e: RoomPreference): boolean =>
      e.roomId === input.roomId && e.expectedPerson === input.expectedPerson;
    if ((data?.find(same)?.revision ?? 0) !== input.revision) return null;
    const next = { ...input, revision: input.revision + 1 };
    const others = data?.filter((item) => !same(item)) ?? [];
    if (others.length >= 1000) return null;
    return (await this.vault.replace(key, token, [...others, next]))
      ? next
      : null;
  }
}

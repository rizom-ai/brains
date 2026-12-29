import type { Room } from "@brains/contracts";
import { destination } from "../../src/chat-request";

/** The one-to-one conversations a request can be sent in. */
export function directRooms(rooms: Room[]): Room[] {
  return rooms.filter(
    (room) =>
      room.directRecipient !== undefined &&
      destination([room], room.id, room.directRecipient) !== undefined,
  );
}

/** People by name; with their address only where two share one. */
export function roomLabels(rooms: Room[]): Map<string, string> {
  return new Map(
    rooms.map(({ id, name, directRecipient }) => [
      id,
      rooms.filter((room) => room.name === name).length > 1
        ? `${name} · ${directRecipient ?? id}`
        : name,
    ]),
  );
}

/** The conversation with the colleague they named, when only one fits. */
export function colleagueRoom(
  rooms: Room[],
  colleague: string | undefined,
): Room | undefined {
  const words = (name: string): string[] =>
    name.toLocaleLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  const asked = words(colleague ?? "");
  if (!asked.length) return undefined;
  const fitting = rooms.filter(({ name }) => {
    const known = words(name);
    return asked.every((word) => known.includes(word));
  });
  return fitting.length === 1 ? fitting[0] : undefined;
}

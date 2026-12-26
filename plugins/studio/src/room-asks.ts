import type { Room } from "@brains/contracts";
import { z } from "@brains/utils/zod";

/** A message that waits for someone's answer: where it is, not what it says. */
export interface RoomAsk {
  roomId: string;
  id: string;
  from: string;
  sentAt: number;
  thread?: string | undefined;
}
export const askSchema: z.ZodType<RoomAsk> = z.object({
  roomId: z.string(),
  id: z.string(),
  from: z.string(),
  sentAt: z.number(),
  thread: z.string().optional(),
});
type Said = NonNullable<Room["recent"]>[number];
type Own = NonNullable<Room["own"]>[number];
type Placed = Pick<RoomAsk, "id" | "sentAt" | "thread">;

/** The most that is remembered for one person, the newest first. */
const MOST_KEPT = 200;

export const askKey = ({
  roomId,
  id,
}: Pick<RoomAsk, "roomId" | "id">): string => `ask:${roomId}/${id}`;

export const isQuestion = (text: string): boolean => /[?？]/u.test(text);

/** What was said to them there, answered or not. */
function asksIn(room: Room): Said[] {
  if (room.access !== "ready" || room.kind === "brain") return [];
  const brains = room.people
    .filter(({ is }) => is === "brain" || is === "their-brain")
    .map(({ id }) => id);
  return (room.recent ?? []).filter(
    ({ from, mentioned, preview }) =>
      !brains.includes(from) &&
      (mentioned || (room.kind === "person" && isQuestion(preview))),
  );
}

/**
 * Answered by a reply to it or in its thread. Other words answer what was
 * asked last before them in the same place; between two people, all of it.
 */
function isAnswered(ask: Placed, asks: readonly Placed[], room: Room): boolean {
  const answers = (own: Own): boolean => {
    if (own.replyTo === ask.id || own.thread === ask.id) return true;
    if (own.replyTo || own.thread !== ask.thread || own.sentAt < ask.sentAt)
      return false;
    return (
      room.kind === "person" ||
      !asks.some(
        (other) =>
          other.id !== ask.id &&
          other.thread === ask.thread &&
          other.sentAt > ask.sentAt &&
          other.sentAt <= own.sentAt,
      )
    );
  };
  return room.own?.some(answers) ?? false;
}

/** What waits for their answer among the recent messages of a room. */
export function openAsks(room: Room): Said[] {
  const asks = asksIn(room);
  return asks.filter((ask) => !isAnswered(ask, asks, room));
}

/** What still waits, also once newer messages took its place. */
export function keptAsks(
  kept: readonly RoomAsk[],
  rooms: readonly Room[],
): RoomAsk[] {
  const byId = new Map(rooms.map((room) => [room.id, room]));
  const found = rooms.flatMap((room) =>
    openAsks(room).map(({ id, from, sentAt, thread }): RoomAsk => ({
      roomId: room.id,
      id,
      from,
      sentAt,
      ...(thread && { thread }),
    })),
  );
  const before = kept.filter((ask) => {
    const room = byId.get(ask.roomId);
    if (!room || (room.access !== "ready" && room.access !== "starting"))
      return false;
    if (room.recent?.some(({ id }) => id === ask.id)) return false;
    // Only the newest messages are here without a mention: what is not among
    // them, but newer than one of them, was removed.
    const isRemoved = room.recent?.some(
      ({ mentioned, sentAt }) => !mentioned && sentAt < ask.sentAt,
    );
    return (
      !isRemoved &&
      !isAnswered(
        ask,
        [...asksIn(room), ...kept.filter(({ roomId }) => roomId === room.id)],
        room,
      )
    );
  });
  return [...found, ...before]
    .sort((a, b) => b.sentAt - a.sentAt)
    .slice(0, MOST_KEPT);
}

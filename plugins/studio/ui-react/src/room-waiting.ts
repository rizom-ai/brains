import type { Room, RoomMessageView, RoomPerson } from "@brains/contracts";
import { mentionedIn } from "./room-mentions";

/** Longer than an answer takes; after it, saying so helps nobody. */
const PATIENCE_MS = 120_000;

/** Whether another team's brain is in the room by now, and not only asked. */
export const isTheirBrainHere = (brain: RoomPerson, room: Room): boolean =>
  room.people.some(
    ({ team, is }) => team === brain.team && is !== "their-brain",
  );

/** The brains that were asked something and have not answered yet. */
export function brainsAsked(
  room: Room,
  messages: readonly RoomMessageView[],
  now: number,
): { brains: RoomPerson[]; until: number } {
  const asked = room.people.flatMap((brain) => {
    const isHere =
      brain.is === "brain" ||
      (brain.is === "their-brain" && isTheirBrainHere(brain, room));
    if (!isHere) return [];
    const latest = [...messages].reverse();
    const answered = latest.findIndex(({ from }) => from === brain.id);
    const open = answered < 0 ? latest : latest.slice(0, answered);
    const question = open.find((message) => {
      const { body, from, replyTo } = message;
      const isBrain = room.people.some(
        ({ id, is }) => id === from && (is === "brain" || is === "their-brain"),
      );
      if (body.kind !== "text" || isBrain) return false;
      return (
        room.kind === "brain" ||
        messages.some((one) => one.id === replyTo && one.from === brain.id) ||
        mentionedIn(body.text, room.people, room.teams).includes(brain.id)
      );
    });
    if (!question) return [];
    const until = question.sentAt + PATIENCE_MS;
    return until > now ? [{ brain, until }] : [];
  });
  return {
    brains: asked.map(({ brain }) => brain),
    until: Math.max(0, ...asked.map(({ until }) => until)),
  };
}

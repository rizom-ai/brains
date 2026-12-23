import type { Room, RoomMessageView, RoomPerson } from "@brains/contracts";

export const firstName = (name: string): string => name.split(" ")[0] ?? name;

/** Who can read this, in one line; shorter on a phone. */
export function whoReads({ kind, people }: Room, phone = false): string {
  const others = people.filter(({ is }) => !is);
  const brain = people.some(({ is }) => is === "brain");
  if (kind === "brain") return "Only you";
  if (kind === "person") {
    return others.length > 0
      ? "Only the two of you"
      : "Only you are still here";
  }
  const count = others.length + 1;
  const who =
    kind === "team"
      ? "Everyone on the team"
      : phone || count > 5
        ? `${count} ${count === 1 ? "person" : "people"}`
        : ["You", ...others.map(({ name }) => firstName(name))].join(", ");
  return brain ? `${who} and the brain` : `${who}, without the brain`;
}

/** What a message says, in one line. */
export function bodyText(body: RoomMessageView["body"]): string {
  switch (body.kind) {
    case "text":
      return body.text;
    case "file":
      return body.name;
    case "removed":
      return "This message was removed.";
    case "unreadable":
      return "This message cannot be read here yet.";
  }
}

/** The line under a room's name in the list. */
export function roomPreview({ kind, people, last }: Room): string {
  if (kind === "brain") return "Your ongoing chat, also in Element";
  if (!last) return "Nothing said yet";
  const text = bodyText(last.body);
  const from = people.find(({ id }) => id === last.from);
  if (from?.is === "you") return `You: ${text}`;
  return kind === "person" || !from ? text : `${firstName(from.name)}: ${text}`;
}

/** One of the six colors, the same one for a person everywhere. */
export function toneOf({ id }: Pick<RoomPerson, "id">): number {
  return [...id].reduce((sum, char) => sum + (char.codePointAt(0) ?? 0), 0) % 6;
}

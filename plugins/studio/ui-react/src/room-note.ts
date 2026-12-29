import type { Room, RoomMessageView, RoomPerson } from "@brains/contracts";
import { studioRoomPath } from "../../src/chat-workspace";
import type { StudioCreatePrefill } from "../../src/create-prefill-contract";

export type RoomNote = Omit<StudioCreatePrefill, "version" | "entityType">;

const TITLE_LENGTH = 80;

/** What a note holds of a message: what was said, or a file's name. */
export function isNotable({ body }: RoomMessageView): boolean {
  return body.kind === "text" || body.kind === "file";
}

/** Text without characters that cannot be seen, in one kind of line end. */
const plain = (text: string): string =>
  text
    .replace(/\r\n?/g, "\n")
    .replace(/[\p{Cc}\p{Cf}]/gu, (character) =>
      ["\n", "\t", "\u200d"].includes(character) ? character : "",
    );

const oneLine = (text: string): string =>
  plain(text).replaceAll("\u200d", "").replace(/\s+/g, " ").trim();

function titleFrom(text: string, room: Room): string {
  const line = oneLine(text.trim().split("\n")[0] ?? "");
  if (!line) return `From ${oneLine(room.name)}`.slice(0, TITLE_LENGTH);
  if (line.length <= TITLE_LENGTH) return line;
  const cut = line.slice(0, TITLE_LENGTH);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), 40)).trimEnd()}…`;
}

/** Each line in the quote, so nothing said becomes a part of the note. */
const quoted = (text: string): string =>
  text
    .split("\n")
    .map((line) => (line ? `> ${line}` : ">"))
    .join("\n");

/**
 * A note from what was said in a room: who said it and when, and a link back
 * to where it begins. No more people may read it than were in the room, as
 * far as a note can say that: anything but the team's room stays private.
 */
export function roomNote(
  room: Room,
  messages: readonly RoomMessageView[],
  senderOf: (message: RoomMessageView) => RoomPerson,
): RoomNote | undefined {
  const said = messages
    .filter(isNotable)
    .map((message) => ({ ...message, who: oneLine(senderOf(message).name) }))
    .map(({ body, who, sentAt }) => ({
      who,
      when: new Date(sentAt).toLocaleString(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      }),
      text:
        body.kind === "file"
          ? `File: ${oneLine(body.name)}`
          : body.kind === "text"
            ? plain(body.text).trim()
            : "",
    }));
  const [first] = messages.filter(isNotable);
  const [opening] = said;
  if (!first || !opening) return undefined;
  const place =
    room.kind === "person" || room.kind === "brain"
      ? `Chat with ${room.name}`
      : room.name;
  return {
    title: titleFrom(opening.text, room),
    body: said
      .map(({ who, when, text }) => quoted(`**${who}**, ${when}\n\n${text}`))
      .join("\n\n"),
    source: {
      label: oneLine(place).replace(/[[\]]/g, ""),
      href: studioRoomPath(room.id, first.id),
    },
    visibility: room.kind === "team" ? "shared" : "restricted",
    // A group's room carries the group's name: the note is the group's.
    ...(room.kind === "group" && { forGroup: oneLine(room.name).slice(0, 80) }),
  };
}

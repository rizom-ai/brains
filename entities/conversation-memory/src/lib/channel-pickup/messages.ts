import {
  conversationMessageMetadataSchema,
  type ConversationMessageActor,
  type Message,
} from "@brains/sdk/internal/service-runtime";

/** A message with its 1-based position in its conversation. */
export interface PositionedMessage {
  position: number;
  message: Message;
  /**
   * Part of a conversation with the brain: a request to it or its answer.
   * The brain acts on those itself, so nothing is picked up from them.
   */
  withBrain?: boolean | undefined;
  /**
   * Said by a guest, or by the brain where it may repeat one. Nothing is
   * recorded from it, and the model is not shown what it says.
   */
  guestWords?: boolean | undefined;
}

/** A speaker as the model is shown them: a reference (p1, p2…) and a name. */
export interface Speaker {
  ref: string;
  label: string;
}

/** A message's day as the model reads it: weekday and date, e.g. "Fri 2026-10-23". */
export function dayOf(timestamp: string): string | undefined {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return undefined;
  const weekday = date.toLocaleDateString("en-US", {
    weekday: "short",
    timeZone: "UTC",
  });
  return `${weekday} ${date.toISOString().slice(0, 10)}`;
}

/** The one day all the messages were written on, if there is one. */
export function singleDay(messages: PositionedMessage[]): string | undefined {
  const days = new Set(messages.map(({ message }) => dayOf(message.timestamp)));
  const [day] = days;
  return days.size === 1 ? day : undefined;
}

export function actorOf(
  message: Message,
): ConversationMessageActor | undefined {
  const parsed = conversationMessageMetadataSchema.safeParse(message.metadata);
  return parsed.success ? parsed.data.actor : undefined;
}

/**
 * The people group a message was said to, if it was one. What is picked up
 * from it is that group's, also after the room stops being theirs.
 */
export function groupOf({ metadata }: Message): string | undefined {
  const groupId = metadata["groupId"];
  return typeof groupId === "string" ? groupId : undefined;
}

/** The entry the room a message was said in is about. */
export function entryOf({
  metadata,
}: Message): { entityType: string; id: string } | undefined {
  const about =
    conversationMessageMetadataSchema.safeParse(metadata).data?.aboutEntry;
  return about && { entityType: about.entityType, id: about.entityId };
}

/**
 * Who a message may be proposed to as a comment, when it was stored for that
 * alone: nothing else is picked up from it.
 */
export function commentsOnlyFor({ metadata }: Message): string[] | undefined {
  const parsed = conversationMessageMetadataSchema.safeParse(metadata).data;
  return parsed?.keptRoom ? undefined : parsed?.commentsFor;
}

export function speakerKey(message: Message): string {
  const actor = actorOf(message);
  if (!actor) return `role:${message.role}`;
  const { identity } = actor;
  if (identity.kind === "user") return `user:${identity.userId}`;
  if (identity.kind === "external") return identity.externalActorId;
  return JSON.stringify(identity);
}

export function labelOf(message: Message): string {
  const actor = actorOf(message);
  return (
    [actor?.displayName, actor?.username]
      .map((value) => value?.trim())
      .find((value): value is string => !!value) ?? message.role
  );
}

/**
 * Whether a person's message counts as the team's. Where guests can read, it
 * is stored at the public level and counts only when marked as the team's.
 * One stored above that was said where only the team reads, or in a room
 * kept for it: a message from before the mark still counts there.
 */
function isTeamWords(message: Message): boolean {
  const { data } = conversationMessageMetadataSchema.safeParse(
    message.metadata,
  );
  const level = data?.["userPermissionLevel"];
  return (
    data?.source?.fromTeam === true ||
    data?.keptRoom === true ||
    level === "trusted" ||
    level === "admin"
  );
}

/**
 * The messages with those marked that are not the team's own words: every
 * one that does not count as the team's, and each answer of the brain after
 * one, which can repeat it. An answer the messages open with may follow one that
 * is not among them.
 */
export function markGuestWords(
  messages: PositionedMessage[],
): PositionedMessage[] {
  const [first] = messages;
  return messages.reduce<{
    marked: PositionedMessage[];
    guestSpoke: boolean;
    answersUnseen: boolean;
  }>(
    ({ marked, guestSpoke, answersUnseen }, entry) => {
      const said = entry.message.role === "user";
      const guestWords = said
        ? !isTeamWords(entry.message)
        : guestSpoke || answersUnseen;
      return {
        marked: [...marked, guestWords ? { ...entry, guestWords } : entry],
        guestSpoke: guestSpoke || (said && guestWords),
        answersUnseen: answersUnseen && !said,
      };
    },
    {
      marked: [],
      guestSpoke: false,
      answersUnseen: first !== undefined && first.position > 1,
    },
  ).marked;
}

/** The new messages something can be recorded from, by position. */
export function citable(fresh: PositionedMessage[]): Map<number, Message> {
  return new Map(
    fresh
      .filter(({ withBrain, guestWords }) => !withBrain && !guestWords)
      .map(({ position, message }) => [position, message]),
  );
}

/** What a prompt says of the lines it does not show, when it has any. */
export function hiddenLinesNote(
  messages: PositionedMessage[],
  tooLittle = "do not say what was agreed\nor taken on, there is nothing to record",
): string {
  return messages.some(({ guestWords }) => guestWords)
    ? `

A line that reads ${NOT_SHOWN} was said by someone outside the team, or by the
brain after them. Never cite one, and never guess what it said. When someone
answers one, go by their own words alone: if those ${tooLittle}.`
    : "";
}

/** The chat app's own id of a stored message, to pin it there. */
export function chatMessageIdOf(message: Message): string | undefined {
  const parsed = conversationMessageMetadataSchema.safeParse(message.metadata);
  return parsed.success ? parsed.data.source?.messageId : undefined;
}

/**
 * The message position in the id of something the pickup made, when the id
 * opens with the prefix its kind gives a conversation: "<prefix>12-1" is
 * from message 12.
 */
export function sourcePositionOf(
  id: string,
  prefix: string,
): number | undefined {
  if (!id.startsWith(prefix)) return undefined;
  const position = Number(id.slice(prefix.length).split("-")[0]);
  return Number.isInteger(position) ? position : undefined;
}

/** A title as a key, so the same thing worded the same way is found twice. */
export function titleKey(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

const NOT_SHOWN = "[not shown]";

/** The messages as numbered lines, each with its speaker, dated when asked. */
export function formatLines(
  messages: PositionedMessage[],
  speakers: ReadonlyMap<string, Speaker>,
  datedLines: boolean,
): string {
  if (messages.length === 0) return "(none)";
  return messages
    .map(({ position, message, withBrain, guestWords }) => {
      if (guestWords) return `${position}. ${NOT_SHOWN}`;
      const speaker = speakers.get(speakerKey(message));
      const day = datedLines ? dayOf(message.timestamp) : undefined;
      return `${position}. ${day ? `[${day}] ` : ""}${speaker?.label ?? message.role} (${speaker?.ref ?? "?"})${withBrain ? " [with the brain]" : ""}: ${message.content}`;
    })
    .join("\n");
}

import type { DoorMessage } from "@brains/contracts";
import {
  ROOM_ANSWER_MARK,
  ROOM_DOOR_MARK,
  type RoomDoorMark,
} from "@brains/contracts";
import { z } from "@brains/utils/zod";
import type { RoomMessage } from "../devices/protocol";

const schema = z.object({
  msgtype: z.string().optional(),
  body: z.string().optional(),
  redacts: z.string().optional().catch(undefined),
  "m.new_content": z.object({ body: z.string() }).optional().catch(undefined),
  "m.mentions": z
    .object({ user_ids: z.array(z.string()).default([]) })
    .optional()
    .catch(undefined),
  [ROOM_ANSWER_MARK]: z.string().optional().catch(undefined),
  "m.relates_to": z
    .object({
      rel_type: z.string().optional(),
      event_id: z.string().optional(),
      "m.in_reply_to": z.object({ event_id: z.string() }).optional(),
    })
    .optional()
    .catch(undefined),
});

/** What an event of the room asks of the channel. */
export type RoomNews =
  | {
      kind: "said";
      text: string;
      answers?: string | undefined;
      mentions: string[];
    }
  | { kind: "edited"; target: string; text: string; mentions: string[] }
  | { kind: "removed"; target: string }
  /** Its key may still come. */
  | { kind: "unreadable" }
  | { kind: "nothing" };

export function newsOf({ type, content }: RoomMessage): RoomNews {
  if (type === "m.room.encrypted") return { kind: "unreadable" };
  const { data } = schema.safeParse(content);
  if (type === "m.room.redaction" && data?.redacts)
    return { kind: "removed", target: data.redacts };
  if (type !== "m.room.message" || data?.body === undefined)
    return { kind: "nothing" };
  const relation = data["m.relates_to"];
  const mentions = data["m.mentions"]?.user_ids ?? [];
  if (relation?.rel_type === "m.replace") {
    const text = data["m.new_content"]?.body;
    return text !== undefined && relation.event_id
      ? { kind: "edited", target: relation.event_id, text, mentions }
      : { kind: "nothing" };
  }
  const quoted = relation?.["m.in_reply_to"]?.event_id;
  const answers = quoted ?? data[ROOM_ANSWER_MARK];
  // Older apps begin an answer with a copy of what it answers.
  const said = quoted ? data.body.replace(/^(?:>.*\n)+\n?/, "") : data.body;
  return {
    kind: "said",
    text: data.msgtype === "m.emote" ? `*${said}*` : said,
    ...(answers && { answers }),
    mentions,
  };
}

/** The words of an event, to quote from; nothing where it cannot be read. */
export function wordsIn(message: RoomMessage): string {
  return schema.safeParse(message.content).data?.body ?? "";
}

export const isFromDoor = ({ content }: RoomMessage): boolean =>
  content !== undefined && ROOM_DOOR_MARK in content;

export function markOf(
  platform: RoomDoorMark["platform"],
  name: string,
): Record<typeof ROOM_DOOR_MARK, RoomDoorMark> {
  return { [ROOM_DOOR_MARK]: { platform, name } };
}

/** Something that became of the door, said by whoever it was in the room. */
export function noteContent(
  platform: RoomDoorMark["platform"],
  name: string,
  text: string,
): Record<string, unknown> {
  return {
    msgtype: "m.emote",
    body: text,
    "m.mentions": {},
    [ROOM_DOOR_MARK]: { platform, name, isNote: true },
  };
}

export function textContent(input: {
  message: DoorMessage;
  mentioned: string[];
  answers?: string | undefined;
}): Record<string, unknown> {
  return {
    msgtype: "m.text",
    body: input.message.text,
    ...relationOf(input),
  };
}
export function relationOf(input: {
  mentioned: string[];
  answers?: string | undefined;
}): Record<string, unknown> {
  const { mentioned, answers } = input;
  return {
    "m.mentions": mentioned.length > 0 ? { user_ids: mentioned } : {},
    ...(answers && {
      "m.relates_to": { "m.in_reply_to": { event_id: answers } },
    }),
  };
}

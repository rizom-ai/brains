import type { MatrixMediaSource } from "@brains/utils/matrix-media";
import {
  DOOR_PLATFORM_NAMES,
  ROOM_DOOR_MARK,
  ROOM_NOTE_MARK,
  roomDoorMarkSchema,
  type RoomEditView,
  type RoomMessageView,
} from "@brains/contracts";
import { z } from "@brains/utils/zod";
import type { RoomMessage } from "./devices/protocol";

const contentSchema = z.object({
  msgtype: z.string().optional(),
  body: z.string().optional(),

  filename: z.string().optional().catch(undefined),
  url: z.string().optional().catch(undefined),
  file: z.looseObject({ url: z.string() }).optional().catch(undefined),
  info: z
    .object({
      mimetype: z.string().optional().catch(undefined),
      size: z.number().min(0).optional().catch(undefined),
    })
    .optional()
    .catch(undefined),
  "m.new_content": z.object({ body: z.string() }).optional().catch(undefined),
  [ROOM_DOOR_MARK]: roomDoorMarkSchema.optional().catch(undefined),
  [ROOM_NOTE_MARK]: z.boolean().optional().catch(undefined),
  "m.relates_to": z
    .object({
      rel_type: z.string().optional(),
      is_falling_back: z.boolean().optional(),
      event_id: z.string().optional(),
      "m.in_reply_to": z.object({ event_id: z.string() }).optional(),
    })
    .optional()
    .catch(undefined),
});
const FILE_TYPES = ["m.file", "m.image", "m.video", "m.audio"];

export function fileType(mediaType: string): string {
  const [kind] = mediaType.split("/");
  const type = `m.${kind}`;
  return FILE_TYPES.includes(type) ? type : "m.file";
}

/** A name from someone else's app, cut short without half a character. */
function fileName(name = ""): string {
  return Buffer.from(name.trim().slice(0, 255)).toString() || "file";
}

/** The file a message carries: what to show of it, and where it is kept. */
export function fileOf({ type, content }: RoomMessage):
  | {
      view: Extract<RoomMessageView["body"], { kind: "file" }>;
      source: MatrixMediaSource;
    }
  | undefined {
  const { data } = contentSchema.safeParse(content);
  if (type !== "m.room.message" || !FILE_TYPES.includes(data?.msgtype ?? "")) {
    return undefined;
  }
  const { mimetype, size } = data?.info ?? {};
  return {
    view: {
      kind: "file",
      // Beside a file name, the body is what the sender says about it.
      name: fileName(data?.filename ?? data?.body),
      ...(mimetype && { mediaType: mimetype.slice(0, 200) }),
      ...(size !== undefined && { bytes: size }),
    },
    source: {
      url: data?.file?.url ?? data?.url ?? "",
      ...(data?.file && { file: data.file }),
    },
  };
}

/** What another team's brain says of a room; other words are a message. */
const TEAM_NOTE =
  /^(?:joined with|invited|withdrew the invitation to|left this room with everyone from) [^\n]{1,300}$/;

/** What an event says a message should read from now on, if it does. */
function editIn({
  type,
  content,
}: RoomMessage): { target: string; text: string } | undefined {
  if (type !== "m.room.message") return undefined;
  const { data } = contentSchema.safeParse(content);
  const relation = data?.["m.relates_to"];
  const text = data?.["m.new_content"]?.body;
  return relation?.rel_type === "m.replace" &&
    relation.event_id &&
    text !== undefined
    ? { target: relation.event_id, text }
    : undefined;
}

/** Whose account it is; several of one person are the person's first. */
export const writerOf = (
  sender: string,
  people: readonly { accounts: string[] }[],
): string =>
  people.find(({ accounts }) => accounts.includes(sender))?.accounts[0] ??
  sender;

/** The edits of a page, newest first, whose message is on an earlier one. */
export function editsBeyond(
  page: RoomMessage[],
  people: readonly { accounts: string[] }[],
): RoomEditView[] {
  const here = new Set(page.map(({ eventId }) => eventId));
  return page.flatMap((message) => {
    const edit = editIn(message);
    return edit && !here.has(edit.target)
      ? [{ ...edit, from: writerOf(message.sender, people) }]
      : [];
  });
}

/** A page of the homeserver's, newest first, as people read it. */
export function messagesOf(
  page: RoomMessage[],
  /** Everyone with several accounts is one person. */
  people: readonly { accounts: string[] }[],
  /** Whether an account is one the brain holds for a connected channel. */
  isDoor: (matrixUserId: string) => boolean,
): RoomMessageView[] {
  const isOurs = (sender: string): boolean =>
    isDoor(sender) || people.some(({ accounts }) => accounts.includes(sender));
  const edits = new Map<string, string>();
  const shown = page.flatMap((message): RoomMessageView[] => {
    const { eventId: id, sender, sentAt, type } = message;
    const { data } = contentSchema.safeParse(message.content);
    // Anyone can put a mark on what they send; only ours is true.
    const mark = isOurs(sender) ? data?.[ROOM_DOOR_MARK] : undefined;
    const view = (
      body: RoomMessageView["body"],
      replyTo?: string,
    ): RoomMessageView[] => [
      {
        id,
        from: writerOf(sender, people),
        // Its own account there has no person behind it to name.
        ...(isDoor(sender) && {
          name: mark?.name ?? "Someone elsewhere",
        }),
        ...(mark &&
          !mark.isNote && { via: DOOR_PLATFORM_NAMES[mark.platform] }),
        sentAt,
        body,
        ...(replyTo && { replyTo }),
        ...(data?.["m.relates_to"]?.rel_type === "m.thread" &&
          data["m.relates_to"].event_id && {
            thread: data["m.relates_to"].event_id,
          }),
      },
    ];
    // What a connected channel lost is gone here too, without a trace.
    const removed = (): RoomMessageView[] =>
      isDoor(sender) ? [] : view({ kind: "removed" });
    if (type === "m.room.encrypted")
      // One that cannot be read has no content; a removed one an empty one.
      return message.content ? removed() : view({ kind: "unreadable" });
    if (type !== "m.room.message") return [];
    const relation = data?.["m.relates_to"];
    if (relation?.rel_type === "m.replace") {
      const edit = editIn(message);
      // The page starts with the newest, and that edit counts.
      if (edit && !edits.has(`${sender} ${edit.target}`)) {
        edits.set(`${sender} ${edit.target}`, edit.text);
      }
      return [];
    }
    if (data?.body === undefined) return removed();
    const isNote =
      data[ROOM_NOTE_MARK] && (isOurs(sender) || TEAM_NOTE.test(data.body));
    if (mark?.isNote || isNote) return view({ kind: "note", text: data.body });
    const file = fileOf(message);
    if (file) return view(file.view);
    // Only its writer can edit a message.
    const edit = edits.get(`${sender} ${id}`);
    const answers =
      relation?.rel_type === undefined ||
      (relation.rel_type === "m.thread" && !relation.is_falling_back)
        ? relation?.["m.in_reply_to"]?.event_id
        : undefined;
    const text = edit ?? data.body;
    return view(
      {
        kind: "text",
        // Older apps begin an answer with a copy of what it answers.
        text: answers ? text.replace(/^(?:>.*\n)+\n?/, "") : text,
        ...(edit !== undefined && { edited: true }),
      },
      answers,
    );
  });
  return shown.reverse();
}

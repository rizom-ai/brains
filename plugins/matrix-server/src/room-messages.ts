import type { MatrixMediaSource } from "@brains/utils/matrix-media";
import {
  DOOR_PLATFORM_NAMES,
  isDoorAccount,
  ROOM_DOOR_MARK,
  ROOM_NOTE_MARK,
  roomDoorMarkSchema,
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

/** A page of the homeserver's, newest first, as people read it. */
export function messagesOf(
  page: RoomMessage[],
  /** Everyone with several accounts is one person. */
  people: readonly { accounts: string[] }[],
): RoomMessageView[] {
  const from = (sender: string): string =>
    people.find(({ accounts }) => accounts.includes(sender))?.accounts[0] ??
    sender;
  const edits = new Map<string, string>();
  const shown = page.flatMap((message): RoomMessageView[] => {
    const { eventId: id, sender, sentAt, type } = message;
    const { data } = contentSchema.safeParse(message.content);
    const mark = data?.[ROOM_DOOR_MARK];
    const view = (
      body: RoomMessageView["body"],
      replyTo?: string,
    ): RoomMessageView[] => [
      {
        id,
        from: from(sender),
        // Its own account there has no person behind it to name.
        ...(isDoorAccount(sender) && {
          name: mark?.name ?? "Someone elsewhere",
        }),
        ...(mark &&
          !mark.isNote && { via: DOOR_PLATFORM_NAMES[mark.platform] }),
        sentAt,
        body,
        ...(replyTo && { replyTo }),
      },
    ];
    // What a connected channel lost is gone here too, without a trace.
    const removed = (): RoomMessageView[] =>
      isDoorAccount(sender) ? [] : view({ kind: "removed" });
    if (type === "m.room.encrypted")
      // One that cannot be read has no content; a removed one an empty one.
      return message.content ? removed() : view({ kind: "unreadable" });
    if (type !== "m.room.message") return [];
    const relation = data?.["m.relates_to"];
    if (data && relation?.rel_type === "m.replace") {
      const text = data["m.new_content"]?.body;
      const target = relation.event_id;
      // The page starts with the newest, and that edit counts.
      if (text !== undefined && target && !edits.has(`${sender} ${target}`)) {
        edits.set(`${sender} ${target}`, text);
      }
      return [];
    }
    if (data?.body === undefined) return removed();
    if (mark?.isNote || data[ROOM_NOTE_MARK])
      return view({ kind: "note", text: data.body });
    const file = fileOf(message);
    if (file) return view(file.view);
    // Only its writer can edit a message.
    const edit = edits.get(`${sender} ${id}`);
    const answers =
      relation?.rel_type === undefined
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

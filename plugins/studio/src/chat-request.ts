import { z } from "@brains/utils/zod";
import type { Room } from "@brains/contracts";

const ref = z.string().min(1).max(500);
export const selection: z.ZodType<ReplySelection> = z.strictObject({
  kind: z.literal("use-reply"),
  session: ref,
  roomId: ref,
  messageId: ref,
});
export interface ReplySelection {
  kind: "use-reply";
  session: string;
  roomId: string;
  messageId: string;
}
const target = {
  project: ref.optional(),
  opportunity: ref.optional(),
  roomId: ref,
  recipient: ref,
  text: z.string().trim().min(1).max(1500),
};
export const requestAction: z.ZodType<RequestAction> = z.discriminatedUnion(
  "kind",
  [
    z.strictObject({ kind: z.literal("prepare"), session: ref, ...target }),
    z.strictObject({
      kind: z.enum(["send", "cancel"]),
      session: ref,
      id: z.uuid(),
    }),
  ],
);
interface Target {
  project?: string | undefined;
  opportunity?: string | undefined;
  roomId: string;
  recipient: string;
  text: string;
  session: string;
}
export type RequestAction =
  | ({ kind: "prepare" } & Target)
  | { kind: "send" | "cancel"; id: string; session: string };
export const proposal: z.ZodType<Proposal> = z.object({
  ...target,
  text: z.string().max(1500),
  id: z.uuid(),
  session: ref,
  audience: z.string(),
  expires: z.number(),
  messageId: z.string().optional(),
  claimed: z.boolean(),
});
export type Proposal = Target & {
  id: string;
  audience: string;
  expires: number;
  messageId?: string | undefined;
  claimed: boolean;
};
export const reply: z.ZodType<{
  roomId: string;
  recipient: string;
  id: string;
  at: number;
  session: string;
}> = z.object({
  roomId: ref,
  recipient: ref,
  id: ref,
  at: z.number(),
  session: ref,
});
/** Only existing one-to-one rooms, never a bridge, an invite or a group. */
export function destination(
  rooms: Room[],
  roomId: string,
  recipient: string,
): string | undefined {
  const room = rooms.find((r) => r.id === roomId);
  if (
    room?.directRecipient !== recipient ||
    room.kind !== "person" ||
    room.access !== "ready" ||
    room.door ||
    room.teams?.length ||
    room.people.length !== 2
  )
    return;
  const me = room.people.find((p) => p.is === "you");
  const other = room.people.find((p) => !p.is && p.id === recipient);
  if (me && other && me.id !== other.id)
    return JSON.stringify([me.id, other.id, other.name, room.name]);
  return;
}
export function linkedReplies(
  requests: Proposal[],
  rooms: Room[],
  now: number,
): z.infer<typeof reply>[] {
  return requests.flatMap(
    ({ roomId, recipient, audience, messageId, expires, session }) => {
      if (
        !messageId ||
        expires <= now ||
        destination(rooms, roomId, recipient) !== audience
      )
        return [];
      const match = rooms
        .find((r) => r.id === roomId)
        ?.recent?.find(
          (m) => m.from === recipient && (m.replyTo ?? m.thread) === messageId,
        );
      return match
        ? [{ roomId, recipient, id: match.id, at: match.sentAt, session }]
        : [];
    },
  );
}

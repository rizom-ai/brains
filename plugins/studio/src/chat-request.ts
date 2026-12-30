import { z } from "@brains/utils/zod";
import type { Room } from "@brains/contracts";
import {
  chatRequestMachine,
  chatRequestState,
  type ChatRequestFields,
} from "./chat-request-machine";

const ref = z.string().min(1).max(500);
const target = {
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
  unconfirmed: z.literal(true).optional(),
});
/** A message to a colleague as stored; chatRequestState says where it is. */
export type Proposal = Target &
  ChatRequestFields & {
    id: string;
    audience: string;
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
  return requests.flatMap((request) => {
    const { roomId, recipient, audience, messageId, session } = request;
    if (
      chatRequestState(request, now) !== "sent" ||
      destination(rooms, roomId, recipient) !== audience
    )
      return [];
    const match = rooms
      .find((r) => r.id === roomId)
      ?.recent?.find(
        (m) =>
          m.from === recipient &&
          (m.replyTo === messageId || m.thread === messageId),
      );
    return match
      ? [{ roomId, recipient, id: match.id, at: match.sentAt, session }]
      : [];
  });
}

/** How long a message waits for a yes. */
const TO_SEND_MS = 10 * 60_000;
/** How long one that left is remembered: for its answer, or for the doubt. */
const TO_ANSWER_MS = 7 * 86_400_000;

/** A new message, waiting for a yes. */
export function preparedRequest(
  message: Pick<
    Proposal,
    "roomId" | "recipient" | "text" | "session" | "audience"
  >,
  now: number,
): Proposal {
  return {
    ...message,
    id: crypto.randomUUID(),
    claimed: false,
    expires: now + TO_SEND_MS,
  };
}

/** A step a message takes by what is written of it, and what that is. */
export type ChatRequestWrite =
  { step: "claim" } | { step: "arrive"; messageId: string } | { step: "doubt" };

/**
 * A message after a step, as it is to be stored; undefined where it may not
 * take it. From the moment it leaves it keeps none of its words.
 */
export function steppedRequest(
  request: Proposal,
  write: ChatRequestWrite,
  now: number,
): Proposal | undefined {
  if (!chatRequestMachine.can(chatRequestState(request, now), write.step))
    return undefined;
  const left = {
    ...request,
    claimed: true,
    text: "",
    expires: now + TO_ANSWER_MS,
  };
  switch (write.step) {
    case "claim":
      return left;
    case "arrive":
      return { ...left, messageId: write.messageId };
    case "doubt":
      return { ...left, unconfirmed: true };
  }
}

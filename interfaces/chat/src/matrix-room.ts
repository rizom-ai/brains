import {
  isBrainBotUserId,
  ROOM_ENTRY_STATE,
  roomEntrySchema,
  type RoomEntry,
} from "@brains/contracts";
import { z } from "@brains/utils/zod";

/** A room's current state, as its homeserver sends it. */
export const matrixStateSchema: z.ZodArray<
  z.ZodObject<{
    type: z.ZodString;
    state_key: z.ZodString;
    sender: z.ZodOptional<z.ZodString>;
    content: z.ZodRecord<z.ZodString, z.ZodUnknown>;
  }>
> = z.array(
  z.object({
    type: z.string(),
    state_key: z.string(),
    sender: z.string().optional(),
    content: z.record(z.string(), z.unknown()),
  }),
);

export type MatrixState = z.output<typeof matrixStateSchema>;

/**
 * Whether a room is a chat between the bot and one person, by who is in it
 * and not by how someone bookmarked it: there every message is for the bot,
 * and in any other room only one that mentions it. The room a brain keeps for
 * a peer holds two bots, and is not one.
 */
export function isChatOfTwo(room: {
  /** Everyone who joined or is invited, the bot included. */
  memberCount: number;
  /** Those the bot knows by now, at least whoever wrote last. */
  memberIDs: string[];
  bot: string;
}): boolean {
  return (
    room.memberCount === 2 &&
    !room.memberIDs.some((id) => id !== room.bot && isBrainBotUserId(id))
  );
}

/** Who can read a Matrix room the bot is in, as the room's state says. */
export interface MatrixRoom {
  /** Everyone who joined or is invited, apart from the bot itself. */
  others: string[];
  joinRule: string | undefined;
  /** History only members and people invited may read. */
  closedHistory: boolean;
  /** The entry it was opened about. */
  about?: RoomEntry | undefined;
}

/**
 * Read a room's state. Undefined when it cannot be told who reads along: the
 * bot is not in the room, someone not yet on Matrix holds an invitation, or
 * the state is not what a homeserver sends.
 */
export function readMatrixRoom(
  state: unknown,
  bot: string,
): MatrixRoom | undefined {
  const events = matrixStateSchema.safeParse(state);
  if (!events.success) return undefined;
  const content = (type: string): Record<string, unknown> | undefined =>
    events.data.find((event) => event.type === type && event.state_key === "")
      ?.content;
  const present = events.data.filter(
    (event) =>
      event.type === "m.room.member" &&
      !["leave", "ban", "knock"].includes(String(event.content["membership"])),
  );
  if (
    present.some(
      (event) =>
        event.content["membership"] !== "join" &&
        event.content["membership"] !== "invite",
    )
  )
    return undefined;
  if (
    present.find((event) => event.state_key === bot)?.content["membership"] !==
    "join"
  )
    return undefined;
  if (hasOpenThirdPartyInvite(events.data)) return undefined;
  const about = roomEntrySchema.safeParse(content(ROOM_ENTRY_STATE)).data;
  const joinRule = content("m.room.join_rules")?.["join_rule"];
  return {
    ...(about && { about }),
    others: present
      .map((event) => event.state_key)
      .filter((userId) => userId !== bot),
    joinRule: typeof joinRule === "string" ? joinRule : undefined,
    closedHistory: ["invited", "joined", "shared"].includes(
      String(content("m.room.history_visibility")?.["history_visibility"]),
    ),
  };
}

const acceptedInviteSchema = z.object({
  third_party_invite: z.object({ signed: z.object({ token: z.string() }) }),
});

/** An invitation by email or phone nobody has accepted: to someone unknown. */
function hasOpenThirdPartyInvite(state: MatrixState): boolean {
  const accepted = new Set(
    state.flatMap((event) => {
      const invite = acceptedInviteSchema.safeParse(event.content);
      return event.type === "m.room.member" && invite.success
        ? [invite.data.third_party_invite.signed.token]
        : [];
    }),
  );
  return state.some(
    (event) =>
      event.type === "m.room.third_party_invite" &&
      Object.keys(event.content).length > 0 &&
      !accepted.has(event.state_key),
  );
}

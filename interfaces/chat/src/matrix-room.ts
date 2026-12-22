import { z } from "@brains/utils/zod";

const stateSchema = z.array(
  z.object({
    type: z.string(),
    state_key: z.string(),
    content: z.record(z.string(), z.unknown()),
  }),
);

/** Who can read a Matrix room the bot is in, as the room's state says. */
export interface MatrixRoom {
  /** Everyone who joined or is invited, apart from the bot itself. */
  others: string[];
  joinRule: string | undefined;
  /** History only members and people invited may read. */
  closedHistory: boolean;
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
  const events = stateSchema.safeParse(state);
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
  const joinRule = content("m.room.join_rules")?.["join_rule"];
  return {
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
function hasOpenThirdPartyInvite(state: z.output<typeof stateSchema>): boolean {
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

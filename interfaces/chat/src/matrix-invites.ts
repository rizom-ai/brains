import { BRAIN_BOT_LOCALPART } from "@brains/contracts";
import type { MatrixRoomClient } from "./matrix-client";
import { matrixStateSchema } from "./matrix-room";

/** The slice of the auth backend that says how far a peer brain is trusted. */
export interface MatrixPeerTrust {
  getA2APeerTrust(
    domain: string,
  ): Promise<{ grantedLevel: "trusted" | "public" } | undefined>;
}

export interface MatrixInvite {
  roomID: string;
  inviter: string | undefined;
  isDirect: boolean;
}

/**
 * Which invites the brain's bot accepts. A direct invite is how a person
 * opens a DM, accepted while DMs are allowed. A room invite is accepted from
 * the brain's own people with at least trusted access, and from a peer
 * brain's bot for the room that brain keeps for this one, when this brain
 * trusts the peer's domain at `trusted` at that moment, so a peer trusted
 * after the bot started is honored without a restart. A room someone of a
 * trusted peer invites the bot to is left for an admin to answer in Studio.
 */
export function matrixInviteDecision(options: {
  allowDMs: boolean;
  /** Read per invite: auth binds after the interface registers. */
  peerTrust: () => MatrixPeerTrust | undefined;
  /** Whether a Matrix user is a person of this brain with trusted access. */
  isTeammate: (userId: string) => Promise<boolean>;
}): (invite: MatrixInvite) => Promise<boolean> {
  return async (invite): Promise<boolean> => {
    if (!invite.inviter) return false;
    if (invite.isDirect) return options.allowDMs;
    const [localpart, domain] = splitUserId(invite.inviter);
    const trust =
      domain && (await options.peerTrust()?.getA2APeerTrust(domain));
    const isTrusted = trust && trust.grantedLevel === "trusted";
    if (localpart === BRAIN_BOT_LOCALPART) return Boolean(isTrusted);
    // From another team: an admin here says who of this one takes part.
    return isTrusted ? false : options.isTeammate(invite.inviter);
  };
}

/**
 * Whether an invite is accepted for being between two: someone and the bot,
 * or the bots of two brains. Whoever sends it says so, true or not.
 */
export const isForTwo = ({ inviter, isDirect }: MatrixInvite): boolean =>
  isDirect || (inviter?.startsWith(`@${BRAIN_BOT_LOCALPART}:`) ?? false);

/** Whether more than two are in a room, or invited to it. */
export async function isCrowd(
  client: Pick<MatrixRoomClient, "roomState">,
  roomId: string,
): Promise<boolean> {
  const state = matrixStateSchema.parse(await client.roomState(roomId));
  const present = state.filter(
    ({ type, content }) =>
      type === "m.room.member" &&
      ["join", "invite"].includes(String(content["membership"])),
  );
  return present.length > 2;
}

function splitUserId(userId: string): [string, string | undefined] {
  const separator = userId.indexOf(":");
  return separator < 0
    ? [userId.slice(1), undefined]
    : [userId.slice(1, separator), userId.slice(separator + 1)];
}

import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import type { ChannelBookmark } from "./bookmark";

/**
 * How far a conversation's pickup is: `read` when every message is handled,
 * `behind` when some are not, `claimed` while a run handles them, and
 * `stalled` when that run's claim has outlasted its time.
 */
export type PickupState = "read" | "behind" | "claimed" | "stalled";

export const pickupMachine: StateMachine<
  PickupState,
  "hear" | "claim" | "lapse" | "giveBack" | "pass" | "passPart"
> = defineStateMachine({
  name: "channel pickup",
  initial: ["read", "behind"],
  states: ["read", "behind", "claimed", "stalled"],
  steps: {
    hear: { from: ["read"], to: "behind" },
    /** From stalled, another run takes the range over. */
    claim: { from: ["behind", "stalled"], to: "claimed" },
    lapse: { from: ["claimed"], to: "stalled" },
    /** The run failed: the next try finds the range free. */
    giveBack: { from: ["claimed", "stalled"], to: "behind" },
    /** A slow run may still finish, as long as nobody took over its claim. */
    pass: { from: ["claimed", "stalled"], to: "read" },
    /** The batch ended before the last message: the rest is another batch. */
    passPart: { from: ["claimed", "stalled"], to: "behind" },
  },
});

export const PICKUP_CLAIM_TIMEOUT_MS: number = 10 * 60 * 1000;

/** The state a bookmark is in, of a conversation of `count` messages. */
export function pickupState(
  bookmark: ChannelBookmark | null,
  count: number,
  at: { now: Date; claimTimeoutMs?: number | undefined },
): PickupState {
  if (count <= (bookmark?.processedThrough ?? 0)) return "read";
  if (!bookmark?.claim) return "behind";
  const age = at.now.getTime() - Date.parse(bookmark.claim.at);
  return age < (at.claimTimeoutMs ?? PICKUP_CLAIM_TIMEOUT_MS)
    ? "claimed"
    : "stalled";
}

type PickupClaim = NonNullable<ChannelBookmark["claim"]>;

/** The bookmark with the claim taken; everything else it holds stays. */
export function claimPickup(
  bookmark: ChannelBookmark | null,
  claim: PickupClaim,
): ChannelBookmark {
  return { ...(bookmark ?? { processedThrough: 0 }), claim };
}

/**
 * The bookmark moved past what a run handled, its claim given up; everything
 * else it holds stays. Undefined when the claim is no longer that run's: a
 * retry can take over the same job, so the job id alone does not say.
 */
export function passPickup(
  latest: ChannelBookmark | null,
  claimed: ChannelBookmark,
  through: number,
): ChannelBookmark | undefined {
  if (!latest || !holdsClaim(latest, claimed)) return undefined;
  const { claim: _claim, ...kept } = latest;
  return { ...kept, processedThrough: through };
}

/**
 * The bookmark without the claim of a run that failed; everything else it
 * holds stays. Undefined when the claim is no longer that run's.
 */
export function giveBackPickup(
  latest: ChannelBookmark | null,
  claimed: ChannelBookmark,
): ChannelBookmark | undefined {
  return passPickup(latest, claimed, claimed.processedThrough);
}

/** Whether a bookmark still has the claim a run took, whatever else changed. */
export function holdsClaim(
  latest: ChannelBookmark | null,
  { claim, processedThrough }: ChannelBookmark,
): boolean {
  return (
    claim !== undefined &&
    latest?.claim?.jobId === claim.jobId &&
    latest.claim.at === claim.at &&
    latest.claim.through === claim.through &&
    latest.processedThrough === processedThrough
  );
}

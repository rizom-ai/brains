import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";

/**
 * Where a message to a colleague is, as the brain keeps it: `prepared` until
 * the person says yes, `sending` once it was handed over, `sent` when the
 * room answered with its message, and `unconfirmed` when it did not.
 */
export type ChatRequestState =
  "prepared" | "sending" | "sent" | "unconfirmed" | "cancelled" | "expired";
export type ChatRequestStep =
  "claim" | "arrive" | "doubt" | "cancel" | "expire";

/**
 * Only a prepared message is handed over, and only once. One left at
 * `sending`, by a brain that stopped there, may have arrived as much as an
 * unconfirmed one, so neither leads back to where it could be sent again.
 */
export const chatRequestMachine: StateMachine<
  ChatRequestState,
  ChatRequestStep
> = defineStateMachine({
  name: "message to a colleague",
  initial: ["prepared"],
  states: [
    "prepared",
    "sending",
    "sent",
    "unconfirmed",
    "cancelled",
    "expired",
  ],
  steps: {
    claim: { from: ["prepared"], to: "sending" },
    arrive: { from: ["sending"], to: "sent" },
    doubt: { from: ["sending"], to: "unconfirmed" },
    /** Withdrawn: its record goes. */
    cancel: { from: ["prepared"], to: "cancelled" },
    /** Its time is up: its record goes with the next request. */
    expire: {
      from: ["prepared", "sending", "sent", "unconfirmed"],
      to: "expired",
    },
  },
});

/** The stored fields that say where a message is. */
export interface ChatRequestFields {
  /** The room's own message, once it answered with one. */
  messageId?: string | undefined;
  /** Handed over to the room. */
  claimed: boolean;
  /** Handed over, and the room did not say that it arrived. */
  unconfirmed?: true | undefined;
  /** When its time is up. */
  expires: number;
}

/** The state a stored message's fields give, and the clock. */
export function chatRequestState(
  request: ChatRequestFields,
  now: number,
): ChatRequestState {
  const state = request.messageId
    ? "sent"
    : request.unconfirmed
      ? "unconfirmed"
      : request.claimed
        ? "sending"
        : "prepared";
  return request.expires <= now
    ? chatRequestMachine.take(state, "expire")
    : state;
}

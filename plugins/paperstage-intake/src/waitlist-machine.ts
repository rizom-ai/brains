import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";

/** Where an address on the paid waitlist is with the newsletter. */
export type WaitlistPlace = "pending" | "asking" | "confirming" | "added";

/**
 * An address joins the waitlist and is signed up for the newsletter with it.
 * It waits until there is one, is mailed a link where the newsletter does not
 * take it at once, and is on the list only by its reader's own yes. Whoever
 * takes it to `asking` is the one who asks the newsletter: a visitor and the
 * maintenance at the same moment have one mail sent. A visitor asking again
 * has another link sent, unless they confirmed.
 */
export const waitlistMachine: StateMachine<
  WaitlistPlace,
  "send" | "sendOnceMore" | "unsent" | "mailed" | "add" | "confirm"
> = defineStateMachine({
  name: "waitlist entry on the newsletter",
  initial: ["pending"],
  states: ["pending", "asking", "confirming", "added"],
  steps: {
    send: { from: ["pending", "confirming"], to: "asking" },
    /** Whoever was asking stopped before the answer came. */
    sendOnceMore: { from: ["asking"], to: "asking" },
    /** There is no newsletter, or it could not take it now: it waits. */
    unsent: { from: ["asking"], to: "pending" },
    /** The newsletter mailed its reader a link. */
    mailed: { from: ["asking"], to: "confirming" },
    /** The newsletter took it at once. */
    add: { from: ["asking"], to: "added" },
    /** Its reader confirmed, by that link or another door's. */
    confirm: { from: ["pending", "asking", "confirming"], to: "added" },
  },
});

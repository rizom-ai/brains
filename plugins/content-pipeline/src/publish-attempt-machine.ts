import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";

/**
 * How far a publish got. `ended` is one no longer on record. One found
 * `sending` with its owner gone may or may not have gone out.
 */
export type PublishAttemptState = "preparing" | "sending" | "sent" | "ended";

export const publishAttemptMachine: StateMachine<
  PublishAttemptState,
  "takeOver" | "send" | "answer" | "abandon" | "end"
> = defineStateMachine({
  name: "publish attempt",
  initial: ["preparing"],
  states: ["preparing", "sending", "sent", "ended"],
  steps: {
    /** Its owner stopped before it called the provider: nothing went out. */
    takeOver: { from: ["preparing"], to: "preparing" },
    send: { from: ["preparing"], to: "sending" },
    answer: { from: ["sending"], to: "sent" },
    /** It will not be sent after all. */
    abandon: { from: ["preparing"], to: "ended" },
    /** The provider refused, or what became of it is on the entity. */
    end: { from: ["preparing", "sending", "sent"], to: "ended" },
  },
});

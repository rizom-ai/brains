import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";

/**
 * How far a publish got. It ends in one of three ways: `sent`, `not-sent`,
 * or `unconfirmed`, when the provider may have taken it and nobody knows.
 * `settled` is one whose entry says what became of it. An attempt that is
 * `not-sent` or `settled` is no longer on record.
 */
export type PublishAttemptState =
  "preparing" | "sending" | "sent" | "not-sent" | "unconfirmed" | "settled";

export type PublishAttemptStep =
  | "takeOver"
  | "send"
  | "answer"
  | "refuse"
  | "lose"
  | "sendAgain"
  | "clearDoubt"
  | "settle";

export const publishAttemptMachine: StateMachine<
  PublishAttemptState,
  PublishAttemptStep
> = defineStateMachine({
  name: "publish attempt",
  // A restored brain cannot know what went out after its backup was made.
  initial: ["preparing", "unconfirmed"],
  states: [
    "preparing",
    "sending",
    "sent",
    "not-sent",
    "unconfirmed",
    "settled",
  ],
  steps: {
    /** Its owner stopped before it called the provider: nothing went out. */
    takeOver: { from: ["preparing"], to: "preparing" },
    send: { from: ["preparing"], to: "sending" },
    answer: { from: ["sending", "unconfirmed"], to: "sent" },
    /** It was given up before the provider was called, or refused by it. */
    refuse: { from: ["preparing", "sending"], to: "not-sent" },
    /** No answer that says so either way, or its owner stopped waiting. */
    lose: { from: ["sending"], to: "unconfirmed" },
    /**
     * A person had it sent again. The first time stays in doubt whatever
     * becomes of this one, unless this one is answered.
     */
    sendAgain: { from: ["unconfirmed"], to: "unconfirmed" },
    /** The provider says it never had it. */
    clearDoubt: { from: ["unconfirmed"], to: "preparing" },
    settle: { from: ["sending", "sent", "unconfirmed"], to: "settled" },
  },
});

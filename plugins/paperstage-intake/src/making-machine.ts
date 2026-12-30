import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";

/** Where the editor's one button is: Create share link for a new talk, Save for a made one. */
export type Making = "ready" | "preparing" | "sent" | "saving" | "saved";

/**
 * Making a talk, and saving one that was made, one at a time. A new talk
 * asks for the form's token, then goes the way a form does: the page it
 * leads to is the answer, so the editor hears of it only when it is shown
 * again from the browser's history. A save is answered here.
 */
export const makingMachine: StateMachine<
  Making,
  "prepare" | "send" | "save" | "finish" | "refuse" | "return"
> = defineStateMachine({
  name: "making a talk",
  initial: ["ready"],
  states: ["ready", "preparing", "sent", "saving", "saved"],
  steps: {
    prepare: { from: ["ready"], to: "preparing" },
    /** At once when the page has its token already. */
    send: { from: ["ready", "preparing"], to: "sent" },
    save: { from: ["ready"], to: "saving" },
    finish: { from: ["saving"], to: "saved" },
    refuse: { from: ["preparing", "saving"], to: "ready" },
    /** Shown again from the history; what is still asked gets its own answer. */
    return: { from: ["sent", "saved"], to: "ready" },
  },
});

import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";

/** The note an application was last saved as. */
export type ApplicationCopy =
  | { kind: "none" }
  /** Something about it may be left to check, so no other is offered. */
  | { kind: "saved"; receipt: string }
  /** Nothing left to check: once the text differs, it may be saved again. */
  | { kind: "linked"; receipt: string; body: string };

export const applicationCopyMachine: StateMachine<
  ApplicationCopy["kind"],
  "save" | "link"
> = defineStateMachine({
  name: "application copy",
  initial: ["none"],
  states: ["none", "saved", "linked"],
  steps: {
    save: { from: ["none", "linked"], to: "saved" },
    link: { from: ["saved"], to: "linked" },
  },
});

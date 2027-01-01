import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";

import type { StudioFeedback } from "./studio-status";

/** The note an application was last saved as. */
export type ApplicationCopy =
  | { kind: "none" }
  /** Something about it may be left to check, so no other is offered. */
  | { kind: "saved"; receipt: StudioFeedback }
  /** Nothing left to check: once the text differs, it may be saved again. */
  | { kind: "linked"; receipt: StudioFeedback; body: string };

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

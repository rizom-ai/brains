import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";

/** Whose words the editor's outline holds. */
export type OutlineWords = "empty" | "given" | "own" | "written";

/**
 * The outline in the editor, by whose words it holds: nobody's yet; an
 * example, a structure or a blank page to start from; the visitor's own,
 * typed, brought back, imported or opened to edit; or what the brain wrote,
 * tidying included. Whatever replaces the visitor's own keeps them first.
 */
export const ownWordsMachine: StateMachine<
  OutlineWords,
  "give" | "bring" | "type" | "clear" | "write" | "putBack"
> = defineStateMachine({
  name: "outline's words",
  initial: ["empty"],
  states: ["empty", "given", "own", "written"],
  steps: {
    /** Something to start from never takes the place of words. */
    give: { from: ["empty"], to: "given" },
    bring: { from: ["empty", "given", "own", "written"], to: "own" },
    /** Changed by hand, whatever stood there: the visitor's own from then on. */
    type: { from: ["empty", "given", "own", "written"], to: "own" },
    clear: { from: ["empty", "given", "own", "written"], to: "empty" },
    write: { from: ["empty", "given", "own", "written"], to: "written" },
    putBack: { from: ["empty", "given", "own", "written"], to: "own" },
  },
});

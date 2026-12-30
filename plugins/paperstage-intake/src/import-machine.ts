import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";

/** What the import sheet shows. */
export type ImportSheet = "closed" | "pick" | "reading" | "failed";

/**
 * Importing a deck: a file is chosen, read, and either becomes the outline
 * or cannot. Another file may be chosen while one is read; only the last
 * one chosen, while the sheet is open, has a say.
 */
export const importMachine: StateMachine<
  ImportSheet,
  "open" | "read" | "fail" | "finish" | "close"
> = defineStateMachine({
  name: "deck import",
  initial: ["closed"],
  states: ["closed", "pick", "reading", "failed"],
  steps: {
    open: { from: ["closed", "failed"], to: "pick" },
    /** At once from a closed sheet, where a file is dropped or picked first. */
    read: { from: ["closed", "pick", "reading", "failed"], to: "reading" },
    fail: { from: ["reading"], to: "failed" },
    finish: { from: ["reading"], to: "closed" },
    close: { from: ["pick", "reading", "failed"], to: "closed" },
  },
});

/** Where the offer to tidy an imported deck is. */
export type TidyOffer = "none" | "offered" | "tidying" | "tidied" | "kept";

/**
 * Tidying an imported deck into layers, once it came in. Kept as it is, it
 * stays so: a tidied outline that arrives after that is left aside, and so
 * is one of a deck that another took the place of.
 */
export const tidyMachine: StateMachine<
  TidyOffer,
  "arrive" | "ask" | "finish" | "fail" | "keep" | "putBack"
> = defineStateMachine({
  name: "tidying a deck",
  initial: ["none"],
  states: ["none", "offered", "tidying", "tidied", "kept"],
  steps: {
    /** A new deck, whatever became of the last one. */
    arrive: {
      from: ["none", "offered", "tidying", "tidied", "kept"],
      to: "offered",
    },
    ask: { from: ["offered"], to: "tidying" },
    finish: { from: ["tidying"], to: "tidied" },
    fail: { from: ["tidying"], to: "offered" },
    keep: { from: ["offered", "tidying"], to: "kept" },
    putBack: { from: ["tidied"], to: "offered" },
  },
});

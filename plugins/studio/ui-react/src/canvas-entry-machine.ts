import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import type { EntityDetail } from "./api";
import type { CanvasDocument } from "./chat-canvas-session";

/** The library entry a canvas edits, against what the canvas holds of it. */
export type CanvasEntry =
  /** As it was opened, for all that is known here. */
  | { kind: "opened" }
  /** Someone else saved it since: a save was refused over this version. */
  | { kind: "newer"; entry: EntityDetail }
  /** Saved from here, with this draft. */
  | { kind: "saved"; draft: CanvasDocument["draft"] };

export const canvasEntryMachine: StateMachine<
  CanvasEntry["kind"],
  "refuse" | "save" | "take"
> = defineStateMachine({
  name: "canvas entry",
  initial: ["opened"],
  states: ["opened", "newer", "saved"],
  steps: {
    refuse: { from: ["opened", "saved"], to: "newer" },
    save: { from: ["opened", "saved"], to: "saved" },
    /** The canvas goes on over what the library, or another device, has. */
    take: { from: ["newer", "saved"], to: "opened" },
  },
});

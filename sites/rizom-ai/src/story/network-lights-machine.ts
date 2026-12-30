import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";

/** Whether the network points at a question that waits for its answer. */
export type NetworkTurn = "resting" | "asking";

/**
 * A question in the box and its answer. A question is asked once its row
 * waits in the conversation, and over when that row goes, which can be after
 * its answer lit the network: until then no other question is asked.
 */
export const networkTurnMachine: StateMachine<NetworkTurn, "ask" | "settle"> =
  defineStateMachine({
    name: "question to the network",
    initial: ["resting"],
    states: ["resting", "asking"],
    steps: {
      ask: { from: ["resting"], to: "asking" },
      settle: { from: ["asking"], to: "resting" },
    },
  });

/** Whose answer lights the network: the box's conversation's, or a saved one's. */
export type NetworkLights = "conversation" | "saved";

/**
 * One answer lights the network at a time. A saved one does from the moment
 * it is opened until it is closed, the drawing is lent to the box, or the
 * conversation goes on; then the conversation's do again. It may be opened
 * whether or not a question waits, so the two are declared apart.
 */
export const networkLightsMachine: StateMachine<
  NetworkLights,
  "open" | "close" | "converse"
> = defineStateMachine({
  name: "answer lighting the network",
  initial: ["conversation"],
  states: ["conversation", "saved"],
  steps: {
    /** Another saved one may be opened over the first. */
    open: { from: ["conversation", "saved"], to: "saved" },
    close: { from: ["saved"], to: "conversation" },
    /** A question was asked in the box, or its answer came. */
    converse: { from: ["conversation", "saved"], to: "conversation" },
  },
});

import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";

/**
 * The card of one tool call in a chat thread. A card that says a tool is
 * running ends once: with how the call went written on it, or taken away.
 */
export type ToolCardState = "running" | "ended" | "dismissed";

export const toolCardMachine: StateMachine<ToolCardState, "end" | "dismiss"> =
  defineStateMachine({
    name: "tool card",
    initial: ["running"],
    states: ["running", "ended", "dismissed"],
    steps: {
      end: { from: ["running"], to: "ended" },
      /**
       * The thread shows no outcome of it, or its turn was over before the
       * call was. What the call reports after that is not shown.
       */
      dismiss: { from: ["running"], to: "dismissed" },
    },
  });

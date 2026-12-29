import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";

export type InboundEmailState =
  | "stopped"
  | "connecting"
  | "reading"
  | "idling"
  | "holding"
  | "polling"
  | "reconnecting";

/** The states a connected mailbox waits in until it is read again. */
const WAITING = ["idling", "holding", "polling"] as const;

/** One mailbox: connect, read what is new, wait for more, and read again. */
export const inboundEmailMachine: StateMachine<
  InboundEmailState,
  "start" | "read" | "idle" | "hold" | "poll" | "lose" | "stop"
> = defineStateMachine({
  name: "inbound email",
  initial: ["stopped"],
  states: ["stopped", "connecting", "reading", ...WAITING, "reconnecting"],
  steps: {
    start: { from: ["stopped"], to: "connecting" },
    /** First everything since the last run, later what a wait announced. */
    read: { from: ["connecting", ...WAITING], to: "reading" },
    /** IMAP says when an email arrives. */
    idle: { from: ["reading", "reconnecting"], to: "idling" },
    /** The same, but an email that could not be handed over is due again. */
    hold: { from: ["reading", "reconnecting"], to: "holding" },
    /** As configured, or because IDLE failed on this connection. */
    poll: {
      from: ["reading", "reconnecting", "idling", "holding"],
      to: "polling",
    },
    /** The connection failed: a new one is made, which reads as it opens. */
    lose: { from: ["connecting", "reading", "polling"], to: "reconnecting" },
    stop: {
      from: ["connecting", "reading", ...WAITING, "reconnecting"],
      to: "stopped",
    },
  },
});

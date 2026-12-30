import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import type { ConsultationResponse } from "../../src/consultation-contract";

type Answer<State extends ConsultationResponse["state"]> = Extract<
  ConsultationResponse,
  { state: State }
>;

/** Where one answer's question to other brains stands on screen. */
export type ConsultationPanel =
  /** There is nothing to offer, or nobody said yet that there is. */
  | { kind: "silent" }
  | { kind: "offered"; offer: Answer<"offer">; notice: string }
  /** The offer stays on screen until its review is there. */
  | { kind: "preparing"; offer: Answer<"offer"> }
  | { kind: "reviewing"; review: Answer<"review"> }
  | { kind: "cancelling"; review: Answer<"review"> }
  | { kind: "sending"; review: Answer<"review"> }
  | { kind: "answered"; answer: Answer<"answered"> }
  /** Sent as far as anyone can tell, and so never sent again. */
  | { kind: "unverified" }
  | { kind: "ended"; notice: string };

export type ConsultationStep =
  | "offer"
  | "prepare"
  | "signIn"
  | "review"
  | "cancel"
  | "send"
  | "answer"
  | "lose"
  | "end"
  | "expire";

export const consultationPanelMachine: StateMachine<
  ConsultationPanel["kind"],
  ConsultationStep
> = defineStateMachine({
  name: "consultation panel",
  initial: ["silent"],
  states: [
    "silent",
    "offered",
    "preparing",
    "reviewing",
    "cancelling",
    "sending",
    "answered",
    "unverified",
    "ended",
  ],
  steps: {
    /** A review on screen stands until it is decided or expires. */
    offer: { from: ["silent", "offered", "ended"], to: "offered" },
    prepare: { from: ["offered"], to: "preparing" },
    /** There is no review without an account. */
    signIn: { from: ["preparing"], to: "offered" },
    review: { from: ["preparing"], to: "reviewing" },
    cancel: { from: ["reviewing"], to: "cancelling" },
    send: { from: ["reviewing"], to: "sending" },
    answer: { from: ["sending"], to: "answered" },
    lose: { from: ["sending"], to: "unverified" },
    end: { from: ["preparing", "cancelling", "sending"], to: "ended" },
    /** A review that is being decided no longer expires. */
    expire: { from: ["reviewing"], to: "ended" },
  },
});

/** Where an answer from this brain leads, and by which step. */
export function consultationOutcome(result: ConsultationResponse): {
  step: ConsultationStep;
  next: ConsultationPanel;
} {
  switch (result.state) {
    case "offer":
      return {
        step: "signIn",
        next: {
          kind: "offered",
          offer: result,
          notice: "Sign in with an active account on this site to continue.",
        },
      };
    case "review":
      return { step: "review", next: { kind: "reviewing", review: result } };
    case "answered":
      return { step: "answer", next: { kind: "answered", answer: result } };
    case "unverified":
      return { step: "lose", next: { kind: "unverified" } };
    case "cancelled":
      return {
        step: "end",
        next: { kind: "ended", notice: "Cancelled. Nothing sent." },
      };
    case "unavailable":
      return {
        step: "end",
        next: {
          kind: "ended",
          notice: "This consultation is no longer available.",
        },
      };
  }
}

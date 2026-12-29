import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";

/**
 * Whether a checkout's owner runs work that changes it:
 *
 * - `open`: it does.
 * - `reconciling`: something may have changed the checkout that no role has
 *   accounted for. Reads go on, as reconciling is made of them; changes wait
 *   until a role says it has reconciled.
 * - `stopping`: nothing new runs, and nothing opens it again.
 */
export type AdmissionState = "open" | "reconciling" | "stopping";

export const admissionMachine: StateMachine<
  AdmissionState,
  "doubt" | "reconciled" | "stop"
> = defineStateMachine({
  name: "Git admission",
  // An owner that replaced another starts with what that one left.
  initial: ["open", "reconciling"],
  states: ["open", "reconciling", "stopping"],
  steps: {
    /** The journal could not be written, so an outcome may be on no record. */
    doubt: { from: ["open", "reconciling"], to: "reconciling" },
    reconciled: { from: ["open", "reconciling"], to: "open" },
    stop: { from: ["open", "reconciling"], to: "stopping" },
  },
});

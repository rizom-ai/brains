import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";

export type AlertStatus = "pending" | "suppressed" | "delivered" | "resolved";

/**
 * What happens to an alert a check raised. The worker delivers it while a
 * person may dismiss it in the web process, so a delivery that ends after
 * the dismissal leaves it dismissed.
 */
export const alertMachine: StateMachine<
  AlertStatus,
  "suppress" | "deliver" | "resolve"
> = defineStateMachine({
  name: "recurring alert",
  initial: ["pending", "suppressed"],
  states: ["pending", "suppressed", "delivered", "resolved"],
  steps: {
    /** The check no longer delivers its alerts. */
    suppress: { from: ["pending"], to: "suppressed" },
    deliver: { from: ["pending", "suppressed"], to: "delivered" },
    resolve: { from: ["pending", "suppressed", "delivered"], to: "resolved" },
  },
});

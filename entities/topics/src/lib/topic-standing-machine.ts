import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";

/**
 * Where a name stands among the topics. A topic has an `active` one, chosen
 * under the current votes prompt, or an `earlier` one, chosen under a
 * previous prompt and not yet supported by the new votes. No topic has an
 * `absorbed` one, whose votes count for the topic it was merged into, nor a
 * `removed` one, which is where every name starts.
 */
export type TopicStanding = "active" | "earlier" | "absorbed" | "removed";

export const topicStandingMachine: StateMachine<
  TopicStanding,
  "carry" | "outdate" | "support" | "absorb" | "remove"
> = defineStateMachine({
  name: "topic name",
  initial: ["removed"],
  states: ["active", "earlier", "absorbed", "removed"],
  steps: {
    /** A topic has the name: chosen for it, or renamed to it by its owner. */
    carry: { from: ["removed", "absorbed"], to: "active" },
    /** The votes prompt changed. */
    outdate: { from: ["active"], to: "earlier" },
    /** Every source is read again, and the new votes support it. */
    support: { from: ["earlier"], to: "active" },
    absorb: { from: ["active"], to: "absorbed" },
    remove: { from: ["active", "earlier"], to: "removed" },
  },
});

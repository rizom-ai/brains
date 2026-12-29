import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import type { FaqMetadata } from "../schemas/faq";

/**
 * A FAQ from its capture on. A draft leaves the store when its question is
 * declined, or folded into the FAQ that already asks it; a published one is
 * never folded or declined away.
 */
export type FaqState = FaqMetadata["status"] | "folded" | "declined";

export const faqMachine: StateMachine<
  FaqState,
  "publish" | "settle" | "withdraw" | "fold" | "decline"
> = defineStateMachine({
  name: "FAQ",
  initial: ["draft"],
  states: ["draft", "published", "folded", "declined"],
  steps: {
    publish: { from: ["draft"], to: "published" },
    /** One of its answers is chosen; the others go. */
    settle: { from: ["published"], to: "published" },
    /** Its owner takes it off the site in Studio. */
    withdraw: { from: ["published"], to: "draft" },
    fold: { from: ["draft"], to: "folded" },
    decline: { from: ["draft"], to: "declined" },
  },
});

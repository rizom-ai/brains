import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import type { LinkStatus } from "../schemas/link";

/**
 * A link from its capture to its page: `pending` while its capture runs and
 * `failed` when that found nothing to keep, until it is asked for again. Its
 * owner may write it by hand and publish it at any point.
 */
export const linkMachine: StateMachine<
  LinkStatus,
  "capture" | "fail" | "retry" | "write" | "publish"
> = defineStateMachine({
  name: "link",
  initial: ["pending"],
  states: ["pending", "failed", "draft", "published"],
  steps: {
    capture: { from: ["pending"], to: "draft" },
    fail: { from: ["pending"], to: "failed" },
    retry: { from: ["failed"], to: "pending" },
    write: { from: ["pending", "failed", "published"], to: "draft" },
    publish: { from: ["pending", "failed", "draft"], to: "published" },
  },
});

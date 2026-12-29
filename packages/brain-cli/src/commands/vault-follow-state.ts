import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import type { SyncReport } from "@brains/vault-sync";
import type { CommandResult } from "../lib/command-result";

export type FollowState = "in-step" | "away" | "retrying" | "stopped";

/**
 * How a run that follows a brain stands between two syncs. Once something
 * was missed, only comparing everything puts it back in step: one file sent,
 * or the brain answering again, does not.
 */
export const followMachine: StateMachine<
  FollowState,
  "compared" | "failed" | "leftAlone" | "answered" | "stop"
> = defineStateMachine({
  name: "vault following",
  initial: ["in-step"],
  states: ["in-step", "away", "retrying", "stopped"],
  steps: {
    /** Everything was compared. */
    compared: { from: ["in-step", "away", "retrying"], to: "in-step" },
    /** A sync failed. While the brain is away it is asked again anyway. */
    failed: { from: ["in-step", "retrying"], to: "retrying" },
    /** The brain cannot be reached, or does not sync for now. */
    leftAlone: { from: ["in-step", "retrying", "away"], to: "away" },
    /** The brain answers again; what was saved meanwhile is still to go up. */
    answered: { from: ["away"], to: "retrying" },
    stop: { from: ["in-step", "away", "retrying"], to: "stopped" },
  },
});

export type Following =
  | { state: "in-step" }
  | {
      state: "away";
      /** Why, told once until it changes. */
      why: SyncReport["status"];
      /** The wait between two compares that ask whether it is back. */
      wait: number;
      /** When the next of them is due. */
      next: number;
      /** Whether the compare for the watcher reaching the brain again was made. */
      askedOnReach: boolean;
    }
  | {
      state: "retrying";
      /** The compare that tries again; none when one is on its way. */
      timer?: ReturnType<typeof setTimeout>;
    }
  | { state: "stopped"; result: CommandResult };

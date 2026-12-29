import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import { z } from "@brains/utils/zod";

export const directorySyncRunStateSchema: z.ZodEnum<{
  pulling: "pulling";
  scanning: "scanning";
  importing: "importing";
}> = z.enum(["pulling", "scanning", "importing"]);
export type DirectorySyncRunState = z.output<
  typeof directorySyncRunStateSchema
>;

export const directorySyncRunOutcomeSchema: z.ZodEnum<{
  succeeded: "succeeded";
  attention: "attention";
  failed: "failed";
}> = z.enum(["succeeded", "attention", "failed"]);
export type DirectorySyncRunOutcome = z.output<
  typeof directorySyncRunOutcomeSchema
>;

/** A run's phase while it is active, or how it ended. */
export type DirectorySyncRunPhase =
  DirectorySyncRunState | DirectorySyncRunOutcome | "cleared";

/**
 * A sync run. Only one is active at a time; what it records is written while
 * the run on record is still that one, so work of an earlier run that ends
 * late changes nothing.
 */
export const directorySyncRunMachine: StateMachine<
  DirectorySyncRunPhase,
  "pull" | "scan" | "import" | "succeed" | "attend" | "fail" | "clear"
> = defineStateMachine({
  name: "directory sync run",
  initial: ["pulling", "scanning", "importing"],
  states: [
    "pulling",
    "scanning",
    "importing",
    "succeeded",
    "attention",
    "failed",
    "cleared",
  ],
  steps: {
    /** A queued job took the pull over. */
    pull: { from: ["pulling"], to: "pulling" },
    scan: { from: ["pulling", "scanning"], to: "scanning" },
    import: { from: ["pulling", "scanning", "importing"], to: "importing" },
    succeed: { from: ["pulling", "scanning", "importing"], to: "succeeded" },
    /** It ran to its end, and left something for its owner to look at. */
    attend: { from: ["pulling", "scanning", "importing"], to: "attention" },
    fail: { from: ["pulling", "scanning", "importing"], to: "failed" },
    /** Its process stopped: nothing is told of it. */
    clear: { from: ["pulling", "scanning", "importing"], to: "cleared" },
  },
});

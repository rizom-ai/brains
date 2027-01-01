import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import type { JobStatusType } from "./schemas";

export type JobStep =
  | "claim"
  | "reclaim"
  | "release"
  | "retry"
  | "complete"
  | "fail"
  | "reconcile"
  | "expire"
  | "replace";

/**
 * A queued job. Web and worker write it at the same time, so each write is
 * one statement conditional on the states its step may be taken from, and on
 * the attempt that owns the job.
 *
 * A pending job is due once its `scheduledFor` has passed.
 */
export const jobMachine: StateMachine<JobStatusType, JobStep> =
  defineStateMachine({
    name: "job",
    initial: ["pending"],
    states: ["pending", "processing", "completed", "failed"],
    steps: {
      claim: { from: ["pending"], to: "processing" },
      /** The attempt's worker died or let its lease lapse. */
      reclaim: { from: ["processing"], to: "processing" },
      /** The stopping worker hands the job back, its retries intact. */
      release: { from: ["processing"], to: "pending" },
      /** The attempt failed and the job has retries left. */
      retry: { from: ["pending", "processing"], to: "pending" },
      /** A job without an attempt may be settled before anything claims it. */
      complete: { from: ["pending", "processing"], to: "completed" },
      fail: { from: ["pending", "processing"], to: "failed" },
      /** Handler effects succeeded but the result could not be recorded. */
      reconcile: { from: ["processing"], to: "failed" },
      /** A reclaim that has no retry left. */
      expire: { from: ["processing"], to: "failed" },
      /** A newer job of the same key takes its place in the queue. */
      replace: { from: ["pending"], to: "failed" },
    },
  });

/** The states a job is still to be settled from. */
export const ACTIVE_JOB_STATES: readonly JobStatusType[] =
  jobMachine.steps.complete.from;

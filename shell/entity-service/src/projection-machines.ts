import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import type {
  ProjectionBatch,
  ProjectionBatchChild,
} from "./schema/projection-batches";
import type { ProjectionWaveRule } from "./schema/projection-state";

/**
 * A projection wave's place in its lifecycle.
 *
 * A wave starts `running` and reaches exactly one terminal state:
 *
 * - `completed` — every rule in it finished.
 * - `failed` — something went wrong; its inputs were requeued for a later wave.
 * - `superseded` — the admission epoch or the projection graph moved under
 *   it, so its work is stale; its inputs were requeued too.
 */
export type ProjectionWaveStatus =
  "running" | "completed" | "failed" | "superseded";

export type ProjectionWaveStep = "complete" | "fail" | "supersede";

/**
 * A projection wave. Web and worker both step one, so every update of its
 * status carries the states the step may leave.
 */
export const projectionWaveMachine: StateMachine<
  ProjectionWaveStatus,
  ProjectionWaveStep
> = defineStateMachine({
  name: "projection wave",
  initial: ["running"],
  states: ["running", "completed", "failed", "superseded"],
  steps: {
    complete: { from: ["running"], to: "completed" },
    fail: { from: ["running"], to: "failed" },
    supersede: { from: ["running"], to: "superseded" },
  },
});

export type ProjectionRuleStatus = ProjectionWaveRule["status"];

export type ProjectionRuleStep = "queue" | "complete" | "fail" | "strand";

/** A rule scheduled into a wave. A wave that is planned again keeps its rules. */
export const projectionRuleMachine: StateMachine<
  ProjectionRuleStatus,
  ProjectionRuleStep
> = defineStateMachine({
  name: "projection rule",
  initial: ["pending"],
  states: ["pending", "queued", "completed", "failed"],
  steps: {
    queue: { from: ["pending"], to: "queued" },
    /** Its job can report before the scheduler has recorded the job. */
    complete: { from: ["pending", "queued"], to: "completed" },
    fail: { from: ["pending", "queued"], to: "failed" },
    /** Its job ended, or is gone, without reporting anything. */
    strand: { from: ["queued"], to: "failed" },
  },
});

export type ProjectionBatchState =
  "preparing" | "open" | "draining" | "closed" | "abandoned" | "recovered";

export type ProjectionBatchStep =
  "open" | "breakOff" | "close" | "abandon" | "recover";

/** A batch in one of these holds back every projection wave. */
const heldStates = ["preparing", "open", "draining"] as const;

/**
 * A projection batch: the mutations one operation makes, held back from
 * projection until all of them are in. `projectionBatchState` reads its state
 * from its row.
 */
export const projectionBatchMachine: StateMachine<
  ProjectionBatchState,
  ProjectionBatchStep
> = defineStateMachine({
  name: "projection batch",
  initial: ["preparing", "open"],
  states: ["preparing", "open", "draining", "closed", "abandoned", "recovered"],
  steps: {
    open: { from: ["preparing", "open"], to: "open" },
    /** Its enqueue failed: only the jobs it already queued are left. */
    breakOff: { from: heldStates, to: "draining" },
    close: { from: heldStates, to: "closed" },
    abandon: { from: heldStates, to: "abandoned" },
    /** A wave has projected everything an abandoned batch left dirty. */
    recover: { from: ["abandoned"], to: "recovered" },
  },
});

export function projectionBatchState(
  batch: Pick<ProjectionBatch, "status" | "enqueueFailed" | "recoveredAt">,
): ProjectionBatchState {
  switch (batch.status) {
    case "preparing":
    case "open":
      return batch.enqueueFailed === 1 ? "draining" : batch.status;
    case "abandoned":
      return batch.recoveredAt === null ? "abandoned" : "recovered";
    case "closed":
      return "closed";
  }
}

/** The stored status of a batch that is held, whether or not it is draining. */
export const HELD_BATCH_STATUSES: readonly ProjectionBatch["status"][] = [
  "preparing",
  "open",
];

export type ProjectionBatchChildStatus = ProjectionBatchChild["status"];

export type ProjectionBatchChildStep = "start" | "complete" | "fail";

/** One job of a batch. A retried job starts its child again. */
export const projectionBatchChildMachine: StateMachine<
  ProjectionBatchChildStatus,
  ProjectionBatchChildStep
> = defineStateMachine({
  name: "projection batch child",
  initial: ["expected"],
  states: ["expected", "active", "completed", "failed"],
  steps: {
    start: { from: ["expected", "active"], to: "active" },
    complete: { from: ["active"], to: "completed" },
    fail: { from: ["active"], to: "failed" },
  },
});

import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";

export type BatchState =
  "admitting" | "sealed" | "draining" | "completed" | "failed";

export type BatchStep = "seal" | "interrupt" | "breakOff" | "complete" | "fail";

/**
 * A durable batch. Its state is what its row says, read by `batchState`:
 * the last slot's insert seals it and the last job's outcome ends it, both in
 * triggers of the queue database, so they commit with the write that caused
 * them. An interruption is the one step taken outside them.
 */
export const batchMachine: StateMachine<BatchState, BatchStep> =
  defineStateMachine({
    name: "batch",
    initial: ["admitting"],
    states: ["admitting", "sealed", "draining", "completed", "failed"],
    steps: {
      seal: { from: ["admitting"], to: "sealed" },
      /** Its producer broke off while jobs it queued are still to finish. */
      interrupt: { from: ["admitting"], to: "draining" },
      /** Its producer broke off with nothing left to wait for. */
      breakOff: { from: ["admitting"], to: "failed" },
      /** The last slot can hold a job that had already finished. */
      complete: { from: ["admitting", "sealed"], to: "completed" },
      fail: { from: ["admitting", "sealed", "draining"], to: "failed" },
    },
  });

/** The columns of a batch that hold its state. */
export interface BatchStateColumns {
  expiresAt: number | null;
  admissionError: string | null;
  terminalAt: number | null;
  failed: number;
}

export function batchState(row: BatchStateColumns): BatchState {
  if (row.terminalAt !== null) return row.failed > 0 ? "failed" : "completed";
  if (row.expiresAt !== null) return "admitting";
  return row.admissionError === null ? "sealed" : "draining";
}

/** `batchState` as a condition on the batches table. */
const STATE_CONDITION: Readonly<Record<BatchState, string>> = {
  admitting: "expiresAt IS NOT NULL AND terminalAt IS NULL",
  sealed: "expiresAt IS NULL AND admissionError IS NULL AND terminalAt IS NULL",
  draining:
    "expiresAt IS NULL AND admissionError IS NOT NULL AND terminalAt IS NULL",
  completed: "terminalAt IS NOT NULL AND failed = 0",
  failed: "terminalAt IS NOT NULL AND failed > 0",
};

export function inBatchStates(states: readonly BatchState[]): string {
  return `(${states.map((state) => STATE_CONDITION[state]).join(" OR ")})`;
}

import {
  defineStateMachine,
  stepped,
  type StateMachine,
} from "@brains/utils/state-machine";
import type { EntitySummary } from "./api";
import { entityTitle } from "./ui-utils";

/** A confirmed refine: what was picked, and the entry the brain is writing. */
export interface RefineOutcome {
  /** The collection the entries were picked in. */
  sourceType: string;
  /** What one of its entries is called, e.g. "Note". */
  entryLabel: string;
  /** What the collection is called, e.g. "Notes". */
  sourceLabel: string;
  count: number;
  /** The collection the refined entry lands in, and what one is called. */
  targetType: string;
  targetLabel: string;
  /** The placeholder the generation fills. */
  entityId: string;
}

/** A confirmed refine, from the entry being written until its end was read. */
export type RefineProgress =
  | { kind: "none" }
  | { kind: "writing"; outcome: RefineOutcome }
  | { kind: "written"; outcome: RefineOutcome; title: string }
  | { kind: "failed"; outcome: RefineOutcome; why: string }
  /** The entry was deleted before anything was written in it. */
  | { kind: "gone"; outcome: RefineOutcome };

export type RefineStep = "confirm" | "write" | "fail" | "lose" | "putAway";

export const refineMachine: StateMachine<RefineProgress["kind"], RefineStep> =
  defineStateMachine({
    name: "refine",
    initial: ["none"],
    states: ["none", "writing", "written", "failed", "gone"],
    steps: {
      /** The last refine confirmed is the one followed. */
      confirm: {
        from: ["none", "writing", "written", "failed", "gone"],
        to: "writing",
      },
      write: { from: ["writing"], to: "written" },
      fail: { from: ["writing"], to: "failed" },
      lose: { from: ["writing"], to: "gone" },
      putAway: { from: ["written", "failed", "gone"], to: "none" },
    },
  });

/** Where a refine stands by its entry; null when the entry no longer exists. */
export function refineRead(
  now: RefineProgress,
  entry: EntitySummary | null,
): RefineProgress {
  if (now.kind === "none") return now;
  const { outcome } = now;
  const move = (step: RefineStep, next: RefineProgress): RefineProgress =>
    stepped<RefineProgress["kind"], RefineStep, RefineProgress>(
      refineMachine,
      now,
      step,
      next,
    );
  if (!entry) return move("lose", { kind: "gone", outcome });
  const { status, error } = entry.frontmatter;
  if (status === "generating") return now;
  return status === "failed"
    ? move("fail", {
        kind: "failed",
        outcome,
        why: typeof error === "string" ? error.trim() : "",
      })
    : move("write", { kind: "written", outcome, title: entityTitle(entry) });
}

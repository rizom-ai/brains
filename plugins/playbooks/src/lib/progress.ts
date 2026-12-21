import type { PlaybookProgress } from "@brains/contracts";
import type { PlaybookBody, PlaybookState } from "../entity";
import type { PlaybookRun } from "../run-store";
import { getValidTransitions } from "./run-machine";

/** Only number a path when the remaining steps are actually known. */
export function runProgress(
  run: PlaybookRun,
  body: PlaybookBody,
  title: string,
): PlaybookProgress | null {
  const states = body.states.filter(
    (state) => !body.finalStates.includes(state.id),
  );
  const current = states.find((state) => state.id === run.currentState);
  const completed = run.status === "completed";
  if (!completed && !current) return null;
  const linear =
    states[0]?.id === body.initialState &&
    states.every((state, index) => {
      const next = states[index + 1];
      return (
        state.transitions.some((t) => t.event === "NEXT") &&
        state.transitions.every(
          (t) =>
            (t.event === "NEXT" || t.event === "SKIP") &&
            (next ? t.target === next.id : body.finalStates.includes(t.target)),
        )
      );
    });
  const skip = (state: PlaybookState): boolean =>
    state.transitions.some((t) => t.operatorAction && t.event === "SKIP");
  const path = linear
    ? states
    : [...new Set([...run.completedStates, run.currentState])].flatMap((id) =>
        states.filter((s) => s.id === id),
      );
  return {
    runId: run.id,
    title,
    completed,
    linear,
    currentState: run.currentState,
    canSkip: Boolean(
      current &&
      getValidTransitions(run, body, current).some(
        (t) => t.operatorAction && t.event === "SKIP",
      ),
    ),
    steps: path.map((state) => ({
      id: state.id,
      title: state.title,
      optional: skip(state),
      done: run.completedStates.includes(state.id),
      skipped: run.skippedStates?.includes(state.id) ?? false,
    })),
  };
}

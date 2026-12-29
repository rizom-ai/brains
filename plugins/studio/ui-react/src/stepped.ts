import type { StateMachine } from "@brains/utils/state-machine";

/**
 * The state a step leads to, with what that state holds; the state as it was
 * when the step may not be taken from it.
 */
export function stepped<
  Kind extends string,
  Step extends string,
  State extends { kind: Kind },
>(
  machine: Pick<StateMachine<Kind, Step>, "next">,
  state: State,
  step: NoInfer<Step>,
  next: NoInfer<State>,
): State {
  return machine.next(state.kind, step) === next.kind ? next : state;
}

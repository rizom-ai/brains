/**
 * A state machine declared as data: its states, and the steps between them.
 *
 * Whatever writes the state asks the machine first, so the moves that exist
 * are the moves declared here. The declaration alone does not order two
 * writers: a write to a store that others write to must also be conditional
 * on the state it stepped from. `steps.<step>.from` is that condition for a
 * database update; `writeStored` and `writeOnCurrent` are it for a stored
 * value and an entity.
 */
export interface StateStep<State extends string> {
  /** The states the step may be taken from. */
  readonly from: readonly State[];
  readonly to: State;
}

export interface StateMachineDefinition<
  State extends string,
  Step extends string,
> {
  /** What the machine is of, as an error names it: "invitation". */
  readonly name: string;
  /** The states something can start in. */
  readonly initial: readonly NoInfer<State>[];
  readonly states: readonly State[];
  readonly steps: Readonly<Record<Step, StateStep<NoInfer<State>>>>;
}

export interface StateMachine<
  State extends string,
  Step extends string,
> extends StateMachineDefinition<State, Step> {
  /** The state the step leads to, or undefined when it may not be taken. */
  next(state: State, step: Step): State | undefined;
  can(state: State, step: Step): boolean;
  /** The state the step leads to; throws a StateStepError when refused. */
  take(state: State, step: Step): State;
  is(value: unknown): value is State;
}

/** A step was asked for from a state that does not allow it. */
export class StateStepError extends Error {
  readonly state: string;
  readonly step: string;

  constructor(machine: string, state: string, step: string) {
    super(`${machine} cannot "${step}" while ${state}`);
    this.name = "StateStepError";
    this.state = state;
    this.step = step;
  }
}

/** Declare a machine. Refuses a state declared twice or never reached. */
export function defineStateMachine<
  const State extends string,
  const Step extends string,
>(definition: StateMachineDefinition<State, Step>): StateMachine<State, Step> {
  const { name, initial, states, steps } = definition;
  const known = new Set<string>(states);
  const repeated = states.find((state, index) => states.indexOf(state) < index);
  if (repeated !== undefined) {
    throw new Error(`${name} declares "${repeated}" more than once`);
  }
  const reached = reachable(initial, Object.values(steps));
  const unreached = states.find((state) => !reached.has(state));
  if (unreached !== undefined) {
    throw new Error(`${name} declares "${unreached}", which no step reaches`);
  }

  const next = (state: State, step: Step): State | undefined =>
    steps[step].from.includes(state) ? steps[step].to : undefined;
  return {
    ...definition,
    next,
    can: (state, step) => next(state, step) !== undefined,
    take: (state, step): State => {
      const to = next(state, step);
      if (to === undefined) throw new StateStepError(name, state, step);
      return to;
    },
    is: (value): value is State =>
      typeof value === "string" && known.has(value),
  };
}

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

/**
 * The machine as text, for a script that is sent to the browser as text and
 * can import nothing: an expression with the machine's own `next` and `can`
 * over its steps. Its states were checked when it was declared.
 */
export function machineSource<State extends string, Step extends string>(
  machine: Pick<StateMachineDefinition<State, Step>, "steps">,
): string {
  return `((steps) => { const next = (state, step) => steps[step].from.includes(state) ? steps[step].to : undefined; return { next, can: (state, step) => next(state, step) !== undefined }; })(${JSON.stringify(machine.steps)})`;
}

/** The states the steps lead to from `from`, those included. */
function reachable<State extends string>(
  from: readonly State[],
  steps: readonly StateStep<State>[],
): ReadonlySet<State> {
  const known = new Set(from);
  const found = steps.filter(
    (step) =>
      !known.has(step.to) && step.from.some((state) => known.has(state)),
  );
  return found.length === 0
    ? known
    : reachable([...known, ...found.map((step) => step.to)], steps);
}

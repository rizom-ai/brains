/**
 * Entity lifecycles: the states an entity type passes through and the steps
 * its owning plugin runs between them, declared as data. Studio draws the
 * path and the step buttons from the declaration; the shell runs it as a
 * state machine to refuse a step the entry's current state does not allow.
 */

import { createMachine, type AnyStateMachine } from "xstate";
import { z } from "@brains/utils/zod";

const stateIdSchema: z.ZodString = z
  .string()
  .trim()
  .min(1)
  .max(40)
  .regex(/^[a-z][a-z0-9-]*$/);

type EntityLifecycleStateSchema = z.ZodObject<
  {
    id: z.ZodString;
    label: z.ZodString;
    tone: z.ZodOptional<
      z.ZodEnum<{ warn: "warn"; good: "good"; error: "error" }>
    >;
    aside: z.ZodOptional<z.ZodLiteral<true>>;
  },
  z.core.$strip
>;

export const entityLifecycleStateSchema: EntityLifecycleStateSchema = z.object({
  id: stateIdSchema,
  label: z.string().trim().min(1).max(40),
  /** How the state reads when it is the entry's: waiting, done, or wrong. */
  tone: z.enum(["warn", "good", "error"]).optional(),
  /** Off the path, such as a failure: shown only when the entry is in it. */
  aside: z.literal(true).optional(),
});

type EntityLifecycleStepSchema = z.ZodObject<
  {
    action: z.ZodString;
    label: z.ZodString;
    from: z.ZodArray<z.ZodString>;
    to: z.ZodString;
    primary: z.ZodOptional<z.ZodLiteral<true>>;
    confirms: z.ZodOptional<z.ZodLiteral<true>>;
    asks: z.ZodOptional<z.ZodString>;
  },
  z.core.$strip
>;

export const entityLifecycleStepSchema: EntityLifecycleStepSchema = z.object({
  /** The workspace action that takes the step, run with the entry's target. */
  action: z.string().trim().min(1),
  label: z.string().trim().min(1).max(40),
  from: z.array(stateIdSchema).min(1).max(20),
  to: stateIdSchema,
  /** The step the entry's page offers first. */
  primary: z.literal(true).optional(),
  /**
   * Its action asks the operator to confirm a prepared summary first. The
   * host sets it from the action's own confirmation; a declaration leaves it
   * out.
   */
  confirms: z.literal(true).optional(),
  /**
   * The fixed question its action asks before it runs. The host sets it from
   * the action's static confirmation; a declaration leaves it out.
   */
  asks: z.string().trim().min(1).max(400).optional(),
});

/** Read-only Library presentations of this lifecycle. Not an action or agent grant. */
const projectionField = z.string().regex(/^[a-z][a-zA-Z0-9]{0,63}$/);
const libraryViews: z.ZodObject<
  {
    version: z.ZodLiteral<1>;
    board: z.ZodLiteral<true>;
    /** Accepts the exact projectKey/project pair on the workspace’s own Board. */
    projectBoard: z.ZodOptional<z.ZodLiteral<true>>;
    timeline: z.ZodOptional<z.ZodLiteral<true>>;
    map: z.ZodOptional<
      z.ZodObject<
        { place: z.ZodString; latitude: z.ZodString; longitude: z.ZodString },
        z.core.$strict
      >
    >;
    calendar: z.ZodOptional<
      z.ZodObject<{ field: z.ZodString; label: z.ZodString }, z.core.$strict>
    >;
  },
  z.core.$strict
> = z
  .strictObject({
    version: z.literal(1),
    board: z.literal(true),
    projectBoard: z.literal(true).optional(),
    timeline: z.literal(true).optional(),
    map: z
      .strictObject({
        place: projectionField,
        latitude: projectionField,
        longitude: projectionField,
      })
      .optional(),
    calendar: z
      .strictObject({
        field: projectionField,
        label: z.string().trim().min(1).max(40),
      })
      .optional(),
  })
  .refine(
    (views) => !views.timeline || !!views.calendar,
    "Timeline requires a declared calendar date",
  );

export type EntityLifecycleSchema = z.ZodObject<
  {
    field: z.ZodDefault<z.ZodString>;
    entityType: z.ZodOptional<z.ZodString>;
    libraryViews: z.ZodOptional<typeof libraryViews>;
    initial: z.ZodString;
    states: z.ZodArray<EntityLifecycleStateSchema>;
    steps: z.ZodArray<EntityLifecycleStepSchema>;
  },
  z.core.$strip
>;

/** Parse a workspace's lifecycle declaration and apply its defaults. */
export const entityLifecycleSchema: EntityLifecycleSchema = z
  .object({
    /** The metadata field holding the entry's state. */
    field: z.string().trim().min(1).default("status"),
    /**
     * The one entity type the lifecycle governs. Left out, it governs every
     * type the workspace's entities name; a workspace that links any type
     * names it.
     */
    entityType: z.string().trim().min(1).optional(),
    /** The state of an entry whose field is empty. */
    libraryViews: libraryViews.optional(),
    initial: stateIdSchema,
    /** In path order; asides sit off the path. */
    states: z.array(entityLifecycleStateSchema).min(2).max(12),
    steps: z.array(entityLifecycleStepSchema).max(24),
  })
  .refine(
    (value) => value.steps.length > 0 || Boolean(value.libraryViews),
    "Only a Library provider may declare read-only states",
  )
  .refine(
    (value) =>
      !value.libraryViews ||
      (Boolean(value.entityType) && value.field === "status"),
    "Library views require one explicit entity type and a status lifecycle",
  );

/** Parsed lifecycle, including runtime defaults. */
export type EntityLifecycle = z.output<typeof entityLifecycleSchema>;
/** Lifecycle a Studio workspace declares. The state field defaults to `status`. */
export type EntityLifecycleInput = z.input<typeof entityLifecycleSchema>;
export type EntityLifecycleState = z.output<typeof entityLifecycleStateSchema>;
export type EntityLifecycleStep = z.output<typeof entityLifecycleStepSchema>;

const machines = new WeakMap<EntityLifecycle, AnyStateMachine>();

/** The declaration as a machine: each step is an event its states answer. */
function machineOf(lifecycle: EntityLifecycle): AnyStateMachine {
  const known = machines.get(lifecycle);
  if (known) return known;
  const machine = createMachine({
    initial: lifecycle.initial,
    states: Object.fromEntries(
      lifecycle.states.map((state) => [
        state.id,
        {
          on: Object.fromEntries(
            lifecycle.steps
              .filter((step) => step.from.includes(state.id))
              .map((step) => [step.action, { target: step.to }]),
          ),
        },
      ]),
    ),
  });
  machines.set(lifecycle, machine);
  return machine;
}

/** Whether an entry in `state` may take the step its `action` runs. */
export function lifecycleStepAllowed(
  lifecycle: EntityLifecycle,
  state: string,
  action: string,
): boolean {
  if (!lifecycle.states.some((candidate) => candidate.id === state)) {
    return false;
  }
  return machineOf(lifecycle)
    .resolveState({ value: state, context: undefined })
    .can({ type: action });
}

/** The steps open to an entry in `state`, in their declared order. */
export function lifecycleStepsFrom(
  lifecycle: EntityLifecycle,
  state: string,
): EntityLifecycleStep[] {
  return lifecycle.steps.filter(
    (step) =>
      step.from.includes(state) &&
      lifecycleStepAllowed(lifecycle, state, step.action),
  );
}

/** The state an entry's metadata puts it in. */
export function lifecycleStateOf(
  lifecycle: EntityLifecycle,
  metadata: Record<string, unknown>,
): string {
  const value = metadata[lifecycle.field];
  return typeof value === "string" && value !== "" ? value : lifecycle.initial;
}

/**
 * Refuses a declaration that cannot run: a step naming an action the
 * workspace lacks or a state it does not declare, or one action taking two
 * steps from the same state.
 */
export function assertEntityLifecycle(
  workspaceId: string,
  lifecycle: EntityLifecycle,
  actionNames: ReadonlySet<string>,
): void {
  const where = `Studio workspace "${workspaceId}" lifecycle`;
  const states = new Set<string>();
  for (const state of lifecycle.states) {
    if (states.has(state.id)) {
      throw new Error(`${where} declares state "${state.id}" more than once`);
    }
    states.add(state.id);
  }
  if (!states.has(lifecycle.initial)) {
    throw new Error(
      `${where} starts at "${lifecycle.initial}", which it does not declare`,
    );
  }
  const taken = new Set<string>();
  for (const step of lifecycle.steps) {
    if (!actionNames.has(step.action)) {
      throw new Error(
        `${where} step "${step.label}" names action "${step.action}", which the workspace does not declare`,
      );
    }
    for (const state of [...step.from, step.to]) {
      if (!states.has(state)) {
        throw new Error(
          `${where} step "${step.label}" names state "${state}", which it does not declare`,
        );
      }
    }
    for (const from of step.from) {
      const key = `${from}\u0000${step.action}`;
      if (taken.has(key)) {
        throw new Error(
          `${where} takes action "${step.action}" twice from "${from}"`,
        );
      }
      taken.add(key);
    }
  }
  machineOf(lifecycle);
}

/** The entry a lifecycle step takes. */
const lifecycleTargetSchema = z.object({
  entityType: z.string(),
  entityId: z.string(),
});

/** Why a step may not run on its entry: a public code and message, and a detail for the logs. */
export interface LifecycleStepRefusal {
  readonly code: "invalid_input" | "not_found" | "conflict";
  readonly publicMessage: string;
  readonly detail: string;
}

/** The state's own label, else its id. */
export function lifecycleStateLabel(
  lifecycle: EntityLifecycle,
  state: string,
): string {
  return (
    lifecycle.states.find((candidate) => candidate.id === state)?.label ?? state
  );
}

/** What a step does to an entry in `state`, as people read it: "To do → Doing". */
export function lifecycleStepWords(
  lifecycle: EntityLifecycle,
  state: string,
  action: string,
): string | undefined {
  const step = lifecycleStepsFrom(lifecycle, state).find(
    (candidate) => candidate.action === action,
  );
  return (
    step &&
    `${lifecycleStateLabel(lifecycle, state)} → ${lifecycleStateLabel(lifecycle, step.to)}`
  );
}

/**
 * Whether the entry a step's input names may take it now: undefined when it
 * may, or when the action is no step of the lifecycle or names no entry.
 * The entry is read as the caller sees it.
 */
export async function lifecycleStepRefusal(
  lifecycle: EntityLifecycle,
  action: string,
  input: unknown,
  entryOf: (
    entityType: string,
    id: string,
  ) => Promise<{ readonly metadata: Record<string, unknown> } | null>,
): Promise<LifecycleStepRefusal | undefined> {
  const step = lifecycle.steps.find((candidate) => candidate.action === action);
  const target = lifecycleTargetSchema.safeParse(input);
  if (!step || !target.success) return undefined;
  if (
    lifecycle.entityType !== undefined &&
    target.data.entityType !== lifecycle.entityType
  ) {
    return {
      code: "invalid_input",
      publicMessage: "This step is not for this kind of entry",
      detail: `lifecycle step "${action}" was requested for a ${target.data.entityType}`,
    };
  }
  const entry = await entryOf(target.data.entityType, target.data.entityId);
  if (!entry) {
    return {
      code: "not_found",
      publicMessage: "This entry no longer exists",
      detail: `action "${action}" found no entry`,
    };
  }
  const state = lifecycleStateOf(lifecycle, entry.metadata);
  if (lifecycleStepAllowed(lifecycle, state, action)) return undefined;
  const stateLabel = lifecycleStateLabel(lifecycle, state);
  return {
    code: "conflict",
    publicMessage: `${step.label} isn't possible while it's ${stateLabel.toLowerCase()}`,
    detail: `lifecycle step "${action}" was requested from state "${state}"`,
  };
}

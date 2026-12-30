import {
  defineStateMachine,
  stepped,
  type StateMachine,
} from "@brains/utils/state-machine";

/** What the brain can write for a field, from the entry's text. */
export type FieldAssistVariant = "summarize" | "tag-suggest";

/** What a field was asked of the brain, and what came of it. */
export type FieldAssist =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "suggested"; suggestion: string | string[] }
  | { kind: "error"; message: string };

export type FieldAssistStep = "ask" | "suggest" | "fail" | "putAway";

/** One field: a second question waits until the first is answered. */
export const fieldAssistMachine: StateMachine<
  FieldAssist["kind"],
  FieldAssistStep
> = defineStateMachine({
  name: "field assist",
  initial: ["idle"],
  states: ["idle", "loading", "suggested", "error"],
  steps: {
    ask: { from: ["idle", "suggested", "error"], to: "loading" },
    suggest: { from: ["loading"], to: "suggested" },
    fail: { from: ["loading"], to: "error" },
    /** Applied to the field, or not wanted. */
    putAway: { from: ["suggested", "error"], to: "idle" },
  },
});

export const IDLE_FIELD: FieldAssist = { kind: "idle" };

/** The fields asked about, and the one entry they are all of. */
export interface EntryAssist {
  readonly entry: string | null;
  readonly fields: Readonly<Record<string, FieldAssist>>;
}

/**
 * One field's step. A question takes the place of what another entry was
 * asked; an answer for an entry no longer held is dropped.
 */
export function entryAssistStep(
  held: EntryAssist,
  at: { entry: string; field: string },
  step: FieldAssistStep,
  next: FieldAssist,
): EntryAssist {
  const same = held.entry === at.entry;
  if (!same && step !== "ask") return held;
  const fields = same ? held.fields : {};
  const now = fields[at.field] ?? IDLE_FIELD;
  const to = stepped(fieldAssistMachine, now, step, next);
  return to === now
    ? held
    : { entry: at.entry, fields: { ...fields, [at.field]: to } };
}

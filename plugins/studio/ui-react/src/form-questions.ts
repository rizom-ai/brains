import { isRecord } from "@brains/utils/is-record";
import { formatLabel } from "@brains/utils/string-utils";
import type { FormPart } from "./form-model";

/**
 * A form's questions as its editor reads them: step by step, each answer
 * with what it counts for (docs/plans/form-editor-as-the-test.md). Every
 * change returns the form's `steps` as stored, changed in one place.
 */

export interface FormScore {
  dimension: string;
  outcome: string;
  weight: number;
}

export interface FormOption {
  value: string;
  label: string;
  scores: FormScore[];
}

export interface FormQuestion {
  kind: string;
  id: string;
  label: string;
  /** A question's answers; none for one answered in words. */
  options?: FormOption[];
}

export interface FormStep {
  id: string;
  title: string;
  intro: string;
  fields: FormQuestion[];
}

type Stored = Record<string, unknown>;

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/** A stored list as its records; empty when it is none. */
export function listOf(value: unknown): Stored[] {
  return Array.isArray(value) ? value.filter(isRecord) : [];
}
const records = listOf;

function scoreOf(score: Stored): FormScore {
  return {
    dimension: text(score["dimension"]),
    outcome: text(score["outcome"]),
    weight: typeof score["weight"] === "number" ? score["weight"] : 1,
  };
}

function questionOf(field: Stored): FormQuestion {
  return {
    kind: text(field["kind"]),
    id: text(field["id"]),
    label: text(field["label"]),
    ...(Array.isArray(field["options"]) && {
      options: records(field["options"]).map((option) => ({
        value: text(option["value"]),
        label: text(option["label"]),
        scores: records(option["scores"]).map(scoreOf),
      })),
    }),
  };
}

/** The form's steps and their questions, in order. */
export function questionsOf(draft: Stored): FormStep[] {
  return records(draft["steps"]).map((step) => ({
    id: text(step["id"]),
    title: text(step["title"]),
    intro: text(step["intro"]),
    fields: records(step["fields"]).map(questionOf),
  }));
}

/** The steps with one step changed. */
export function withStep(
  steps: unknown,
  stepId: string,
  change: (step: Stored) => Stored,
): Stored[] {
  return records(steps).map((step) =>
    step["id"] === stepId ? change(step) : step,
  );
}

/** The steps with one question changed. */
export function withQuestion(
  steps: unknown,
  stepId: string,
  questionId: string,
  change: (field: Stored) => Stored,
): Stored[] {
  return withStep(steps, stepId, (step) => ({
    ...step,
    fields: records(step["fields"]).map((field) =>
      field["id"] === questionId ? change(field) : field,
    ),
  }));
}

/** The steps with one answer of a question changed. */
export function withOption(
  steps: unknown,
  stepId: string,
  questionId: string,
  value: string,
  change: (option: Stored) => Stored,
): Stored[] {
  return withQuestion(steps, stepId, questionId, (field) => ({
    ...field,
    options: records(field["options"]).map((option) =>
      option["value"] === value ? change(option) : option,
    ),
  }));
}

/** A list with one item moved a place up (-1) or down (1); unchanged at
 * its ends. */
export function moved<T>(list: readonly T[], index: number, by: -1 | 1): T[] {
  const to = index + by;
  const item = list[index];
  const other = list[to];
  if (item === undefined || other === undefined) return [...list];
  return list.map((entry, at) =>
    at === index ? other : at === to ? item : entry,
  );
}

function firstFree(
  taken: ReadonlySet<string>,
  name: (n: number) => string,
): string {
  const free = Array.from({ length: taken.size + 1 }, (_, index) =>
    name(index + 1),
  ).find((candidate) => !taken.has(candidate));
  return free ?? name(taken.size + 1);
}

/** The kinds of question a form can ask, as the editor names them. */
export const QUESTION_KINDS: readonly { kind: string; label: string }[] = [
  { kind: "choice", label: "One answer" },
  { kind: "choices", label: "Several answers" },
  { kind: "text", label: "A short text" },
  { kind: "longText", label: "A long text" },
  { kind: "email", label: "An email address" },
];

/** A new, empty question of a kind, with the next id free in the form. */
export function newQuestion(kind: string, steps: unknown): Stored {
  const taken = new Set(
    records(steps).flatMap((step) =>
      records(step["fields"]).map((field) => text(field["id"])),
    ),
  );
  const id = firstFree(taken, (n) => `q${n}`);
  return kind === "choice" || kind === "choices"
    ? { kind, id, label: "", options: [] }
    : { kind, id, label: "" };
}

/** The next letter no answer of the question uses yet. */
export function newOptionValue(options: unknown): string {
  const taken = new Set(
    records(options).map((option) => text(option["value"])),
  );
  const letter = "abcdefghijklmnopqrstuvwxyz"
    .split("")
    .find((candidate) => !taken.has(candidate));
  return letter ?? firstFree(taken, (n) => `option-${n}`);
}

/** A new, empty step with the next id free in the form. */
export function newStep(steps: unknown): Stored {
  const taken = new Set(records(steps).map((step) => text(step["id"])));
  return { id: firstFree(taken, (n) => `step-${n}`), title: "", fields: [] };
}

/** One thing an answer can count for: a type of a part. */
export interface PointChoice {
  dimension: string;
  outcome: string;
  label: string;
}

/** Every type of every part, named as the visitor reads them. */
export function pointChoices(parts: readonly FormPart[]): PointChoice[] {
  return parts.flatMap((part) =>
    part.outcomes.map((outcome) => ({
      dimension: part.id,
      outcome: outcome.id,
      label: `${part.title || formatLabel(part.id)}: ${outcome.title || formatLabel(outcome.id)}`,
    })),
  );
}

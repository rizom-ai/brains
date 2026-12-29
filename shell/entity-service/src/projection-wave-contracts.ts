import { z } from "@brains/utils/zod";
import { projectionWaveMachine } from "./projection-machines";
import type {
  ProjectionDirtyInput,
  ProjectionIncident,
  ProjectionWave,
} from "./schema/projection-state";

const projectionIncidentInputSchema: z.ZodObject<
  {
    waveId: z.ZodString;
    ruleId: z.ZodString;
    jobId: z.ZodNullable<z.ZodString>;
    failureReason: z.ZodString;
    failedAt: z.ZodNumber;
  },
  z.core.$strict
> = z.strictObject({
  waveId: z.string().trim().min(1),
  ruleId: z.string().trim().min(1),
  jobId: z.string().trim().min(1).nullable(),
  failureReason: z.string().trim().min(1).max(500),
  failedAt: z.number().int().nonnegative(),
});

export type ProjectionIncidentInput = z.output<
  typeof projectionIncidentInputSchema
>;

export function parseProjectionIncidentInput(
  input: unknown,
): ProjectionIncidentInput {
  return projectionIncidentInputSchema.parse(input);
}

export interface ProjectionIncidentDiagnostics {
  total: number;
  incidents: ProjectionIncident[];
}

export interface ClaimProjectionWaveInput {
  waveId: string;
  graphFingerprint: string;
  startedAt: number;
}

/** A failed or superseded wave, with the generation recovery should resume from. */
export interface FailedProjectionWave {
  wave: ProjectionWave;
  recoveryGeneration: number;
}

export function inputKey(
  input: Pick<ProjectionDirtyInput, "sourceType" | "sourceId">,
): string {
  return `${input.sourceType}\u0000${input.sourceId}`;
}

/**
 * One entry per source, keeping the newest, ordered by generation.
 *
 * A source dirtied repeatedly before a wave claims it only needs its latest
 * revision projected; the earlier ones describe states no longer on disk.
 */
export function coalesceLatestInputs(
  inputs: readonly ProjectionDirtyInput[],
): ProjectionDirtyInput[] {
  const latestBySource = new Map<string, ProjectionDirtyInput>();
  for (const input of inputs) {
    latestBySource.set(inputKey(input), input);
  }
  return [...latestBySource.values()].sort(
    (left, right) => left.generation - right.generation,
  );
}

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

/**
 * Every identifier in the wave tables obeys the same rule — non-blank once
 * trimmed — so the rule is written once and each caller names what it is
 * parsing. A blank string is not an identifier.
 */
const identifier = z.string().trim().min(1);
const waveTimestamp = z.number().int().nonnegative();

export function parseWaveId(value: unknown): string {
  return identifier.parse(value);
}

export function parseRuleId(value: unknown): string {
  return identifier.parse(value);
}

export function parseJobId(value: unknown): string {
  return identifier.parse(value);
}

/** The fingerprint of the projection graph a wave was claimed against. */
export function parseGraphFingerprint(value: unknown): string {
  return identifier.parse(value);
}

/** A whole, non-negative instant in epoch milliseconds. */
export function parseWaveTimestamp(value: unknown): number {
  return waveTimestamp.parse(value);
}

/**
 * What a lifecycle request should do, given where the wave already is.
 *
 * - `apply` — carry out the transition.
 * - `settled` — the wave is already there; do nothing and report success.
 * - `decline` — the transition does not apply, and that is an ordinary answer.
 * - `refuse` — the transition contradicts a terminal state the wave reached.
 */
export type WaveTransition =
  | { kind: "apply" }
  | { kind: "settled" }
  | { kind: "decline" }
  | { kind: "refuse"; reason: string };

/**
 * Completion is retried by the projection engine, so completing a wave that
 * already completed is a no-op rather than an error. Completing one that
 * failed or was superseded is a contradiction: its inputs have been requeued
 * and another wave may already own them.
 */
export function completionEffect(status: ProjectionWaveStatus): WaveTransition {
  if (projectionWaveMachine.can(status, "complete")) return { kind: "apply" };
  if (status === "completed") return { kind: "settled" };
  return {
    kind: "refuse",
    reason: status === "failed" ? "already failed" : "was superseded",
  };
}

/**
 * Failing a wave requeues its inputs, so reporting the same failure twice must
 * not requeue them again — both `failed` and `superseded` have already
 * released them. Failing a completed wave is a contradiction.
 */
export function failureEffect(status: ProjectionWaveStatus): WaveTransition {
  if (projectionWaveMachine.can(status, "fail")) return { kind: "apply" };
  return status === "completed"
    ? { kind: "refuse", reason: "already completed" }
    : { kind: "settled" };
}

/**
 * Supersession answers "is this wave stale?". A wave that already finished,
 * either way, is not stale — that is an ordinary no, not a refusal.
 */
export function supersessionEffect(
  status: ProjectionWaveStatus,
): WaveTransition {
  if (projectionWaveMachine.can(status, "supersede")) return { kind: "apply" };
  return status === "superseded" ? { kind: "settled" } : { kind: "decline" };
}

/**
 * Whether a rule may still report its result into this wave.
 *
 * A superseded wave is declined rather than refused: its work is stale and its
 * inputs were requeued, so a rule finishing late has nothing to report into,
 * and that is not the rule's fault. A wave that completed or failed is a
 * refusal — the rule is reporting into something that has already been
 * accounted for.
 */
export function ruleReportEffect(status: ProjectionWaveStatus): WaveTransition {
  if (status === "superseded") return { kind: "decline" };
  if (status !== "running") return { kind: "refuse", reason: "is not running" };
  return { kind: "apply" };
}

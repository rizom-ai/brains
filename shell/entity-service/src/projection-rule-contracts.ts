import { z } from "@brains/utils/zod";
import { type ProjectionWriteIntent } from "./projection-contracts";
import type {
  ProjectionChangedTarget,
  ProjectionRuleMemo,
  ProjectionWaveRule,
  ProjectionWaveRuleRow,
} from "./schema/projection-state";

const memoKeySchema = z.strictObject({
  ruleId: z.string().trim().min(1),
  ruleVersion: z.string().trim().min(1),
  inputFingerprint: z.string().trim().min(1),
});

const waveRuleInputSchema = z.strictObject({
  ruleId: z.string().trim().min(1),
  targetType: z.string().trim().min(1),
  level: z.number().int().nonnegative(),
});

const changedTargetSchema = z.strictObject({
  entityType: z.string().trim().min(1),
  entityId: z.string().trim().min(1),
  operation: z.enum(["upsert", "delete"]),
  contentHash: z.string().min(1).optional(),
});

export interface GetProjectionRuleMemoInput {
  ruleId: string;
  ruleVersion: string;
  inputFingerprint: string;
}

export interface ProjectionWaveRuleInput {
  ruleId: string;
  targetType: string;
  level: number;
}

export interface ApplyProjectionRuleResultInput {
  waveId: string;
  ruleId: string;
  ruleVersion: string;
  inputFingerprint: string;
  writeIntents: readonly ProjectionWriteIntent[];
  completedAt: number;
  /** The job that ran the rule, which announces what it changed. */
  jobId?: string | undefined;
}

/** A rule of a wave. */
export interface ProjectionWaveRuleKey {
  waveId: string;
  ruleId: string;
}

/** What a rule changed that not everyone has been told of. */
export interface UnannouncedProjectionRule extends ProjectionWaveRuleKey {
  jobId: string | null;
  /** Those of its changes that still hold. */
  targets: ProjectionChangedTarget[];
}

/**
 * What becomes of a rule's target: `running` while a wave is to write it,
 * `failed` when the last wave to try could not and none has made up for it,
 * `idle` when no wave has anything to write.
 */
export type ProjectionRuleStanding = "running" | "failed" | "idle";

export interface ProjectionRuleMemoValue extends Omit<
  ProjectionRuleMemo,
  "writeIntents"
> {
  writeIntents: ProjectionWriteIntent[];
}

export function parseRuleMemoKey(input: unknown): GetProjectionRuleMemoInput {
  return memoKeySchema.parse(input);
}

export function parseWaveRuleInputs(rules: unknown): ProjectionWaveRuleInput[] {
  return z.array(waveRuleInputSchema).min(1).parse(rules);
}

export function parseWaveRule(row: ProjectionWaveRuleRow): ProjectionWaveRule {
  const { unannouncedAt: _unannouncedAt, ...rule } = row;
  const changedTargets: ProjectionChangedTarget[] = z
    .array(changedTargetSchema)
    .parse(rule.changedTargets);
  return { ...rule, changedTargets };
}

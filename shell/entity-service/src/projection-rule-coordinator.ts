import { and, asc, eq, inArray, isNotNull, isNull, ne, sql } from "drizzle-orm";
import { z } from "@brains/utils/zod";
import type { EntityDB } from "./db";
import type { ProjectionBatchCoordinator } from "./projection-batch-coordinator";
import { ProjectionWriteIntentSchema } from "./projection-contracts";
import { projectionRuleMachine } from "./projection-machines";
import type { ProjectionTransactionRunner } from "./projection-transaction-runner";
import {
  parseRuleMemoKey,
  parseWaveRule,
  parseWaveRuleInputs,
  type ApplyProjectionRuleResultInput,
  type GetProjectionRuleMemoInput,
  type ProjectionRuleMemoValue,
  type ProjectionRuleStanding,
  type ProjectionWaveRuleInput,
  type ProjectionWaveRuleKey,
  type UnannouncedProjectionRule,
} from "./projection-rule-contracts";
import {
  parseJobId,
  parseRuleId,
  parseWaveId,
  parseWaveTimestamp,
  ruleReportEffect,
} from "./projection-wave-contracts";
import type { ProjectionWaveCoordinator } from "./projection-wave-coordinator";
import {
  canonicalProjectionJson,
  type ProjectionWriteIntentApplier,
} from "./projection-write-intent-applier";
import { entities } from "./schema/entities";
import {
  projectionIncidents,
  projectionRuleMemos,
  projectionWaveRules,
  projectionWaves,
  type ProjectionChangedTarget,
  type ProjectionWaveRule,
} from "./schema/projection-state";

export interface ProjectionRuleCoordinatorOptions {
  db: EntityDB;
  transactions: ProjectionTransactionRunner;
  batches: ProjectionBatchCoordinator;
  waves: ProjectionWaveCoordinator;
  writeIntentApplier: ProjectionWriteIntentApplier;
}

/**
 * The rules scheduled into a wave, and what happens when one reports back.
 *
 * A rule's result is only admitted while the wave it belongs to is still
 * running and the admission epoch has not moved under it — otherwise the work
 * is stale and the wave is superseded instead. That check is the reason this
 * needs the wave coordinator rather than owning the wave itself.
 */
export class ProjectionRuleCoordinator {
  private readonly db: EntityDB;
  private readonly transactions: ProjectionTransactionRunner;
  private readonly batches: ProjectionBatchCoordinator;
  private readonly waves: ProjectionWaveCoordinator;
  private readonly writeIntentApplier: ProjectionWriteIntentApplier;

  constructor(options: ProjectionRuleCoordinatorOptions) {
    this.db = options.db;
    this.transactions = options.transactions;
    this.batches = options.batches;
    this.waves = options.waves;
    this.writeIntentApplier = options.writeIntentApplier;
  }

  /** Plan a wave. Another process may have planned it already, and its rules stay. */
  public async putWaveRules(
    waveId: string,
    rules: readonly ProjectionWaveRuleInput[],
  ): Promise<void> {
    const parsedWaveId = parseWaveId(waveId);
    const parsedRules = parseWaveRuleInputs(rules);
    const values: Array<typeof projectionWaveRules.$inferInsert> =
      parsedRules.map((rule) => ({
        waveId: parsedWaveId,
        ruleId: rule.ruleId,
        targetType: rule.targetType,
        level: rule.level,
        status: "pending",
        changedTargets: [],
      }));
    await this.transactions.run(async (transaction) => {
      await transaction
        .insert(projectionWaveRules)
        .values(values)
        .onConflictDoNothing();
    });
  }

  public async listWaveRules(waveId: string): Promise<ProjectionWaveRule[]> {
    const rows = await this.db
      .select()
      .from(projectionWaveRules)
      .where(eq(projectionWaveRules.waveId, waveId))
      .orderBy(asc(projectionWaveRules.level), asc(projectionWaveRules.ruleId));
    return rows.map(parseWaveRule);
  }

  public async queueWaveRule(
    waveId: string,
    ruleId: string,
    jobId: string,
  ): Promise<ProjectionWaveRule> {
    const parsedWaveId = parseWaveId(waveId);
    const parsedRuleId = parseRuleId(ruleId);
    const parsedJobId = parseJobId(jobId);
    const { from, to } = projectionRuleMachine.steps.queue;
    const updated = await this.transactions.run(async (transaction) =>
      transaction
        .update(projectionWaveRules)
        .set({ status: to, jobId: parsedJobId })
        .where(
          and(
            eq(projectionWaveRules.waveId, parsedWaveId),
            eq(projectionWaveRules.ruleId, parsedRuleId),
            inArray(projectionWaveRules.status, from),
          ),
        )
        .returning(),
    );
    const queued = updated[0];
    if (queued) return parseWaveRule(queued);

    const current = await this.getWaveRule(parsedWaveId, parsedRuleId);
    if (
      current?.status === "completed" ||
      (current?.status === "queued" && current.jobId === parsedJobId)
    ) {
      return current;
    }
    throw new Error(
      `Projection rule "${parsedRuleId}" is not pending for wave "${parsedWaveId}"`,
    );
  }

  public async getWaveRule(
    waveId: string,
    ruleId: string,
  ): Promise<ProjectionWaveRule | null> {
    const rows = await this.db
      .select()
      .from(projectionWaveRules)
      .where(
        and(
          eq(projectionWaveRules.waveId, waveId),
          eq(projectionWaveRules.ruleId, ruleId),
        ),
      )
      .limit(1);
    const rule = rows[0];
    return rule ? parseWaveRule(rule) : null;
  }

  /**
   * A failed wave is tried again until one completes, so a rule it left
   * unfinished stays failed while the next wave runs.
   */
  public async getRuleStanding(
    ruleId: string,
  ): Promise<ProjectionRuleStanding> {
    const unfinished = and(
      eq(projectionWaveRules.ruleId, parseRuleId(ruleId)),
      ne(projectionWaveRules.status, "completed"),
    );
    const failed = await this.db
      .select({ waveId: projectionWaveRules.waveId })
      .from(projectionWaveRules)
      .innerJoin(
        projectionIncidents,
        eq(projectionIncidents.waveId, projectionWaveRules.waveId),
      )
      .where(and(unfinished, isNull(projectionIncidents.resolvedAt)))
      .limit(1);
    if (failed.length > 0) return "failed";
    const running = await this.db
      .select({ waveId: projectionWaveRules.waveId })
      .from(projectionWaveRules)
      .innerJoin(
        projectionWaves,
        eq(projectionWaves.id, projectionWaveRules.waveId),
      )
      .where(and(unfinished, eq(projectionWaves.status, "running")))
      .limit(1);
    return running.length > 0 ? "running" : "idle";
  }

  public async applyRuleResult(
    input: ApplyProjectionRuleResultInput,
  ): Promise<ProjectionWaveRule | null> {
    const waveId = parseWaveId(input.waveId);
    const key = parseRuleMemoKey({
      ruleId: input.ruleId,
      ruleVersion: input.ruleVersion,
      inputFingerprint: input.inputFingerprint,
    });
    const writeIntents = z
      .array(ProjectionWriteIntentSchema)
      .parse(input.writeIntents);
    const completedAt = parseWaveTimestamp(input.completedAt);

    return this.transactions.run(async (transaction) => {
      const ruleRows = await transaction
        .select()
        .from(projectionWaveRules)
        .where(
          and(
            eq(projectionWaveRules.waveId, waveId),
            eq(projectionWaveRules.ruleId, key.ruleId),
          ),
        )
        .limit(1);
      const currentRule = ruleRows[0];
      if (!currentRule) {
        throw new Error(
          `Projection rule "${key.ruleId}" is not scheduled for wave "${waveId}"`,
        );
      }

      const wave = await this.waves.requireWave(transaction, waveId);
      const effect = ruleReportEffect(wave.status);
      if (effect.kind === "decline") return null;
      if (effect.kind === "refuse") {
        throw new Error(`Projection wave "${waveId}" ${effect.reason}`);
      }
      const admissionEpoch = await this.batches.getAdmissionEpoch(transaction);
      if (wave.admissionEpoch !== admissionEpoch) {
        await this.waves.supersedeWaveInTransaction(
          transaction,
          wave,
          completedAt,
        );
        return null;
      }

      for (const intent of writeIntents) {
        const intentType =
          intent.operation === "upsert"
            ? intent.entity.entityType
            : intent.entityType;
        if (intentType !== currentRule.targetType) {
          throw new Error(
            `Projection rule "${key.ruleId}" cannot write entity type "${intentType}"`,
          );
        }
      }
      if (currentRule.status === "completed") {
        if (currentRule.inputFingerprint !== key.inputFingerprint) {
          throw new Error(
            `Projection rule "${key.ruleId}" already completed with another input`,
          );
        }
        return parseWaveRule(currentRule);
      }
      if (!projectionRuleMachine.can(currentRule.status, "complete")) {
        throw new Error(
          `Projection rule "${key.ruleId}" already ${currentRule.status} for wave "${waveId}"`,
        );
      }

      const memoRows = await transaction
        .select()
        .from(projectionRuleMemos)
        .where(
          and(
            eq(projectionRuleMemos.ruleId, key.ruleId),
            eq(projectionRuleMemos.ruleVersion, key.ruleVersion),
            eq(projectionRuleMemos.inputFingerprint, key.inputFingerprint),
          ),
        )
        .limit(1);
      const existingMemo = memoRows[0];
      if (
        existingMemo &&
        canonicalProjectionJson(existingMemo.writeIntents) !==
          canonicalProjectionJson(writeIntents)
      ) {
        throw new Error(
          `Projection memo conflict for rule "${key.ruleId}" and fingerprint "${key.inputFingerprint}"`,
        );
      }
      if (!existingMemo) {
        await transaction.insert(projectionRuleMemos).values({
          ...key,
          writeIntents,
          createdAt: completedAt,
        });
      }

      const changedTargets: ProjectionChangedTarget[] = [];
      for (const intent of writeIntents) {
        const target = await this.writeIntentApplier.apply(
          transaction,
          intent,
          completedAt,
          key,
        );
        if (target)
          changedTargets.push(
            target,
            ...(await this.writeIntentApplier.follow(transaction, target)),
          );
      }

      const { from, to } = projectionRuleMachine.steps.complete;
      const updatedRules = await transaction
        .update(projectionWaveRules)
        .set({
          status: to,
          inputFingerprint: key.inputFingerprint,
          changedTargets,
          unannouncedAt: changedTargets.length > 0 ? completedAt : null,
          ...(input.jobId !== undefined && { jobId: parseJobId(input.jobId) }),
        })
        .where(
          and(
            eq(projectionWaveRules.waveId, waveId),
            eq(projectionWaveRules.ruleId, key.ruleId),
            inArray(projectionWaveRules.status, from),
          ),
        )
        .returning();
      const updatedRule = updatedRules[0];
      if (!updatedRule) {
        throw new Error(
          `Failed to complete projection rule "${key.ruleId}" for wave "${waveId}"`,
        );
      }
      return parseWaveRule(updatedRule);
    });
  }

  /**
   * The rules whose changes not everyone has been told of, or the one asked
   * for when it is such a rule. A change that was itself changed since is left
   * out: whoever changed it told of that.
   */
  public async listUnannounced(
    rule?: ProjectionWaveRuleKey,
  ): Promise<UnannouncedProjectionRule[]> {
    const rows = await this.db
      .select()
      .from(projectionWaveRules)
      .where(
        and(
          isNotNull(projectionWaveRules.unannouncedAt),
          ...(rule
            ? [
                eq(projectionWaveRules.waveId, rule.waveId),
                eq(projectionWaveRules.ruleId, rule.ruleId),
              ]
            : []),
        ),
      )
      .orderBy(asc(projectionWaveRules.unannouncedAt));
    return Promise.all(
      rows.map(parseWaveRule).map(async (row) => ({
        waveId: row.waveId,
        ruleId: row.ruleId,
        jobId: row.jobId,
        targets: await this.stillSo(row.changedTargets),
      })),
    );
  }

  /** Everyone was told what a rule changed. */
  public async markAnnounced(rule: ProjectionWaveRuleKey): Promise<void> {
    await this.transactions.run(async (transaction) => {
      await transaction
        .update(projectionWaveRules)
        .set({ unannouncedAt: null })
        .where(
          and(
            eq(projectionWaveRules.waveId, rule.waveId),
            eq(projectionWaveRules.ruleId, rule.ruleId),
          ),
        );
    });
  }

  /** The changes that still hold: what was written is there, what went is not. */
  private async stillSo(
    targets: readonly ProjectionChangedTarget[],
  ): Promise<ProjectionChangedTarget[]> {
    const ids = JSON.stringify(targets.map(({ entityId }) => entityId));
    const rows = await this.db
      .select({
        entityType: entities.entityType,
        id: entities.id,
        contentHash: entities.contentHash,
      })
      .from(entities)
      .where(sql`${entities.id} IN (SELECT value FROM json_each(${ids}))`);
    const stored = new Map(
      rows.map((row) => [`${row.entityType}:${row.id}`, row.contentHash]),
    );
    return targets.flatMap((target) => {
      const contentHash = stored.get(`${target.entityType}:${target.entityId}`);
      if (target.operation === "delete")
        return contentHash === undefined ? [target] : [];
      return contentHash === undefined ? [] : [{ ...target, contentHash }];
    });
  }

  public async getRuleMemo(
    input: GetProjectionRuleMemoInput,
  ): Promise<ProjectionRuleMemoValue | null> {
    const key = parseRuleMemoKey(input);
    const rows = await this.db
      .select()
      .from(projectionRuleMemos)
      .where(
        and(
          eq(projectionRuleMemos.ruleId, key.ruleId),
          eq(projectionRuleMemos.ruleVersion, key.ruleVersion),
          eq(projectionRuleMemos.inputFingerprint, key.inputFingerprint),
        ),
      )
      .limit(1);
    const memo = rows[0];
    if (!memo) return null;
    return {
      ...memo,
      writeIntents: z
        .array(ProjectionWriteIntentSchema)
        .parse(memo.writeIntents),
    };
  }
}

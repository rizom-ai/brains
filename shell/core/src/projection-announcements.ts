import type {
  ProjectionChangedTarget,
  ProjectionWaveRuleKey,
  UnannouncedProjectionRule,
} from "@brains/entity-service";
import type { JobInfo } from "@brains/job-queue";
import { getErrorMessage } from "@brains/utils/error";
import type { Logger } from "@brains/utils/logger";

export interface ProjectionAnnouncementStore {
  listUnannounced(
    rule?: ProjectionWaveRuleKey,
  ): Promise<UnannouncedProjectionRule[]>;
  markAnnounced(rule: ProjectionWaveRuleKey): Promise<void>;
}

export interface ProjectionAnnouncementDeps {
  store: ProjectionAnnouncementStore;
  /** Tell the brain of changed entities, and have them indexed. */
  reconcileTargets: (
    targets: readonly ProjectionChangedTarget[],
  ) => Promise<void>;
}

/**
 * Tell of what a rule changed, unless that was done. The mark goes after the
 * telling: whoever stops in between tells again, and nothing is left untold.
 */
export async function announceRule(
  deps: ProjectionAnnouncementDeps,
  rule: ProjectionWaveRuleKey,
): Promise<void> {
  const [unannounced] = await deps.store.listUnannounced(rule);
  if (unannounced) await announce(deps, unannounced);
}

/**
 * Tell of what rules changed whose job is over without having told it: its
 * process stopped and it is not run again. A job that is still to run or to
 * be retried tells it itself. A failure is logged and tried again next time.
 */
export async function announceLeftBehind(
  deps: ProjectionAnnouncementDeps & {
    getJobStatus: (jobId: string) => Promise<JobInfo | null>;
    logger: Logger;
  },
): Promise<void> {
  const unannounced = await deps.store.listUnannounced();
  await unannounced.reduce<Promise<void>>(async (previous, rule) => {
    await previous;
    try {
      const job = rule.jobId ? await deps.getJobStatus(rule.jobId) : null;
      if (job?.status === "pending" || job?.status === "processing") return;
      await announce(deps, rule);
    } catch (error) {
      deps.logger.error("Could not tell of what a projection rule changed", {
        waveId: rule.waveId,
        ruleId: rule.ruleId,
        error: getErrorMessage(error),
      });
    }
  }, Promise.resolve());
}

async function announce(
  { store, reconcileTargets }: ProjectionAnnouncementDeps,
  { waveId, ruleId, targets }: UnannouncedProjectionRule,
): Promise<void> {
  await reconcileTargets(targets);
  await store.markAnnounced({ waveId, ruleId });
}

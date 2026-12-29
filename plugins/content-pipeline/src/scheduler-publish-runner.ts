import type { QueueEntry } from "./queue-manager";
import type { ScheduledJob } from "@brains/sdk/internal/service-runtime";
import { PUBLISH_FAILED } from "./publish-executor";
import {
  announceUnrecordedFailures,
  executeWithProvider,
  settleInterruptedPublishes,
  type PublishDeps,
  type TurnOutcome,
} from "./scheduler-publish";
import type { ResolvedSchedulerConfig } from "./types/scheduler";

/** Interval for immediate processing (1 second) */
const IMMEDIATE_INTERVAL_MS = 1000;

/**
 * How often publishes a stopped process left under way are settled: as long
 * as such a publish is held for, so one is settled within two of these. A
 * failure that could not be recorded is recorded at the same pace.
 */
const SETTLE_INTERVAL_MS = 30_000;

export interface PublishScheduleRunnerDeps {
  config: ResolvedSchedulerConfig;
  getPublishDeps: () => PublishDeps;
  isRunning: () => boolean;
}

/**
 * Handles publish queue scheduling and execution.
 * ContentScheduler owns the public API and delegates queue processing here.
 */
export class PublishScheduleRunner {
  private readonly deps: PublishScheduleRunnerDeps;
  private publishJobs: Map<string, ScheduledJob> = new Map();
  private immediateIntervalJob: ScheduledJob | null = null;
  private settleIntervalJob: ScheduledJob | null = null;

  constructor(deps: PublishScheduleRunnerDeps) {
    this.deps = deps;
  }

  public start(): void {
    for (const [entityType, cronExpr] of Object.entries(this.entitySchedules)) {
      const job = this.deps.config.backend.scheduleCron(cronExpr, () =>
        this.processEntityType(entityType),
      );
      this.publishJobs.set(entityType, job);
    }

    this.immediateIntervalJob = this.deps.config.backend.scheduleInterval(
      IMMEDIATE_INTERVAL_MS,
      () => this.processUnscheduledTypes(),
    );
    // Not only at start: a process that starts beside a publishing one
    // cannot tell yet whether that one will finish.
    this.settleIntervalJob = this.deps.config.backend.scheduleInterval(
      SETTLE_INTERVAL_MS,
      () => this.settleInterrupted(),
    );
  }

  public async stop(): Promise<void> {
    const jobs = Array.from(this.publishJobs.values());
    this.publishJobs.clear();

    if (this.immediateIntervalJob) {
      jobs.push(this.immediateIntervalJob);
      this.immediateIntervalJob = null;
    }
    if (this.settleIntervalJob) {
      jobs.push(this.settleIntervalJob);
      this.settleIntervalJob = null;
    }

    await Promise.all(jobs.map((job) => job.stop()));
  }

  private async processEntityType(entityType: string): Promise<void> {
    if (!this.deps.isRunning()) return;

    try {
      await this.processFirst(this.deps.config.queueManager.ready(entityType));
    } catch (error) {
      this.deps.config.logger.error(
        `Scheduler error for ${entityType}:`,
        error,
      );
    }
  }

  private async processUnscheduledTypes(): Promise<void> {
    if (!this.deps.isRunning()) return;

    try {
      // An entry whose chosen time has come goes first, whatever its type's
      // schedule.
      const { queueManager } = this.deps.config;
      const due = await queueManager.due();
      const inTurn = (await queueManager.getQueuedEntityTypes())
        .filter((entityType) => !this.entitySchedules[entityType])
        .flatMap((entityType) => queueManager.ready(entityType));
      await this.processFirst([
        ...due,
        ...inTurn.filter((entry) => !due.includes(entry)),
      ]);
    } catch (error) {
      this.deps.config.logger.error(
        "Scheduler error for unscheduled types:",
        error,
      );
    }
  }

  private async settleInterrupted(): Promise<void> {
    if (!this.deps.isRunning()) return;

    try {
      const publishDeps = this.deps.getPublishDeps();
      await settleInterruptedPublishes(publishDeps);
      await announceUnrecordedFailures(
        this.deps.config.queueManager.unrecordedFailures(),
        publishDeps,
      );
    } catch (error) {
      this.deps.config.logger.error(
        "Scheduler error settling interrupted publishes:",
        error,
      );
    }
  }

  /**
   * Give the first of these its turn. One another publish is under way for
   * keeps waiting, and the turn goes to the entry behind it.
   */
  private async processFirst([entry, ...behind]: QueueEntry[]): Promise<void> {
    if (!entry || (await this.processEntry(entry)) === "ended") return;
    await this.processFirst(behind);
  }

  /**
   * An entry keeps its place while it is published, so one that stays queued
   * is still in the queue whatever becomes of its turn.
   */
  private async processEntry(entry: QueueEntry): Promise<TurnOutcome> {
    const { queueManager } = this.deps.config;
    const { entityType, entityId } = entry;
    const turn = queueManager.takeTurn(entityType, entityId);
    if (!turn) return "under-way";
    const outcome = await executeWithProvider(
      entry,
      this.deps.getPublishDeps(),
    ).catch((error: unknown) => {
      // Only a failure that could not be announced throws.
      queueManager.failTurn(entityType, entityId, PUBLISH_FAILED);
      throw error;
    });
    if (outcome === "ended")
      await queueManager.endTurn(entityType, entityId, turn);
    else queueManager.giveTurnBack(entityType, entityId, turn);
    return outcome;
  }

  private get entitySchedules(): Record<string, string> {
    return this.deps.config.entitySchedules;
  }
}

import type { ProjectionWaveReady } from "@brains/contracts";
import type {
  JobHandler,
  JobInfo,
  JobQueueEnqueueRequest,
} from "@brains/job-queue";
import type {
  ProjectionExecutionContext,
  ProjectionGraph,
  ProjectionInputContext,
  ProjectionRule,
} from "@brains/plugins";
import type { Logger } from "@brains/utils/logger";
import { announceLeftBehind } from "./projection-announcements";
import {
  ProjectionRuleJobHandler,
  type ProjectionRuleDiagnostic,
  type ProjectionRuleExecutionStore,
  type ProjectionRuleJobHandlerOptions,
} from "./projection-rule-job-handler";
import {
  PROJECTION_RULE_JOB_TYPE,
  ProjectionWaveScheduler,
  type ProjectionWaveQueue,
  type ProjectionWaveStore,
} from "./projection-wave-scheduler";

export type ProjectionRuntimeStore = ProjectionWaveStore &
  ProjectionRuleExecutionStore & {
    hasActiveProjectionBatch(): Promise<boolean>;
  };

export interface ProjectionRuntimeQueue extends ProjectionWaveQueue {
  enqueue(request: JobQueueEnqueueRequest): Promise<string>;
  registerHandler(type: string, handler: JobHandler, pluginId?: string): void;
  unregisterHandler(type: string): void;
}

export interface ProjectionRuntimeControls {
  now?: (() => number) | undefined;
  sweepIntervalMs?: number | undefined;
  scheduleSweep?:
    | ((intervalMs: number, sweep: () => Promise<void>) => () => void)
    | undefined;
  scheduleWakeup?:
    ((delayMs: number, wakeup: () => Promise<void>) => () => void) | undefined;
  onDiagnostic?:
    | ((diagnostic: ProjectionRuleDiagnostic) => void | Promise<void>)
    | undefined;
}

export interface ProjectionRuntimeOptions {
  store: ProjectionRuntimeStore;
  queue: ProjectionRuntimeQueue;
  setWakeup(wakeup: () => Promise<void>): () => void;
  graph: ProjectionGraph;
  rules: readonly ProjectionRule[];
  inputContext: ProjectionInputContext;
  executionContext: ProjectionExecutionContext;
  reconcileTargets: ProjectionRuleJobHandlerOptions["reconcileTargets"];
  beforeWaveCompletion: (summary: ProjectionWaveReady) => Promise<void>;
  logger: Logger;
  createWaveId: () => string;
  now: () => number;
  scheduleWakeup?: ProjectionRuntimeControls["scheduleWakeup"];
  onDiagnostic?: ProjectionRuntimeControls["onDiagnostic"];
  reconcileBatches?: (() => Promise<unknown>) | undefined;
  sweepIntervalMs?: number | undefined;
  scheduleSweep?: ProjectionRuntimeControls["scheduleSweep"];
  activationMode?: "scheduler" | "executor";
}

export interface ActiveProjectionRuntime {
  scheduler: ProjectionWaveScheduler;
  dispose(): Promise<void>;
}

/** Register the sole projection handler, attach durable-ingress wakeup, and recover. */
export async function activateProjectionRuntime(
  options: ProjectionRuntimeOptions,
): Promise<ActiveProjectionRuntime> {
  const scheduler = new ProjectionWaveScheduler({
    store: options.store,
    queue: options.queue,
    graph: options.graph,
    rules: options.rules,
    createWaveId: options.createWaveId,
    beforeWaveCompletion: options.beforeWaveCompletion,
    onScheduledWakeupError: (error): void =>
      options.logger.error("Scheduled projection wakeup failed", error),
    ...(options.scheduleWakeup && { scheduleWakeup: options.scheduleWakeup }),
    now: options.now,
  });
  const handler = new ProjectionRuleJobHandler({
    rules: options.rules,
    store: options.store,
    coordinator: scheduler,
    getJobStatus: (jobId): Promise<JobInfo | null> =>
      options.queue.getStatus(jobId),
    ...(options.onDiagnostic && { onDiagnostic: options.onDiagnostic }),
    inputContext: options.inputContext,
    executionContext: options.executionContext,
    reconcileTargets: options.reconcileTargets,
    graphFingerprint: scheduler.graphFingerprint,
    now: options.now,
  });

  options.queue.registerHandler(PROJECTION_RULE_JOB_TYPE, handler, "shell");
  let removeWakeup = (): void => {};
  let removeSweep = (): void => {};
  let activeSweep: Promise<void> | undefined;
  const wakeups = new Set<Promise<void>>();
  let closing: Promise<void> | undefined;
  const dispose = (): Promise<void> => {
    if (closing) return closing;
    // A wakeup may still be checking the durable batch gate, before it has
    // joined a sweep. Keep the handler installed until all three paths drain.
    closing = Promise.allSettled([
      ...wakeups,
      activeSweep,
      scheduler.dispose(),
    ]).then(() => options.queue.unregisterHandler(PROJECTION_RULE_JOB_TYPE));
    for (const remove of [removeSweep, removeWakeup]) {
      try {
        remove();
      } catch (error) {
        options.logger.warn("Failed to detach projection trigger", { error });
      }
    }
    return closing;
  };
  try {
    if (options.activationMode !== "executor") {
      const performSweep = async (recoverBatches: boolean): Promise<void> => {
        if (recoverBatches) await options.reconcileBatches?.();
        if (!closing)
          await announceLeftBehind({
            store: options.store,
            reconcileTargets: options.reconcileTargets,
            getJobStatus: (jobId) => options.queue.getStatus(jobId),
            logger: options.logger,
          });
        if (!closing) await scheduler.startNextWave();
      };
      const sweep = (recoverBatches: boolean): Promise<void> => {
        if (closing) return Promise.resolve();
        if (activeSweep) return activeSweep;
        const started = Promise.resolve().then(() =>
          performSweep(recoverBatches),
        );
        activeSweep = started;
        const clear = (): void => {
          if (activeSweep === started) activeSweep = undefined;
        };
        void started.then(clear, clear);
        return started;
      };
      const wakeup = async (): Promise<void> => {
        if (closing || activeSweep) return;
        const check = options.store
          .hasActiveProjectionBatch()
          .then(async (active) => {
            if (!active) await sweep(false);
          });
        wakeups.add(check);
        try {
          await check;
        } finally {
          wakeups.delete(check);
        }
      };
      removeWakeup = options.setWakeup(wakeup);
      await sweep(true);
      removeSweep = (options.scheduleSweep ?? scheduleIntervalSweep)(
        options.sweepIntervalMs ?? 1_000,
        async (): Promise<void> => {
          try {
            await sweep(true);
          } catch (error) {
            options.logger.error("Projection coordination sweep failed", error);
          }
        },
      );
    }
  } catch (error) {
    await dispose().catch((cleanupError: unknown) => {
      options.logger.warn("Projection rollback failed", { cleanupError });
    });
    throw error;
  }

  options.logger.debug("Projection runtime activated", {
    rules: options.rules.length,
    mode: options.activationMode ?? "scheduler",
  });
  return { scheduler, dispose };
}

function scheduleIntervalSweep(
  intervalMs: number,
  sweep: () => Promise<void>,
): () => void {
  const timer = setInterval(() => {
    void sweep();
  }, intervalMs);
  timer.unref();
  return (): void => clearInterval(timer);
}

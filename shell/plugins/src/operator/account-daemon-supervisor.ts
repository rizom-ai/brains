import type { Daemon, DaemonHealth } from "../manager/daemon-types";
import type { AccountInterfaceDaemonDefinition } from "../interface/interface-definition-contract";
import type { DaemonSupervision } from "../interface/daemon-restart";
import {
  superviseRun,
  type SupervisedRun,
  type SupervisedRunState,
} from "../interface/supervised-run";
import type {
  AccountSettingsRegistration,
  AccountSettingsRegistry,
  ConfiguredAccountSettings,
} from "./account-settings-registry";
import type { AnyAccountSettingsDefinition } from "./account-settings-definition-contract";

interface AccountTask {
  readonly account: ConfiguredAccountSettings<AnyAccountSettingsDefinition>;
  readonly run: SupervisedRun;
}

/** What a task counts as in the daemon's health; one still starting, nothing. */
function countedAs(
  state: SupervisedRunState,
): "ready" | "warning" | "error" | undefined {
  if (state.failure !== undefined) return "error";
  return state.status === "ready" || state.status === "warning"
    ? state.status
    : undefined;
}

/**
 * Owns one account task per stored principal and reconciles on settings
 * change. Once a task has been ready, a failure is logged and the task
 * restarted with backoff until it is stopped; a task that fails before it
 * was ever ready stays failed until its settings change.
 */
export function createAccountDaemon(
  definition: AccountInterfaceDaemonDefinition,
  registration: AccountSettingsRegistration,
  registry: AccountSettingsRegistry,
  supervision: DaemonSupervision,
): Daemon {
  let active = false;
  let lifecycleRevision = 0;
  let lastReconcileError: string | undefined;
  let unsubscribe: (() => void) | undefined;
  let reconcileTail: Promise<void> = Promise.resolve();
  const tasks = new Map<string, AccountTask>();

  const reconcile = (): Promise<void> => {
    const operation = reconcileTail
      .catch(() => undefined)
      .then(() => reconcileNow());
    reconcileTail = operation.then(
      () => {
        lastReconcileError = undefined;
      },
      (_error: unknown) => {
        lastReconcileError = "Account task reconciliation failed";
      },
    );
    return operation;
  };

  const reconcileNow = async (): Promise<void> => {
    if (!active) return;
    const currentLifecycle = lifecycleRevision;
    const configured = await registry.listConfigured(registration);
    if (currentLifecycle !== lifecycleRevision) return;
    const desired = new Map<string, number>(
      configured.map((account) => [account.id, account.revision]),
    );

    for (const [actorId, task] of tasks) {
      if (desired.get(actorId) !== task.account.revision) {
        await stopTask(actorId, task);
      }
    }
    if (currentLifecycle !== lifecycleRevision) return;
    for (const account of configured) {
      if (!tasks.has(account.id)) startTask(account);
    }
  };

  const startTask = (
    account: ConfiguredAccountSettings<AnyAccountSettingsDefinition>,
  ): void => {
    const run = superviseRun({
      subject: `Account-bound daemon "${definition.id}"`,
      run: (context) =>
        definition.run({
          ...context,
          account: Object.freeze({
            id: account.id,
            settings: account.settings,
          }),
        }),
      onFailure: (failure, restartInMs): void =>
        supervision.logger.error(
          restartInMs === undefined
            ? `Account-bound daemon "${definition.id}" task failed before it was ready`
            : `Account-bound daemon "${definition.id}" task failed; restarting in ${restartInMs}ms`,
          {
            daemon: definition.id,
            account: account.id,
            error: failure.message,
            ...(restartInMs === undefined ? {} : { restartInMs }),
          },
        ),
      supervision,
    });
    tasks.set(account.id, { account, run });
    // One account's failure is logged and keeps no other from starting.
    void run.start().catch(() => undefined);
  };

  const stopTask = async (
    actorId: string,
    task: AccountTask,
  ): Promise<void> => {
    if (tasks.get(actorId) !== task) return;
    tasks.delete(actorId);
    await task.run.stop();
  };

  return {
    async start(): Promise<void> {
      if (active) return;
      active = true;
      lifecycleRevision++;
      unsubscribe = registry.subscribe(registration, () => {
        void reconcile();
      });
      await reconcile();
    },

    async stop(): Promise<void> {
      if (!active && tasks.size === 0) return;
      active = false;
      lifecycleRevision++;
      unsubscribe?.();
      unsubscribe = undefined;
      await reconcileTail.catch(() => undefined);
      const current = [...tasks.entries()];
      await Promise.all(
        current.map(([actorId, task]) => stopTask(actorId, task)),
      );
    },

    healthCheck(): Promise<DaemonHealth> {
      const summary = { total: tasks.size, ready: 0, warning: 0, error: 0 };
      for (const task of tasks.values()) {
        const counted = countedAs(task.run.state());
        if (counted) summary[counted]++;
      }
      const status: DaemonHealth["status"] =
        lastReconcileError || summary.error > 0
          ? "error"
          : summary.warning > 0
            ? "warning"
            : "healthy";
      return Promise.resolve({
        status,
        message:
          lastReconcileError ??
          (summary.total === 0
            ? "No configured accounts"
            : `${summary.ready} of ${summary.total} account task(s) ready`),
        lastCheck: new Date(),
        details: summary,
      });
    },
  };
}

import type { Daemon, DaemonHealth } from "../manager/daemon-types";
import type {
  AnyInterfaceDaemonDefinition,
  InterfaceDaemonDefinition,
} from "./interface-definition-contract";
import { createAccountDaemon } from "../operator/account-daemon-supervisor";
import type {
  AccountSettingsRegistration,
  AccountSettingsRegistry,
} from "../operator/account-settings-registry";
import type { AnyAccountSettingsDefinition } from "../operator/account-settings-definition-contract";
import type { DaemonSupervision } from "./daemon-restart";
import { superviseRun, type SupervisedRunState } from "./supervised-run";

/** What a run's state says about the daemon's health. */
function healthOf(state: SupervisedRunState): Omit<DaemonHealth, "lastCheck"> {
  if (state.failure !== undefined) {
    return { status: "error", message: state.failure };
  }
  switch (state.status) {
    case "ready":
      return { status: "healthy", message: "Ready" };
    case "warning":
      return { status: "warning", message: state.warning };
    case "stopped":
      return { status: "unknown", message: "Stopped" };
    default:
      return { status: "unknown", message: "Waiting for readiness" };
  }
}

/**
 * Supervises one run-based daemon. `start` resolves once the run reports
 * ready and rejects if it fails first. Once a run has been ready, a failure is
 * logged and the run restarted with backoff until `stop`; health stays
 * `error` until a restarted run reports ready.
 */
export function createDeclarativeDaemon(
  definition: InterfaceDaemonDefinition,
  supervision: DaemonSupervision,
): Daemon {
  const run = superviseRun({
    subject: `Daemon "${definition.id}"`,
    run: (context) => definition.run(context),
    onFailure: (failure, restartInMs): void => {
      // A failed start is reported by whoever asked for it.
      if (restartInMs === undefined) return;
      supervision.logger.error(
        `Daemon "${definition.id}" failed; restarting in ${restartInMs}ms`,
        { daemon: definition.id, error: failure.message, restartInMs },
      );
    },
    supervision,
  });
  return {
    start: () => run.start(),
    stop: () => run.stop(),
    healthCheck: () =>
      Promise.resolve({ ...healthOf(run.state()), lastCheck: new Date() }),
  };
}

/**
 * The daemon a declared definition runs as: one of its own, or, bound to
 * accounts, one task per stored account of the account settings its owner
 * attached. `owner` names the owner in a refusal, as `Interface "chat"`.
 */
export function declaredDaemon(input: {
  readonly owner: string;
  readonly daemon: AnyInterfaceDaemonDefinition;
  readonly attached: AnyAccountSettingsDefinition | undefined;
  readonly registration: AccountSettingsRegistration | undefined;
  readonly accountSettings: AccountSettingsRegistry;
  /** Where a daemon that fails and restarts is reported. */
  readonly logger: DaemonSupervision["logger"];
}): Daemon {
  const { owner, daemon } = input;
  const supervision: DaemonSupervision = { logger: input.logger };
  if (!daemon.forAccounts) return createDeclarativeDaemon(daemon, supervision);
  if (daemon.forAccounts !== input.attached) {
    throw new Error(
      `${owner} account-bound daemon "${daemon.id}" must reference its attached account settings`,
    );
  }
  if (!input.registration) {
    throw new Error(
      `${owner} account-bound daemon "${daemon.id}" has no registered account settings`,
    );
  }
  return createAccountDaemon(
    daemon,
    input.registration,
    input.accountSettings,
    supervision,
  );
}

import { toError } from "@brains/utils/error";
import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import {
  createRestartBackoff,
  daemonTimers,
  withDaemonTimeout,
  type DaemonSupervision,
} from "./daemon-restart";
import type { InterfaceDaemonHealth } from "./interface-definition-contract";

const READINESS_TIMEOUT_MS = 30_000;
const SHUTDOWN_TIMEOUT_MS = 10_000;

export type SupervisedRunStatus =
  "stopped" | "starting" | "ready" | "warning" | "error" | "restarting";

const supervisedRunMachine: StateMachine<
  SupervisedRunStatus,
  "start" | "ready" | "warn" | "fail" | "restart" | "stop"
> = defineStateMachine({
  name: "supervised run",
  initial: ["stopped"],
  states: ["stopped", "starting", "ready", "warning", "error", "restarting"],
  steps: {
    /** For the first time, or once the wait after a failure is over. */
    start: { from: ["stopped", "restarting"], to: "starting" },
    ready: { from: ["starting", "ready", "warning"], to: "ready" },
    warn: { from: ["starting", "ready", "warning"], to: "warning" },
    /** It failed before it was ever ready, or its time to be ready ran out. */
    fail: { from: ["starting", "ready", "warning", "error"], to: "error" },
    /** A run that was ready before is started again after a wait. */
    restart: {
      from: ["starting", "ready", "warning", "error"],
      to: "restarting",
    },
    stop: {
      from: ["starting", "ready", "warning", "error", "restarting"],
      to: "stopped",
    },
  },
});

/** Where a run is. `failure` stays until a run after it reports ready. */
export interface SupervisedRunState {
  readonly status: SupervisedRunStatus;
  readonly failure?: string | undefined;
  readonly warning?: string | undefined;
}

export interface SupervisedRun {
  state(): SupervisedRunState;
  /**
   * Resolves once the run reports ready and rejects if it fails first. Does
   * nothing while started; one that failed to start is started anew.
   */
  start(): Promise<void>;
  /** Resolves once the run has ended, or has had its time to. */
  stop(): Promise<void>;
}

/**
 * Runs one task until it is stopped. Once the task has been ready, a failure
 * is followed by a restart with backoff; one that fails before that stays
 * failed. `subject` names it in errors, as `Daemon "events"`.
 */
export function superviseRun(options: {
  readonly subject: string;
  run(context: {
    readonly signal: AbortSignal;
    readonly health: InterfaceDaemonHealth;
  }): Promise<void>;
  /** `restartInMs` is absent when the failure is final. */
  onFailure(failure: Error, restartInMs: number | undefined): void;
  readonly supervision: DaemonSupervision;
}): SupervisedRun {
  const { subject, supervision } = options;
  const timers = daemonTimers(supervision);
  const backoff = createRestartBackoff(supervision.random);
  let state: SupervisedRunState = { status: "stopped" };
  const step = (
    taken: keyof typeof supervisedRunMachine.steps,
    detail: Omit<SupervisedRunState, "status"> = {},
  ): void => {
    state = {
      status: supervisedRunMachine.take(state.status, taken),
      ...detail,
    };
  };

  /** Aborted by `stop`, which nothing that belongs to it outlives. */
  let lifetime = new AbortController();
  /** The current run, settled whichever way it ends. */
  let current: Promise<void> = Promise.resolve();
  let cancelRestart: (() => void) | undefined;
  /** Whether a run reported ready since `start`, which makes failures restart. */
  let everReady = false;

  const launch = (owner: AbortController): Promise<void> => {
    step("start", { failure: state.failure });
    const controller = new AbortController();
    const readiness = Promise.withResolvers<void>();
    let timedOut: Error | undefined;
    const cancelReadinessTimeout = timers.schedule(() => {
      timedOut = new Error(
        `${subject} did not report readiness within ${READINESS_TIMEOUT_MS}ms`,
      );
      step("fail", { failure: timedOut.message });
      readiness.reject(timedOut);
      controller.abort();
    }, READINESS_TIMEOUT_MS);
    // A run that ignores its signal never settles; its time to be ready is over.
    const abort = (): void => {
      cancelReadinessTimeout();
      controller.abort();
    };
    owner.signal.addEventListener("abort", abort, { once: true });

    const settled = (error: Error | undefined): void => {
      cancelReadinessTimeout();
      owner.signal.removeEventListener("abort", abort);
      if (owner.signal.aborted) {
        readiness.reject(new Error(`${subject} stopped before it was ready`));
        return;
      }
      const failure =
        timedOut ??
        error ??
        new Error(`${subject} stopped before it was aborted`);
      // Whatever the failed run left listening on its signal lets go now.
      controller.abort();
      step(everReady ? "restart" : "fail", { failure: failure.message });
      readiness.reject(failure);
      if (!everReady) {
        options.onFailure(failure, undefined);
        return;
      }
      const restartInMs = backoff.next();
      options.onFailure(failure, restartInMs);
      cancelRestart = timers.schedule(() => {
        cancelRestart = undefined;
        launch(owner).catch(() => undefined);
      }, restartInMs);
    };

    current = Promise.resolve()
      .then(() =>
        options.run({
          signal: controller.signal,
          health: {
            ready(): void {
              if (controller.signal.aborted) return;
              cancelReadinessTimeout();
              everReady = true;
              backoff.reset();
              step("ready");
              readiness.resolve();
            },
            warning(message): void {
              if (controller.signal.aborted) return;
              step("warn", { warning: message });
            },
          },
        }),
      )
      .then(
        () => settled(undefined),
        (error: unknown) => settled(toError(error)),
      );
    return readiness.promise;
  };

  const stop = async (): Promise<void> => {
    if (state.status === "stopped") return;
    step("stop", { failure: state.failure });
    const stopped = state;
    cancelRestart?.();
    cancelRestart = undefined;
    lifetime.abort();
    const late = `${subject} did not stop within ${SHUTDOWN_TIMEOUT_MS}ms`;
    await withDaemonTimeout(current, timers, SHUTDOWN_TIMEOUT_MS, late).catch(
      () => {
        // It may have been started again while this run would not end.
        if (state === stopped) state = { status: "stopped", failure: late };
      },
    );
  };

  return {
    state: () => state,

    async start(): Promise<void> {
      // A run whose time to be ready ran out may not have ended yet.
      if (state.status === "error") await stop();
      if (state.status !== "stopped") return;
      lifetime = new AbortController();
      everReady = false;
      backoff.reset();
      await launch(lifetime);
    },

    stop,
  };
}

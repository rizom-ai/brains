import { spawn, type SpawnOptions } from "node:child_process";
import {
  GIT_BROKER_CHECKOUT_ENV,
  GIT_BROKER_SOCKET_ENV,
} from "@brains/directory-sync/broker-paths";
import { MATRIX_DEVICES_SOCKET_ENV } from "@brains/matrix-server/device-paths";
import type { CommandResult } from "./command-result";
import {
  MatrixDevicesSupervisor,
  type MatrixDevicesSpec,
} from "./matrix-devices-supervisor";
import { peerEventMessageSchema } from "./peer-event-message";
import type { SupervisorClock, SupervisorTimer } from "./supervisor-clock";
import {
  hadBeenReady,
  supervisedChildMachine,
  supervisorMachine,
  type SupervisedChildState,
} from "./supervisor-machines";
import { supervisorConclusion } from "./shutdown-sequence";
import {
  runtimeSignalProcess,
  type SignalProcess,
  type SpawnBunRunnerDependencies,
  type SpawnedProcess,
  type SpawnImpl,
} from "./spawn-bun-runner";
import {
  brokerReplacementStep,
  isProcessGroupAbsent,
} from "./broker-group-policy";
import {
  attemptsWithinWindow,
  isRestartBudgetExhausted,
  restartDelayMs,
} from "./worker-restart-policy";

export type BrainChildRole = "web" | "worker";

/**
 * Every process this supervisor owns. `git-broker` is not a Brain role — it
 * boots no shell and serves no traffic; it owns the managed checkout so web and
 * worker never execute Git themselves. `matrix-devices` runs the devices on
 * people's Matrix accounts, and is no Brain role either.
 */
export type SupervisedChildRole =
  BrainChildRole | "git-broker" | "matrix-devices";

/**
 * Every role `brain start` is started in by its supervisor: the supervised
 * ones, and `migrate`, which runs the migrations once and exits before any
 * of them starts.
 */
export type BrainStartChildRole =
  Exclude<SupervisedChildRole, "matrix-devices"> | "migrate";

/**
 * Present only for a Brain with Git configured. Its absence is what makes a
 * Brain without Git start no broker.
 */
export interface GitBrokerSpec {
  /** Handed to every role; the broker binds it, the app roles connect to it. */
  readonly socketPath: string;
  /** Absolute path the broker resolved from this Brain's configuration. */
  readonly checkoutPath: string;
  /** Lightweight broker-only bundle; falls back to the Brain entrypoint in tests. */
  readonly entrypointPath?: string | undefined;
}

/**
 * The streams `brain start` gives a child.
 *
 * Outside stdio mode every child shares the supervisor's. In stdio mode the
 * web child hosts the transport and keeps stdin and stdout to itself. Every
 * other child gets no stdin, so it cannot take a request meant for the
 * transport, and has its stdout joined to the supervisor's stderr, so nothing
 * it or a library it loads prints can land between two protocol messages.
 */
export function childStdio(
  role: SupervisedChildRole | "migrate",
  stdioProtocol: boolean,
): NonNullable<SpawnOptions["stdio"]> {
  if (role === "migrate") {
    return stdioProtocol ? ["ignore", 2, 2] : "inherit";
  }
  return stdioProtocol && role !== "web"
    ? ["ignore", 2, 2, "ipc"]
    : ["inherit", "inherit", "inherit", "ipc"];
}

// Defined by the package that consumes it, so the supervisor and the roles
// cannot disagree about the names of the handoff.
export { GIT_BROKER_CHECKOUT_ENV, GIT_BROKER_SOCKET_ENV };
export type { MatrixDevicesSpec, SupervisorClock };
type WorkerHeartbeatTimer = ReturnType<typeof setInterval> | number;

export const WORKER_HEARTBEAT_INTERVAL_MS = 5_000;
const MISSED_WORKER_HEARTBEATS_BEFORE_RESTART = 3;

/** How the old owner's group is proven gone before a replacement may start. */
export const BROKER_GROUP_PROBE_INTERVAL_MS = 500;
export const BROKER_GROUP_PROBE_ATTEMPTS = 20;

export interface WorkerHeartbeatClock {
  setInterval(callback: () => void, intervalMs: number): WorkerHeartbeatTimer;
  clearInterval(handle: WorkerHeartbeatTimer): void;
}

export interface ProcessSupervisorDependencies extends SpawnBunRunnerDependencies {
  argv?: readonly string[];
  entrypointPath?: string;
  clock?: SupervisorClock;
  startupTimeoutMs?: number;
  shutdownGraceMs?: number;
  workerRestartBaseMs?: number;
  workerRestartBudget?: number;
  workerRestartWindowMs?: number;
  workerHeartbeatIntervalMs?: number;
  brokerGroupProbeIntervalMs?: number;
  brokerGroupProbeAttempts?: number;
  reportIncident?: (incident: Record<string, unknown>) => void;
  reportReady?: (role: SupervisedChildRole) => void;
  gitBroker?: GitBrokerSpec;
  /** Present only for a brain with devices on its people's Matrix accounts. */
  matrixDevices?: MatrixDevicesSpec | undefined;
  /**
   * The brain serves MCP over stdio: stdin and stdout belong to the web
   * child, and nothing else may write to stdout (see `childStdio`).
   */
  stdioProtocol?: boolean;
}

const defaultClock: SupervisorClock = {
  now: Date.now,
  setTimeout: (callback, delayMs) => setTimeout(callback, delayMs),
  clearTimeout: (handle) => clearTimeout(handle),
};

const defaultWorkerHeartbeatClock: WorkerHeartbeatClock = {
  setInterval: (callback, intervalMs) => setInterval(callback, intervalMs),
  clearInterval: (handle) => clearInterval(handle),
};

export function startWorkerHeartbeat(
  sendHeartbeat: () => void,
  clock: WorkerHeartbeatClock = defaultWorkerHeartbeatClock,
): () => void {
  const timer = clock.setInterval(sendHeartbeat, WORKER_HEARTBEAT_INTERVAL_MS);
  return (): void => clock.clearInterval(timer);
}

export function parseBrainChildRole(
  argv: readonly string[],
): BrainStartChildRole | undefined {
  const childArg = argv.find((arg) => arg.startsWith("--child="));
  if (!childArg) return undefined;

  const role = childArg.slice("--child=".length);
  if (
    role === "web" ||
    role === "worker" ||
    role === "git-broker" ||
    role === "migrate"
  )
    return role;
  throw new Error(`Invalid internal Brain child role "${role}"`);
}

function hasMessageType(value: unknown, type: string): boolean {
  return (
    typeof value === "object" &&
    value !== null &&
    "type" in value &&
    value.type === type
  );
}

/**
 * Why the runtime fails when its checkout owner exits.
 *
 * Only an owner that never became ready, or one exiting while the runtime is
 * already stopping, ends up here. A ready owner that exits is replaced once its
 * process group is proven gone; when that cannot be proven, the runtime fails
 * for external cleanup instead (`replaceBrokerWhenGroupIsGone`).
 */
function brokerExitResult(
  left: SupervisedChildState,
  code: number | null,
): CommandResult {
  if (left === "late") {
    return {
      success: false,
      message: "Brain git broker missed its ready deadline",
      exitCode: 1,
    };
  }
  if (left !== "ready") {
    return {
      success: false,
      message: "Brain git broker exited before it was ready",
      exitCode: code ?? 1,
    };
  }
  return {
    success: false,
    message: `Brain git broker exited with code ${code}`,
    exitCode: code ?? 1,
  };
}

function webExitResult(
  left: SupervisedChildState,
  code: number | null,
): CommandResult {
  if (left === "late") {
    return {
      success: false,
      message: "Brain web child missed its runtime-ready deadline",
      exitCode: 1,
    };
  }
  if (left !== "ready") {
    return {
      success: false,
      message: "Brain web child exited before runtime-ready",
      exitCode: code ?? 1,
    };
  }
  if (code === 0) {
    return { success: true };
  }
  return {
    success: false,
    message: `Brain web child exited with code ${code}`,
    exitCode: code ?? 1,
  };
}

interface RuntimeSupervisorOptions {
  cwd: string;
  entrypointPath: string;
  spawnImpl: SpawnImpl;
  processImpl: SignalProcess;
  clock: SupervisorClock;
  startupTimeoutMs: number;
  shutdownGraceMs: number;
  workerRestartBaseMs: number;
  workerRestartBudget: number;
  workerRestartWindowMs: number;
  workerHeartbeatIntervalMs: number;
  brokerGroupProbeIntervalMs: number;
  brokerGroupProbeAttempts: number;
  reportIncident: (incident: Record<string, unknown>) => void;
  reportReady: (role: SupervisedChildRole) => void;
  gitBroker: GitBrokerSpec | undefined;
  matrixDevices: MatrixDevicesSpec | undefined;
  stdioProtocol: boolean;
}

type ManagedRole = Exclude<SupervisedChildRole, "matrix-devices">;

interface ManagedChild {
  readonly role: ManagedRole;
  readonly process: SpawnedProcess;
  state: SupervisedChildState;
  startupTimer: SupervisorTimer | undefined;
  heartbeatTimer: SupervisorTimer | undefined;
  handleMessage(message: unknown): void;
}

/** The runtime's state, with what belongs to it. */
type RuntimePhase =
  | { readonly state: "running" }
  | {
      readonly state: "restarting-models";
      /** Fails the runtime when web and worker have not stopped by then. */
      readonly deadline: SupervisorTimer;
    }
  | {
      readonly state: "draining";
      readonly signal: "SIGINT" | "SIGTERM";
      /** What ended the runtime; none when it was asked to stop. */
      readonly result: CommandResult | undefined;
    }
  | { readonly state: "settled" };

function isAlive(child: ManagedChild | undefined): child is ManagedChild {
  return child !== undefined && child.state !== "closed";
}

/** Take a child's step, if it may; false when it may not. */
function stepChild(
  child: ManagedChild,
  step: keyof typeof supervisedChildMachine.steps,
): boolean {
  const next = supervisedChildMachine.next(child.state, step);
  if (next === undefined) return false;
  child.state = next;
  return true;
}

function runRuntimeSupervisor(
  options: RuntimeSupervisorOptions,
): Promise<CommandResult> {
  return new Promise((resolve) => {
    let phase: RuntimePhase = { state: "running" };
    /** Enter a phase, if the runtime may; false when it may not. */
    const enter = (
      step: keyof typeof supervisorMachine.steps,
      next: RuntimePhase,
    ): boolean => {
      if (supervisorMachine.next(phase.state, step) !== next.state)
        return false;
      if (phase.state === "restarting-models")
        options.clock.clearTimeout(phase.deadline);
      phase = next;
      return true;
    };
    /** Whether the runtime is ending, so that nothing starts any more. */
    const isEnding = (): boolean =>
      phase.state === "draining" || phase.state === "settled";
    let broker: ManagedChild | undefined;
    let web: ManagedChild | undefined;
    let worker: ManagedChild | undefined;
    let forceKillTimer: SupervisorTimer | undefined;
    let workerRestartTimer: SupervisorTimer | undefined;
    /** Waits to probe an ended broker's group again, or to replace it. */
    let brokerTimer: SupervisorTimer | undefined;
    const brokerReplacements: number[] = [];
    let consecutiveWorkerFailures = 0;
    const workerAttempts: number[] = [];
    /** What the parent hands every role: its environment, and who listens where. */
    const childEnv: NodeJS.ProcessEnv = {
      ...options.processImpl.env,
      ...(options.gitBroker && {
        [GIT_BROKER_SOCKET_ENV]: options.gitBroker.socketPath,
        [GIT_BROKER_CHECKOUT_ENV]: options.gitBroker.checkoutPath,
      }),
      ...(options.matrixDevices && {
        [MATRIX_DEVICES_SOCKET_ENV]: options.matrixDevices.socketPath,
      }),
    };
    const devices =
      options.matrixDevices &&
      new MatrixDevicesSupervisor({
        spec: options.matrixDevices,
        cwd: options.cwd,
        env: childEnv,
        stdio: childStdio("matrix-devices", options.stdioProtocol),
        spawnImpl: options.spawnImpl,
        clock: options.clock,
        startupTimeoutMs: options.startupTimeoutMs,
        reportIncident: options.reportIncident,
        reportReady: (): void => options.reportReady("matrix-devices"),
        onStopped: (): void => maybeFinish(),
      });

    const activeChildren = (): ManagedChild[] =>
      [broker, web, worker].filter(isAlive);

    const clearChildTimers = (child: ManagedChild): void => {
      if (child.startupTimer !== undefined) {
        options.clock.clearTimeout(child.startupTimer);
        child.startupTimer = undefined;
      }
      if (child.heartbeatTimer !== undefined) {
        options.clock.clearTimeout(child.heartbeatTimer);
        child.heartbeatTimer = undefined;
      }
    };

    const cancelRestarts = (): void => {
      if (workerRestartTimer !== undefined) {
        options.clock.clearTimeout(workerRestartTimer);
        workerRestartTimer = undefined;
      }
      if (brokerTimer !== undefined) {
        options.clock.clearTimeout(brokerTimer);
        brokerTimer = undefined;
      }
    };

    const cleanup = (): void => {
      options.processImpl.removeListener("SIGINT", handleSigint);
      options.processImpl.removeListener("SIGTERM", handleSigterm);
      options.processImpl.removeListener("exit", handleParentExit);
      if (forceKillTimer !== undefined) {
        options.clock.clearTimeout(forceKillTimer);
      }
      cancelRestarts();
      devices?.prepareToStop();
      if (broker) clearChildTimers(broker);
      if (web) clearChildTimers(web);
      if (worker) clearChildTimers(worker);
    };

    const finish = (result: CommandResult): void => {
      if (!enter("settle", { state: "settled" })) return;
      cleanup();
      resolve(result);
    };

    const signalChild = (
      child: ManagedChild | undefined,
      signal: NodeJS.Signals,
    ): void => {
      if (!child) return;
      try {
        // The broker's Git children inherit its process group, so the group is
        // what has to stop — and the leader's own exit says nothing about the
        // rest of it. A broker that exits while a Git child survives is exactly
        // the state no replacement may ever start into, so the group is still
        // signalled when there is no leader left to receive it.
        if (child.role === "git-broker" && child.process.pid !== undefined) {
          options.processImpl.kill(-child.process.pid, signal);
          return;
        }
        if (!isAlive(child) || child.process.exitCode !== null) return;
        child.process.kill(signal);
      } catch {
        // The child won the race and has already exited.
      }
    };

    const armWorkerHeartbeatWatchdog = (child: ManagedChild): void => {
      if (child.role !== "worker" || child.state !== "ready" || isEnding()) {
        return;
      }
      if (child.heartbeatTimer !== undefined) {
        options.clock.clearTimeout(child.heartbeatTimer);
      }
      child.heartbeatTimer = options.clock.setTimeout(() => {
        child.heartbeatTimer = undefined;
        if (isEnding() || !stepChild(child, "fallSilent")) return;
        options.reportIncident({
          type: "worker-heartbeat-timeout",
          missedBeats: MISSED_WORKER_HEARTBEATS_BEFORE_RESTART,
          intervalMs: options.workerHeartbeatIntervalMs,
        });
        signalChild(child, "SIGKILL");
      }, options.workerHeartbeatIntervalMs * MISSED_WORKER_HEARTBEATS_BEFORE_RESTART);
    };

    /**
     * Replace the owner only after proving the old group absent.
     *
     * A ready owner that exits was not asked to — it crashed — and the roles it
     * served keep running while it is replaced. But a surviving Git child of
     * the old broker can still be writing to the checkout. Starting a second
     * owner beside it would put two writers on one repository, which is the
     * failure this whole design exists to remove — so unproven absence fails
     * the entire runtime for external cleanup instead. Once it is proven, a
     * broker that keeps crashing is replaced ever later, like the worker.
     */
    const replaceBrokerWhenGroupIsGone = (pid: number, attempt = 1): void => {
      if (isEnding()) return;

      const step = brokerReplacementStep(
        isProcessGroupAbsent(
          (target, signal) => options.processImpl.kill(target, signal),
          pid,
        ),
        attempt,
        options.brokerGroupProbeAttempts,
      );

      if (step.kind === "replace") {
        options.reportIncident({
          type: "git-broker-group-absent",
          attempts: attempt,
        });
        broker = undefined;
        scheduleBroker();
        return;
      }

      if (step.kind === "give-up") {
        options.reportIncident({
          type: "git-broker-group-absence-unproven",
          attempts: attempt,
        });
        failRuntime({
          success: false,
          message:
            "Brain git broker process group could not be proven gone; the runtime is exiting for external cleanup",
          exitCode: 1,
        });
        return;
      }

      brokerTimer = options.clock.setTimeout(() => {
        brokerTimer = undefined;
        replaceBrokerWhenGroupIsGone(pid, attempt + 1);
      }, options.brokerGroupProbeIntervalMs);
    };

    /**
     * Start the next broker. Becoming ready is no proof it will last, so what
     * counts is how many were replaced within the window.
     */
    const scheduleBroker = (): void => {
      const recent = attemptsWithinWindow(
        brokerReplacements,
        options.clock.now(),
        options.workerRestartWindowMs,
      );
      brokerReplacements.splice(0, brokerReplacements.length, ...recent);
      if (
        isRestartBudgetExhausted(recent.length, options.workerRestartBudget)
      ) {
        options.reportIncident({
          type: "git-broker-supervision-exhausted",
          attempts: recent.length,
          windowMs: options.workerRestartWindowMs,
        });
        failRuntime({
          success: false,
          message: `Brain git broker restart budget exhausted after ${recent.length} attempts`,
          exitCode: 1,
        });
        return;
      }
      const replace = (): void => {
        brokerTimer = undefined;
        brokerReplacements.push(options.clock.now());
        spawnChild("git-broker");
      };
      const delayMs = restartDelayMs(
        recent.length,
        options.workerRestartBaseMs,
      );
      if (delayMs === 0) replace();
      else brokerTimer = options.clock.setTimeout(replace, delayMs);
    };

    const maybeFinish = (): void => {
      const conclusion = supervisorConclusion(
        activeChildren().length + (devices?.running ? 1 : 0),
        phase.state === "draining" ? phase.result : undefined,
        phase.state === "draining",
      );
      if (conclusion.kind === "resolve") finish(conclusion.result);
    };

    /**
     * A child the runtime needs exited without being asked to.
     *
     * The first such exit names the outcome; later ones are consequences of
     * the shutdown it started, which is why an already-requested shutdown
     * leaves the recorded result alone.
     */
    const failRuntime = (result: CommandResult): void => {
      if (!isEnding()) requestParentShutdown("SIGTERM", result);
    };

    /**
     * Stop the roles, and only then the owner they were using.
     *
     * Signalling in order is not enough: a role that has been signalled can
     * still be finishing a Git request, and taking the socket away then is
     * exactly the loss the ordering exists to prevent. So the broker is
     * signalled once web and worker have actually exited — or once the grace
     * deadline says a role is never going to. The Matrix devices stop with
     * the owner: a role may still be sending through them until then.
     */
    const requestChildrenShutdown = (signal: "SIGINT" | "SIGTERM"): void => {
      signalChild(worker, signal);
      signalChild(web, signal);
      stopOwnersWhenRolesAreGone();
      forceKillTimer ??= options.clock.setTimeout(() => {
        signalChild(worker, "SIGKILL");
        signalChild(web, "SIGKILL");
        // Waiting on a role that will not exit would keep the whole runtime
        // up forever, so the owner stops regardless at this point.
        signalChild(broker, signal);
        signalChild(broker, "SIGKILL");
        devices?.signal("SIGKILL");
      }, options.shutdownGraceMs);
    };

    const stopOwnersWhenRolesAreGone = (): void => {
      if (phase.state !== "draining") return;
      if ([web, worker].some(isAlive)) return;
      signalChild(broker, phase.signal);
      devices?.signal(phase.signal);
    };

    const requestParentShutdown = (
      signal: "SIGINT" | "SIGTERM",
      failure?: CommandResult,
    ): void => {
      const result = phase.state === "draining" ? phase.result : failure;
      if (!enter("drain", { state: "draining", signal, result })) return;
      devices?.prepareToStop();
      cancelRestarts();
      requestChildrenShutdown(signal);
      maybeFinish();
    };

    const scheduleWorker = (): void => {
      if (
        isEnding() ||
        web?.state !== "ready" ||
        isAlive(worker) ||
        workerRestartTimer !== undefined
      ) {
        return;
      }

      const now = options.clock.now();
      const recent = attemptsWithinWindow(
        workerAttempts,
        now,
        options.workerRestartWindowMs,
      );
      workerAttempts.length = 0;
      workerAttempts.push(...recent);

      if (
        isRestartBudgetExhausted(
          workerAttempts.length,
          options.workerRestartBudget,
        )
      ) {
        options.reportIncident({
          type: "worker-supervision-exhausted",
          attempts: workerAttempts.length,
          windowMs: options.workerRestartWindowMs,
        });
        failRuntime({
          success: false,
          message: `Brain worker restart budget exhausted after ${workerAttempts.length} attempts`,
          exitCode: 1,
        });
        return;
      }

      const delayMs = restartDelayMs(
        consecutiveWorkerFailures,
        options.workerRestartBaseMs,
      );
      if (delayMs === 0) {
        spawnChild("worker");
        return;
      }
      workerRestartTimer = options.clock.setTimeout(() => {
        workerRestartTimer = undefined;
        spawnChild("worker");
      }, delayMs);
    };

    const handleChildClose = (
      child: ManagedChild,
      code: number | null,
      signal: NodeJS.Signals | null,
    ): void => {
      const left = child.state;
      if (!stepChild(child, "close")) return;
      clearChildTimers(child);
      child.process.removeListener("message", child.handleMessage);

      // A role exiting may be the last thing the owner was waiting for.
      if (child.role !== "git-broker") stopOwnersWhenRolesAreGone();

      if (child.role === "git-broker") {
        if (!isEnding()) {
          options.reportIncident({
            type: "git-broker-exited",
            code,
            signal,
            ready: left === "ready",
          });
        }
        // A broker that never became ready has nothing to replace: the roles
        // that need it were never started, and the runtime is misassembled.
        const pid = child.process.pid;
        if (!isEnding() && left === "ready" && pid !== undefined) {
          replaceBrokerWhenGroupIsGone(pid);
          return;
        }
        failRuntime(brokerExitResult(left, code));
        maybeFinish();
        return;
      }

      // Keep the Git owner alive. No replacement may touch the index until
      // both roles have finished draining, including in-flight writes.
      if (phase.state === "restarting-models") {
        if (code !== 0) {
          failRuntime({
            success: false,
            exitCode: 1,
            message: `Brain ${child.role} did not stop cleanly during model restart`,
          });
        } else if (!isAlive(web) && !isAlive(worker)) {
          enter("resume", { state: "running" });
          web = undefined;
          worker = undefined;
          workerAttempts.length = 0;
          consecutiveWorkerFailures = 0;
          // If the broker is also being replaced its ready event starts web.
          if (!options.gitBroker || broker?.state === "ready")
            spawnChild("web");
        }
        return;
      }
      if (child.role === "web") {
        failRuntime(webExitResult(left, code));
        maybeFinish();
        return;
      }

      if (isEnding()) {
        maybeFinish();
        return;
      }

      consecutiveWorkerFailures += 1;
      options.reportIncident({
        type: "worker-exited",
        code,
        signal,
        ready: hadBeenReady(left),
      });
      scheduleWorker();
    };

    const spawnChild = (role: ManagedRole): void => {
      if (isEnding()) return;
      if (role === "worker") workerAttempts.push(options.clock.now());

      const brokerEntrypoint =
        role === "git-broker" ? options.gitBroker?.entrypointPath : undefined;
      const childProcess = options.spawnImpl(
        "bun",
        brokerEntrypoint
          ? [brokerEntrypoint]
          : [options.entrypointPath, "start", `--child=${role}`],
        {
          cwd: options.cwd,
          stdio: childStdio(role, options.stdioProtocol),
          // The broker leads its own process group so its Git children can be
          // terminated as a unit without touching web or worker.
          detached: role === "git-broker",
          env: childEnv,
        } satisfies SpawnOptions,
      );
      const child: ManagedChild = {
        role,
        process: childProcess,
        state: "starting",
        startupTimer: undefined,
        heartbeatTimer: undefined,
        handleMessage: () => {},
      };
      if (role === "git-broker") broker = child;
      else if (role === "web") web = child;
      else worker = child;

      child.handleMessage = (message: unknown): void => {
        if (!isAlive(child)) return;
        // The app roles share one database but not one message bus: each
        // tells the other what it changed, so caches follow either's writes.
        if (role !== "git-broker" && hasMessageType(message, "peer-event")) {
          const relayed = peerEventMessageSchema.safeParse(message);
          const peer = role === "web" ? worker : web;
          if (relayed.success && isAlive(peer)) {
            peer.process.send?.(relayed.data);
          }
          return;
        }
        if (role === "git-broker" && hasMessageType(message, "broker-ready")) {
          if (!stepChild(child, "becomeReady")) return;
          clearChildTimers(child);
          options.reportReady(role);
          // Only now may a Git-capable role start: there is no app-process
          // fallback for it to fall back to. A replacement owner does not
          // restart the roles that outlived the one it replaced — leaving them
          // running is the whole point of a proven-safe replacement.
          if (web === undefined) spawnChild("web");
          return;
        }
        if (
          role === "web" &&
          child.state === "ready" &&
          phase.state === "running" &&
          hasMessageType(message, "restart-models")
        ) {
          enter("restartModels", {
            state: "restarting-models",
            deadline: options.clock.setTimeout(
              () =>
                failRuntime({
                  success: false,
                  exitCode: 1,
                  message: "Timed out waiting for a clean model restart",
                }),
              options.startupTimeoutMs + options.shutdownGraceMs,
            ),
          });
          if (workerRestartTimer !== undefined) {
            options.clock.clearTimeout(workerRestartTimer);
            workerRestartTimer = undefined;
          }
          // A starting worker may not yet have its signal handlers. Wait for
          // readiness rather than interrupting initialization mid-write.
          if (worker?.state === "ready") {
            clearChildTimers(worker);
            signalChild(worker, "SIGTERM");
          }
          signalChild(web, "SIGTERM");
          return;
        }
        if (phase.state === "restarting-models" && role === "worker") {
          if (
            hasMessageType(message, "worker-ready") &&
            stepChild(child, "becomeReady")
          ) {
            clearChildTimers(child);
            signalChild(child, "SIGTERM");
          }
          return;
        }
        if (role === "web" && hasMessageType(message, "runtime-ready")) {
          if (!stepChild(child, "becomeReady")) return;
          clearChildTimers(child);
          options.reportReady(role);
          scheduleWorker();
          return;
        }
        if (role === "worker" && hasMessageType(message, "worker-ready")) {
          if (!stepChild(child, "becomeReady")) return;
          consecutiveWorkerFailures = 0;
          if (child.startupTimer !== undefined) {
            options.clock.clearTimeout(child.startupTimer);
            child.startupTimer = undefined;
          }
          options.reportReady(role);
          armWorkerHeartbeatWatchdog(child);
          return;
        }
        if (
          role === "worker" &&
          child.state === "ready" &&
          hasMessageType(message, "worker-heartbeat")
        ) {
          armWorkerHeartbeatWatchdog(child);
        }
      };
      child.startupTimer = options.clock.setTimeout(() => {
        if (!stepChild(child, "missDeadline")) return;
        options.reportIncident({
          type: `${role}-startup-timeout`,
          timeoutMs: options.startupTimeoutMs,
        });
        signalChild(child, "SIGKILL");
      }, options.startupTimeoutMs);

      childProcess.on("message", child.handleMessage);
      childProcess.on("error", (error) => {
        options.reportIncident({
          type: `${role}-spawn-error`,
          message: error.message,
        });
      });
      childProcess.on("close", (code, signal) => {
        handleChildClose(child, code, signal);
      });
    };

    const handleSigint = (): void => requestParentShutdown("SIGINT");
    const handleSigterm = (): void => requestParentShutdown("SIGTERM");
    const handleParentExit = (): void => requestParentShutdown("SIGTERM");

    options.processImpl.on("SIGINT", handleSigint);
    options.processImpl.on("SIGTERM", handleSigterm);
    options.processImpl.on("exit", handleParentExit);
    devices?.start();
    spawnChild(options.gitBroker ? "git-broker" : "web");
  });
}

/** Own the same-bundle web child and its restartable worker sibling. */
export function superviseRuntimeChildren(
  cwd: string,
  entrypointPath: string,
  dependencies: ProcessSupervisorDependencies = {},
): Promise<CommandResult> {
  return runRuntimeSupervisor({
    cwd,
    entrypointPath,
    spawnImpl: dependencies.spawnImpl ?? spawn,
    processImpl: dependencies.processImpl ?? runtimeSignalProcess,
    clock: dependencies.clock ?? defaultClock,
    startupTimeoutMs: dependencies.startupTimeoutMs ?? 30_000,
    shutdownGraceMs: dependencies.shutdownGraceMs ?? 15_000,
    workerRestartBaseMs: dependencies.workerRestartBaseMs ?? 1_000,
    workerRestartBudget: dependencies.workerRestartBudget ?? 3,
    workerRestartWindowMs: dependencies.workerRestartWindowMs ?? 3_600_000,
    workerHeartbeatIntervalMs:
      dependencies.workerHeartbeatIntervalMs ?? WORKER_HEARTBEAT_INTERVAL_MS,
    brokerGroupProbeIntervalMs:
      dependencies.brokerGroupProbeIntervalMs ?? BROKER_GROUP_PROBE_INTERVAL_MS,
    brokerGroupProbeAttempts:
      dependencies.brokerGroupProbeAttempts ?? BROKER_GROUP_PROBE_ATTEMPTS,
    gitBroker: dependencies.gitBroker,
    matrixDevices: dependencies.matrixDevices,
    stdioProtocol: dependencies.stdioProtocol ?? false,
    reportIncident:
      dependencies.reportIncident ??
      ((incident): void => {
        console.error(JSON.stringify(incident));
      }),
    reportReady:
      dependencies.reportReady ??
      ((role): void => {
        const line = `Brain ${role} runtime ready`;
        // A stdout that carries a protocol takes no line of the supervisor's.
        if (dependencies.stdioProtocol) console.error(line);
        else console.log(line);
      }),
  });
}

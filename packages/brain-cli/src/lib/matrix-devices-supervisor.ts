import type { SpawnOptions } from "node:child_process";
import {
  MATRIX_DEVICES_DIR_ENV,
  MATRIX_DEVICES_SOCKET_ENV,
} from "@brains/matrix-server/device-paths";
import { z } from "@brains/utils/zod";
import type { SupervisorClock, SupervisorTimer } from "./supervisor-clock";
import type { SpawnedProcess, SpawnImpl } from "./spawn-bun-runner";
import {
  devicesSupervisorMachine,
  hadBeenReady,
  supervisedChildMachine,
  type DevicesSupervisorState,
  type SupervisedChildState,
} from "./supervisor-machines";
import { restartDelayMs } from "./worker-restart-policy";

export interface MatrixDevicesSpec {
  /** The program that runs the devices, and nothing else of the brain. */
  readonly entrypointPath: string;
  /** Where it listens; every role is told. */
  readonly socketPath: string;
  /** Where it keeps the devices' stores. */
  readonly directory: string;
}

interface MatrixDevicesSupervisorOptions {
  spec: MatrixDevicesSpec;
  cwd: string;
  env: NodeJS.ProcessEnv;
  stdio: NonNullable<SpawnOptions["stdio"]>;
  spawnImpl: SpawnImpl;
  clock: SupervisorClock;
  startupTimeoutMs: number;
  reportIncident(incident: Record<string, unknown>): void;
  reportReady(): void;
  /** A process ended while the brain stops; there will be no other. */
  onStopped(): void;
}

const RESTART_BASE_MS = 1_000;
const RESTART_CAP_MS = 60_000;
/** Up for this long, a crash counts as a first one again. */
const STABLE_MS = 2 * 60_000;
/** Three heartbeats missed. */
const SILENCE_LIMIT_MS = 15_000;

const messageSchema = z.object({
  type: z.enum(["devices-ready", "devices-heartbeat"]),
});

interface DevicesChild {
  readonly process: SpawnedProcess;
  readonly startedAt: number;
  state: SupervisedChildState;
}

/**
 * Keeps the process with people's Matrix devices running. The brain does not
 * depend on it: however often it ends, it is started again, ever later, and
 * the brain goes on and reports the devices as away meanwhile.
 */
export class MatrixDevicesSupervisor {
  private readonly options: MatrixDevicesSupervisorOptions;
  private state: DevicesSupervisorState = "idle";
  private child: DevicesChild | undefined;
  private failures = 0;
  /** Ends a process that is not ready, or silent, for too long. */
  private deadline: SupervisorTimer | undefined;
  private restart: SupervisorTimer | undefined;

  constructor(options: MatrixDevicesSupervisorOptions) {
    this.options = options;
  }

  get running(): boolean {
    return this.child !== undefined;
  }

  start(): void {
    const { options } = this;
    const { spec } = options;
    this.state = devicesSupervisorMachine.take(this.state, "start");
    const process = options.spawnImpl("bun", [spec.entrypointPath], {
      cwd: options.cwd,
      stdio: options.stdio,
      env: {
        ...options.env,
        [MATRIX_DEVICES_SOCKET_ENV]: spec.socketPath,
        [MATRIX_DEVICES_DIR_ENV]: spec.directory,
      },
    });
    const child: DevicesChild = {
      process,
      startedAt: options.clock.now(),
      state: "starting",
    };
    this.child = child;
    this.expectWithin(child, options.startupTimeoutMs, "startup");
    process.on("message", (message) => this.heard(child, message));
    process.on("error", (error) =>
      options.reportIncident({
        type: "matrix-devices-spawn-error",
        message: error.message,
      }),
    );
    process.on("close", (code, signal) => this.ended(child, code, signal));
  }

  /**
   * The brain is stopping: no more restarts, and the brain's own limit on
   * stopping takes the place of this one's.
   */
  prepareToStop(): void {
    this.state = devicesSupervisorMachine.take(this.state, "stop");
    this.cancel(this.restart);
    this.cancel(this.deadline);
  }

  signal(signal: NodeJS.Signals): void {
    try {
      this.child?.process.kill(signal);
    } catch {
      // It won the race and has already exited.
    }
  }

  private heard(child: DevicesChild, message: unknown): void {
    const { data } = messageSchema.safeParse(message);
    if (!data || child !== this.child || this.state !== "up") return;
    if (
      data.type === "devices-ready" &&
      supervisedChildMachine.can(child.state, "becomeReady")
    ) {
      child.state = supervisedChildMachine.take(child.state, "becomeReady");
      this.options.reportReady();
    }
    if (child.state === "ready")
      this.expectWithin(child, SILENCE_LIMIT_MS, "heartbeat");
  }

  private ended(
    child: DevicesChild,
    code: number | null,
    signal: NodeJS.Signals | null,
  ): void {
    if (child !== this.child) return;
    this.child = undefined;
    this.cancel(this.deadline);
    const left = child.state;
    child.state = supervisedChildMachine.take(left, "close");
    if (!devicesSupervisorMachine.can(this.state, "exit"))
      return this.options.onStopped();
    this.state = devicesSupervisorMachine.take(this.state, "exit");
    this.options.reportIncident({
      type: "matrix-devices-exited",
      code,
      signal,
      ready: hadBeenReady(left),
    });
    const upFor = this.options.clock.now() - child.startedAt;
    this.failures = upFor >= STABLE_MS ? 1 : this.failures + 1;
    const delay = Math.min(
      restartDelayMs(this.failures, RESTART_BASE_MS),
      RESTART_CAP_MS,
    );
    this.restart = this.options.clock.setTimeout(() => this.start(), delay);
  }

  private expectWithin(
    child: DevicesChild,
    limitMs: number,
    what: "startup" | "heartbeat",
  ): void {
    this.cancel(this.deadline);
    this.deadline = this.options.clock.setTimeout(() => {
      this.options.reportIncident({
        type: `matrix-devices-${what}-timeout`,
        timeoutMs: limitMs,
      });
      child.state = supervisedChildMachine.take(
        child.state,
        what === "startup" ? "missDeadline" : "fallSilent",
      );
      this.signal("SIGKILL");
    }, limitMs);
  }

  private cancel(timer: SupervisorTimer | undefined): void {
    if (timer !== undefined) this.options.clock.clearTimeout(timer);
  }
}

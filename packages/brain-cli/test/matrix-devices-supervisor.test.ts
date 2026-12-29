import { describe, expect, it } from "bun:test";
import { EventEmitter } from "node:events";
import type { SpawnOptions } from "node:child_process";
import {
  MATRIX_DEVICES_DIR_ENV,
  MATRIX_DEVICES_SOCKET_ENV,
} from "@brains/matrix-server/device-paths";
import {
  superviseRuntimeChildren,
  type MatrixDevicesSpec,
  type SupervisorClock,
} from "../src/lib/process-supervisor";
import type { SpawnedProcess } from "../src/lib/spawn-bun-runner";
import { resolveMatrixDevicesSpec } from "../src/lib/matrix-devices-spec";

const MATRIX_DEVICES: MatrixDevicesSpec = {
  entrypointPath: "/dist/matrix-devices.js",
  socketPath: "/run/brain/matrix-devices.sock",
  directory: "/data/matrix-devices",
};

/** One spawned process, and what was asked of it. */
class Child extends EventEmitter implements SpawnedProcess {
  exitCode: number | null = null;
  killed = false;
  readonly signals: unknown[] = [];
  readonly args: string[];
  readonly options: SpawnOptions;

  constructor(args: string[], options: SpawnOptions) {
    super();
    this.args = args;
    this.options = options;
  }

  kill(signal?: number | NodeJS.Signals): boolean {
    this.signals.push(signal);
    return true;
  }

  says(type: string): void {
    this.emit("message", { type });
  }

  exits(code: number | null = 0): void {
    this.exitCode = code;
    this.emit("close", code, null);
  }
}

class World {
  now = 0;
  readonly children: Child[] = [];
  readonly incidents: Record<string, unknown>[] = [];
  readonly ready: string[] = [];
  readonly process = Object.assign(new EventEmitter(), {
    env: { PATH: "/bin" },
    kill: (): boolean => true,
  });
  private readonly timers = new Map<
    number,
    { at: number; callback: () => void }
  >();
  private nextTimer = 1;

  private readonly clock: SupervisorClock = {
    now: () => this.now,
    setTimeout: (callback, delayMs) => {
      const id = this.nextTimer++;
      this.timers.set(id, { at: this.now + delayMs, callback });
      return id;
    },
    clearTimeout: (handle) => {
      if (typeof handle === "number") this.timers.delete(handle);
    },
  };

  readonly result = superviseRuntimeChildren("/brain", "/dist/brain.js", {
    spawnImpl: (_command, args, options): SpawnedProcess => {
      const child = new Child(args, options);
      this.children.push(child);
      return child;
    },
    processImpl: this.process,
    clock: this.clock,
    startupTimeoutMs: 30_000,
    shutdownGraceMs: 15_000,
    reportIncident: (incident): void => void this.incidents.push(incident),
    reportReady: (role): void => void this.ready.push(role),
    matrixDevices: MATRIX_DEVICES,
  });

  /** Let time pass, with everything that was due in it. */
  passes(ms: number): void {
    const end = this.now + ms;
    const due = [...this.timers]
      .filter(([, { at }]) => at <= end)
      .sort(([, a], [, b]) => a.at - b.at)[0];
    if (!due) {
      this.now = end;
      return;
    }
    const [id, { at, callback }] = due;
    this.timers.delete(id);
    this.now = at;
    callback();
    this.passes(end - at);
  }

  devices(): Child[] {
    return this.children.filter(
      ({ args }) => args[0] === MATRIX_DEVICES.entrypointPath,
    );
  }

  newest(): Child {
    const child = this.devices().at(-1);
    if (!child) throw new Error("The devices were not started");
    return child;
  }

  web(): Child {
    const child = this.children.find(({ args }) =>
      args.includes("--child=web"),
    );
    if (!child) throw new Error("No web child");
    return child;
  }
}

describe("the supervised process with people's Matrix devices", () => {
  it("starts beside the brain, which is told where it listens", () => {
    const world = new World();
    expect(world.devices()).toHaveLength(1);
    expect(world.newest().options.env).toMatchObject({
      PATH: "/bin",
      [MATRIX_DEVICES_SOCKET_ENV]: MATRIX_DEVICES.socketPath,
      [MATRIX_DEVICES_DIR_ENV]: MATRIX_DEVICES.directory,
    });
    expect(world.web().options.env?.[MATRIX_DEVICES_SOCKET_ENV]).toBe(
      MATRIX_DEVICES.socketPath,
    );
    world.newest().says("devices-ready");
    expect(world.ready).toEqual(["matrix-devices"]);
  });

  it("starts again after a crash, ever later, and leaves the brain running", () => {
    const world = new World();
    world.web().says("runtime-ready");
    const waits = Array.from({ length: 10 }, () => {
      const before = world.devices().length;
      world.newest().says("devices-ready");
      world.newest().exits(1);
      const crashedAt = world.now;
      const seconds = Array.from({ length: 70 }).findIndex(() => {
        world.passes(1_000);
        return world.devices().length > before;
      });
      expect(seconds).toBeGreaterThanOrEqual(0);
      return (world.now - crashedAt) / 1_000;
    });
    expect(waits).toEqual([1, 2, 4, 8, 16, 32, 60, 60, 60, 60]);
    expect(world.web().signals).toEqual([]);
    expect(world.incidents).toContainEqual({
      type: "matrix-devices-exited",
      code: 1,
      signal: null,
      ready: true,
    });

    // Up for a while: the next crash is a first one again.
    world.newest().says("devices-ready");
    Array.from({ length: 30 }).forEach(() => {
      world.passes(5_000);
      world.newest().says("devices-heartbeat");
    });
    const before = world.devices().length;
    world.newest().exits(1);
    world.passes(1_000);
    expect(world.devices()).toHaveLength(before + 1);
  });

  it("ends one that does not start or no longer answers", () => {
    const world = new World();
    world.web().says("runtime-ready");
    world.children.at(-1)?.says("worker-ready");
    world.passes(30_000);
    expect(world.newest().signals).toEqual(["SIGKILL"]);
    world.newest().exits(null);
    world.passes(1_000);

    const second = world.newest();
    second.says("devices-ready");
    world.passes(10_000);
    second.says("devices-heartbeat");
    world.passes(10_000);
    expect(second.signals).toEqual([]);
    world.passes(10_000);
    expect(second.signals).toEqual(["SIGKILL"]);
    expect(
      world.incidents
        .map(({ type }) => type)
        .filter((type) => String(type).startsWith("matrix-devices")),
    ).toEqual([
      "matrix-devices-startup-timeout",
      "matrix-devices-exited",
      "matrix-devices-heartbeat-timeout",
    ]);
  });

  it("stops last, and the brain waits until its stores are closed", async () => {
    const world = new World();
    world.newest().says("devices-ready");
    world.process.emit("SIGTERM");
    expect(world.newest().signals).toEqual([]);
    world.web().exits(0);
    expect(world.newest().signals).toEqual(["SIGTERM"]);
    const early = await Promise.race([world.result, Bun.sleep(5)]);
    expect(early).toBeUndefined();

    world.newest().exits(0);
    expect(await world.result).toEqual({ success: true });
    expect(world.devices()).toHaveLength(1);
  });

  it("does not start again while the brain stops", async () => {
    const world = new World();
    world.newest().exits(1);
    world.process.emit("SIGTERM");
    world.passes(5_000);
    expect(world.devices()).toHaveLength(1);
    world.web().exits(0);
    expect(await world.result).toEqual({ success: true });
  });

  it("is ended when it will not stop", async () => {
    const world = new World();
    world.newest().says("devices-ready");
    world.process.emit("SIGTERM");
    world.web().exits(0);
    world.passes(15_000);
    expect(world.newest().signals).toEqual(["SIGTERM", "SIGKILL"]);
    world.newest().exits(null);
    expect(await world.result).toEqual({ success: true });
  });
});

describe("where the Matrix devices are", () => {
  const env = {
    MATRIX_HOMESERVER_URL: "http://homeserver:6167",
    MATRIX_SERVER_NAME: "brain.example.com",
    MATRIX_DATA_DIR: "/data/matrix",
    BRAIN_ENCRYPTION_KEY: "a secret",
  };
  const config = { brain: "brain", bundles: ["core", "matrix"] };
  const entrypoint = `${import.meta.dir}/../src/index.ts`;

  it("keeps the stores beside the brain's databases", () => {
    const data = { ...env, XDG_DATA_HOME: "/data" };
    const spec = resolveMatrixDevicesSpec("/brain", config, entrypoint, data);
    expect(spec?.directory).toBe("/data/matrix-devices");
    expect(spec?.socketPath).toBe("/brain/.brain-runtime/matrix-devices.sock");
    expect(spec?.entrypointPath).toEndWith("/matrix-devices-entrypoint.ts");
    expect(
      resolveMatrixDevicesSpec("/brain", config, entrypoint, env)?.directory,
    ).toBe("/brain/data/matrix-devices");
  });

  it("starts none for a brain without Matrix, or one that holds no keys", () => {
    const spec = (
      brain: { bundles: string[] },
      values: NodeJS.ProcessEnv,
    ): MatrixDevicesSpec | undefined =>
      resolveMatrixDevicesSpec("/brain", brain, entrypoint, values);
    expect(spec({ bundles: ["core"] }, env)).toBeUndefined();
    expect(
      spec(config, { ...env, MATRIX_HOMESERVER_URL: undefined }),
    ).toBeUndefined();
    expect(
      spec(config, { ...env, BRAIN_ENCRYPTION_KEY: undefined }),
    ).toBeUndefined();
  });
});

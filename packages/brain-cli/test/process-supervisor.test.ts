import { describe, expect, it, mock } from "bun:test";
import { EventEmitter } from "node:events";
import type { CommandResult } from "../src/lib/command-result";
import {
  startWorkerHeartbeat,
  superviseRuntimeChildren,
  type SupervisedChildRole,
  type SupervisorClock,
} from "../src/lib/process-supervisor";

interface TestChild extends EventEmitter {
  kill: ReturnType<typeof mock>;
  send: ReturnType<typeof mock>;
  exitCode: number | null;
  killed: boolean;
  pid: number;
}

interface TestHarness {
  processEvents: EventEmitter & {
    env: NodeJS.ProcessEnv;
    kill: ReturnType<typeof mock>;
  };
  children: TestChild[];
  /** Every kill in the order it happened, as `<child index>:<signal>`. */
  signals: string[];
  clock: SupervisorClock;
  timers: Map<number, { callback: () => void; delayMs: number }>;
  spawnImpl: ReturnType<typeof mock>;
  reportIncident: ReturnType<typeof mock>;
  reportReady: ReturnType<typeof mock>;
  advanceTo(timestamp: number): void;
  fireTimer(delayMs: number): void;
}

function createChild(index: number, signals: string[]): TestChild {
  return Object.assign(new EventEmitter(), {
    kill: mock((signal?: number | NodeJS.Signals) => {
      signals.push(`${index}:${String(signal)}`);
      return true;
    }),
    send: mock((_message: unknown) => true),
    exitCode: null,
    killed: false,
    // A real pid so group signalling can be asserted rather than assumed.
    pid: 1000 + index,
  });
}

function createHarness(): TestHarness {
  const signalsForProcess: string[] = [];
  const processEvents = Object.assign(new EventEmitter(), {
    env: process.env,
    // A negative pid is the whole point: it names the group, not the leader.
    kill: mock((pid: number, signal?: NodeJS.Signals | 0) => {
      signalsForProcess.push(`group${pid}:${String(signal)}`);
      return true;
    }),
  });
  const children: ReturnType<typeof createChild>[] = [];
  const signals = signalsForProcess;
  let now = 0;
  let nextTimer = 1;
  const timers = new Map<number, { callback: () => void; delayMs: number }>();
  const clock = {
    now: (): number => now,
    setTimeout: (callback: () => void, delayMs: number): number => {
      const id = nextTimer++;
      timers.set(id, { callback, delayMs });
      return id;
    },
    clearTimeout: (handle: unknown): void => {
      if (typeof handle === "number") timers.delete(handle);
    },
  };
  const spawnImpl = mock(() => {
    const child = createChild(children.length, signals);
    children.push(child);
    return child;
  });
  const reportIncident = mock((_incident: Record<string, unknown>) => {});
  const reportReady = mock((_role: SupervisedChildRole) => {});
  const advanceTo = (timestamp: number): void => {
    now = timestamp;
  };
  const fireTimer = (delayMs: number): void => {
    const entry = [...timers.entries()].find(
      ([, timer]) => timer.delayMs === delayMs,
    );
    if (!entry) throw new Error(`Expected a ${delayMs}ms timer`);
    timers.delete(entry[0]);
    entry[1].callback();
  };

  return {
    processEvents,
    children,
    signals,
    clock,
    timers,
    spawnImpl,
    reportIncident,
    reportReady,
    advanceTo,
    fireTimer,
  };
}

function supervise(harness: TestHarness): Promise<CommandResult> {
  return superviseRuntimeChildren("/brain", "/dist/brain.js", {
    spawnImpl: harness.spawnImpl,
    processImpl: harness.processEvents,
    clock: harness.clock,
    startupTimeoutMs: 100,
    shutdownGraceMs: 50,
    workerRestartBaseMs: 10,
    workerRestartBudget: 3,
    workerRestartWindowMs: 3_600,
    workerHeartbeatIntervalMs: 20,
    reportIncident: harness.reportIncident,
    reportReady: harness.reportReady,
  });
}

/**
 * A Brain with Git configured. The socket path is the supervisor's to hand
 * out: one endpoint, decided by the process that starts the owner, so no role
 * can guess its way to a second one.
 */
function superviseWithBroker(harness: TestHarness): Promise<CommandResult> {
  return superviseRuntimeChildren("/brain", "/dist/brain.js", {
    spawnImpl: harness.spawnImpl,
    processImpl: harness.processEvents,
    clock: harness.clock,
    startupTimeoutMs: 100,
    shutdownGraceMs: 50,
    workerRestartBaseMs: 10,
    workerRestartBudget: 3,
    workerRestartWindowMs: 3_600,
    workerHeartbeatIntervalMs: 20,
    reportIncident: harness.reportIncident,
    reportReady: harness.reportReady,
    gitBroker: {
      socketPath: "/run/brain/git-broker.sock",
      checkoutPath: "/brain/brain-data",
      entrypointPath: "/dist/git-broker.js",
    },
    brokerGroupProbeIntervalMs: 10,
    brokerGroupProbeAttempts: 3,
  });
}

describe("bundled process supervisor", () => {
  it("restarts both roles only on a ready web request, after both drain, retaining the broker", async () => {
    const h = createHarness();
    const result = superviseWithBroker(h);
    const broker = h.children[0];
    if (!broker) throw new Error("broker missing");
    broker.emit("message", { type: "broker-ready" });
    const web = h.children[1];
    if (!web) throw new Error("no web");
    const restart = { type: "restart-models" };
    web.emit("message", restart);
    web.emit("message", { type: "runtime-ready" });
    const worker = h.children[2];
    if (!worker) throw new Error("no worker");
    worker.emit("message", { type: "worker-ready" });
    worker.emit("message", restart);
    expect(h.signals).toEqual([]);
    web.emit("message", restart);
    web.emit("message", restart);
    expect(h.signals).toEqual(["2:SIGTERM", "1:SIGTERM"]);
    web.emit("close", 0, null);
    expect(h.children).toHaveLength(3);
    worker.emit("close", 0, null);
    expect(h.children).toHaveLength(4);
    const next = h.children[3];
    if (!next) throw new Error("web not restarted");
    next.emit("message", { type: "runtime-ready" });
    expect(h.children).toHaveLength(5);
    h.processEvents.emit("SIGTERM");
    h.children[4]?.emit("close", 0, null);
    next.emit("close", 0, null);
    broker.emit("close", 0, null);
    expect(await result).toEqual({ success: true });
  });
  it("lets a starting worker reach its shutdown handler and never activates after a failed drain", async () => {
    const h = createHarness();
    const result = supervise(h);
    const web = h.children[0];
    if (!web) throw new Error("web missing");
    web.emit("message", { type: "runtime-ready" });
    const worker = h.children[1];
    if (!worker) throw new Error("worker missing");
    web.emit("message", { type: "restart-models" });
    expect(h.signals).toEqual(["0:SIGTERM"]);
    web.emit("close", 0, null);
    worker.emit("message", { type: "worker-ready" });
    expect(h.signals).toEqual(["0:SIGTERM", "1:SIGTERM"]);
    worker.emit("close", 1, null);
    expect(await result).toMatchObject({ success: false });
    expect(h.children).toHaveLength(2);
  });
  it("bounds a stalled model restart and exits for external recovery", async () => {
    const h = createHarness();
    const result = supervise(h);
    const web = h.children[0];
    if (!web) throw new Error("web missing");
    web.emit("message", { type: "runtime-ready" });
    const worker = h.children[1];
    if (!worker) throw new Error("worker missing");
    worker.emit("message", { type: "worker-ready" });
    web.emit("message", { type: "restart-models" });
    h.fireTimer(150);
    worker.emit("close", 0, null);
    web.emit("close", 0, null);
    expect(await result).toMatchObject({ success: false });
    expect(h.children).toHaveLength(2);
  });
  it("honors external shutdown during model restart", async () => {
    const h = createHarness();
    const result = supervise(h);
    const web = h.children[0];
    if (!web) throw new Error("web missing");
    web.emit("message", { type: "runtime-ready" });
    const worker = h.children[1];
    if (!worker) throw new Error("worker missing");
    worker.emit("message", { type: "worker-ready" });
    web.emit("message", { type: "restart-models" });
    worker.emit("close", 0, null);
    h.processEvents.emit("SIGTERM");
    web.emit("close", 0, null);
    expect(await result).toEqual({ success: true });
    expect(h.children).toHaveLength(2);
  });
  it("emits worker heartbeats every five seconds until stopped", () => {
    const sendHeartbeat = mock(() => {});
    const clearInterval = mock((_handle: number) => {});
    let tick = (): void => {
      throw new Error("Heartbeat interval was not registered");
    };

    const stop = startWorkerHeartbeat(sendHeartbeat, {
      setInterval: (callback, intervalMs): number => {
        tick = callback;
        expect(intervalMs).toBe(5_000);
        return 7;
      },
      clearInterval,
    });

    expect(sendHeartbeat).not.toHaveBeenCalled();
    tick();
    tick();
    expect(sendHeartbeat).toHaveBeenCalledTimes(2);

    stop();
    expect(clearInterval).toHaveBeenCalledWith(7);
  });

  it("hands each role the entity changes the other made", async () => {
    const harness = createHarness();
    const supervised = supervise(harness);
    const web = harness.children[0];
    if (!web) throw new Error("Expected web child");
    web.emit("message", { type: "runtime-ready" });
    const worker = harness.children[1];
    if (!worker) throw new Error("Expected worker child");
    worker.emit("message", { type: "worker-ready" });
    const peerMessages = (child: TestChild): unknown[] =>
      child.send.mock.calls
        .map(([message]) => message)
        .filter(
          (message) =>
            typeof message === "object" &&
            message !== null &&
            "type" in message &&
            message.type === "peer-event",
        );
    const imported = {
      type: "peer-event",
      event: {
        type: "entity:updated",
        payload: { entityType: "brain-character", entityId: "brain-character" },
      },
    };
    const edited = {
      type: "peer-event",
      event: {
        type: "entity:created",
        payload: { entityType: "note", entityId: "typed-in-studio" },
      },
    };

    worker.emit("message", imported);
    web.emit("message", edited);

    expect(peerMessages(web)).toEqual([imported]);
    expect(peerMessages(worker)).toEqual([edited]);

    harness.processEvents.emit("SIGTERM");
    worker.emit("close", null, "SIGTERM");
    web.emit("close", null, "SIGTERM");
    expect(await supervised).toEqual({ success: true });
  });

  it("starts no broker for a Brain without Git", async () => {
    const harness = createHarness();
    const supervised = supervise(harness);

    // Invariant: a Brain with no Git configuration acquires no Git runtime
    // dependency and hosts no owner for a checkout it does not have.
    expect(harness.spawnImpl).toHaveBeenCalledTimes(1);
    expect(harness.spawnImpl).toHaveBeenLastCalledWith(
      "bun",
      ["/dist/brain.js", "start", "--child=web"],
      expect.objectContaining({ cwd: "/brain" }),
    );

    const web = harness.children[0];
    if (!web) throw new Error("Expected web child");
    web.emit("message", { type: "runtime-ready" });
    harness.processEvents.emit("SIGTERM");
    harness.children[1]?.emit("close", null, "SIGTERM");
    web.emit("close", null, "SIGTERM");
    expect(await supervised).toEqual({ success: true });
  });

  it("starts the git broker before web and hands every role its owner paths", async () => {
    const harness = createHarness();
    const supervised = superviseWithBroker(harness);

    // The broker owns the checkout, so it leads its own process group: its
    // Git children inherit that group and can be terminated as a unit without
    // touching web or worker.
    expect(harness.spawnImpl).toHaveBeenCalledTimes(1);
    expect(harness.spawnImpl).toHaveBeenLastCalledWith(
      "bun",
      ["/dist/git-broker.js"],
      expect.objectContaining({
        cwd: "/brain",
        detached: true,
        stdio: ["inherit", "inherit", "inherit", "ipc"],
        env: expect.objectContaining({
          BRAIN_GIT_BROKER_SOCKET: "/run/brain/git-broker.sock",
          BRAIN_GIT_BROKER_CHECKOUT: "/brain/brain-data",
        }),
      }),
    );

    const broker = harness.children[0];
    if (!broker) throw new Error("Expected broker child");
    broker.emit("message", { type: "broker-ready" });
    expect(harness.reportReady).toHaveBeenNthCalledWith(1, "git-broker");

    expect(harness.spawnImpl).toHaveBeenCalledTimes(2);
    expect(harness.spawnImpl).toHaveBeenLastCalledWith(
      "bun",
      ["/dist/brain.js", "start", "--child=web"],
      expect.objectContaining({
        detached: false,
        env: expect.objectContaining({
          BRAIN_GIT_BROKER_SOCKET: "/run/brain/git-broker.sock",
          BRAIN_GIT_BROKER_CHECKOUT: "/brain/brain-data",
        }),
      }),
    );

    const web = harness.children[1];
    if (!web) throw new Error("Expected web child");
    web.emit("message", { type: "runtime-ready" });
    expect(harness.spawnImpl).toHaveBeenLastCalledWith(
      "bun",
      ["/dist/brain.js", "start", "--child=worker"],
      expect.objectContaining({
        detached: false,
        env: expect.objectContaining({
          BRAIN_GIT_BROKER_SOCKET: "/run/brain/git-broker.sock",
          BRAIN_GIT_BROKER_CHECKOUT: "/brain/brain-data",
        }),
      }),
    );

    harness.processEvents.emit("SIGTERM");
    harness.children[2]?.emit("close", null, "SIGTERM");
    web.emit("close", null, "SIGTERM");
    broker.emit("close", null, "SIGTERM");
    expect(await supervised).toEqual({ success: true });
  });

  it("boots no Git-capable role when the broker misses its ready deadline", async () => {
    const harness = createHarness();
    const supervised = superviseWithBroker(harness);
    const broker = harness.children[0];
    if (!broker) throw new Error("Expected broker child");

    harness.fireTimer(100);
    expect(harness.reportIncident).toHaveBeenCalledWith({
      type: "git-broker-startup-timeout",
      timeoutMs: 100,
    });
    expect(harness.processEvents.kill).toHaveBeenCalledWith(-1000, "SIGKILL");

    broker.emit("close", null, "SIGKILL");
    // No fallback: without an owner there is no Git-capable role to start.
    expect(harness.spawnImpl).toHaveBeenCalledTimes(1);
    expect(await supervised).toEqual({
      success: false,
      message: "Brain git broker missed its ready deadline",
      exitCode: 1,
    });
  });

  it("fails the runtime when the broker dies before it is ready", async () => {
    const harness = createHarness();
    const supervised = superviseWithBroker(harness);
    const broker = harness.children[0];
    if (!broker) throw new Error("Expected broker child");

    // Nothing to replace: the roles that need an owner were never started,
    // and a runtime that cannot produce a first owner will not produce a
    // second one either.
    broker.emit("close", 1, null);
    expect(harness.reportIncident).toHaveBeenCalledWith({
      type: "git-broker-exited",
      code: 1,
      signal: null,
      ready: false,
    });
    expect(harness.spawnImpl).toHaveBeenCalledTimes(1);

    expect(await supervised).toEqual({
      success: false,
      message: "Brain git broker exited before it was ready",
      exitCode: 1,
    });
  });

  it("arms nothing against a ready broker that stays silent", async () => {
    const harness = createHarness();
    const supervised = superviseWithBroker(harness);
    const broker = harness.children[0];
    if (!broker) throw new Error("Expected broker child");
    broker.emit("message", { type: "broker-ready" });
    const web = harness.children[1];
    if (!web) throw new Error("Expected web child");
    web.emit("message", { type: "runtime-ready" });
    const worker = harness.children[2];
    if (!worker) throw new Error("Expected worker child");
    worker.emit("message", { type: "worker-ready" });

    // A ready owner reports nothing further, and nothing is waiting for it to:
    // whatever deadlines the runtime holds, none of them is the broker's.
    [...harness.timers.entries()].forEach(([id, timer]) => {
      harness.timers.delete(id);
      timer.callback();
    });
    expect(harness.processEvents.kill).not.toHaveBeenCalled();
    expect(
      harness.reportIncident.mock.calls
        .map(([incident]) => String(incident["type"]))
        .filter((type) => type.startsWith("git-broker")),
    ).toEqual([]);

    harness.processEvents.emit("SIGTERM");
    worker.emit("close", null, "SIGKILL");
    web.emit("close", null, "SIGTERM");
    broker.emit("close", null, "SIGTERM");
    expect(await supervised).toEqual({ success: true });
  });

  it("replaces a ready broker that exits on its own, exactly once", async () => {
    const harness = createHarness();
    // The old group is gone at the first probe.
    harness.processEvents.kill.mockImplementation(
      (pid: number, signal?: NodeJS.Signals | 0) => {
        harness.signals.push(`group${pid}:${String(signal)}`);
        if (signal !== 0) return true;
        const gone: NodeJS.ErrnoException = new Error("no such process");
        gone.code = "ESRCH";
        throw gone;
      },
    );

    const supervised = superviseWithBroker(harness);
    const broker = harness.children[0];
    if (!broker) throw new Error("Expected broker child");
    broker.emit("message", { type: "broker-ready" });
    const web = harness.children[1];
    if (!web) throw new Error("Expected web child");
    web.emit("message", { type: "runtime-ready" });
    const worker = harness.children[2];
    if (!worker) throw new Error("Expected worker child");
    worker.emit("message", { type: "worker-ready" });

    // A crash: nobody asked the owner to stop.
    broker.emit("close", null, "SIGKILL");
    expect(harness.reportIncident).toHaveBeenCalledWith({
      type: "git-broker-exited",
      code: null,
      signal: "SIGKILL",
      ready: true,
    });
    expect(harness.reportIncident).toHaveBeenCalledWith({
      type: "git-broker-group-absent",
      attempts: 1,
    });
    expect(harness.spawnImpl).toHaveBeenCalledTimes(4);
    expect(harness.spawnImpl).toHaveBeenLastCalledWith(
      "bun",
      ["/dist/git-broker.js"],
      expect.objectContaining({ detached: true }),
    );

    // The replacement's readiness starts nothing else: the roles that
    // outlived the old owner keep running, and only one owner was started.
    const replacement = harness.children[3];
    if (!replacement) throw new Error("Expected a replacement broker");
    replacement.emit("message", { type: "broker-ready" });
    expect(harness.spawnImpl).toHaveBeenCalledTimes(4);
    expect(web.kill).not.toHaveBeenCalled();
    expect(worker.kill).not.toHaveBeenCalled();
    // The old group was probed, never signalled.
    expect(harness.signals).toEqual(["group-1000:0"]);

    harness.processEvents.emit("SIGTERM");
    worker.emit("close", null, "SIGTERM");
    web.emit("close", null, "SIGTERM");
    replacement.emit("close", null, "SIGTERM");
    expect(await supervised).toEqual({ success: true });
  });

  it("replaces a broker that keeps crashing ever later, and then gives up", async () => {
    const harness = createHarness();
    harness.processEvents.kill.mockImplementation(
      (_pid: number, signal?: NodeJS.Signals | 0) => {
        if (signal !== 0) return true;
        const gone: NodeJS.ErrnoException = new Error("no such process");
        gone.code = "ESRCH";
        throw gone;
      },
    );
    const supervised = superviseWithBroker(harness);
    const newest = (): TestChild => {
      const child = harness.children.at(-1);
      if (!child) throw new Error("Expected a child");
      return child;
    };
    const firstBroker = newest();
    firstBroker.emit("message", { type: "broker-ready" });
    const web = newest();
    web.emit("message", { type: "runtime-ready" });
    const worker = newest();
    worker.emit("message", { type: "worker-ready" });
    expect(harness.children).toHaveLength(3);

    // Each one becomes ready and then crashes.
    firstBroker.emit("close", 1, null);
    expect(harness.children).toHaveLength(4);
    const crash = (): void => {
      const broker = newest();
      broker.emit("message", { type: "broker-ready" });
      broker.emit("close", 1, null);
    };
    crash();
    expect(harness.children).toHaveLength(4);
    harness.fireTimer(10);
    expect(harness.children).toHaveLength(5);
    crash();
    expect(harness.children).toHaveLength(5);
    harness.fireTimer(20);
    expect(harness.children).toHaveLength(6);
    crash();

    expect(harness.children).toHaveLength(6);
    expect(harness.reportIncident).toHaveBeenCalledWith({
      type: "git-broker-supervision-exhausted",
      attempts: 3,
      windowMs: 3_600,
    });
    worker.emit("close", 0, null);
    web.emit("close", 0, null);
    expect(await supervised).toEqual({
      success: false,
      message: "Brain git broker restart budget exhausted after 3 attempts",
      exitCode: 1,
    });
  });

  it("replaces a broker at once again when its last crash is long ago", async () => {
    const harness = createHarness();
    harness.processEvents.kill.mockImplementation(
      (_pid: number, signal?: NodeJS.Signals | 0) => {
        if (signal !== 0) return true;
        const gone: NodeJS.ErrnoException = new Error("no such process");
        gone.code = "ESRCH";
        throw gone;
      },
    );
    const supervised = superviseWithBroker(harness);
    const broker = harness.children[0];
    broker?.emit("message", { type: "broker-ready" });
    const web = harness.children[1];
    broker?.emit("close", 1, null);
    const second = harness.children[2];
    second?.emit("message", { type: "broker-ready" });

    harness.advanceTo(3_600);
    second?.emit("close", 1, null);
    const third = harness.children[3];
    expect(harness.children).toHaveLength(4);
    third?.emit("message", { type: "broker-ready" });

    // A shutdown while the next one waits starts nothing any more.
    third?.emit("close", 1, null);
    expect(harness.children).toHaveLength(4);
    harness.processEvents.emit("SIGTERM");
    expect([...harness.timers.values()].map(({ delayMs }) => delayMs)).toEqual(
      expect.not.arrayContaining([10]),
    );
    web?.emit("close", null, "SIGTERM");
    expect(await supervised).toEqual({ success: true });
    expect(harness.children).toHaveLength(4);
  });

  it("starts the replacement only once the old group is proven gone", async () => {
    const harness = createHarness();
    // The probe answers "still there" once, then ESRCH — the only evidence
    // that every Git descendant of the old owner is actually gone.
    let alive = true;
    harness.processEvents.kill.mockImplementation(
      (pid: number, signal?: NodeJS.Signals | 0) => {
        harness.signals.push(`group${pid}:${String(signal)}`);
        if (signal !== 0) return true;
        if (alive) {
          alive = false;
          return true;
        }
        const gone: NodeJS.ErrnoException = new Error("no such process");
        gone.code = "ESRCH";
        throw gone;
      },
    );

    const supervised = superviseWithBroker(harness);
    const broker = harness.children[0];
    if (!broker) throw new Error("Expected broker child");
    broker.emit("message", { type: "broker-ready" });
    const web = harness.children[1];
    if (!web) throw new Error("Expected web child");
    web.emit("message", { type: "runtime-ready" });
    const worker = harness.children[2];
    if (!worker) throw new Error("Expected worker child");
    worker.emit("message", { type: "worker-ready" });

    // The first probe runs as soon as the old owner closes, and still finds
    // its group — a Git child can outlive its broker — so nothing may start.
    broker.emit("close", null, "SIGKILL");
    expect(harness.spawnImpl).toHaveBeenCalledTimes(3);

    harness.fireTimer(10);
    expect(harness.reportIncident).toHaveBeenCalledWith({
      type: "git-broker-group-absent",
      attempts: 2,
    });
    expect(harness.spawnImpl).toHaveBeenCalledTimes(4);
    expect(harness.spawnImpl).toHaveBeenLastCalledWith(
      "bun",
      ["/dist/git-broker.js"],
      expect.objectContaining({ detached: true }),
    );

    // Healthy roles were never signalled: a proven-safe replacement is not an
    // outage for web and worker.
    expect(web.kill).not.toHaveBeenCalled();
    expect(worker.kill).not.toHaveBeenCalled();
    expect(harness.signals).toEqual(["group-1000:0", "group-1000:0"]);

    const replacement = harness.children[3];
    if (!replacement) throw new Error("Expected a replacement broker");
    replacement.emit("message", { type: "broker-ready" });
    expect(harness.reportReady).toHaveBeenLastCalledWith("git-broker");

    harness.processEvents.emit("SIGTERM");
    worker.emit("close", null, "SIGTERM");
    web.emit("close", null, "SIGTERM");
    replacement.emit("close", null, "SIGTERM");
    expect(await supervised).toEqual({ success: true });
  });

  it("fails the runtime when the old group cannot be proven gone", async () => {
    const harness = createHarness();
    // The probe keeps finding the group: something of the old owner survives.
    harness.processEvents.kill.mockImplementation(
      (pid: number, signal?: NodeJS.Signals | 0) => {
        harness.signals.push(`group${pid}:${String(signal)}`);
        return true;
      },
    );

    const supervised = superviseWithBroker(harness);
    const broker = harness.children[0];
    if (!broker) throw new Error("Expected broker child");
    broker.emit("message", { type: "broker-ready" });
    const web = harness.children[1];
    if (!web) throw new Error("Expected web child");
    web.emit("message", { type: "runtime-ready" });

    broker.emit("close", null, "SIGKILL");
    harness.fireTimer(10);
    harness.fireTimer(10);

    // A surviving Git child of the old owner could still be writing to the
    // checkout, so a second owner must never start beside it.
    expect(harness.spawnImpl).toHaveBeenCalledTimes(3);
    expect(harness.reportIncident).toHaveBeenCalledWith({
      type: "git-broker-group-absence-unproven",
      attempts: 3,
    });

    harness.children[2]?.emit("close", null, "SIGTERM");
    web.emit("close", null, "SIGTERM");
    expect(await supervised).toEqual({
      success: false,
      message:
        "Brain git broker process group could not be proven gone; the runtime is exiting for external cleanup",
      exitCode: 1,
    });
  });

  it("keeps the owner alive until the roles it serves have exited", async () => {
    const harness = createHarness();
    const supervised = superviseWithBroker(harness);
    const broker = harness.children[0];
    if (!broker) throw new Error("Expected broker child");
    broker.emit("message", { type: "broker-ready" });
    const web = harness.children[1];
    if (!web) throw new Error("Expected web child");
    web.emit("message", { type: "runtime-ready" });
    const worker = harness.children[2];
    if (!worker) throw new Error("Expected worker child");
    worker.emit("message", { type: "worker-ready" });

    harness.processEvents.emit("SIGTERM");

    // Signal order is not the property. A role can be signalled and still be
    // mid-request; taking the socket away then is exactly the loss the
    // ordering was meant to prevent.
    expect(harness.signals).toEqual(["2:SIGTERM", "1:SIGTERM"]);

    worker.emit("close", null, "SIGTERM");
    expect(harness.signals).toEqual(["2:SIGTERM", "1:SIGTERM"]);

    web.emit("close", null, "SIGTERM");
    expect(harness.signals).toEqual([
      "2:SIGTERM",
      "1:SIGTERM",
      "group-1000:SIGTERM",
    ]);

    broker.emit("close", null, "SIGTERM");
    expect(await supervised).toEqual({ success: true });
  });

  it("stops the owner anyway when a role will not exit", async () => {
    const harness = createHarness();
    const supervised = superviseWithBroker(harness);
    const broker = harness.children[0];
    if (!broker) throw new Error("Expected broker child");
    broker.emit("message", { type: "broker-ready" });
    const web = harness.children[1];
    if (!web) throw new Error("Expected web child");
    web.emit("message", { type: "runtime-ready" });
    const worker = harness.children[2];
    if (!worker) throw new Error("Expected worker child");
    worker.emit("message", { type: "worker-ready" });

    harness.processEvents.emit("SIGTERM");
    worker.emit("close", null, "SIGTERM");

    // Waiting for a role that never exits would keep the whole runtime up
    // forever, so the grace deadline stops the owner regardless.
    harness.fireTimer(50);
    expect(harness.signals).toContain("group-1000:SIGTERM");

    web.emit("close", null, "SIGKILL");
    broker.emit("close", null, "SIGTERM");
    expect(await supervised).toEqual({ success: true });
  });

  it("starts the worker only after web runtime readiness", async () => {
    const harness = createHarness();
    const supervised = supervise(harness);

    expect(harness.spawnImpl).toHaveBeenCalledTimes(1);
    expect(harness.spawnImpl).toHaveBeenLastCalledWith(
      "bun",
      ["/dist/brain.js", "start", "--child=web"],
      expect.objectContaining({
        cwd: "/brain",
        stdio: ["inherit", "inherit", "inherit", "ipc"],
      }),
    );

    const web = harness.children[0];
    if (!web) throw new Error("Expected web child");
    web.emit("message", { type: "runtime-ready" });

    expect(harness.spawnImpl).toHaveBeenCalledTimes(2);
    web.emit("message", { type: "runtime-ready" });
    expect(harness.spawnImpl).toHaveBeenCalledTimes(2);
    expect(harness.spawnImpl).toHaveBeenLastCalledWith(
      "bun",
      ["/dist/brain.js", "start", "--child=worker"],
      expect.objectContaining({ cwd: "/brain" }),
    );

    const worker = harness.children[1];
    if (!worker) throw new Error("Expected worker child");
    worker.emit("message", { type: "worker-ready" });
    expect(harness.reportReady).toHaveBeenNthCalledWith(1, "web");
    expect(harness.reportReady).toHaveBeenNthCalledWith(2, "worker");
    harness.processEvents.emit("SIGTERM");
    worker.emit("close", null, "SIGTERM");
    web.emit("close", null, "SIGTERM");
    expect(await supervised).toEqual({ success: true });
  });

  it("fails when the web child misses its runtime-ready deadline", async () => {
    const harness = createHarness();
    const supervised = supervise(harness);
    const web = harness.children[0];
    if (!web) throw new Error("Expected web child");

    harness.fireTimer(100);
    expect(web.kill).toHaveBeenCalledWith("SIGKILL");
    web.emit("close", null, "SIGKILL");
    expect(await supervised).toEqual({
      success: false,
      message: "Brain web child missed its runtime-ready deadline",
      exitCode: 1,
    });
  });

  it("respawns an exited worker with exponential backoff", async () => {
    const harness = createHarness();
    const supervised = supervise(harness);
    const web = harness.children[0];
    if (!web) throw new Error("Expected web child");
    web.emit("message", { type: "runtime-ready" });

    const firstWorker = harness.children[1];
    if (!firstWorker) throw new Error("Expected first worker");
    firstWorker.emit("close", 1, null);
    expect(harness.spawnImpl).toHaveBeenCalledTimes(2);

    harness.advanceTo(10);
    harness.fireTimer(10);
    expect(harness.spawnImpl).toHaveBeenCalledTimes(3);
    expect(harness.reportIncident).toHaveBeenCalledWith({
      type: "worker-exited",
      code: 1,
      signal: null,
      ready: false,
    });

    const secondWorker = harness.children[2];
    if (!secondWorker) throw new Error("Expected second worker");
    secondWorker.emit("message", { type: "worker-ready" });
    harness.processEvents.emit("SIGTERM");
    secondWorker.emit("close", null, "SIGTERM");
    web.emit("close", null, "SIGTERM");
    expect(await supervised).toEqual({ success: true });
  });

  it("fails and shuts down when the rolling worker budget is exhausted", async () => {
    const harness = createHarness();
    const supervised = supervise(harness);
    const web = harness.children[0];
    if (!web) throw new Error("Expected web child");
    web.emit("message", { type: "runtime-ready" });

    const first = harness.children[1];
    if (!first) throw new Error("Expected first worker");
    first.emit("close", 1, null);
    harness.advanceTo(10);
    harness.fireTimer(10);

    const second = harness.children[2];
    if (!second) throw new Error("Expected second worker");
    second.emit("close", 1, null);
    harness.advanceTo(30);
    harness.fireTimer(20);

    const third = harness.children[3];
    if (!third) throw new Error("Expected third worker");
    third.emit("close", 1, null);

    expect(harness.spawnImpl).toHaveBeenCalledTimes(4);
    expect(harness.reportIncident).toHaveBeenCalledWith({
      type: "worker-supervision-exhausted",
      attempts: 3,
      windowMs: 3_600,
    });
    expect(web.kill).toHaveBeenCalledWith("SIGTERM");
    expect(
      [...harness.timers.values()].some((timer) => timer.delayMs === 3_570),
    ).toBe(false);

    web.emit("close", null, "SIGTERM");
    expect(await supervised).toEqual({
      success: false,
      message: "Brain worker restart budget exhausted after 3 attempts",
      exitCode: 1,
    });
  });

  it("keeps ready worker starts in the rolling restart budget", async () => {
    const harness = createHarness();
    const supervised = supervise(harness);
    const web = harness.children[0];
    if (!web) throw new Error("Expected web child");
    web.emit("message", { type: "runtime-ready" });

    for (const [index, now] of [
      [1, 10],
      [2, 20],
      [3, 30],
    ] as const) {
      const child = harness.children[index];
      if (!child) throw new Error(`Expected worker ${index}`);
      child.emit("message", { type: "worker-ready" });
      child.emit("close", 1, null);
      if (index < 3) {
        harness.advanceTo(now);
        harness.fireTimer(10);
      }
    }

    expect(harness.reportIncident).toHaveBeenCalledWith({
      type: "worker-supervision-exhausted",
      attempts: 3,
      windowMs: 3_600,
    });
    web.emit("close", null, "SIGTERM");
    expect((await supervised).success).toBe(false);
  });

  it("kills a worker that misses its startup deadline and schedules recovery", async () => {
    const harness = createHarness();
    const supervised = supervise(harness);
    const web = harness.children[0];
    if (!web) throw new Error("Expected web child");
    web.emit("message", { type: "runtime-ready" });
    const worker = harness.children[1];
    if (!worker) throw new Error("Expected worker child");

    harness.fireTimer(100);
    expect(worker.kill).toHaveBeenCalledWith("SIGKILL");
    worker.emit("close", null, "SIGKILL");
    expect(
      [...harness.timers.values()].some((timer) => timer.delayMs === 10),
    ).toBe(true);

    harness.processEvents.emit("SIGTERM");
    web.emit("close", null, "SIGTERM");
    expect(await supervised).toEqual({ success: true });
  });

  it("kills and replaces a worker after three missed heartbeats", async () => {
    const harness = createHarness();
    const supervised = supervise(harness);
    const web = harness.children[0];
    if (!web) throw new Error("Expected web child");
    web.emit("message", { type: "runtime-ready" });
    const worker = harness.children[1];
    if (!worker) throw new Error("Expected worker child");
    worker.emit("message", { type: "worker-ready" });

    const firstWatchdog = [...harness.timers.entries()].find(
      ([, timer]) => timer.delayMs === 60,
    );
    if (!firstWatchdog) throw new Error("Expected worker heartbeat watchdog");

    worker.emit("message", { type: "worker-heartbeat" });
    expect(harness.timers.has(firstWatchdog[0])).toBe(false);
    expect(
      [...harness.timers.values()].some((timer) => timer.delayMs === 60),
    ).toBe(true);

    harness.fireTimer(60);
    expect(worker.kill).toHaveBeenCalledWith("SIGKILL");
    expect(harness.reportIncident).toHaveBeenCalledWith({
      type: "worker-heartbeat-timeout",
      missedBeats: 3,
      intervalMs: 20,
    });

    worker.emit("close", null, "SIGKILL");
    harness.advanceTo(10);
    harness.fireTimer(10);
    expect(harness.spawnImpl).toHaveBeenCalledTimes(3);

    const replacement = harness.children[2];
    if (!replacement) throw new Error("Expected replacement worker");
    harness.processEvents.emit("SIGTERM");
    replacement.emit("close", null, "SIGTERM");
    web.emit("close", null, "SIGTERM");
    expect(await supervised).toEqual({ success: true });
  });

  it("forwards shutdown to both children and escalates after the grace period", async () => {
    const harness = createHarness();
    const supervised = supervise(harness);
    const web = harness.children[0];
    if (!web) throw new Error("Expected web child");
    web.emit("message", { type: "runtime-ready" });
    const worker = harness.children[1];
    if (!worker) throw new Error("Expected worker child");
    worker.emit("message", { type: "worker-ready" });

    harness.processEvents.emit("SIGTERM");
    expect(web.kill).toHaveBeenCalledWith("SIGTERM");
    expect(worker.kill).toHaveBeenCalledWith("SIGTERM");
    harness.fireTimer(50);
    expect(web.kill).toHaveBeenCalledWith("SIGKILL");
    expect(worker.kill).toHaveBeenCalledWith("SIGKILL");

    worker.emit("close", null, "SIGKILL");
    web.emit("close", null, "SIGKILL");
    expect(await supervised).toEqual({ success: true });
  });
});

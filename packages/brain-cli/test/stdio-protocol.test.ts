import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  mock,
  spyOn,
} from "bun:test";
import { EventEmitter } from "node:events";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ConsoleLogger } from "@brains/utils/logger";
import { start } from "../src/commands/start";
import { resetBootFn, setBootFn, type BootFlags } from "../src/lib/boot";
import {
  resetCanonicalDefinition,
  setCanonicalDefinition,
} from "../src/lib/definition-registry";
import { runMigrationsChild } from "../src/lib/migrate-child";
import {
  childStdio,
  superviseRuntimeChildren,
} from "../src/lib/process-supervisor";
import type {
  SignalProcess,
  SpawnedProcess,
} from "../src/lib/spawn-bun-runner";
import { servesMcpOverStdio } from "../src/lib/stdio-protocol";

/**
 * A brain that serves MCP over stdio is launched by its client, which parses
 * the launched process's stdout and writes its stdin. Every process the
 * supervisor starts descends from that one, so each has to be kept off the
 * stream it does not own.
 */

const OWNS_THE_STREAM: unknown = ["inherit", "inherit", "inherit", "ipc"];
const KEPT_OFF_THE_STREAM: unknown = ["ignore", 2, 2, "ipc"];

const definition = {
  name: "brain",
  model: "gpt-6-luna",
  version: "1.0.0",
  capabilities: [],
  interfaces: [],
};

type FakeChild = EventEmitter &
  SpawnedProcess & { kill: ReturnType<typeof mock> };

function fakeChild(): FakeChild {
  return Object.assign(new EventEmitter(), {
    exitCode: null,
    killed: false,
    kill: mock((_signal?: number | NodeJS.Signals): boolean => true),
  });
}

function fakeSignals(): EventEmitter & SignalProcess {
  return Object.assign(new EventEmitter(), {
    env: process.env,
    kill: (): boolean => true,
  });
}

interface Spawned {
  args: string[];
  stdio: unknown;
}

/** Hands out `children` in order and records how each was spawned. */
function recordingSpawn(children: FakeChild[]): {
  spawned: Spawned[];
  spawnImpl: (
    command: string,
    args: string[],
    options: { stdio?: unknown },
  ) => FakeChild;
} {
  const remaining = [...children];
  const spawned: Spawned[] = [];
  return {
    spawned,
    spawnImpl: (_command, args, options): FakeChild => {
      spawned.push({ args, stdio: options.stdio });
      const next = remaining.shift();
      if (!next) throw new Error("spawned once too often");
      return next;
    },
  };
}

describe("servesMcpOverStdio", () => {
  it("reserves the stream only for active MCP when HTTP defaults off", () => {
    const core = { brain: "brain", bundles: ["core"] };
    expect(servesMcpOverStdio(core)).toBe(true);
    expect(servesMcpOverStdio({ bundles: ["core"] })).toBe(true);
    expect(servesMcpOverStdio({ ...core, bundles: ["core", "web"] })).toBe(
      false,
    );
    expect(servesMcpOverStdio({ ...core, bundles: ["core", "matrix"] })).toBe(
      false,
    );
    expect(servesMcpOverStdio({ ...core, http: { enabled: true } })).toBe(
      false,
    );
    expect(
      servesMcpOverStdio({
        ...core,
        bundles: ["core", "web"],
        http: { enabled: false },
      }),
    ).toBe(true);
    expect(servesMcpOverStdio({ ...core, remove: ["mcp"] })).toBe(false);
    expect(servesMcpOverStdio({ ...core, mode: "eval" })).toBe(false);
    expect(servesMcpOverStdio({ ...core, mode: "eval", add: ["mcp"] })).toBe(
      true,
    );
    expect(servesMcpOverStdio({ ...core, bundles: ["media"] })).toBe(false);
    expect(
      servesMcpOverStdio({ ...core, bundles: ["media"], add: ["mcp"] }),
    ).toBe(true);
    expect(servesMcpOverStdio({ ...core, brain: "@example/custom" })).toBe(
      false,
    );
  });

  it("is what brain.yaml asks of the MCP interface", () => {
    expect(
      servesMcpOverStdio({ plugins: { mcp: { transport: "stdio" } } }),
    ).toBe(true);
    expect(
      servesMcpOverStdio({ plugins: { mcp: { transport: "http" } } }),
    ).toBe(false);
    expect(servesMcpOverStdio({ plugins: { mcp: { mode: "debug" } } })).toBe(
      false,
    );
    expect(servesMcpOverStdio({ plugins: {} })).toBe(false);
    expect(servesMcpOverStdio({})).toBe(false);
  });
});

/** A child's streams, untyped so they compare against plain arrays. */
const stdioOf = (...args: Parameters<typeof childStdio>): unknown =>
  childStdio(...args);

describe("childStdio", () => {
  it("leaves every child on the supervisor's streams outside stdio mode", () => {
    for (const role of ["web", "worker", "git-broker"] as const) {
      expect(stdioOf(role, false)).toEqual(OWNS_THE_STREAM);
    }
    expect(stdioOf("migrate", false)).toEqual("inherit");
  });

  it("gives the protocol stream to the web child alone in stdio mode", () => {
    expect(stdioOf("web", true)).toEqual(OWNS_THE_STREAM);
    expect(stdioOf("worker", true)).toEqual(KEPT_OFF_THE_STREAM);
    expect(stdioOf("git-broker", true)).toEqual(KEPT_OFF_THE_STREAM);
    expect(stdioOf("migrate", true)).toEqual(["ignore", 2, 2]);
  });
});

describe("the supervisor in stdio mode", () => {
  it("starts the worker off the protocol stream and reports readiness on stderr", async () => {
    const web = fakeChild();
    const worker = fakeChild();
    const { spawned, spawnImpl } = recordingSpawn([web, worker]);
    const signals = fakeSignals();
    const stdout = spyOn(console, "log").mockImplementation(() => {});
    const stderr = spyOn(console, "error").mockImplementation(() => {});

    try {
      const supervised = superviseRuntimeChildren("/brain", "/dist/brain.js", {
        spawnImpl,
        processImpl: signals,
        stdioProtocol: true,
      });
      web.emit("message", { type: "runtime-ready" });
      worker.emit("message", { type: "worker-ready" });
      signals.emit("SIGTERM");
      worker.emit("close", null, "SIGTERM");
      web.emit("close", null, "SIGTERM");
      await supervised;

      expect(spawned.map(({ stdio }) => stdio)).toEqual([
        OWNS_THE_STREAM,
        KEPT_OFF_THE_STREAM,
      ]);
      expect(stderr.mock.calls.map(([line]) => line)).toEqual([
        "Brain web runtime ready",
        "Brain worker runtime ready",
      ]);
      expect(stdout).not.toHaveBeenCalled();
    } finally {
      stdout.mockRestore();
      stderr.mockRestore();
    }
  });

  it("starts the checkout owner off the protocol stream", async () => {
    const broker = fakeChild();
    const { spawned, spawnImpl } = recordingSpawn([broker]);
    const signals = fakeSignals();

    const supervised = superviseRuntimeChildren("/brain", "/dist/brain.js", {
      spawnImpl,
      processImpl: signals,
      stdioProtocol: true,
      reportReady: () => {},
      reportIncident: () => {},
      gitBroker: {
        socketPath: "/run/brain/git-broker.sock",
        checkoutPath: "/brain/brain-data",
      },
    });
    signals.emit("SIGTERM");
    broker.emit("close", null, "SIGTERM");
    await supervised;

    expect(spawned.map(({ stdio }) => stdio)).toEqual([KEPT_OFF_THE_STREAM]);
  });
});

describe("the migrate child in stdio mode", () => {
  it("runs off the protocol stream", async () => {
    const migrate = fakeChild();
    const { spawned, spawnImpl } = recordingSpawn([migrate]);

    const migrating = runMigrationsChild({
      cwd: "/brain",
      entrypointPath: "/dist/brain.js",
      spawnImpl,
      processImpl: fakeSignals(),
      stdioProtocol: true,
    });
    migrate.emit("close", 0, null);

    expect(await migrating).toEqual({ kind: "migrated" });
    expect(spawned[0]?.stdio).toEqual(["ignore", 2, 2]);
  });
});

describe("brain start on a brain that serves MCP over stdio", () => {
  let testDir: string;
  let previousApiKey: string | undefined;

  const writeBrainYaml = (transport: "stdio" | "http"): void => {
    writeFileSync(
      join(testDir, "brain.yaml"),
      [
        "brain: brain",
        "bundleContract: capability-bundles-v1",
        "bundles: [core]",
        "plugins:",
        "  mcp:",
        `    transport: ${transport}`,
        "",
      ].join("\n"),
    );
  };

  beforeEach(() => {
    testDir = join(
      tmpdir(),
      `brain-stdio-protocol-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    );
    mkdirSync(testDir, { recursive: true });
    previousApiKey = process.env["OPENAI_API_KEY"];
    process.env["OPENAI_API_KEY"] = "test-key";
    setCanonicalDefinition(definition);
  });

  afterEach(() => {
    if (previousApiKey === undefined) delete process.env["OPENAI_API_KEY"];
    else process.env["OPENAI_API_KEY"] = previousApiKey;
    rmSync(testDir, { recursive: true, force: true });
    resetBootFn();
    resetCanonicalDefinition();
    // Clears the process role and the reservation a start may have made.
    ConsoleLogger.resetInstance();
  });

  /** Run a whole supervised start and report how each child was spawned. */
  async function superviseOnce(): Promise<{
    spawned: Spawned[];
    readyLines: { stdout: unknown[]; stderr: unknown[] };
  }> {
    const migrate = fakeChild();
    const web = fakeChild();
    const worker = fakeChild();
    const broker = fakeChild();
    const { spawned, spawnImpl } = recordingSpawn([
      migrate,
      broker,
      web,
      worker,
    ]);
    const signals = fakeSignals();
    const stdout = spyOn(console, "log").mockImplementation(() => {});
    const stderr = spyOn(console, "error").mockImplementation(() => {});

    try {
      const started = start(
        testDir,
        { chat: false },
        {
          argv: ["start"],
          entrypointPath: "/tmp/brain.js",
          spawnImpl,
          processImpl: signals,
        },
      );
      await Bun.sleep(0);
      migrate.emit("close", 0, null);
      await Bun.sleep(0);
      broker.emit("message", { type: "broker-ready" });
      web.emit("message", { type: "runtime-ready" });
      worker.emit("message", { type: "worker-ready" });
      signals.emit("SIGTERM");
      worker.emit("close", null, "SIGTERM");
      web.emit("close", null, "SIGTERM");
      broker.emit("close", null, "SIGTERM");
      expect(await started).toEqual({ success: true });

      return {
        spawned,
        readyLines: {
          stdout: stdout.mock.calls.map(([line]) => line),
          stderr: stderr.mock.calls.map(([line]) => line),
        },
      };
    } finally {
      stdout.mockRestore();
      stderr.mockRestore();
    }
  }

  it("gives stdin and stdout to the web child alone, deciding from brain.yaml before it spawns anything", async () => {
    writeBrainYaml("stdio");

    const { spawned, readyLines } = await superviseOnce();

    expect(spawned).toEqual([
      {
        args: ["--no-orphans", "/tmp/brain.js", "start", "--child=migrate"],
        stdio: ["ignore", 2, 2],
      },
      {
        args: ["/tmp/brain.js", "start", "--child=git-broker"],
        stdio: KEPT_OFF_THE_STREAM,
      },
      {
        args: ["/tmp/brain.js", "start", "--child=web"],
        stdio: OWNS_THE_STREAM,
      },
      {
        args: ["/tmp/brain.js", "start", "--child=worker"],
        stdio: KEPT_OFF_THE_STREAM,
      },
    ]);
    expect(readyLines).toEqual({
      stdout: [],
      stderr: [
        "Brain git-broker runtime ready",
        "Brain web runtime ready",
        "Brain worker runtime ready",
      ],
    });
  });

  it("keeps logs and other children off a core-only brain's implicit MCP stream", async () => {
    writeFileSync(
      join(testDir, "brain.yaml"),
      "brain: brain\nbundleContract: capability-bundles-v1\nbundles: [core]\n",
    );
    const { spawned, readyLines } = await superviseOnce();
    expect(spawned.map(({ stdio }) => stdio)).toEqual([
      ["ignore", 2, 2],
      KEPT_OFF_THE_STREAM,
      OWNS_THE_STREAM,
      KEPT_OFF_THE_STREAM,
    ]);
    expect(readyLines.stdout).toEqual([]);
    const web = await startChild("web");
    expect(web.flags?.stopOnStdinEnd).toBe(true);
    expect(web).toMatchObject({ stdout: 0, stderr: 1 });
  });

  it("leaves an HTTP brain's children on the supervisor's streams", async () => {
    writeBrainYaml("http");

    const { spawned, readyLines } = await superviseOnce();

    expect(spawned.map(({ stdio }) => stdio)).toEqual([
      "inherit",
      OWNS_THE_STREAM,
      OWNS_THE_STREAM,
      OWNS_THE_STREAM,
    ]);
    expect(readyLines).toEqual({
      stdout: [
        "Brain git-broker runtime ready",
        "Brain web runtime ready",
        "Brain worker runtime ready",
      ],
      stderr: [],
    });
  });

  /** Start as a supervised child and report what its boot was asked for. */
  async function startChild(role: "web" | "worker"): Promise<{
    flags: BootFlags | undefined;
    stdout: number;
    stderr: number;
  }> {
    let flags: BootFlags | undefined;
    const stdout = spyOn(console, "info").mockImplementation(() => {});
    const stderr = spyOn(console, "error").mockImplementation(() => {});
    setBootFn(async (_cwd, _definition, bootFlags) => {
      flags = bootFlags;
      // The way every plugin of the runtime logs.
      ConsoleLogger.createFresh({ context: "plugin" }).info("registered");
    });

    try {
      const result = await start(
        testDir,
        { chat: false },
        { argv: ["start", `--child=${role}`], entrypointPath: "/tmp/brain.js" },
      );
      expect(result).toEqual({ success: true });
      return {
        flags,
        stdout: stdout.mock.calls.length,
        stderr: stderr.mock.calls.length,
      };
    } finally {
      stdout.mockRestore();
      stderr.mockRestore();
    }
  }

  it("boots the web child with its logs on stderr, stopping when the client closes stdin", async () => {
    writeBrainYaml("stdio");

    const web = await startChild("web");

    expect(web.flags?.stopOnStdinEnd).toBe(true);
    expect(web).toMatchObject({ stdout: 0, stderr: 1 });
  });

  it("boots the worker with its logs on stderr, and no say over the client's stdin", async () => {
    writeBrainYaml("stdio");

    const worker = await startChild("worker");

    expect(worker.flags?.stopOnStdinEnd).toBeUndefined();
    expect(worker).toMatchObject({ stdout: 0, stderr: 1 });
  });

  it("boots an HTTP brain's web child with its logs on stdout", async () => {
    writeBrainYaml("http");

    const web = await startChild("web");

    expect(web.flags?.stopOnStdinEnd).toBeUndefined();
    expect(web).toMatchObject({ stdout: 1, stderr: 0 });
  });
});

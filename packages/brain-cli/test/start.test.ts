import { describe, it, expect, beforeEach, afterEach, mock } from "bun:test";
import { existsSync, mkdirSync, writeFileSync, rmSync, mkdtempSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { EventEmitter } from "events";
import type { BootMode } from "@brains/core";
import { ConsoleLogger } from "@brains/utils/logger";
import { resolveRunnerType, start } from "../src/commands/start";
import {
  resetCanonicalDefinition,
  setCanonicalDefinition,
} from "../src/lib/definition-registry";
import { resetBootFn, setBootFn, type BootedBrain } from "../src/lib/boot";
import { MIGRATION_PREFLIGHT_EXIT_CODE } from "../src/lib/migrate-child";
import { InvalidSettingsError } from "@brains/utils/error";
import type {
  SignalProcess,
  SpawnedProcess,
} from "../src/lib/spawn-bun-runner";

const definition = {
  name: "brain",
  model: "gpt-6-luna",
  version: "1.0.0",
  capabilities: [],
  interfaces: [],
};

/** A brain without a content directory to keep history of, so no Git owner. */
const WITHOUT_CONTENT_FILES =
  "brain: brain\nbundleContract: capability-bundles-v1\nbundles: [core]\nremove: [directory-sync]\n";

function createTestBrainDir(): string {
  const dir = join(
    import.meta.dir,
    "tmp",
    `brain-start-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  );
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "brain.yaml"), WITHOUT_CONTENT_FILES);
  return dir;
}

// A core-only start reserves stdout as well as labeling a child process.
afterEach(() => ConsoleLogger.resetInstance());

describe("brain start", () => {
  it("should detect brain.yaml in target directory", () => {
    const appDir = createTestBrainDir();
    try {
      expect(existsSync(join(appDir, "brain.yaml"))).toBe(true);
    } finally {
      rmSync(appDir, { recursive: true, force: true });
    }
  });

  it("should detect monorepo context by checking for bun.lock", () => {
    const monorepoRoot = join(import.meta.dir, "..", "..", "..");
    expect(existsSync(join(monorepoRoot, "bun.lock"))).toBe(true);
  });

  it("should detect standalone context by absence of bun.lock", () => {
    const isolatedDir = join(
      tmpdir(),
      `brain-start-standalone-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    );
    mkdirSync(isolatedDir, { recursive: true });
    try {
      expect(existsSync(join(isolatedDir, "bun.lock"))).toBe(false);
    } finally {
      rmSync(isolatedDir, { recursive: true, force: true });
    }
  });
});

describe("start subprocess lifecycle", () => {
  it("forwards SIGINT to the spawned runner and cleans up listeners", async () => {
    const appDir = createTestBrainDir();

    // Object.assign gives the intersection its own type, so the emitter
    // genuinely carries these members instead of being asserted to.
    const fakeProcess: EventEmitter & SignalProcess = Object.assign(
      new EventEmitter(),
      {
        env: process.env,
        kill: (): boolean => true,
      },
    );

    const child: EventEmitter &
      SpawnedProcess & { kill: ReturnType<typeof mock> } = Object.assign(
      new EventEmitter(),
      {
        exitCode: null,
        killed: false,
        kill: mock((): boolean => true),
      },
    );
    child.kill = mock((signal?: number | NodeJS.Signals) => {
      child.killed = true;
      expect(signal).toBe("SIGINT");
      return true;
    });

    const spawnImpl = mock((): SpawnedProcess => child);

    try {
      const resultPromise = start(
        appDir,
        { chat: false },
        {
          spawnImpl,
          // No cast: SignalProcess is already the narrow structural type the
          // supervisor needs, and an EventEmitter carrying `env` satisfies it.
          processImpl: fakeProcess,
        },
      );

      expect(spawnImpl).toHaveBeenCalledWith(
        "bun",
        [
          "--no-orphans",
          "run",
          expect.stringContaining("shell/app/src/runner.ts"),
          "--mcp-stdio",
        ],
        expect.objectContaining({ cwd: appDir }),
      );
      expect(fakeProcess.listenerCount("SIGINT")).toBe(1);
      expect(fakeProcess.listenerCount("SIGTERM")).toBe(1);
      expect(fakeProcess.listenerCount("exit")).toBe(1);

      fakeProcess.emit("SIGINT");
      expect(child.kill).toHaveBeenCalledWith("SIGINT");

      child.emit("close", null, "SIGINT");
      const result = await resultPromise;

      expect(result.success).toBe(true);
      expect(fakeProcess.listenerCount("SIGINT")).toBe(0);
      expect(fakeProcess.listenerCount("SIGTERM")).toBe(0);
      expect(fakeProcess.listenerCount("exit")).toBe(0);
      expect(spawnImpl).toHaveBeenCalled();
    } finally {
      rmSync(appDir, { recursive: true, force: true });
    }
  });
});

describe("builtin process supervision", () => {
  let testDir: string;
  let previousApiKey: string | undefined;

  beforeEach(() => {
    testDir = join(
      tmpdir(),
      `brain-supervisor-test-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    );
    mkdirSync(testDir, { recursive: true });
    writeFileSync(
      join(testDir, "brain.yaml"),
      "brain: brain\nbundleContract: capability-bundles-v1\nbundles: [core]\n",
    );
    previousApiKey = process.env["OPENAI_API_KEY"];
    process.env["OPENAI_API_KEY"] = "test-key";
    setCanonicalDefinition(definition);
  });

  afterEach(() => {
    if (previousApiKey === undefined) {
      delete process.env["OPENAI_API_KEY"];
    } else {
      process.env["OPENAI_API_KEY"] = previousApiKey;
    }
    rmSync(testDir, { recursive: true, force: true });
    resetBootFn();
    resetCanonicalDefinition();
  });

  /** A child process the test closes when it chooses. */
  function fakeChild(): EventEmitter &
    SpawnedProcess & { kill: ReturnType<typeof mock> } {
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

  it("migrates in a child that exits, then spawns the Git owner, web and worker, never loading the brain itself", async () => {
    const fakeProcess = fakeSignals();
    const migrateChild = fakeChild();
    const webChild = fakeChild();
    const workerChild = fakeChild();
    const brokerChild = fakeChild();
    const children = [migrateChild, brokerChild, webChild, workerChild];
    const spawned: string[][] = [];
    const spawnImpl = mock((_command: string, args: string[]) => {
      spawned.push(args);
      const next = children.shift();
      if (!next) throw new Error("spawned once too often");
      return next;
    });
    const boot = mock(async (): Promise<void> => {});
    setBootFn(boot);
    // The supervisor must never evaluate the brain's module graph.
    const loadBrain = mock(async () => definition);
    setCanonicalDefinition(loadBrain);

    const resultPromise = start(
      testDir,
      { chat: false },
      {
        argv: ["start"],
        entrypointPath: "/tmp/brain.js",
        spawnImpl,
        processImpl: fakeProcess,
      },
    );

    await Bun.sleep(0);
    expect(spawned).toEqual([
      ["--no-orphans", "/tmp/brain.js", "start", "--child=migrate"],
    ]);
    migrateChild.emit("close", 0, null);
    await Bun.sleep(0);
    expect(spawned[1]).toEqual([
      "/tmp/brain.js",
      "start",
      "--child=git-broker",
    ]);
    expect(spawned).toHaveLength(2);
    brokerChild.emit("message", { type: "broker-ready" });
    expect(spawned[2]).toEqual(["/tmp/brain.js", "start", "--child=web"]);

    webChild.emit("message", { type: "runtime-ready" });
    expect(spawned[3]).toEqual(["/tmp/brain.js", "start", "--child=worker"]);
    workerChild.emit("message", { type: "worker-ready" });
    fakeProcess.emit("SIGTERM");
    workerChild.emit("close", null, "SIGTERM");
    webChild.emit("close", null, "SIGTERM");
    brokerChild.emit("close", null, "SIGTERM");

    expect(await resultPromise).toEqual({ success: true });
    expect(boot).not.toHaveBeenCalled();
    expect(loadBrain).not.toHaveBeenCalled();
  });

  it("does not spawn the web child when migrations fail", async () => {
    const migrateChild = fakeChild();
    const spawnImpl = mock(() => migrateChild);

    const resultPromise = start(
      testDir,
      { chat: false },
      {
        argv: ["start"],
        entrypointPath: "/tmp/brain.js",
        spawnImpl,
        processImpl: fakeSignals(),
      },
    );
    await Bun.sleep(0);
    migrateChild.emit("close", 1, null);

    const result = await resultPromise;
    expect(result.success).toBe(false);
    expect(result.message).toContain("migrations failed");
    expect(spawnImpl).toHaveBeenCalledTimes(1);
  });

  // The child printed which check stopped it; the closing line must not
  // blame a migration that never ran.
  it("does not call it a failed migration when the migrate child stopped on a check before migrating", async () => {
    const migrateChild = fakeChild();
    const spawnImpl = mock(() => migrateChild);

    const resultPromise = start(
      testDir,
      { chat: false },
      {
        argv: ["start"],
        entrypointPath: "/tmp/brain.js",
        spawnImpl,
        processImpl: fakeSignals(),
      },
    );
    await Bun.sleep(0);
    migrateChild.emit("close", MIGRATION_PREFLIGHT_EXIT_CODE, null);

    const result = await resultPromise;
    expect(result.success).toBe(false);
    expect(result.message).not.toContain("migrations failed");
    expect(result.message).toBe(
      "Brain not started: a check that runs before migrating failed, as printed above. No migration ran.",
    );
    expect(spawnImpl).toHaveBeenCalledTimes(1);
  });

  it("exits the migrate child with the preflight status when a model key is missing", async () => {
    delete process.env["OPENAI_API_KEY"];
    const boot = mock(async (): Promise<void> => {});
    setBootFn(boot);

    const result = await start(
      testDir,
      { chat: false },
      { argv: ["start", "--child=migrate"], entrypointPath: "/tmp/brain.js" },
    );

    expect(result.success).toBe(false);
    expect(result.message).toContain("The brain's models cannot run");
    expect(result.exitCode).toBe(MIGRATION_PREFLIGHT_EXIT_CODE);
    expect(boot).not.toHaveBeenCalled();
  });

  it("exits the migrate child with the preflight status when no model is configured", async () => {
    const { model: _model, ...withoutModel } = definition;
    setCanonicalDefinition(withoutModel);
    const boot = mock(async (): Promise<void> => {});
    setBootFn(boot);

    const result = await start(
      testDir,
      { chat: false },
      { argv: ["start", "--child=migrate"], entrypointPath: "/tmp/brain.js" },
    );

    expect(result.success).toBe(false);
    expect(result.message).toContain("No AI model configured");
    expect(result.exitCode).toBe(MIGRATION_PREFLIGHT_EXIT_CODE);
    expect(boot).not.toHaveBeenCalled();
  });

  it("does not call a setting that does not validate a failed migration", async () => {
    setBootFn(async (): Promise<void> => {
      throw new InvalidSettingsError([
        { name: "kind", inBrainYaml: true, message: "Invalid input" },
      ]);
    });

    const result = await start(
      testDir,
      { chat: false },
      { argv: ["start", "--child=migrate"], entrypointPath: "/tmp/brain.js" },
    );

    expect(result.message).toContain("kind: Invalid input");
    expect(result.message).toContain(join(testDir, "brain.yaml"));
    expect(result.exitCode).toBe(MIGRATION_PREFLIGHT_EXIT_CODE);
  });

  it("exits the migrate child with an ordinary failure when a migration fails", async () => {
    setBootFn(async (): Promise<void> => {
      throw new Error("SQLITE_ERROR: no such table: entities");
    });

    const result = await start(
      testDir,
      { chat: false },
      { argv: ["start", "--child=migrate"], entrypointPath: "/tmp/brain.js" },
    );

    expect(result.success).toBe(false);
    expect(result.message).toContain("SQLITE_ERROR: no such table: entities");
    expect(result.exitCode).toBeUndefined();
  });

  it("fails as a command, naming the file and place, when brain.yaml is malformed", async () => {
    writeFileSync(
      join(testDir, "brain.yaml"),
      "brain: brain\nbundles: [core\nname: broken\n",
    );

    const result = await start(testDir, { chat: false }, { argv: ["start"] });

    expect(result.success).toBe(false);
    expect(result.message).toContain(join(testDir, "brain.yaml"));
    expect(result.message).toMatch(/\(\d+:\d+\)/);
  });

  it("starts nothing more when it is stopped while migrating", async () => {
    const fakeProcess = fakeSignals();
    const migrateChild = fakeChild();
    const spawnImpl = mock(() => migrateChild);

    const resultPromise = start(
      testDir,
      { chat: false },
      {
        argv: ["start"],
        entrypointPath: "/tmp/brain.js",
        spawnImpl,
        processImpl: fakeProcess,
      },
    );
    await Bun.sleep(0);
    fakeProcess.emit("SIGTERM");
    expect(migrateChild.kill).toHaveBeenCalledWith("SIGTERM");
    migrateChild.emit("close", null, "SIGTERM");

    expect(await resultPromise).toEqual({ success: true });
    expect(spawnImpl).toHaveBeenCalledTimes(1);
  });

  it("names both places to set a missing model before boot or migration", async () => {
    const { model, ...withoutModel } = definition;
    setCanonicalDefinition(withoutModel);
    const boot = mock(async (): Promise<void> => {});
    setBootFn(boot);
    const result = await start(testDir, { chat: false, mode: "startup-check" });
    expect(result.success).toBeFalse();
    expect(result.message).toContain(
      'No AI model configured. Set "model" in defineBrain() or brain.yaml.',
    );
    expect(boot).not.toHaveBeenCalled();

    writeFileSync(
      join(testDir, "brain.yaml"),
      `${WITHOUT_CONTENT_FILES}model: ${model}\n`,
    );
    expect(
      (await start(testDir, { chat: false, mode: "startup-check" })).success,
    ).toBeTrue();
    expect(boot).toHaveBeenCalledTimes(1);
  });

  it("runs the migrations as the migrate child, and exits", async () => {
    const spawnImpl = mock(() => {
      throw new Error("a migrate child spawns nothing");
    });
    const boot = mock(async (): Promise<void> => {});
    setBootFn(boot);

    const result = await start(
      testDir,
      { chat: false },
      {
        argv: ["start", "--child=migrate"],
        entrypointPath: "/tmp/brain.js",
        spawnImpl,
      },
    );

    expect(result).toEqual({ success: true });
    expect(boot).toHaveBeenCalledWith(testDir, definition, {
      chat: false,
      operation: "migrate",
    });
    expect(spawnImpl).not.toHaveBeenCalled();
  });

  const childRoles: Array<"web" | "worker"> = ["web", "worker"];
  it.each(childRoles)(
    "boots the %s child without recursively spawning another child",
    async (childRole) => {
      const spawnImpl = mock(() => {
        throw new Error("nested supervisor");
      });
      const boot = mock(async (): Promise<void> => {});
      setBootFn(boot);

      const result = await start(
        testDir,
        { chat: false },
        {
          argv: ["start", `--child=${childRole}`],
          entrypointPath: "/tmp/brain.js",
          spawnImpl,
        },
      );

      expect(result).toEqual({ success: true });
      expect(spawnImpl).not.toHaveBeenCalled();
      expect(boot).toHaveBeenCalledWith(testDir, definition, {
        chat: false,
        childRole,
        migrationsCompleted: true,
        ...(childRole === "web" && { stopOnStdinEnd: true }),
      });
    },
  );
});

describe("resolveRunnerType", () => {
  let testDir: string;

  beforeEach(() => {
    testDir = mkdtempSync(join(tmpdir(), "brain-start-test-"));
    resetCanonicalDefinition();
  });

  afterEach(() => {
    if (existsSync(testDir)) {
      rmSync(testDir, { recursive: true, force: true });
    }
    resetBootFn();
    resetCanonicalDefinition();
  });

  it("should return 'builtin' when the definition is registered", () => {
    setCanonicalDefinition(definition);
    expect(resolveRunnerType(testDir)).toBe("builtin");
  });

  it("should return undefined when nothing matches", () => {
    expect(resolveRunnerType(testDir)).toBeUndefined();
  });

  it("should return 'monorepo' for a directory inside the current repo", () => {
    expect(resolveRunnerType(import.meta.dir)).toBe("monorepo");
  });

  // The bundled CLI runs the one module graph production runs; mixing the
  // source shell with a bundled model held two copies of every module.
  it("boots the bundled definition even inside the repo", () => {
    setCanonicalDefinition(definition);
    expect(resolveRunnerType(import.meta.dir)).toBe("builtin");
  });

  it("should pass startup-check mode through to builtin boot without requiring OPENAI_API_KEY", async () => {
    const previousApiKey = process.env["OPENAI_API_KEY"];
    delete process.env["OPENAI_API_KEY"];

    const brainDir = join(
      tmpdir(),
      `brain-start-startup-check-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    );
    mkdirSync(brainDir, { recursive: true });
    writeFileSync(join(brainDir, "brain.yaml"), WITHOUT_CONTENT_FILES);

    const seenFlags: Array<{
      chat: boolean;
      mode?: BootMode;
    }> = [];
    const stop = mock(async (): Promise<void> => {});
    const bootedBrain: BootedBrain = {
      getShell: () => ({
        getMCPService: () => ({
          getCliTools: () => [],
          listTools: () => [],
        }),
      }),
      stop,
    };
    setCanonicalDefinition(definition);
    setBootFn(async (_cwd, _definition, flags) => {
      seenFlags.push(flags);
      return bootedBrain;
    });

    try {
      const result = await start(brainDir, {
        chat: false,
        mode: "startup-check",
      });

      expect(result.success).toBe(true);
      expect(seenFlags).toEqual([{ chat: false, mode: "startup-check" }]);
      expect(stop).toHaveBeenCalledTimes(1);
    } finally {
      if (previousApiKey === undefined) {
        delete process.env["OPENAI_API_KEY"];
      } else {
        process.env["OPENAI_API_KEY"] = previousApiKey;
      }
      rmSync(brainDir, { recursive: true, force: true });
    }
  });

  it("should forward --startup-check to subprocess runners", async () => {
    const appDir = createTestBrainDir();
    const child: EventEmitter &
      SpawnedProcess & { kill: ReturnType<typeof mock> } = Object.assign(
      new EventEmitter(),
      {
        exitCode: null,
        killed: false,
        kill: mock((): boolean => true),
      },
    );
    child.kill = mock(() => true);

    let spawnedArgs: string[] = [];
    const spawnImpl = mock((_command: string, args: string[]) => {
      spawnedArgs = args;
      return child;
    });

    try {
      const resultPromise = start(
        appDir,
        { chat: false, mode: "startup-check" },
        { spawnImpl },
      );

      child.emit("close", 0, null);
      const result = await resultPromise;

      expect(result.success).toBe(true);
      expect(spawnImpl).toHaveBeenCalled();
      expect(spawnedArgs).toContain("--startup-check");
    } finally {
      rmSync(appDir, { recursive: true, force: true });
    }
  });
});

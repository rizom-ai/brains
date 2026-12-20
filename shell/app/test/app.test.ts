import { describe, it, expect, mock, afterEach, spyOn } from "bun:test";
import { App } from "../src/app";
import {
  STARTUP_CHECK_API_KEY,
  buildShellConfig,
  toAppConfig,
} from "../src/shell-config";
import { MigrationManager } from "../src/migration-manager";
import { appConfigSchema } from "../src/types";
import { Shell } from "@brains/core";
import { ProcessExited } from "@brains/test-utils";
import { createMockShell } from "./helpers/mock-shell";
import { deferred } from "@brains/utils/deferred";

const originalNodeEnv = process.env["NODE_ENV"];

afterEach(() => {
  if (originalNodeEnv === undefined) {
    delete process.env["NODE_ENV"];
  } else {
    process.env["NODE_ENV"] = originalNodeEnv;
  }
});

// Create a mock Shell
describe("App", () => {
  describe("create", () => {
    it("should create an app with default config", () => {
      const mockShell = createMockShell();
      const app = App.create({}, mockShell);
      expect(app).toBeDefined();
      expect(app.getShell()).toBe(mockShell);
    });

    it("should create an app with custom config", () => {
      const mockShell = createMockShell();
      const app = App.create(
        {
          name: "test-app",
          version: "2.0.0",
          database: "/tmp/test.db",
          ai: { providerKeys: { openai: "test-key" } },
          logLevel: "debug",
        },
        mockShell,
      );
      // The custom config must not displace the shell it was handed.
      expect(app.getShell()).toBe(mockShell);
    });

    it("should parse config with defaults", () => {
      const config = appConfigSchema.parse({});
      expect(config.name).toBe("brain-app");
      expect(config.version).toBe("1.0.0");
    });

    it("should validate config schema", () => {
      // Valid configs
      expect(() => {
        appConfigSchema.parse({
          name: "test",
          version: "1.0.0",
        });
      }).not.toThrow();

      expect(() => {
        appConfigSchema.parse({
          logLevel: "debug",
        });
      }).not.toThrow();
    });
  });

  describe("lifecycle", () => {
    it("should handle stop gracefully without initialization", async () => {
      const mockShell = createMockShell();
      const app = App.create({}, mockShell);

      await expect(app.stop()).resolves.toBeUndefined();
      expect(mockShell.shutdown).toHaveBeenCalled();
    });

    it("should share one in-flight stop operation", async () => {
      const shutdown = deferred();
      const mockShell = createMockShell();
      mockShell.shutdown = mock(() => shutdown.promise);
      const app = App.create({}, mockShell);

      const first = app.stop();
      const second = app.stop();
      await Promise.resolve();

      expect(second).toBe(first);
      expect(mockShell.shutdown).toHaveBeenCalledTimes(1);

      shutdown.resolve();
      await first;
    });

    it("should acquire signal listeners once and release them on stop", async () => {
      const mockShell = createMockShell();
      const app = App.create({}, mockShell);
      const existingSigint = new Set(process.listeners("SIGINT"));
      const existingSigterm = new Set(process.listeners("SIGTERM"));

      await app.start();
      await app.start();

      const sigintHandler = process
        .listeners("SIGINT")
        .find((listener) => !existingSigint.has(listener));
      const sigtermHandler = process
        .listeners("SIGTERM")
        .find((listener) => !existingSigterm.has(listener));
      expect(sigintHandler).toBeDefined();
      expect(sigtermHandler).toBeDefined();

      await app.stop();

      expect(process.listeners("SIGINT")).not.toContain(sigintHandler);
      expect(process.listeners("SIGTERM")).not.toContain(sigtermHandler);
    });

    it("should run only one shutdown fiber for concurrent signals", async () => {
      const mockShell = createMockShell();
      const app = App.create({}, mockShell);
      const existingSigint = new Set(process.listeners("SIGINT"));
      const existingSigterm = new Set(process.listeners("SIGTERM"));
      const originalExit = process.exit;
      const exit = mock((code?: number): never => {
        throw new ProcessExited(code);
      });

      try {
        process.exit = exit;
        await app.start();
        const sigintHandler = process
          .listeners("SIGINT")
          .find((listener) => !existingSigint.has(listener));
        const sigtermHandler = process
          .listeners("SIGTERM")
          .find((listener) => !existingSigterm.has(listener));
        if (!sigintHandler || !sigtermHandler) {
          throw new Error("Expected app signal handlers");
        }

        sigintHandler("SIGINT");
        sigtermHandler("SIGTERM");
        await Bun.sleep(10);

        expect(mockShell.shutdown).toHaveBeenCalledTimes(1);
        expect(exit).toHaveBeenCalledTimes(1);
        expect(exit).toHaveBeenCalledWith(0);
      } finally {
        process.exit = originalExit;
        await app.stop();
      }
    });

    it("should initialize shell during app initialization", async () => {
      const mockShell = createMockShell();
      const app = App.create({ logLevel: "error" }, mockShell);

      await app.initialize();

      expect(mockShell.initialize).toHaveBeenCalled();
    });

    it("registers the terminal chat interface when the runtime asks for it", async () => {
      // A bundled `brain chat` carries `chat`, not `--cli`, on its command
      // line; the runtime option is its only way to ask for the REPL.
      expect(process.argv).not.toContain("--cli");
      const mockShell = createMockShell();
      const app = App.create({ logLevel: "error" }, mockShell);

      await app.initialize(undefined, { cli: true });

      expect(mockShell.getPluginManager().registerPlugin).toHaveBeenCalledWith(
        expect.objectContaining({ id: "cli", type: "interface" }),
      );
    });

    it("registers no terminal chat interface unless asked", async () => {
      const mockShell = createMockShell();
      const app = App.create({ logLevel: "error" }, mockShell);

      await app.initialize();

      expect(
        mockShell.getPluginManager().registerPlugin,
      ).not.toHaveBeenCalled();
    });

    it("skips child migrations only after the supervisor schema barrier", async () => {
      const mockShell = createMockShell();
      const migrationSpy = spyOn(
        MigrationManager.prototype,
        "runAllMigrations",
      ).mockImplementation(async () => undefined);
      const createFreshSpy = spyOn(Shell, "createFresh").mockReturnValue(
        mockShell,
      );

      try {
        const app = App.create({});
        await app.initialize(undefined, { migrationsCompleted: true });

        expect(migrationSpy).not.toHaveBeenCalled();
        expect(mockShell.initialize).toHaveBeenCalled();
      } finally {
        createFreshSpy.mockRestore();
        migrationSpy.mockRestore();
      }
    });
  });

  describe("shared initialization", () => {
    it("migrates, constructs, registers the CLI and boots only once", async () => {
      const app = App.create({});
      const migration = deferred();
      const entered = deferred();
      const migrate = spyOn(app, "migrate").mockImplementation(() => {
        entered.resolve();
        return migration.promise;
      });
      const shell = createMockShell();
      const create = spyOn(Shell, "createFresh").mockReturnValue(shell);
      try {
        const first = app.initialize(undefined, { cli: true });
        await entered.promise;
        const second = app.initialize({}, { cli: true });
        migration.resolve();
        await Promise.all([first, second]);
        await app.initialize(undefined, { cli: true });
        expect(migrate).toHaveBeenCalledTimes(1);
        expect(create).toHaveBeenCalledTimes(1);
        expect(shell.getPluginManager().registerPlugin).toHaveBeenCalledTimes(
          1,
        );
        expect(shell.initialize).toHaveBeenCalledTimes(1);
      } finally {
        migration.resolve();
        create.mockRestore();
        await app.stop();
      }
      expect(shell.shutdown).toHaveBeenCalledTimes(1);
    });

    it("rejects conflicting modes and roles without disturbing the owner", async () => {
      const shell = createMockShell();
      const app = App.create({}, shell);
      const owner = app.initialize(undefined, { processRole: "web" });
      await expect(
        app.initialize({ mode: "startup-check" }, { processRole: "web" }),
      ).rejects.toThrow("mode");
      await expect(
        app.initialize(undefined, { processRole: "worker" }),
      ).rejects.toThrow("role");
      await owner;
      expect(shell.initialize).toHaveBeenCalledTimes(1);
      await app.stop();
    });

    it.each(["CLI registration", "boot"])(
      "reports one %s failure to both callers and shuts down once",
      async (phase) => {
        const shell = createMockShell();
        const error = new Error(`${phase} failed`);
        if (phase === "boot") {
          shell.initialize = mock(async () => {
            throw error;
          });
        } else {
          spyOn(shell.getPluginManager(), "registerPlugin").mockImplementation(
            () => {
              throw error;
            },
          );
        }
        const app = App.create({}, shell);
        const results = await Promise.allSettled([
          app.initialize(undefined, { cli: true }),
          app.initialize(undefined, { cli: true }),
        ]);
        expect(results).toEqual([
          { status: "rejected", reason: error },
          { status: "rejected", reason: error },
        ]);
        expect(shell.initialize).toHaveBeenCalledTimes(
          phase === "boot" ? 1 : 0,
        );
        expect(shell.shutdown).toHaveBeenCalledTimes(1);
        await app.stop();
        expect(shell.shutdown).toHaveBeenCalledTimes(1);
      },
    );
  });

  describe("stop during boot", () => {
    it("starts shutdown during boot and joins teardown before returning", async () => {
      const shell = createMockShell();
      const booting = deferred();
      const boot = deferred();
      const closing = deferred();
      const draining = deferred();
      const release = deferred();
      const order: string[] = [];
      shell.initialize = mock(() => {
        booting.resolve();
        return boot.promise;
      });
      shell.shutdown = mock(async () => {
        closing.resolve();
        await boot.promise;
        draining.resolve();
        await release.promise;
        order.push("closed");
      });
      const app = App.create({}, shell);
      const first = app.initialize().then(() => {
        order.push("returned");
      });
      const second = app.initialize();
      await booting.promise;
      const stopping = app.stop();
      await closing.promise;
      boot.resolve();
      await draining.promise;
      release.resolve();
      await Promise.all([first, second, stopping]);
      expect(order).toEqual(["closed", "returned"]);
      expect(shell.initialize).toHaveBeenCalledTimes(1);
      expect(shell.shutdown).toHaveBeenCalledTimes(1);
    });

    it("handles SIGTERM while the shell boots, and reports no readiness", async () => {
      const boot = deferred();
      const mockShell = createMockShell();
      mockShell.initialize = mock(() => boot.promise);
      const app = App.create({ logLevel: "error" }, mockShell);
      const existing = new Set(process.listeners("SIGTERM"));
      const originalExit = process.exit;
      const exit = mock((code?: number): never => {
        throw new ProcessExited(code);
      });
      const resume = spyOn(process.stdin, "resume");
      const onRuntimeReady = mock(() => {});

      try {
        process.exit = exit;
        const running = app.run({ onRuntimeReady });
        await Bun.sleep(0);
        const sigterm = process
          .listeners("SIGTERM")
          .find((listener) => !existing.has(listener));
        expect(sigterm).toBeDefined();

        sigterm?.("SIGTERM");
        boot.resolve();
        await running;
        await app.stop();
        await Bun.sleep(0);

        expect(mockShell.shutdown).toHaveBeenCalledTimes(1);
        expect(exit).toHaveBeenCalledWith(0);
        expect(exit).not.toHaveBeenCalledWith(1);
        expect(onRuntimeReady).not.toHaveBeenCalled();
        expect(resume).not.toHaveBeenCalled();
      } finally {
        process.exit = originalExit;
        resume.mockRestore();
        await app.stop();
      }
    });

    it("stops when stdin ends, for a runtime asked to", async () => {
      const mockShell = createMockShell();
      const app = App.create({ logLevel: "error" }, mockShell);
      const existing = new Set(process.stdin.listeners("end"));
      const originalExit = process.exit;
      const exit = mock((code?: number): never => {
        throw new ProcessExited(code);
      });
      const resume = spyOn(process.stdin, "resume").mockImplementation(
        () => process.stdin,
      );

      try {
        process.exit = exit;
        await app.run({ stopOnStdinEnd: true });
        const stdinEnded = process.stdin
          .listeners("end")
          .find((listener) => !existing.has(listener));
        expect(stdinEnded).toBeDefined();
        expect(mockShell.shutdown).not.toHaveBeenCalled();

        stdinEnded?.();
        await app.stop();
        await Bun.sleep(0);

        expect(mockShell.shutdown).toHaveBeenCalledTimes(1);
        expect(exit).toHaveBeenCalledWith(0);
        expect(
          process.stdin.listeners("end").filter((l) => !existing.has(l)),
        ).toEqual([]);
      } finally {
        process.exit = originalExit;
        resume.mockRestore();
        await app.stop();
      }
    });

    it("leaves stdin's end alone for a runtime not asked to stop on it", async () => {
      const mockShell = createMockShell();
      const app = App.create({ logLevel: "error" }, mockShell);
      const before = process.stdin.listeners("end").length;
      const resume = spyOn(process.stdin, "resume").mockImplementation(
        () => process.stdin,
      );

      try {
        await app.run();
        expect(process.stdin.listeners("end")).toHaveLength(before);
      } finally {
        resume.mockRestore();
        await app.stop();
      }
    });

    it("waits out a migration it was stopped during and starts no shell", async () => {
      const migration = deferred();
      const entered = deferred();
      const migrationSpy = spyOn(
        MigrationManager.prototype,
        "runAllMigrations",
      ).mockImplementation(() => {
        entered.resolve();
        return migration.promise;
      });
      const createFreshSpy = spyOn(Shell, "createFresh");

      try {
        const app = App.create({});
        const initializing = app.initialize();
        await entered.promise;
        const joined = app.initialize();
        let stopped = false;
        const stopping = app.stop().then(() => {
          stopped = true;
        });
        await Promise.resolve();
        expect(stopped).toBe(false);

        migration.resolve();
        await Promise.all([initializing, joined, stopping]);

        expect(migrationSpy).toHaveBeenCalledTimes(1);
        expect(createFreshSpy).not.toHaveBeenCalled();
      } finally {
        createFreshSpy.mockRestore();
        migrationSpy.mockRestore();
      }
    });

    it("does not boot a shell once stop has begun", async () => {
      const mockShell = createMockShell();
      const app = App.create({ logLevel: "error" }, mockShell);

      await app.stop();
      await app.initialize();

      expect(mockShell.initialize).not.toHaveBeenCalled();
    });
  });

  describe("getters", () => {
    it("should provide access to shell", () => {
      const mockShell = createMockShell();
      const app = App.create({}, mockShell);
      expect(app.getShell()).toBe(mockShell);
    });
  });
});

describe("buildShellConfig", () => {
  // A pure function of AppConfig and initialize options. These used to spy
  // Shell.createFresh to capture what App passed it — six spies, each with a
  // MigrationManager spy beside it and a try/finally to restore both — when
  // the thing under test was a value that could simply be returned.

  it("grants the CLI operator admin by rule ahead of the configured rules", () => {
    // Durable, so the write-time re-check of a queued job resolves the same
    // authority the CLI asserted at admission. A rule rather than an admin
    // seed: seeds only reach auth.db on a brain's first start.
    const shellConfig = buildShellConfig(
      toAppConfig({
        permissions: {
          admins: ["discord:owner"],
          rules: [{ pattern: "mcp:http", level: "admin" }],
        },
      }),
    );

    expect(shellConfig.permissions).toEqual({
      admins: ["discord:owner"],
      rules: [
        { pattern: "service:brain-cli", level: "admin" },
        { pattern: "mcp:http", level: "admin" },
      ],
    });
  });

  it("grants the CLI operator admin when nothing configures permissions", () => {
    expect(buildShellConfig(toAppConfig({})).permissions).toEqual({
      rules: [{ pattern: "service:brain-cli", level: "admin" }],
    });
  });

  it("injects a startup-check key placeholder for every provider without a key", () => {
    const shellConfig = buildShellConfig(toAppConfig({}), {
      mode: "startup-check",
    });

    expect(shellConfig.ai?.providerKeys).toEqual({
      anthropic: STARTUP_CHECK_API_KEY,
      openai: STARTUP_CHECK_API_KEY,
      google: STARTUP_CHECK_API_KEY,
    });
  });

  it("leaves ai unset outside startup-check when nothing configures it", () => {
    expect(buildShellConfig(toAppConfig({})).ai).toBeUndefined();
  });

  it("prefers a configured key over the startup-check placeholder", () => {
    const shellConfig = buildShellConfig(
      toAppConfig({ ai: { providerKeys: { openai: "real" } } }),
      { mode: "startup-check" },
    );

    expect(shellConfig.ai?.providerKeys?.openai).toBe("real");
    expect(shellConfig.ai?.providerKeys?.anthropic).toBe(STARTUP_CHECK_API_KEY);
  });

  it("derives site URLs from the deployment and prefers local ones outside production", () => {
    delete process.env["NODE_ENV"];

    const shellConfig = buildShellConfig(
      toAppConfig({
        deployment: {
          domain: "brain.example.com",
          ports: { production: 9090 },
        },
      }),
    );

    expect(shellConfig.siteBaseUrl).toBe("brain.example.com");
    expect(shellConfig.localSiteUrl).toBe("http://localhost:9090");
    expect(shellConfig.preferLocalUrls).toBe(true);
    expect(shellConfig.production).toBe(false);
  });

  it("prefers public URLs in production", () => {
    process.env["NODE_ENV"] = "production";

    const shellConfig = buildShellConfig(
      toAppConfig({
        deployment: {
          domain: "brain.example.com",
          ports: { production: 9090 },
        },
      }),
    );

    expect(shellConfig.preferLocalUrls).toBe(false);
    expect(shellConfig.production).toBe(true);
  });

  it("passes a configured identity through", () => {
    const identity = {
      name: "Test Assistant",
      role: "Technical assistant",
      purpose: "Help with technical tasks",
      values: ["precision", "efficiency"],
    };

    expect(buildShellConfig(toAppConfig({ identity })).identity).toEqual(
      identity,
    );
  });

  it("leaves identity unset when none is configured", () => {
    // The shell owns the default; App must not invent one or the shell's own
    // default becomes unreachable.
    expect(buildShellConfig(toAppConfig({})).identity).toBeUndefined();
  });
});

import { describe, expect, it, mock, spyOn } from "bun:test";
import { handleCLI, type CliIo } from "../src/cli";
import { CLI_OPERATOR_ACTOR } from "../src/cli-operator";
import { createMockShell } from "./helpers/mock-shell";
import { App } from "../src/app";
import { defineConfig } from "../src/config";
import type { ToolResponse } from "@brains/mcp-service";
import { z } from "@brains/utils/zod";
import {
  createSilentLogger,
  createTestDatabase,
  createTestDirectory,
} from "@brains/test-utils";
import { JobQueueService } from "@brains/job-queue";
import { migrateJobQueue } from "@brains/job-queue/migrate";

/**
 * handleCLI takes everything it touches outside its arguments — argv, output,
 * exit, the App factory — through one injected object. So the test hands it a
 * fake and reads outcomes off that fake: no patching of process or console,
 * nothing to restore, and nothing left behind for the next file.
 */

/** Thrown by the fake exit so control flow stops exactly as process.exit would. */
class CliExit extends Error {
  readonly code: number;
  constructor(code: number) {
    super(`cli exit ${code}`);
    this.name = "CliExit";
    this.code = code;
  }
}

interface FakeIo extends CliIo {
  logged: string[];
  errored: string[];
}

function fakeIo(
  argv: string[],
  app: Partial<CliIo["app"]> = {},
  env: CliIo["env"] = {},
): FakeIo {
  const logged: string[] = [];
  const errored: string[] = [];
  return {
    argv,
    env,
    logged,
    errored,
    log: (line): void => {
      logged.push(line);
    },
    error: (line, ...detail): void => {
      errored.push([line, ...detail.map(String)].join(" "));
    },
    exit: (code): never => {
      throw new CliExit(code);
    },
    app: {
      create: app.create ?? App.create,
      run: app.run ?? (async (): Promise<void> => undefined),
    },
  };
}

/** The exit code handleCLI ended with, or null when it returned normally. */
async function exitCodeOf(run: Promise<void>): Promise<number | null> {
  return run.then(
    () => null,
    (error: unknown) => {
      if (error instanceof CliExit) return error.code;
      throw error;
    },
  );
}

const testConfig = defineConfig({
  name: "test-app",
  version: "2.1.0",
  ai: { providerKeys: { openai: "test-key" } },
  plugins: [],
});

describe("handleCLI", () => {
  it("does not create a missing queue in the configured data directory", async () => {
    const { dir, cleanup } = await createTestDirectory();
    try {
      const io = fakeIo(
        ["diagnostics", "reconciliation"],
        {},
        { XDG_DATA_HOME: dir },
      );
      expect(await exitCodeOf(handleCLI(testConfig, undefined, io))).toBe(1);
      expect(io.errored.join("\n")).toContain("No job queue database");
      expect(await Bun.file(`${dir}/brain-jobs.db`).exists()).toBe(false);
    } finally {
      await cleanup();
    }
  });

  it("lists only reconciliation flags without booting a worker or exposing payloads", async () => {
    const logger = createSilentLogger();
    const db = await createTestDatabase({
      prefix: "brain-reconciliation-",
      filename: "jobs.db",
      migrate: (url) => migrateJobQueue({ url }, logger),
    });
    const jobQueueDatabase = { url: db.url };
    const config = { ...testConfig, shellConfig: { jobQueueDatabase } };
    const queue = db.track(
      JobQueueService.createFresh(jobQueueDatabase, logger),
    );
    queue.registerHandler("test:send", {
      validateAndParse: (data) => data,
      process: async () => {},
    });
    const claim = async (): Promise<{ id: string; token: string }> => {
      const id = await queue.enqueue({
        type: "test:send",
        data: { private: "recipient" },
        options: {
          maxRetries: 0,
          source: "test",
          metadata: { operationType: "data_processing" },
        },
      });
      const job = await queue.dequeue();
      if (!job?.attemptId) throw new Error("Expected a claim");
      return { id, token: job.attemptId };
    };
    try {
      const ordinary = await claim();
      const reason = new Error("private diagnostic");
      await queue.fail(ordinary.id, reason, ordinary.token);
      const flagged = await claim();
      await queue.flagForReconciliation(flagged.id, flagged.token, reason);
      const io = fakeIo(["diagnostics", "reconciliation"], {
        create: () => {
          throw new Error("Diagnostics must not boot the app");
        },
      });
      expect(await exitCodeOf(handleCLI(config, undefined, io))).toBe(0);
      const report = io.logged.join("\n");
      expect(report).toContain(flagged.id);
      expect(report).toContain("test:send");
      expect(report).not.toContain(ordinary.id);
      expect(report).not.toContain(flagged.token);
      expect(report).not.toContain("private diagnostic");
      expect(report).not.toContain("recipient");
      expect((await queue.getStatus(flagged.id))?.status).toBe("failed");
    } finally {
      await db.cleanup();
    }
  });

  it("runs the app by default", async () => {
    const run = mock(async (): Promise<void> => undefined);
    const io = fakeIo([], { run });

    const code = await exitCodeOf(handleCLI(testConfig, undefined, io));

    expect(code).toBeNull();
    expect(run).toHaveBeenCalledWith(testConfig);
  });

  it("says once, as it starts, which former variable names the brain still relies on", async () => {
    const run = mock(async (): Promise<void> => undefined);
    const io = fakeIo(
      [],
      { run },
      {
        SETUP_EMAIL_FROM: "brain@example.com",
        SETUP_EMAIL_TO: "me@example.com",
        MAIL_TO: "me@example.com",
      },
    );

    await exitCodeOf(handleCLI(testConfig, undefined, io));

    expect(io.errored).toEqual([
      "SETUP_EMAIL_FROM is deprecated: name it MAIL_FROM. The former name stops working in 0.3.0.",
    ]);
    expect(run).toHaveBeenCalledWith(testConfig);
  });

  it("forwards runtime options to the app when given", async () => {
    const run = mock(async (): Promise<void> => undefined);
    const io = fakeIo([], { run });
    const runtimeOptions = { migrationsCompleted: true };

    await handleCLI(testConfig, runtimeOptions, io);

    expect(run).toHaveBeenCalledWith(testConfig, undefined, runtimeOptions);
  });

  it.each(["--help", "-h"])("prints help and exits 0 on %s", async (flag) => {
    const run = mock(async (): Promise<void> => undefined);
    const io = fakeIo([flag], { run });

    const code = await exitCodeOf(handleCLI(testConfig, undefined, io));

    expect(code).toBe(0);
    expect(io.logged.join("\n")).toContain("test-app v2.1.0");
    expect(io.logged.join("\n")).toContain("Usage:");
    expect(run).not.toHaveBeenCalled();
  });

  it.each(["--version", "-v"])(
    "prints the version and exits 0 on %s",
    async (flag) => {
      const io = fakeIo([flag]);

      const code = await exitCodeOf(handleCLI(testConfig, undefined, io));

      expect(code).toBe(0);
      expect(io.logged).toEqual(["test-app v2.1.0"]);
    },
  );

  it("lets --help win over other flags", async () => {
    const run = mock(async (): Promise<void> => undefined);
    const io = fakeIo(["--help", "--cli"], { run });

    const code = await exitCodeOf(handleCLI(testConfig, undefined, io));

    expect(code).toBe(0);
    expect(io.logged.join("\n")).toContain("Usage:");
    expect(run).not.toHaveBeenCalled();
  });

  it("treats an unknown flag as a normal run", async () => {
    const run = mock(async (): Promise<void> => undefined);
    const io = fakeIo(["--unknown-flag"], { run });

    await handleCLI(testConfig, undefined, io);

    expect(run).toHaveBeenCalledWith(testConfig);
  });

  it("initializes in startup-check mode and stops without running", async () => {
    // A real App with its two methods spied: App is a class, so no literal
    // satisfies typeof App.create, and only initialize and stop need observing.
    const app = App.create(testConfig);
    const initialize = spyOn(app, "initialize").mockResolvedValue(undefined);
    const stop = spyOn(app, "stop").mockResolvedValue(undefined);
    const create = mock(() => app);
    const run = mock(async (): Promise<void> => undefined);
    const io = fakeIo(["--startup-check"], { create, run });

    const code = await exitCodeOf(handleCLI(testConfig, undefined, io));

    expect(code).toBeNull();
    expect(create).toHaveBeenCalledWith(testConfig);
    expect(initialize).toHaveBeenCalledWith({ mode: "startup-check" });
    expect(stop).toHaveBeenCalled();
    expect(run).not.toHaveBeenCalled();
  });

  it("exports deploy config as JSON and exits 0 without booting", async () => {
    const config = defineConfig({
      name: "deployable",
      version: "3.0.0",
      plugins: [],
    });
    const create = mock(() => {
      throw new Error("must not boot for --export-deploy-config");
    });
    const io = fakeIo(["--export-deploy-config"], { create });

    const code = await exitCodeOf(handleCLI(config, undefined, io));

    expect(code).toBe(0);
    expect(create).not.toHaveBeenCalled();
    const exported: unknown = JSON.parse(io.logged.join("\n"));
    expect(exported).toMatchObject({ name: "deployable", version: "3.0.0" });
  });

  it("invokes --tool as the CLI operator with admin authority", async () => {
    // The command line is the brain's own interface. Whoever runs it owns
    // the data directory, so the runner must say so: a tool invoked with no
    // level runs as an anonymous caller and is refused by any entity-action
    // policy, while the bundled runtime already asserts admin.
    const handler = mock(
      async (_input: unknown, _context: unknown): Promise<ToolResponse> => ({
        success: true,
        message: "ok",
      }),
    );
    const app = App.create(
      testConfig,
      createMockShell([{ name: "probe", handler }]),
    );
    const initialize = spyOn(app, "initialize").mockResolvedValue(undefined);
    const io = fakeIo(["--tool", "probe", "--tool-input", '{"dryRun":true}'], {
      create: mock(() => app),
    });

    const code = await exitCodeOf(handleCLI(testConfig, undefined, io));

    expect(code).toBe(0);
    // A one-shot process owns no runtime work. A full boot would start a job
    // worker on the queue's stable slot and supersede the running app's
    // worker session, which then stops claiming jobs until it is restarted.
    // The bundled runtime already boots tools register-only; so must this path.
    expect(initialize).toHaveBeenCalledWith({ mode: "register-only" });
    expect(handler).toHaveBeenCalledWith(
      { dryRun: true },
      {
        interfaceType: "cli",
        actor: { kind: "service", serviceId: "brain-cli" },
        userPermissionLevel: "admin",
      },
    );
    expect(CLI_OPERATOR_ACTOR).toEqual({
      kind: "service",
      serviceId: "brain-cli",
    });
    expect(io.logged).toEqual(["ok"]);
  });

  it("runs a one-shot tool without the brain's interfaces or HTTP host", async () => {
    const handler = mock(async (): Promise<ToolResponse> => ({
      success: true,
      message: "ok",
    }));
    const config = defineConfig({
      ...testConfig,
      http: { enabled: true, preview: true },
    });
    const app = App.create(
      config,
      createMockShell([{ name: "probe", handler }]),
    );
    spyOn(app, "initialize").mockResolvedValue(undefined);
    const create = mock((_config: Parameters<typeof App.create>[0]) => app);
    const io = fakeIo(["--tool", "probe"], { create });

    expect(await exitCodeOf(handleCLI(config, undefined, io))).toBe(0);

    expect(create.mock.calls[0]?.[0]).toMatchObject({
      http: { enabled: false, preview: true },
    });
  });

  it("invokes --cli-command through the same register-only boot", async () => {
    const handler = mock(
      async (_input: unknown, _context: unknown): Promise<ToolResponse> => ({
        success: true,
        message: "listed",
      }),
    );
    const app = App.create(
      testConfig,
      createMockShell([
        { name: "probe", handler, cli: { name: "probe" }, inputSchema: {} },
      ]),
    );
    const initialize = spyOn(app, "initialize").mockResolvedValue(undefined);
    const io = fakeIo(["--cli-command", "probe"], { create: mock(() => app) });

    const code = await exitCodeOf(handleCLI(testConfig, undefined, io));

    expect(code).toBe(0);
    expect(initialize).toHaveBeenCalledWith({ mode: "register-only" });
    expect(io.logged).toEqual(["listed"]);
  });

  /** Run `--cli-command build` against a build tool with an environment. */
  async function runBuild(cliFlags: Record<string, unknown>): Promise<{
    code: number | null;
    errored: string;
    input: unknown;
  }> {
    const handler = mock(
      async (_input: unknown, _context: unknown): Promise<ToolResponse> => ({
        success: true,
        message: "built",
      }),
    );
    const app = App.create(
      testConfig,
      createMockShell([
        {
          name: "site-builder_build-site",
          handler,
          cli: { name: "build" },
          inputSchema: {
            environment: z.enum(["preview", "production"]).optional(),
          },
        },
      ]),
    );
    spyOn(app, "initialize").mockResolvedValue(undefined);
    const io = fakeIo(
      ["--cli-command", "build", "--cli-flags", JSON.stringify(cliFlags)],
      { create: mock(() => app) },
    );
    const code = await exitCodeOf(handleCLI(testConfig, undefined, io));
    return {
      code,
      errored: io.errored.join("\n"),
      input: handler.mock.calls[0]?.[0],
    };
  }

  it("sets a --cli-command input field from the flag that names it", async () => {
    const result = await runBuild({ environment: "preview" });

    expect(result.code).toBe(0);
    expect(result.input).toEqual({ environment: "preview" });
  });

  it("rejects a --cli-command flag that names no input field", async () => {
    const result = await runBuild({ enviroment: "preview" });

    expect(result.code).toBe(1);
    expect(result.errored).toContain(
      "Unknown flag --enviroment for `brain build`. Did you mean --environment?",
    );
    expect(result.input).toBeUndefined();
  });

  it("rejects --tool-input that is not JSON with exit 1", async () => {
    const create = mock(() => {
      throw new Error("must not boot when the input is unusable");
    });
    const io = fakeIo(["--tool", "system_status", "--tool-input", "{nope"], {
      create,
    });

    const code = await exitCodeOf(handleCLI(testConfig, undefined, io));

    expect(code).toBe(1);
    expect(io.errored.join("\n")).toContain("--tool-input must be valid JSON");
    expect(create).not.toHaveBeenCalled();
  });
});

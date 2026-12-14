import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import { existsSync, mkdirSync, rmSync, writeFileSync, mkdtempSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { createTool } from "@brains/mcp-service";
import { z } from "@brains/utils/zod";
import { commands, runCommand } from "../src/run-command";
import { parseArgs } from "../src/parse-args";
import { operate, operateRawTool } from "../src/commands/operate";
import { resolveRunnerType } from "../src/commands/start";
import { resetBootFn, setBootFn, type BootedBrain } from "../src/lib/boot";
import {
  resetCanonicalDefinition,
  setCanonicalDefinition,
} from "../src/lib/definition-registry";

const definition = {
  name: "brain",
  model: "gpt-6-luna",
  version: "1.0.0",
  capabilities: [],
  interfaces: [],
};

describe("operate with the builtin canonical definition", () => {
  let testDir: string;

  beforeEach(() => {
    testDir = mkdtempSync(join(tmpdir(), "brain-operate-test-"));
    writeFileSync(
      join(testDir, "brain.yaml"),
      "brain: brain\nbundleContract: capability-bundles-v1\nbundles: [core]\n",
    );
    resetCanonicalDefinition();
    resetBootFn();
  });

  afterEach(() => {
    if (existsSync(testDir)) {
      rmSync(testDir, { recursive: true, force: true });
    }
    resetCanonicalDefinition();
    resetBootFn();
  });

  it("detects builtin mode when the definition is registered", () => {
    setCanonicalDefinition(definition);
    expect(resolveRunnerType(testDir)).toBe("builtin");
  });

  it("explains how to supply a missing model for a CLI tool call", async () => {
    setCanonicalDefinition({ ...definition, model: "  " });
    const result = await runCommand(
      parseArgs(["tool", "notes_greet", "{}"]),
      testDir,
    );
    expect(result.success).toBeFalse();
    expect(result.message).toContain(
      'No AI model configured. Set "model" in defineBrain() or brain.yaml.',
    );
  });

  it("has no builtin mode without a registered definition", () => {
    expect(resolveRunnerType(testDir)).toBeUndefined();
  });

  /** Boot a fake brain whose only CLI tool is `build`; returns its last input. */
  function bootWithBuildTool(): { environment: () => string | undefined } {
    setCanonicalDefinition(definition);
    let requestedEnvironment: string | undefined;
    const buildTool = createTool(
      "site-builder",
      "build-site",
      "Build the site",
      z.object({
        environment: z.enum(["preview", "production"]).optional(),
      }),
      async (input) => {
        requestedEnvironment = input.environment;
        return { success: true, message: "build requested", data: {} };
      },
      { cli: { name: "build" } },
    );
    setBootFn(async (): Promise<BootedBrain> => ({
      getShell: () => ({
        getMCPService: () => ({
          getCliTools: () => [{ pluginId: "site-builder", tool: buildTool }],
          listTools: () => [{ pluginId: "site-builder", tool: buildTool }],
        }),
      }),
    }));
    return { environment: () => requestedEnvironment };
  }

  it("builds the preview for `brain build --preview`, as for `brain build preview`", async () => {
    const build = bootWithBuildTool();

    const result = await runCommand(parseArgs(["build", "--preview"]), testDir);

    expect(result.success).toBe(true);
    expect(build.environment()).toBe("preview");
  });

  it("rejects --preview for a brain command without an environment", async () => {
    setCanonicalDefinition(definition);
    let called = false;
    const statusTool = createTool(
      "system",
      "status",
      "Status",
      z.object({}),
      async () => {
        called = true;
        return { success: true, data: {} };
      },
      { cli: { name: "status" } },
    );
    setBootFn(async (): Promise<BootedBrain> => ({
      getShell: () => ({
        getMCPService: () => ({
          getCliTools: () => [{ pluginId: "system", tool: statusTool }],
          listTools: () => [{ pluginId: "system", tool: statusTool }],
        }),
      }),
    }));

    const result = await runCommand(
      parseArgs(["status", "--preview"]),
      testDir,
    );

    expect(result.success).toBe(false);
    expect(result.message).toContain(
      "Unknown flag --preview for `brain status`",
    );
    expect(called).toBe(false);
  });

  it("sets an input field from the flag that names it", async () => {
    const build = bootWithBuildTool();

    const result = await runCommand(
      parseArgs(["build", "--environment", "preview"]),
      testDir,
    );

    expect(result.success).toBe(true);
    expect(build.environment()).toBe("preview");
  });

  it("rejects a flag that names no input field, suggesting the closest", async () => {
    const build = bootWithBuildTool();

    const result = await runCommand(
      parseArgs(["build", "--enviroment", "preview"]),
      testDir,
    );

    expect(result.success).toBe(false);
    expect(result.message).toContain(
      "Unknown flag --enviroment for `brain build`. Did you mean --environment?",
    );
    expect(build.environment()).toBeUndefined();
  });

  it("leaves the environment to the tool without --preview", async () => {
    const build = bootWithBuildTool();

    const result = await runCommand(parseArgs(["build"]), testDir);

    expect(result.success).toBe(true);
    expect(build.environment()).toBeUndefined();
  });

  it("invokes CLI tools on the shell returned by the booted app", async () => {
    const build = bootWithBuildTool();

    const result = await operate(testDir, "build", ["preview"], {});

    expect(result.success).toBe(true);
    expect(build.environment()).toBe("preview");
  });

  it("leaves reporting a refused tool call to the CLI entrypoint", async () => {
    bootWithBuildTool();
    const stderr = spyOn(console, "error").mockImplementation(() => {});
    try {
      const result = await operateRawTool(testDir, "site-builder_build-site", {
        environment: "unknown",
      });
      expect(result.success).toBeFalse();
      expect(result.message).toContain("environment");
      expect(stderr).not.toHaveBeenCalled();
    } finally {
      stderr.mockRestore();
    }
  });

  it("replays generated confirmation args for bundled raw tools", async () => {
    setCanonicalDefinition(definition);
    let confirmedInput: unknown;
    const writeTool = createTool(
      "fixture",
      "write",
      "Write fixture data",
      z.object({
        value: z.string(),
        confirmed: z.literal(true).optional(),
        confirmationToken: z.string().optional(),
      }),
      async (input) => {
        if (!input.confirmed) {
          return {
            needsConfirmation: true,
            toolName: "fixture_write",
            summary: "Write fixture data?",
            args: {
              ...input,
              confirmed: true,
              confirmationToken: "generated-token",
            },
          };
        }
        confirmedInput = input;
        return { success: true, data: { written: input.value } };
      },
    );
    let stopped = false;
    setBootFn(async (): Promise<BootedBrain> => ({
      getShell: () => ({
        getMCPService: () => ({
          getCliTools: () => [],
          listTools: () => [{ pluginId: "fixture", tool: writeTool }],
        }),
      }),
      stop: async (): Promise<void> => {
        stopped = true;
      },
    }));

    const result = await operateRawTool(
      testDir,
      "fixture_write",
      { value: "saved" },
      { confirm: true },
    );

    expect(result.success).toBe(true);
    expect(confirmedInput).toEqual({
      value: "saved",
      confirmed: true,
      confirmationToken: "generated-token",
    });
    expect(stopped).toBe(true);
  });

  it("rejects raw-tool flags when an external runner is present", async () => {
    const monorepoDir = mkdtempSync(join(tmpdir(), "brain-tool-runner-"));
    try {
      writeFileSync(join(monorepoDir, "bun.lock"), "");
      mkdirSync(join(monorepoDir, "shell", "app", "src"), { recursive: true });
      writeFileSync(join(monorepoDir, "shell", "app", "src", "runner.ts"), "");
      writeFileSync(join(monorepoDir, "brain.yaml"), "brain: brain\n");

      const tool = commands.find((command) => command.name === "tool");
      if (!tool) throw new Error("tool command is not registered");

      const result = await tool.run(
        { args: ["system_status"], flags: { yes: true } },
        monorepoDir,
      );

      expect(result.success).toBe(false);
      expect(result.message).toContain("external runner");
    } finally {
      rmSync(monorepoDir, { recursive: true, force: true });
    }
  });

  it("fails gracefully without a runner or definition", async () => {
    const result = await operate(testDir, "status", [], {});
    expect(result.success).toBe(false);
    expect(result.message).toContain("Could not find brain runner");
  });
});

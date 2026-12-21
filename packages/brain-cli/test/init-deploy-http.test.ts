import { afterEach, describe, expect, it } from "bun:test";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BRAIN_RECIPE_NAMES } from "../src/lib/brain-recipes";
import { parseArgs } from "../src/parse-args";
import { runCommand } from "../src/run-command";

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0))
    rmSync(dir, { recursive: true, force: true });
});

function workspace(): string {
  const dir = mkdtempSync(join(tmpdir(), "brain-init-deploy-"));
  dirs.push(dir);
  return dir;
}

function init(cwd: string, ...flags: string[]): ReturnType<typeof runCommand> {
  return runCommand(
    parseArgs(["init", "mybrain", ...flags, "--no-interactive"]),
    cwd,
  );
}

/**
 * A deployed container is a brain served over HTTP: Kamal routes to it and
 * waits for /health/ready. A brain with no HTTP listener serves MCP over
 * stdio and exits when stdin closes, so its deploy would restart forever.
 */
describe("brain init --deploy and the brain's HTTP listener", () => {
  it("refuses the headless recipe, saying why and what to choose, and writes nothing", async () => {
    const cwd = workspace();

    const result = await init(cwd, "--recipe", "headless", "--deploy");

    expect(result.success).toBe(false);
    expect(result.message).toContain("no HTTP listener");
    expect(result.message).toContain("/health/ready");
    expect(result.message).toContain("--recipe personal");
    expect(existsSync(join(cwd, "mybrain"))).toBe(false);
  });

  it("refuses an existing brain.yaml whose bundles serve no HTTP", async () => {
    const cwd = workspace();
    mkdirSync(join(cwd, "mybrain"));
    writeFileSync(
      join(cwd, "mybrain", "brain.yaml"),
      "brain: brain\nbundleContract: capability-bundles-v1\nbundles: [core, media]\n",
    );

    const result = await init(cwd, "--deploy");

    expect(result.success).toBe(false);
    expect(result.message).toContain("no HTTP listener");
    expect(existsSync(join(cwd, "mybrain", "config", "deploy.yml"))).toBe(
      false,
    );
  });

  it("deploys an existing core brain that turns HTTP on itself", async () => {
    const cwd = workspace();
    mkdirSync(join(cwd, "mybrain"));
    writeFileSync(
      join(cwd, "mybrain", "brain.yaml"),
      "brain: brain\nbundleContract: capability-bundles-v1\nbundles: [core]\nhttp:\n  enabled: true\n",
    );

    const result = await init(cwd, "--deploy");

    expect(result.success).toBe(true);
    expect(existsSync(join(cwd, "mybrain", "config", "deploy.yml"))).toBe(true);
  });

  it("deploys every other recipe", async () => {
    for (const recipe of BRAIN_RECIPE_NAMES.filter((r) => r !== "headless")) {
      const cwd = workspace();

      const result = await init(cwd, "--recipe", recipe, "--deploy");

      expect(result.success).toBe(true);
      expect(existsSync(join(cwd, "mybrain", "config", "deploy.yml"))).toBe(
        true,
      );
    }
  });

  it("still scaffolds the headless recipe for local use", async () => {
    const cwd = workspace();

    const result = await init(cwd, "--recipe", "headless");

    expect(result.success).toBe(true);
    expect(existsSync(join(cwd, "mybrain", "brain.yaml"))).toBe(true);
  });
});

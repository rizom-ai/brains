import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import {
  rmSync,
  existsSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { z } from "@brains/utils/zod";
import cliPackage from "../package.json" with { type: "json" };
import { generatePinPackageJson, type pin } from "../src/commands/pin";

const pinModuleSchema = z.object({
  pin: z.custom<typeof pin>((value) => typeof value === "function"),
});

const pinnedPackageSchema = z.object({
  dependencies: z.object({ "@rizom/brain": z.string() }),
});

describe("brain pin", () => {
  let testDir: string;

  beforeEach(() => {
    testDir = mkdtempSync(join(tmpdir(), "brain-pin-test-"));
  });

  afterEach(() => {
    if (existsSync(testDir)) {
      rmSync(testDir, { recursive: true, force: true });
    }
  });

  describe("generatePinPackageJson", () => {
    it("should generate package.json with pinned version", () => {
      const pkg = generatePinPackageJson("0.1.0");
      expect(pkg.dependencies["@rizom/brain"]).toBe("0.1.0");
    });

    it("should set private: true", () => {
      const pkg = generatePinPackageJson("0.1.0");
      expect(pkg.private).toBe(true);
    });

    it("should have a name field", () => {
      const pkg = generatePinPackageJson("0.1.0");
      expect(pkg.name).toBe("brain-instance");
    });
  });

  it("pins the running CLI's version when run from the published bundle", async () => {
    // The published CLI is one bundle built on CI. Bun bakes the build
    // machine's source directory into a bundled `__dirname`, so a version
    // read relative to it misses on every user's machine and pinned 0.1.0.
    const sourceDir = join(import.meta.dir, "..", "src", "commands");
    const distDir = join(testDir, "node_modules", "@rizom", "brain", "dist");
    mkdirSync(distDir, { recursive: true });
    const build = await Bun.build({
      entrypoints: [join(sourceDir, "pin.ts")],
      outdir: distDir,
      target: "bun",
    });
    expect(build.success).toBe(true);
    const bundle = readFileSync(join(distDir, "pin.js"), "utf-8");
    expect(bundle.includes(sourceDir)).toBe(false);

    const instanceDir = join(testDir, "my-brain");
    mkdirSync(instanceDir);
    writeFileSync(join(instanceDir, "brain.yaml"), "brain: rover\n");

    const bundled = pinModuleSchema.parse(
      await import(join(distDir, "pin.js")),
    );
    const installs: string[] = [];
    const result = bundled.pin(instanceDir, (cwd) => {
      installs.push(cwd);
    });

    const pinned = pinnedPackageSchema.parse(
      JSON.parse(readFileSync(join(instanceDir, "package.json"), "utf-8")),
    );
    expect(pinned.dependencies["@rizom/brain"]).toBe(cliPackage.version);
    expect(installs).toEqual([instanceDir]);
    expect(result).toEqual({
      success: true,
      message: `Pinned @rizom/brain@${cliPackage.version}. Local version will be used on next 'brain start'.`,
    });
  });
});

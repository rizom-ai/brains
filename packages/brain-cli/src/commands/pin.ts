import { existsSync, writeFileSync } from "fs";
import { join } from "path";
import { execSync } from "child_process";
import type { CommandResult } from "../lib/command-result";
import pkg from "../../package.json" with { type: "json" };

interface PinPackageJson {
  name: string;
  private: boolean;
  dependencies: Record<string, string>;
}

/**
 * Generate a package.json that pins @rizom/brain to a specific version.
 */
export function generatePinPackageJson(version: string): PinPackageJson {
  return {
    name: "brain-instance",
    private: true,
    dependencies: {
      "@rizom/brain": version,
    },
  };
}

/**
 * Pin the current @rizom/brain version by creating package.json and installing.
 *
 * This locks the brain instance to the version of the CLI running it. The
 * version is imported, not read at runtime, so the published bundle carries it.
 * When a local @rizom/brain is detected, the global CLI re-execs with the
 * local copy.
 */
export function pin(
  cwd: string,
  install: (cwd: string) => void = runBunInstall,
): CommandResult {
  const pkgPath = join(cwd, "package.json");

  if (existsSync(pkgPath)) {
    return {
      success: false,
      message:
        "package.json already exists. Edit it manually to change the pinned version.",
    };
  }

  if (!existsSync(join(cwd, "brain.yaml"))) {
    return {
      success: false,
      message: `No brain.yaml found in ${cwd}. Run 'brain init <dir>' first.`,
    };
  }

  const version = pkg.version;
  writeFileSync(
    pkgPath,
    JSON.stringify(generatePinPackageJson(version), null, 2) + "\n",
  );

  try {
    install(cwd);
  } catch {
    return {
      success: false,
      message:
        "Created package.json but 'bun install' failed. Run it manually.",
    };
  }

  return {
    success: true,
    message: `Pinned @rizom/brain@${version}. Local version will be used on next 'brain start'.`,
  };
}

function runBunInstall(cwd: string): void {
  execSync("bun install", { cwd, stdio: "inherit" });
}

import { existsSync } from "fs";
import { dirname, join } from "path";
import { hasCanonicalDefinition } from "./definition-registry";

/**
 * Detect monorepo root by walking up looking for bun.lock.
 */
export function findMonorepoRoot(from: string): string | undefined {
  let dir = from;
  let parent = dirname(dir);
  while (dir !== parent) {
    if (existsSync(join(dir, "bun.lock"))) {
      return dir;
    }
    dir = parent;
    parent = dirname(dir);
  }
  return undefined;
}

/**
 * Find the monorepo runner script.
 */
export function findRunner(cwd: string): { path: string } | undefined {
  const monorepoRoot = findMonorepoRoot(cwd);

  if (monorepoRoot) {
    const runner = join(monorepoRoot, "shell", "app", "src", "runner.ts");
    if (existsSync(runner)) {
      return { path: runner };
    }
  }

  return undefined;
}

/**
 * Determine runner type for a directory. A process that carries the bundled
 * definition boots it, inside the monorepo too, so a running brain is always
 * one module graph, the one production runs; the source runner serves only a
 * CLI run from source.
 */
export function resolveRunnerType(
  cwd: string,
): "monorepo" | "builtin" | undefined {
  if (hasCanonicalDefinition()) return "builtin";
  if (findRunner(cwd)) return "monorepo";
  return undefined;
}

/** The source runner, when this process runs from source in the monorepo. */
export function sourceRunner(cwd: string): { path: string } | undefined {
  return resolveRunnerType(cwd) === "monorepo" ? findRunner(cwd) : undefined;
}

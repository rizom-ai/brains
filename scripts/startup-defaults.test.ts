import { describe, expect, it } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

/**
 * Defaults are written only once startup content has settled, which comes
 * after a successful import when the brain has one. "A sync finished" also
 * comes after a failed one, when content the sync never imported may still
 * be on disk: whatever listens to it must write nothing. These listen to it
 * and write nothing.
 */
const ALLOWED = new Map([
  [
    "shell/core/src/initialization/shellBootloader.ts",
    "waits for the import to settle startup content",
  ],
  [
    "plugins/site-builder/src/plugin.ts",
    "builds the site again from stored content after a failed import",
  ],
  [
    "plugins/profile/src/plugin.ts",
    "notes that the import succeeded, before settled content allows its write",
  ],
]);

const ROOT = join(import.meta.dir, "..");
const LISTENS =
  /\b(?:listen|subscribe)\(\s*(?:SYSTEM_CHANNELS\.initialSyncCompleted|initialSyncCompletedChannel)\b/;

function sourcesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    if (name === "node_modules" || name === "test" || name === "dist")
      return [];
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourcesUnder(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

describe("what a finished sync starts", () => {
  it("is never a default written: only known listeners act on it", () => {
    const listeners = ["shell", "plugins", "entities", "shared", "packages"]
      .flatMap((top) =>
        readdirSync(join(ROOT, top)).flatMap((pkg) => {
          const src = join(ROOT, top, pkg, "src");
          try {
            return statSync(src).isDirectory() ? sourcesUnder(src) : [];
          } catch {
            // A workspace without sources has nothing to listen with.
            return [];
          }
        }),
      )
      .filter((file) => LISTENS.test(readFileSync(file, "utf8")))
      .map((file) => relative(ROOT, file))
      .sort();
    expect(listeners).toEqual([...ALLOWED.keys()].sort());
  });
});

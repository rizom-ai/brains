import { expect, it } from "bun:test";
import { join } from "path";
import { runProcess } from "@brains/utils/run-process";
import { z } from "@brains/utils/zod";

/**
 * Bun hoists every eagerly bundled module's top-level statements into the one
 * module body of brain.js. Once loops in that body run often enough, JSC
 * Baseline-compiles the whole body: for a bundle this size that is ~11 MB of
 * machine code plus its metadata in each Brain process (supervisor, web,
 * worker). Lookup-table loops from Effect's RPC, Schema and HTTP modules once
 * pushed it over, and the import-burst soak's RSS gate caught the ~100 MB.
 * Code with load-time loops belongs behind a dynamic import.
 */
it("loads brain.js without JIT-compiling its module body", async () => {
  const result = await runProcess(
    [
      process.execPath,
      join(import.meta.dir, "..", "dist", "brain.js"),
      "--version",
    ],
    {
      env: {
        ...process.env,
        BUN_JSC_reportBaselineCompileTimes: "1",
        // A short-lived process can exit before a concurrent compile lands.
        BUN_JSC_useConcurrentJIT: "0",
      },
    },
  );
  const output = `${result.stdout}${result.stderr}`;
  expect(result.exitCode).toBe(0);
  // The report is on: without it, an empty module-compile list proves nothing.
  expect(output).toContain("using Baseline");
  const moduleCompiles = output
    .split("\n")
    .filter(
      (line) => line.includes("LLIntModule") && line.includes("brain.js"),
    );
  expect(moduleCompiles).toEqual([]);
  // A fresh process loads the whole bundle with concurrent JIT off: under a
  // full parallel test run it can take longer than the default 5 s.
}, 30_000);

/**
 * The supervisor and every command but `start`'s app roles load brain.js
 * without booting a brain. The canonical definition and each command's
 * module load only when used, so loading the bundle evaluates a small part
 * of it: once it evaluated everything, ~2 million objects and ~290 MB in
 * every process, and the supervisor held that for as long as it ran.
 */
it("loads brain.js without evaluating the brain it bundles", async () => {
  const probe = [
    'import { heapStats } from "bun:jsc";',
    "process.exit = () => undefined;",
    'process.argv = [process.argv[0], "brain", "--version"];',
    `await import(${JSON.stringify(join(import.meta.dir, "..", "dist", "brain.js"))});`,
    "Bun.gc(true);",
    "console.log(JSON.stringify({ objects: heapStats().objectCount }));",
  ].join("\n");
  const result = await runProcess([process.execPath, "-e", probe], {
    env: process.env,
  });
  const line = result.stdout
    .split("\n")
    .find((candidate) => candidate.startsWith('{"objects"'));
  expect(line).toBeDefined();
  const { objects } = z
    .object({ objects: z.number() })
    .parse(JSON.parse(line ?? "{}"));
  // ~315,000 today; the whole brain is over 2,000,000.
  expect(objects).toBeLessThan(700_000);
}, 30_000);

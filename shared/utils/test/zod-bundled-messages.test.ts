import { afterAll, describe, expect, it } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runProcess } from "../src/run-process";

/**
 * Zod installs its English messages as a side effect of loading, in a package
 * that declares `"sideEffects": false`. Bun 1.5's bundler drops that side
 * effect, so a bundle that leaves message installation to Zod reports every
 * refused value as a bare "Invalid input". The published Brain is a bundle.
 */
describe("Zod messages in a bundle", () => {
  const dir = mkdtempSync(join(tmpdir(), "zod-bundled-messages-"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it("keeps the English message that says what was expected", async () => {
    const entry = join(dir, "entry.ts");
    writeFileSync(
      entry,
      [
        `import { z } from ${JSON.stringify(join(import.meta.dir, "../src/zod.ts"))};`,
        `console.log(z.string().safeParse(1).error?.issues[0]?.message);`,
      ].join("\n"),
    );
    const result = await Bun.build({
      entrypoints: [entry],
      outdir: join(dir, "out"),
      target: "bun",
      format: "esm",
      minify: true,
    });
    expect(result.logs).toEqual([]);
    const [bundle] = result.outputs;
    if (!bundle) throw new Error("The bundle has no output");

    const run = await runProcess([process.execPath, bundle.path]);

    expect(run.stdout.trim()).toBe(
      "Invalid input: expected string, received number",
    );
  });
});

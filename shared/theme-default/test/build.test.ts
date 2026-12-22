import { describe, expect, it } from "bun:test";
import { runProcess } from "@brains/utils/run-process";
import { join } from "node:path";
import { z } from "@brains/utils/zod";

/** The built and source modules must both export the CSS as a string. */
const themeModuleSchema = z.object({ default: z.string() });

const packageDir = join(import.meta.dir, "..");

/**
 * The published artifact is dist-only (the repo's publish convention): the
 * theme.css text import cannot ship, so the build inlines it into a
 * dependency-free ESM module + declaration.
 */
describe("dist build", () => {
  it("emits a self-contained module that matches the source export", async () => {
    const build = await runProcess(["bun", "scripts/build.ts"], {
      cwd: packageDir,
    });
    expect(build.exitCode).toBe(0);

    const distPath = join(packageDir, "dist", "index.js");
    const dist = themeModuleSchema.parse(await import(distPath));
    const src = themeModuleSchema.parse(
      await import(join(packageDir, "src", "index.ts")),
    );

    expect(dist.default).toBe(src.default);
    // No ESM imports — the CSS is inlined (the CSS body itself may contain
    // `@import url(...)` font rules, which is fine).
    const distSource = await Bun.file(distPath).text();
    expect(distSource).not.toMatch(/^import /m);
  });
});

/**
 * The rizom stage: a paperstage on any site can name it, and it brings its
 * own type, so it reads as rizom.ai on a site set in other fonts.
 */
describe("the rizom stage", () => {
  it("answers to `stage: rizom` alone, in the built module as in the source", async () => {
    const stageModuleSchema = z.object({
      default: z.string(),
      paperstageStageCSS: z.string(),
    });
    const src = stageModuleSchema.parse(
      await import(join(packageDir, "src", "index.ts")),
    );
    const dist = stageModuleSchema.parse(
      await import(join(packageDir, "dist", "index.js")),
    );
    expect(dist.paperstageStageCSS).toBe(src.paperstageStageCSS);
    expect(src.paperstageStageCSS).toContain(
      '.paperstage[data-stage="rizom"] {',
    );
    expect(src.paperstageStageCSS).not.toContain(":not([data-stage])");
    expect(src.paperstageStageCSS).toContain(
      'src: url("/fonts/ibm-plex-sans.woff2")',
    );
    expect(src.paperstageStageCSS).toContain('--ps-font-heading: "Fraunces"');
    expect(src.default).toContain(src.paperstageStageCSS);
  });
});

const packedTarballsSchema = z.tuple([
  z.looseObject({ files: z.array(z.looseObject({ path: z.string() })) }),
]);

describe("packed files", () => {
  it("packs only what the published exports resolve to", async () => {
    const build = await runProcess(["bun", "scripts/build.ts"], {
      cwd: packageDir,
    });
    expect(build.exitCode).toBe(0);
    // --ignore-scripts: prepack would rewrite the manifest for a dry run.
    const pack = await runProcess(
      ["npm", "pack", "--dry-run", "--json", "--ignore-scripts"],
      { cwd: packageDir },
    );
    expect(pack.exitCode).toBe(0);
    const [tarball] = packedTarballsSchema.parse(JSON.parse(pack.stdout));

    // The published exports resolve to dist alone, and a site build reads
    // the theme only as the CSS string dist exports, so src/ would ship
    // files nothing can import.
    expect(tarball.files.map((file) => file.path).sort()).toEqual([
      "LICENSE",
      "README.md",
      "dist/index.d.ts",
      "dist/index.js",
      "package.json",
    ]);
  }, 60_000);
});

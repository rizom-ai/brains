import { describe, expect, it } from "bun:test";
import { runProcess } from "@brains/utils/run-process";
import { join } from "node:path";
import { z } from "@brains/utils/zod";

/** The built module re-exports the CSS under both names. */
const distModuleSchema = z.object({
  default: z.string(),
  themeCSS: z.string(),
  themeCSSOnly: z.string(),
});
const srcModuleSchema = z.object({
  default: z.string(),
  themeCSSOnly: z.string(),
});

const packageDir = join(import.meta.dir, "..");

/**
 * The published artifact is dist-only: its own theme.css is inlined (text
 * imports cannot ship), while the base arrives through the real
 * `@rizom/theme-default` dependency so base fixes flow via npm resolution
 * instead of being frozen at this package's publish time.
 */
describe("dist build", () => {
  it("emits a module that inlines its CSS and imports the base", async () => {
    const build = await runProcess(["bun", "scripts/build.ts"], {
      cwd: packageDir,
    });
    expect(build.exitCode).toBe(0);

    const distPath = join(packageDir, "dist", "index.js");
    const dist = distModuleSchema.parse(await import(distPath));
    const src = srcModuleSchema.parse(
      await import(join(packageDir, "src", "index.ts")),
    );

    expect(dist.default).toBe(src.default);
    expect(dist.themeCSS).toBe(dist.default);
    expect(dist.themeCSSOnly).toBe(src.themeCSSOnly);

    const distSource = await Bun.file(distPath).text();
    // Own CSS inlined; base composed via the published dependency.
    expect(distSource).toContain('from "@rizom/theme-default"');
    expect(distSource).toContain("palette-rizom-vermilion");
    expect(distSource).not.toContain('from "@brains/brand-rizom"');
  });
});

/** rizom.ai plays a paperstage that names no stage on the base's rizom stage. */
describe("the default stage", () => {
  it("answers to no stage with the rizom stage's rules, without loading its fonts twice", async () => {
    const { themeCSSOnly } = srcModuleSchema.parse(
      await import(join(packageDir, "src", "index.ts")),
    );
    expect(themeCSSOnly).toContain(".paperstage:not([data-stage]) {");
    expect(themeCSSOnly).toContain("--ps-accent: #d4af37;");
    expect(themeCSSOnly).not.toContain('[data-stage="rizom"]');
    // Existing explicitly dressed stages remain independent documents. The
    // site itself loads only its new font register, not the stage's old one.
    expect(themeCSSOnly.match(/@font-face\s*\{/g)).toHaveLength(5);
    expect(themeCSSOnly).toContain("SIL OPEN FONT LICENSE");
    expect(themeCSSOnly).not.toContain("@import");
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

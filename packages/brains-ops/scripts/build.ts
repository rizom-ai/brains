#!/usr/bin/env bun
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  findInternalDeclarationImports,
  formatDeclarationLeakError,
} from "@brains/build-tools";
import { copyDeployScripts } from "@brains/deploy-support";

const packageDir = join(import.meta.dir, "..");
const outdir = join(packageDir, "dist");

copyDeployScripts(
  join(packageDir, "templates", "rover-pilot", "deploy", "scripts"),
);

rmSync(outdir, { recursive: true, force: true });
mkdirSync(outdir, { recursive: true });

async function bundle(opts: {
  name: string;
  source: string;
  sourcemap: "none" | "linked";
}): Promise<void> {
  const result = await Bun.build({
    entrypoints: [opts.source],
    outdir,
    target: "bun",
    format: "esm",
    minify: true,
    sourcemap: opts.sourcemap,
    naming: `${opts.name}.js`,
  });

  if (!result.success) {
    console.error(`Bundle '${opts.name}' failed:`);
    for (const log of result.logs) {
      console.error(log);
    }
    process.exit(1);
  }
}

await Promise.all([
  bundle({
    name: "brains-ops",
    source: join(packageDir, "src", "entrypoint.ts"),
    sourcemap: "none",
  }),
  bundle({
    name: "index",
    source: join(packageDir, "src", "index.ts"),
    sourcemap: "none",
  }),
  bundle({
    name: "deploy",
    source: join(packageDir, "src", "entries", "deploy.ts"),
    sourcemap: "none",
  }),
]);

const binPath = join(outdir, "brains-ops.js");
const stripped = readFileSync(binPath, "utf8").replace(/^#!.*\n/, "");
writeFileSync(binPath, `#!/usr/bin/env bun\n${stripped}`);

// Declarations are bundled per public entry with the private workspace
// packages they reach inlined: no @brains/* package exists on npm, so a
// declaration importing one leaves a consumer's types unresolved.
const dts = await Bun.spawn(
  [
    "bun",
    "x",
    "rolldown",
    "-c",
    join(import.meta.dir, "bundle-declarations.mjs"),
  ],
  {
    cwd: packageDir,
    env: { ...process.env, OUTPUT_DIR: outdir },
    stdout: "inherit",
    stderr: "inherit",
  },
).exited;

if (dts !== 0) {
  console.error("Declaration build failed");
  process.exit(1);
}

const leaks = [...new Bun.Glob("**/*.d.ts").scanSync(outdir)]
  .sort()
  .flatMap((file) => {
    const declarationPath = join(outdir, file);
    const leakedImports = findInternalDeclarationImports(
      readFileSync(declarationPath, "utf8"),
      { internalPrefixes: ["@brains/"] },
    );
    return leakedImports.length > 0
      ? [
          formatDeclarationLeakError(
            declarationPath,
            leakedImports,
            [
              "A public export reaches a private workspace package that the declaration",
              "bundle did not inline (packages/brains-ops/scripts/bundle-declarations.mjs).",
              "Inline it, or remove the public export path that exposes it.",
            ].join("\n"),
          ),
        ]
      : [];
  });

if (leaks.length > 0) {
  console.error(leaks.join("\n\n"));
  process.exit(1);
}

console.log("Built dist/brains-ops.js");
console.log("Built dist/index.js");
console.log("Built dist/deploy.js");

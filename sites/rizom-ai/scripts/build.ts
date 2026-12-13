import {
  assertProductionReactBundle,
  findInternalDeclarationImports,
  formatDeclarationLeakError,
  productionReactJsx,
  workspaceSourceExports,
} from "@brains/build-tools";
import { readFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import { join } from "node:path";

const packageDir = join(import.meta.dir, "..");
const distDir = join(packageDir, "dist");

await rm(distDir, { recursive: true, force: true });

const result = await Bun.build({
  entrypoints: [join(packageDir, "src/index.ts")],
  outdir: distDir,
  target: "bun",
  format: "esm",
  splitting: false,
  sourcemap: "external",
  minify: false,
  jsx: productionReactJsx,
  // Site composition still needs the SDK's workspace-only validators when
  // the release lane has already prepared every publish manifest.
  plugins: [workspaceSourceExports({ root: join(packageDir, "../..") })],
  external: [
    "react",
    "react/*",
    "react-dom",
    "react-dom/*",
    "clsx",
    "tailwind-merge",
  ],
});

if (!result.success) {
  for (const log of result.logs) {
    console.error(log);
  }
  process.exit(1);
}

for (const output of result.outputs) {
  if (output.path.endsWith(".js")) {
    assertProductionReactBundle(await output.text(), output.path);
  }
}

const declarationPath = join(distDir, "index.d.ts");
const declarationProcess = Bun.spawn(
  [
    "bun",
    "x",
    "rolldown",
    "-c",
    join(import.meta.dir, "bundle-declarations.mjs"),
  ],
  {
    cwd: packageDir,
    env: {
      ...process.env,
      INPUT: join(packageDir, "src/index.ts"),
      OUTPUT_DIR: distDir,
    },
    stdout: "inherit",
    stderr: "inherit",
  },
);

const declarationExitCode = await declarationProcess.exited;
if (declarationExitCode !== 0) {
  console.error("Declaration generation failed for @rizom/site-rizom-ai");
  process.exit(1);
}

const declaration = readFileSync(declarationPath, "utf8");
const leakedImports = findInternalDeclarationImports(declaration, {
  internalPrefixes: ["@brains/", "@rizom/"],
  allow: ["@rizom/site"],
});
if (leakedImports.length > 0) {
  console.error(
    formatDeclarationLeakError(
      declarationPath,
      leakedImports,
      "Inline the source-owned public contract or remove the public export that exposes it.",
    ),
  );
  process.exit(1);
}

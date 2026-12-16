import { dirname, join } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { dts } from "rolldown-plugin-dts";

const packageDir = join(dirname(fileURLToPath(import.meta.url)), "..");

// One bundled declaration per public entry. The private workspace packages an
// entry reaches resolve to their source and are inlined, because no @brains/*
// package exists on npm; scripts/build.ts rejects any that survive as imports.
export default {
  cwd: packageDir,
  input: {
    index: join(packageDir, "src/index.ts"),
    deploy: join(packageDir, "src/entries/deploy.ts"),
  },
  output: {
    dir: process.env.OUTPUT_DIR,
    format: "es",
    chunkFileNames: "chunks/[name]-[hash].js",
  },
  // Rolldown's JS transform should not try to discover tsconfigs for virtual
  // declaration modules; declaration generation uses the plugin tsconfig below.
  tsconfig: false,
  plugins: [
    ...dts({
      cwd: packageDir,
      emitDtsOnly: true,
      generator: "oxc",
      tsconfig: "tsconfig.json",
      compilerOptions: { stripInternal: true },
    }),
  ],
};

#!/usr/bin/env bun
/**
 * Build @rizom/theme-default — the base theme stands alone, so the emitted
 * module is dependency-free.
 */
import { join } from "node:path";
import { buildThemePackage } from "@brains/build-tools";
import { paperstageStageCSS, themeCSSOnly } from "../src";

const { distDir, cssLength } = buildThemePackage({
  packageDir: join(import.meta.dir, ".."),
  themeCSSOnly,
  // The rizom stage on its own, which theme-rizom-ai makes its default.
  exports: { paperstageStageCSS },
});

console.log(`Built ${distDir}/index.js (${cssLength} chars of CSS)`);

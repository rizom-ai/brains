#!/usr/bin/env bun
/**
 * Every package a published package's declarations import must be one its
 * published manifest declares.
 *
 * In this workspace the package manager hoists every dependency to the root,
 * so a declaration that imports an undeclared package still type-checks
 * here. A consumer's type checker finds it only while some other dependency
 * happens to install it beside the package (@rizom/site-rizom-ai's
 * `zod/v4` import resolved only through @rizom/site).
 *
 * Reads the packed file list, so run it after the lane's build:
 *   bun scripts/check-published-declarations.ts core|site
 */
import {
  findUndeclaredDeclarationImports,
  packageMatchesReleaseLane,
  publishedDeclarationFiles,
  publishManifestFor,
  type ReleaseLane,
} from "@brains/build-tools";
import { runProcess } from "@brains/utils/run-process";
import { z } from "@brains/utils/zod";
import { getPackages } from "@manypkg/get-packages";
import { readFile } from "node:fs/promises";
import { join, relative } from "node:path";

const packedFilesSchema = z.tuple([
  z.looseObject({ files: z.array(z.looseObject({ path: z.string() })) }),
]);

const publishedManifestSchema = z.looseObject({
  name: z.string(),
  dependencies: z.record(z.string(), z.string()).optional(),
  peerDependencies: z.record(z.string(), z.string()).optional(),
  optionalDependencies: z.record(z.string(), z.string()).optional(),
  exports: z.unknown().optional(),
  types: z.unknown().optional(),
  main: z.unknown().optional(),
});

function parseLane(value: string | undefined): ReleaseLane {
  if (value === "core" || value === "site") return value;
  console.error("Usage: bun scripts/check-published-declarations.ts core|site");
  process.exit(2);
}

async function packedFiles(dir: string): Promise<string[]> {
  // --ignore-scripts: prepack would rewrite the manifest for a dry run.
  const packed = await runProcess(
    ["npm", "pack", "--dry-run", "--json", "--ignore-scripts"],
    { cwd: dir },
  );
  if (packed.exitCode !== 0) {
    throw new Error(`npm pack --dry-run failed in ${dir}:\n${packed.stderr}`);
  }
  const [tarball] = packedFilesSchema.parse(JSON.parse(packed.stdout));
  return tarball.files.map((file) => file.path);
}

async function problemsOf(dir: string): Promise<string[]> {
  const manifest = publishedManifestSchema.parse(await publishManifestFor(dir));
  const declarations = publishedDeclarationFiles(
    await packedFiles(dir),
    manifest,
  );
  if (declarations.length === 0) {
    return [
      `${manifest.name} packs no declaration files; build it before this check`,
    ];
  }
  const perFile = await Promise.all(
    declarations.map(async (file) =>
      findUndeclaredDeclarationImports(
        await readFile(join(dir, file), "utf8"),
        manifest,
      ).map(
        (missing) =>
          `${manifest.name}: ${file} imports ${missing}, which its published manifest does not declare`,
      ),
    ),
  );
  return perFile.flat();
}

const root = process.cwd();
const lane = parseLane(process.argv[2]);
const { packages } = await getPackages(root);
const published = packages.filter(
  ({ packageJson }) =>
    packageJson.private !== true &&
    packageMatchesReleaseLane(packageJson.name, lane),
);

const problems = (
  await Promise.all(published.map(({ dir }) => problemsOf(dir)))
).flat();

if (problems.length > 0) {
  console.error(problems.join("\n"));
  console.error(
    "\nDeclare each as a dependency or peer dependency, matching how the package's siblings declare it, or stop exposing its types.",
  );
  process.exit(1);
}

console.log(
  `Published declarations declare their imports in ${published.length} ${lane} packages: ${published
    .map(({ dir }) => relative(root, dir))
    .join(", ")}`,
);

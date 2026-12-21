import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { builtinModules } from "node:module";
import { dirname, join } from "node:path";
import { z } from "@brains/utils/zod";
import { SCAFFOLD_TEMPLATE_ROOTS } from "./workspace-dependency-inventory";

/**
 * Scaffold templates are copied out of this repository by `brain init` and
 * `brains-ops init`, then installed on their own from npm. Nothing a template
 * names may resolve only inside this workspace: a `workspace:` range or an
 * unpublished `@brains/*` package makes `bun install` fail in every
 * generated repo, and the monorepo never notices because its own install
 * resolves the name from the root.
 */

const repositoryRoot = join(import.meta.dir, "..");

const manifestSchema = z.looseObject({
  name: z.string().optional(),
  private: z.boolean().optional(),
  workspaces: z.array(z.string()).optional(),
  dependencies: z.record(z.string(), z.string()).optional(),
  devDependencies: z.record(z.string(), z.string()).optional(),
  peerDependencies: z.record(z.string(), z.string()).optional(),
  optionalDependencies: z.record(z.string(), z.string()).optional(),
});
type Manifest = z.infer<typeof manifestSchema>;

function readManifest(path: string): Manifest {
  return manifestSchema.parse(JSON.parse(readFileSync(path, "utf8")));
}

function declaredDependencies(manifest: Manifest): Array<[string, string]> {
  return [
    ...Object.entries(manifest.dependencies ?? {}),
    ...Object.entries(manifest.devDependencies ?? {}),
    ...Object.entries(manifest.peerDependencies ?? {}),
    ...Object.entries(manifest.optionalDependencies ?? {}),
  ];
}

/** Workspace packages that are never published, so npm cannot resolve them. */
function unpublishedWorkspacePackages(): Set<string> {
  const root = readManifest(join(repositoryRoot, "package.json"));
  const manifests = (root.workspaces ?? []).flatMap((pattern) => [
    ...new Bun.Glob(`${pattern}/package.json`).scanSync({
      cwd: repositoryRoot,
    }),
  ]);
  return new Set(
    manifests
      .map((path) => readManifest(join(repositoryRoot, path)))
      .filter((manifest) => manifest.private === true)
      .flatMap((manifest) => (manifest.name ? [manifest.name] : [])),
  );
}

function templateFiles(pattern: string): string[] {
  return SCAFFOLD_TEMPLATE_ROOTS.flatMap((root) =>
    [
      ...new Bun.Glob(pattern).scanSync({
        cwd: join(repositoryRoot, root),
        dot: true,
      }),
    ].map((path) => join(root, path)),
  ).sort();
}

/** Ranges that name a location in this checkout rather than a registry. */
const LOCAL_PROTOCOL = /^(?:workspace|file|link|portal|catalog):/;

/** `@scope/name/sub` and `name/sub` both belong to their package. */
function packageOf(specifier: string): string {
  const parts = specifier.split("/");
  return specifier.startsWith("@")
    ? parts.slice(0, 2).join("/")
    : (parts[0] ?? specifier);
}

function isBuiltin(specifier: string): boolean {
  return (
    specifier === "bun" ||
    specifier.startsWith("bun:") ||
    specifier.startsWith("node:") ||
    builtinModules.includes(specifier)
  );
}

/** The template manifest a source file installs with, if it has one. */
function nearestTemplateManifest(
  file: string,
  manifests: string[],
): string | undefined {
  return manifests
    .filter((manifest) => file.startsWith(`${dirname(manifest)}/`))
    .sort((a, b) => b.length - a.length)[0];
}

const transpiler = new Bun.Transpiler({ loader: "tsx" });

function bareImports(file: string): string[] {
  const source = readFileSync(join(repositoryRoot, file), "utf8");
  return [
    ...new Set(
      transpiler
        .scanImports(source)
        .map(({ path }) => path)
        .filter((path) => !path.startsWith(".") && !path.startsWith("/"))
        .filter((path) => !isBuiltin(path))
        .map(packageOf),
    ),
  ].sort();
}

describe("scaffold templates install outside the monorepo", () => {
  const unpublished = unpublishedWorkspacePackages();
  const manifests = templateFiles("**/package.json");

  test("finds the template manifests it guards", () => {
    expect(manifests).toContain(
      "packages/brains-ops/templates/rover-pilot/package.json",
    );
    expect(unpublished.has("@brains/utils")).toBeTrue();
  });

  test("no template manifest names a workspace-only dependency", () => {
    const unresolvable = manifests.flatMap((manifest) =>
      declaredDependencies(readManifest(join(repositoryRoot, manifest)))
        .filter(
          ([name, range]) =>
            LOCAL_PROTOCOL.test(range) || unpublished.has(name),
        )
        .map(([name, range]) => `${manifest}: ${name}@${range}`),
    );
    expect(unresolvable).toEqual([]);
  });

  test("template sources import only builtins and declared, published packages", () => {
    const sources = templateFiles("**/*.{ts,tsx}");
    expect(sources.length).toBeGreaterThan(0);

    const problems = sources.flatMap((file) => {
      const imports = bareImports(file);
      const privateImports = imports
        .filter((name) => unpublished.has(name))
        .map((name) => `${file} imports unpublished ${name}`);

      // A template without its own manifest is installed by the package.json
      // its generator writes (`brain init`), which the generator's tests pin.
      const manifest = nearestTemplateManifest(file, manifests);
      if (!manifest) return privateImports;

      const declared = new Set(
        declaredDependencies(readManifest(join(repositoryRoot, manifest))).map(
          ([name]) => name,
        ),
      );
      return [
        ...privateImports,
        ...imports
          .filter((name) => !unpublished.has(name) && !declared.has(name))
          .map((name) => `${file} imports ${name}, undeclared in ${manifest}`),
      ];
    });
    expect(problems).toEqual([]);
  });
});

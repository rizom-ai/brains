import { builtinModules } from "node:module";
import { stripDeclarationComments } from "./declaration-leaks";

/** The parts of a published manifest that say what a package may import. */
export interface DeclaredDependencies {
  name?: string | undefined;
  dependencies?: Record<string, string> | undefined;
  peerDependencies?: Record<string, string> | undefined;
  optionalDependencies?: Record<string, string> | undefined;
}

/**
 * Specifier positions a declaration can name a package in. The `from` form
 * allows only what an import or export clause can hold between its keyword
 * and `from` (names, braces, commas, `*`, `as`, `type`), so source text such
 * as JSX that happens to say `from "…"` does not read as an import.
 */
const SPECIFIER_PATTERNS = [
  /^\s*(?:import|export)\s+[\w$\s{},*]*?\bfrom\s*["']([^"']+)["']/gm,
  /^\s*import\s*["']([^"']+)["']/gm,
  // Inline type imports: `import("x").T`.
  /\bimport\(\s*["']([^"']+)["']\s*\)/g,
];

const BUILTINS = new Set(builtinModules);

function packageNameOf(specifier: string): string {
  const segments = specifier.split("/");
  return specifier.startsWith("@")
    ? segments.slice(0, 2).join("/")
    : (segments[0] ?? specifier);
}

function isRuntimeBuiltin(specifier: string): boolean {
  return (
    specifier === "bun" ||
    specifier.startsWith("bun:") ||
    specifier.startsWith("node:") ||
    BUILTINS.has(packageNameOf(specifier))
  );
}

/**
 * The packages a declaration (or a source file shipped as its own types)
 * imports, by package name: relative paths and runtime builtins left out.
 */
export function declarationPackageImports(declaration: string): string[] {
  const code = stripDeclarationComments(declaration);
  const specifiers = SPECIFIER_PATTERNS.flatMap((pattern) =>
    [...code.matchAll(pattern)].flatMap((match) =>
      match[1] === undefined ? [] : [match[1]],
    ),
  );
  return [
    ...new Set(
      specifiers
        .filter((specifier) => !specifier.startsWith("."))
        .filter((specifier) => !isRuntimeBuiltin(specifier))
        .map(packageNameOf),
    ),
  ].sort();
}

/**
 * Packages a published declaration imports that its published manifest does
 * not declare. Such an import type-checks in this workspace, where the
 * package manager hoists everything, and for a consumer only while some
 * other dependency happens to install the package beside it.
 */
export function findUndeclaredDeclarationImports(
  declaration: string,
  manifest: DeclaredDependencies,
): string[] {
  const declared = new Set([
    ...(manifest.name === undefined ? [] : [manifest.name]),
    ...Object.keys(manifest.dependencies ?? {}),
    ...Object.keys(manifest.peerDependencies ?? {}),
    ...Object.keys(manifest.optionalDependencies ?? {}),
  ]);
  return declarationPackageImports(declaration).filter(
    (name) => !declared.has(name),
  );
}

export interface PublishedEntryManifest {
  exports?: unknown;
  types?: unknown;
  main?: unknown;
}

function entryTargets(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(entryTargets);
  if (typeof value === "object" && value !== null) {
    return Object.values(value).flatMap(entryTargets);
  }
  return [];
}

const DECLARATION_FILE = /\.d\.[mc]?ts$/;
const SOURCE_FILE = /\.(?:[mc]?ts|tsx)$/;

/**
 * The packed files a consumer's type checker reads: the declaration files,
 * and the TypeScript sources too when the published entry points are
 * source (site packages publish `src` as it is).
 */
export function publishedDeclarationFiles(
  packedFiles: readonly string[],
  manifest: PublishedEntryManifest,
): string[] {
  const exportsSource = entryTargets([
    manifest.exports,
    manifest.types,
    manifest.main,
  ]).some(
    (target) => SOURCE_FILE.test(target) && !DECLARATION_FILE.test(target),
  );
  return packedFiles
    .filter((file) =>
      exportsSource ? SOURCE_FILE.test(file) : DECLARATION_FILE.test(file),
    )
    .sort();
}

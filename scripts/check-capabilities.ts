#!/usr/bin/env bun

/**
 * Checks the capability catalog in docs/capabilities/ against the code, so it
 * cannot silently fall behind it (docs/capabilities/README.md). Run by
 * `bun run docs:check`, in the Docs CI workflow and by the pre-commit hook
 * when a file it reads is staged.
 *
 * - Every file parses against its schema; ids are unique, never reuse a
 *   retired id, and every id up to the highest is an entry or retired.
 * - Every package is a workspace package; every bundle matches the canonical
 *   bundles in packages/brain-cli/src/model/canonical-bundles.ts.
 * - Every doc slug is in docs/docs-manifest.yaml; every plan in docs/plans/.
 * - Every id a solution, planned item or prose names exists.
 * - A solution marked Yes names no Pilot or Planned capability.
 * - Re-confirmation: a changeset that names a package requires every
 *   capability listing that package to change in the same pull request.
 * - Retirement: a package removed from the workspace, or a plan removed from
 *   docs/plans/, fails every entry still naming it.
 *
 * Re-confirmation compares the working tree, untracked files included,
 * against the merge base of HEAD with the base branch: `--base <ref>`,
 * else $CAPABILITIES_BASE_REF, else origin/main. In CI (where $CI is set) a
 * base that cannot be resolved fails the check, since the workflow must
 * fetch it; locally, and so in the pre-commit hook, the check is skipped
 * with a notice instead, for clones without origin/main. Locally it reads
 * uncommitted work as part of the branch, so a changeset fails the commit
 * that adds it until its capabilities are re-confirmed, as CI would.
 */

import { runProcess } from "@brains/utils/run-process";
import { getPackages } from "@manypkg/get-packages";
import parseChangesetFile from "@changesets/parse";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { API } from "typescript/async";
import type {
  Expression,
  FunctionDeclaration,
  Node,
  ObjectLiteralExpression,
  PropertyAssignment,
  SourceFile,
} from "typescript/ast";
import {
  isArrayLiteralExpression,
  isCallExpression,
  isFunctionDeclaration,
  isIdentifier,
  isNoSubstitutionTemplateLiteral,
  isObjectLiteralExpression,
  isPropertyAssignment,
  isStringLiteral,
} from "typescript/ast/is";

import { canonicalBundles } from "../packages/brain-cli/src/model/canonical-bundles";
import {
  ADD_ON,
  BUILT_IN,
  CATALOG_DIR,
  type Capability,
  type CatalogEntry,
  type CatalogFile,
  parseCatalog,
} from "./capability-catalog";
import { parseDocsManifest } from "./docs-manifest";

const CANONICAL_BRAIN = "packages/brain-cli/src/model/canonical-brain.ts";
const DEFAULT_BASE_REF = "origin/main";

export interface BundleFacts {
  id: string;
  /** Packages behind the bundle's members. */
  members: ReadonlySet<string>;
  /** Packages whose config or permissions the bundle sets. */
  configures: ReadonlySet<string>;
}

export interface CatalogFacts {
  workspacePackages: ReadonlySet<string>;
  /** Packages behind a canonical capability or interface. */
  capabilityPackages: ReadonlySet<string>;
  bundles: readonly BundleFacts[];
  /** `docs/<id>` and `guides/<id>` from docs/docs-manifest.yaml. */
  docs: ReadonlySet<string>;
  /** `docs/plans/<name>.md`. */
  plans: ReadonlySet<string>;
}

export interface ChangesetFact {
  file: string;
  packages: string[];
}

export interface PullRequestChanges {
  /** Repo-relative paths that differ from the merge base. */
  changedFiles: ReadonlySet<string>;
  /** Changesets added or edited on the branch. */
  changesets: readonly ChangesetFact[];
}

export type ChangeCollection =
  | { kind: "changes"; changes: PullRequestChanges }
  | { kind: "unavailable"; reason: string };

// ---------------------------------------------------------------------------
// Checks

const ID_RANGE = /\b([ASCT])(\d{1,3})\s*[–-]\s*\1(\d{1,3})\b/g;
const SINGLE_ID = /\b[ASCT]\d{1,3}\b/g;
const MAX_RANGE = 100;

/** Every id prose mentions, ranges such as A29–A31 spelled out. */
function mentionedIds(text: string): string[] {
  const ids = new Set(text.match(SINGLE_ID) ?? []);
  for (const [, letter, from, to] of text.matchAll(ID_RANGE)) {
    const start = Number(from);
    const end = Number(to);
    if (end <= start || end - start > MAX_RANGE) continue;
    for (let number = start; number <= end; number++) {
      ids.add(`${letter}${number}`);
    }
  }
  return [...ids].sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
}

function maturityTags(capability: Capability): string[] {
  return Array.isArray(capability.maturity)
    ? capability.maturity.map((part) => part.tag)
    : [capability.maturity];
}

/** A capability none of whose parts is Production or Shipped. */
function isUnproven(capability: Capability): boolean {
  return !maturityTags(capability).some(
    (tag) => tag === "Production" || tag === "Shipped",
  );
}

function bundleIssues(
  label: string,
  capability: Capability,
  facts: CatalogFacts,
): string[] {
  const issues: string[] = [];
  const bundleById = new Map(
    facts.bundles.map((bundle) => [bundle.id, bundle]),
  );
  const declared = capability.bundles;
  const switchable = capability.packages.filter((name) =>
    facts.capabilityPackages.has(name),
  );
  const containing = (name: string): string[] =>
    facts.bundles
      .filter((bundle) => bundle.members.has(name))
      .map((bundle) => bundle.id);
  const reaches = (bundle: BundleFacts, name: string): boolean =>
    bundle.members.has(name) || bundle.configures.has(name);

  if (declared.includes(BUILT_IN)) {
    if (declared.length > 1) {
      return [
        `${label}: ${BUILT_IN} stands alone; drop ${declared.filter((id) => id !== BUILT_IN).join(", ")}`,
      ];
    }
    for (const name of switchable) {
      const bundles = containing(name);
      issues.push(
        `${label}: declares ${BUILT_IN}, but ${name} is ${bundles.length > 0 ? `in the ${bundles.join(" / ")} bundle` : `an ${ADD_ON}`}`,
      );
    }
    return issues;
  }

  for (const id of declared) {
    if (id === ADD_ON) {
      if (!switchable.some((name) => containing(name).length === 0)) {
        issues.push(
          `${label}: declares ${ADD_ON}, but a bundle contains each of its packages`,
        );
      }
      continue;
    }
    const bundle = bundleById.get(id);
    if (!bundle) {
      issues.push(
        `${label}: names bundle ${id}, which is not a canonical bundle (${[...bundleById.keys(), ADD_ON, BUILT_IN].join(", ")})`,
      );
      continue;
    }
    if (!capability.packages.some((name) => reaches(bundle, name))) {
      issues.push(
        `${label}: names bundle ${id}, which neither contains nor configures any of its packages`,
      );
    }
  }

  for (const name of switchable) {
    const accounted = declared.some((id) => {
      const bundle = bundleById.get(id);
      return bundle !== undefined && reaches(bundle, name);
    });
    if (accounted) continue;
    const bundles = containing(name);
    if (bundles.length === 0) {
      if (!declared.includes(ADD_ON)) {
        issues.push(
          `${label}: ${name} is in no bundle; declare ${ADD_ON} or the bundle that configures it`,
        );
      }
      continue;
    }
    issues.push(
      `${label}: ${name} is in the ${bundles.join(" / ")} bundle; declare it`,
    );
  }

  if (switchable.length === 0 && declared.length > 0) {
    issues.push(
      `${label}: no bundle switches its packages on; declare ${BUILT_IN}`,
    );
  }

  return issues;
}

export function checkCapabilities(input: {
  files: readonly CatalogFile[];
  facts: CatalogFacts;
  changes?: PullRequestChanges | undefined;
}): string[] {
  const { facts, changes } = input;
  const catalog = parseCatalog(input.files);
  const issues = [...catalog.issues];
  const retired = new Map(catalog.retired.map((entry) => [entry.id, entry]));
  const entriesById = new Map<string, CatalogEntry>();

  for (const entry of catalog.entries) {
    const { id } = entry.data;
    const first = entriesById.get(id);
    if (first) {
      issues.push(`${entry.label}: duplicate id; ${first.file} has it`);
    } else {
      entriesById.set(id, entry);
    }
    const retirement = retired.get(id);
    if (retirement) {
      issues.push(
        `${entry.label}: ${id} is retired (${retirement.reason}); retired ids are not reused`,
      );
    }
  }

  for (const letter of ["A", "S", "C"]) {
    const numbers = [
      ...entriesById.keys(),
      ...retired.keys(),
      ...catalog.unparsedIds,
    ]
      .filter((id) => id.startsWith(letter))
      .map((id) => Number(id.slice(1)));
    const highest = Math.max(0, ...numbers);
    for (let number = 1; number <= highest; number++) {
      const id = `${letter}${number}`;
      if (
        !entriesById.has(id) &&
        !retired.has(id) &&
        !catalog.unparsedIds.has(id)
      ) {
        issues.push(
          `${id}: missing; restore its entry, or list it in retired.md if it was retired`,
        );
      }
    }
  }

  const referenceIssue = (label: string, id: string): string | undefined => {
    if (id.startsWith("T")) {
      return catalog.triggers.includes(id)
        ? undefined
        : `${label}: names trigger ${id}, which solutions.md does not define`;
    }
    const retirement = retired.get(id);
    if (retirement && !entriesById.has(id)) {
      return `${label}: names ${id}, which is retired (${retirement.reason})`;
    }
    if (!entriesById.has(id) && !catalog.unparsedIds.has(id)) {
      return `${label}: names ${id}, which is not in the catalog`;
    }
    return undefined;
  };
  const checkReferences = (label: string, ids: readonly string[]): void => {
    for (const id of ids) {
      const issue = referenceIssue(label, id);
      if (issue) issues.push(issue);
    }
  };
  const capabilityById = (id: string): Capability | undefined => {
    const entry = entriesById.get(id);
    return entry?.kind === "capability" ? entry.data : undefined;
  };

  for (const entry of catalog.entries) {
    const { label } = entry;
    if (entry.kind === "capability") {
      const capability = entry.data;
      const missing = capability.packages.filter(
        (name) => !facts.workspacePackages.has(name),
      );
      for (const name of missing) {
        issues.push(
          `${label}: names package ${name}, which is not a workspace package (renamed or removed?); update the entry`,
        );
      }
      if (missing.length === 0 && capability.service === undefined) {
        issues.push(...bundleIssues(label, capability, facts));
      }
      for (const doc of capability.docs) {
        if (!facts.docs.has(doc)) {
          issues.push(
            `${label}: names ${doc}, which is not in docs/docs-manifest.yaml`,
          );
        }
      }
      continue;
    }

    if (entry.kind === "planned") {
      if (!facts.plans.has(entry.data.plan)) {
        issues.push(
          `${label}: names plan ${entry.data.plan}, which is not in docs/plans/ (removed?); update the entry`,
        );
      }
      checkReferences(label, entry.data.covers ?? []);
      continue;
    }

    const solution = entry.data;
    const named = [
      ...solution.capabilities,
      ...(solution.optional ?? []).flatMap((optional) => optional.capabilities),
    ];
    checkReferences(label, [...solution.triggers, ...named]);
    if (solution.deliverable === "Yes") {
      for (const id of named) {
        const capability = capabilityById(id);
        if (capability && isUnproven(capability)) {
          issues.push(
            `${label}: marked Yes, but ${id} is ${maturityTags(capability).join(" / ")}; say "Yes, with a pilot caveat" or "Partly"`,
          );
        }
      }
    }
  }

  for (const prose of catalog.prose) {
    checkReferences(prose.label, mentionedIds(prose.text));
  }

  if (changes) {
    for (const entry of catalog.entries) {
      if (entry.kind !== "capability") continue;
      const bumps = changes.changesets.flatMap((changeset) =>
        changeset.packages
          .filter((name) => entry.data.packages.includes(name))
          .map((name) => `${changeset.file} bumps ${name}`),
      );
      if (
        bumps.length > 0 &&
        !changes.changedFiles.has(`${CATALOG_DIR}/${entry.file}`)
      ) {
        issues.push(
          `${entry.label}: ${bumps.join("; ")}; re-confirm the capability against the change and update its checkedAt in this pull request`,
        );
      }
    }
  }

  return issues;
}

// ---------------------------------------------------------------------------
// Facts from the repository

const PACKAGE_NAME = /^@[a-z0-9-]+\/[a-z0-9-]+$/;

function entryId(element: Expression): string | undefined {
  const first = isCallExpression(element)
    ? element.arguments[0]
    : isArrayLiteralExpression(element)
      ? element.elements[0]
      : undefined;
  return first && isStringLiteral(first) ? first.text : undefined;
}

/**
 * Parse a TypeScript source with the compiler's own parser. The compiler runs
 * as a separate process; the parsed tree is copied over, so it stays usable
 * once the process is closed.
 */
async function parseSource(
  fileName: string,
  source: string,
): Promise<SourceFile> {
  const api = new API({ cwd: process.cwd() });
  try {
    const retained = await api.createSourceFile(fileName, source);
    await retained.dispose();
    return retained.sourceFile;
  } finally {
    await api.close();
  }
}

/**
 * The package names an entry spells out, following calls into the file's
 * own functions (such as a factory that names its package).
 */
function namedPackages(
  node: Node,
  functions: ReadonlyMap<string, FunctionDeclaration>,
): Set<string> {
  const found = new Set<string>();
  const followed = new Set<string>();
  const visit = (current: Node): void => {
    if (
      (isStringLiteral(current) || isNoSubstitutionTemplateLiteral(current)) &&
      PACKAGE_NAME.test(current.text)
    ) {
      found.add(current.text);
    }
    if (isIdentifier(current) && !followed.has(current.text)) {
      const declaration = functions.get(current.text);
      if (declaration?.body) {
        followed.add(current.text);
        visit(declaration.body);
      }
    }
    current.forEachChild(visit);
  };
  visit(node);
  return found;
}

/**
 * Map each capability and interface id of the canonical brain to the
 * packages behind it, read from the source of its `defineBrain({...})` call
 * rather than by importing it, which would need every package built.
 */
export async function capabilityPackagesFromSource(
  source: string,
): Promise<Map<string, Set<string>>> {
  const file = await parseSource("canonical-brain.ts", source);
  const functions = new Map<string, FunctionDeclaration>();
  for (const statement of file.statements) {
    if (isFunctionDeclaration(statement) && statement.name) {
      functions.set(statement.name.text, statement);
    }
  }

  let brain: ObjectLiteralExpression | undefined;
  const find = (node: Node): void => {
    if (brain) return;
    if (
      isCallExpression(node) &&
      isIdentifier(node.expression) &&
      node.expression.text === "defineBrain"
    ) {
      const [argument] = node.arguments;
      if (argument && isObjectLiteralExpression(argument)) {
        brain = argument;
        return;
      }
    }
    node.forEachChild(find);
  };
  find(file);
  if (!brain) throw new Error("No defineBrain({...}) call found");

  const packagesById = new Map<string, Set<string>>();
  for (const key of ["capabilities", "interfaces"]) {
    const property = brain.properties.find(
      (candidate): candidate is PropertyAssignment =>
        isPropertyAssignment(candidate) &&
        isIdentifier(candidate.name) &&
        candidate.name.text === key,
    );
    if (!property || !isArrayLiteralExpression(property.initializer)) {
      throw new Error(`defineBrain({...}) has no ${key} array`);
    }
    for (const element of property.initializer.elements) {
      const id = entryId(element);
      if (!id) {
        throw new Error(
          `An entry of ${key} has no string id: ${element.getText(file).slice(0, 80)}`,
        );
      }
      const packages = namedPackages(element, functions);
      if (packages.size === 0) {
        throw new Error(`Capability ${id} names no package`);
      }
      packagesById.set(id, packages);
    }
  }
  return packagesById;
}

export async function collectRepositoryFacts(
  root: string,
): Promise<CatalogFacts> {
  const { packages } = await getPackages(root);
  const packagesById = await capabilityPackagesFromSource(
    readFileSync(path.join(root, CANONICAL_BRAIN), "utf8"),
  );
  const packagesOf = (bundleId: string, member: string): Set<string> => {
    const found = packagesById.get(member);
    if (!found) {
      throw new Error(
        `Bundle ${bundleId} names ${member}, which ${CANONICAL_BRAIN} does not define`,
      );
    }
    return found;
  };

  const bundles = canonicalBundles.map((bundle): BundleFacts => ({
    id: bundle.id,
    members: new Set(
      bundle.members.flatMap((member) => [...packagesOf(bundle.id, member)]),
    ),
    configures: new Set(
      [...(bundle.config ?? []), ...(bundle.permissions ?? [])].flatMap(
        (contribution) => [...packagesOf(bundle.id, contribution.member)],
      ),
    ),
  }));

  const manifest = parseDocsManifest(
    readFileSync(path.join(root, "docs", "docs-manifest.yaml"), "utf8"),
  );
  const plans = readdirSync(path.join(root, "docs", "plans"))
    .filter((name) => name.endsWith(".md"))
    .map((name) => `docs/plans/${name}`);

  return {
    workspacePackages: new Set(packages.map((entry) => entry.packageJson.name)),
    capabilityPackages: new Set(
      [...packagesById.values()].flatMap((names) => [...names]),
    ),
    bundles,
    docs: new Set([
      ...manifest.docs.map((entry) => `docs/${entry.id}`),
      ...manifest.guides.map((entry) => `guides/${entry.id}`),
    ]),
    plans: new Set(plans),
  };
}

// ---------------------------------------------------------------------------
// Changes on the branch

async function git(
  cwd: string,
  args: string[],
): Promise<{ ok: true; output: string } | { ok: false }> {
  const result = await runProcess(["git", ...args], { cwd });
  return result.exitCode === 0
    ? { ok: true, output: result.stdout }
    : { ok: false };
}

function paths(output: string): string[] {
  return output.split("\0").filter((entry) => entry.length > 0);
}

const CHANGESET_FILE = /^\.changeset\/[^/]+\.md$/;

/**
 * What the branch changes against the merge base of HEAD with `baseRef`: the
 * working tree, so uncommitted and untracked work counts, and the changesets
 * it adds or edits with the packages they name.
 */
export async function collectPullRequestChanges(options: {
  cwd: string;
  baseRef: string;
}): Promise<ChangeCollection> {
  const { cwd, baseRef } = options;
  const base = await git(cwd, [
    "rev-parse",
    "--verify",
    "--quiet",
    `${baseRef}^{commit}`,
  ]);
  if (!base.ok) {
    return { kind: "unavailable", reason: `cannot resolve ${baseRef}` };
  }
  const mergeBase = await git(cwd, ["merge-base", baseRef, "HEAD"]);
  if (!mergeBase.ok) {
    return {
      kind: "unavailable",
      reason: `${baseRef} and HEAD share no history`,
    };
  }
  const diff = await git(cwd, [
    "diff",
    "--name-only",
    "--no-renames",
    "-z",
    mergeBase.output.trim(),
  ]);
  const untracked = await git(cwd, [
    "ls-files",
    "--others",
    "--exclude-standard",
    "-z",
  ]);
  if (!diff.ok || !untracked.ok) {
    return { kind: "unavailable", reason: "git could not list the changes" };
  }

  const changedFiles = new Set([
    ...paths(diff.output),
    ...paths(untracked.output),
  ]);
  const changesets = [...changedFiles]
    .filter(
      (file) =>
        CHANGESET_FILE.test(file) &&
        file !== ".changeset/README.md" &&
        existsSync(path.join(cwd, file)),
    )
    .sort()
    .map((file): ChangesetFact => ({
      file,
      packages: parseChangesetFile(
        readFileSync(path.join(cwd, file), "utf8"),
      ).releases.map((release) => release.name),
    }));

  return { kind: "changes", changes: { changedFiles, changesets } };
}

// ---------------------------------------------------------------------------
// CLI

function baseRefFromArgs(argv: string[]): string {
  let baseRef = process.env["CAPABILITIES_BASE_REF"] ?? DEFAULT_BASE_REF;
  for (let index = 0; index < argv.length; index++) {
    const arg = argv[index];
    if (arg === "--base") {
      const value = argv[index + 1];
      if (!value) throw new Error("Missing value for --base");
      baseRef = value;
      index++;
      continue;
    }
    if (arg?.startsWith("--base=")) {
      baseRef = arg.slice("--base=".length);
      continue;
    }
    throw new Error(`Unknown argument: ${arg}`);
  }
  return baseRef;
}

function readCatalogFiles(root: string): CatalogFile[] {
  const directory = path.join(root, CATALOG_DIR);
  return readdirSync(directory)
    .filter((name) => statSync(path.join(directory, name)).isFile())
    .map((name) => ({
      name,
      content: readFileSync(path.join(directory, name), "utf8"),
    }));
}

async function main(): Promise<void> {
  const root = process.cwd();
  const baseRef = baseRefFromArgs(process.argv.slice(2));
  const files = readCatalogFiles(root);
  const facts = await collectRepositoryFacts(root);

  const collected = await collectPullRequestChanges({ cwd: root, baseRef });
  const issues: string[] = [];
  let changes: PullRequestChanges | undefined;
  if (collected.kind === "changes") {
    changes = collected.changes;
  } else if (process.env["CI"]) {
    issues.push(
      `re-confirmation: ${collected.reason}; fetch the base branch (actions/checkout fetch-depth: 0)`,
    );
  } else {
    console.warn(
      `Skipping the re-confirmation check: ${collected.reason}. CI runs it.`,
    );
  }

  issues.push(...checkCapabilities({ files, facts, changes }));

  if (issues.length === 0) {
    const catalog = parseCatalog(files);
    const count = (kind: CatalogEntry["kind"]): number =>
      catalog.entries.filter((entry) => entry.kind === kind).length;
    console.log(
      `Capability catalog OK (${count("capability")} capabilities, ${count("solution")} solutions, ${count("planned")} planned${changes ? `; re-confirmation against ${baseRef}: ${changes.changesets.length} changesets` : ""})`,
    );
    return;
  }

  console.error("Capability catalog issues found:\n");
  for (const issue of issues) {
    console.error(`- ${issue}`);
  }
  process.exit(1);
}

if (import.meta.main) {
  await main();
}

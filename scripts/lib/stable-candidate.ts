import { basename, dirname } from "node:path";
import { z } from "@brains/utils/zod";
import type { Git, GitResult } from "./version-commit";

/**
 * The nominated pair, committed with the reviewed exit state. The stable
 * version commit consumes it along with `.changeset/pre.json`.
 */
export const NOMINATION_FILE = ".changeset/stable-candidate.json";

const PRE_STATE = ".changeset/pre.json";
export const BRAIN_MANIFEST = "packages/brain-cli/package.json";
export const SITE_MANIFEST = "packages/site/package.json";

/**
 * Written after the candidate by construction: the record that nominates it.
 * Nothing imports it, so it reaches no package.
 */
const NOMINATION_RECORD = "docs/public-release/evidence/";

const commitSchema = z
  .string()
  .regex(/^[0-9a-f]{40}$/u, "must be a full 40-character commit id");
const nomineeSchema = z.strictObject({
  version: z
    .string()
    .regex(/^\d+\.\d+\.\d+-alpha\.\d+$/u, "must be an alpha version"),
  commit: commitSchema,
});

/** `.changeset/stable-candidate.json`: each nominated alpha and its version commit. */
export const nominationSchema = z.strictObject({
  "@rizom/brain": nomineeSchema,
  "@rizom/site": nomineeSchema,
});
export type Nomination = z.output<typeof nominationSchema>;

const preStateSchema = z.looseObject({ mode: z.string() });

const dependencyFields = [
  "dependencies",
  "devDependencies",
  "peerDependencies",
  "optionalDependencies",
] as const;

const rangesSchema = z.record(z.string(), z.string()).optional();
const manifestSchema = z.looseObject({
  name: z.string().optional(),
  version: z.string().optional(),
  dependencies: rangesSchema,
  devDependencies: rangesSchema,
  peerDependencies: rangesSchema,
  optionalDependencies: rangesSchema,
});
type Manifest = z.output<typeof manifestSchema>;

/** The commit npm records as a published version's source, if any. */
export type RegistryGitHead = (
  name: string,
  version: string,
) => Promise<string | undefined>;

/** Whether a path is part of what the site lane builds its packages from. */
export type PathScope = (path: string) => boolean;

interface ChangedPath {
  status: string;
  path: string;
}

/** A workspace package, as the site lane's build inputs need it. */
export interface ScopedPackage {
  name: string;
  /** Its directory, relative to the repository root. */
  dir: string;
  /** Its dependencies and devDependencies: what its build bundles. */
  dependencies: readonly string[];
}

/**
 * What the site lane's packages are built from: their own directories, those
 * of every workspace package they bundle (dependencies and devDependencies,
 * transitively; peers such as `@rizom/brain` are installed, not bundled), and
 * the repository's root files.
 */
export function siteLaneScope(
  packages: readonly ScopedPackage[],
  lane: readonly string[],
): PathScope {
  const byName = new Map(packages.map((pkg) => [pkg.name, pkg]));
  const closure = (
    pending: readonly string[],
    seen: ReadonlySet<string>,
  ): ReadonlySet<string> => {
    const next = pending.filter((name) => !seen.has(name) && byName.has(name));
    if (next.length === 0) return seen;
    const grown = new Set([...seen, ...next]);
    return closure(
      next.flatMap((name) => byName.get(name)?.dependencies ?? []),
      grown,
    );
  };
  const dirs = [...closure(lane, new Set())].map(
    (name) => `${byName.get(name)?.dir ?? name}/`,
  );
  return (path) =>
    !path.includes("/") || dirs.some((dir) => path.startsWith(dir));
}

/**
 * The commit that carries the reviewed exit state for `release`: the release
 * itself while `.changeset/pre.json` is in `exit` mode, or its parent once the
 * stable version commit has removed it. Anything else is no prerelease exit.
 */
export async function exitStateCommit(
  git: Git,
  release: string,
): Promise<string> {
  const mode = await preMode(git, release);
  if (mode === "exit") return release;
  if (mode === undefined && (await preMode(git, `${release}^`)) === "exit")
    return succeed(git, ["rev-parse", `${release}^`]);
  throw new Error(
    `${release} is not a prerelease exit: neither it nor its parent carries ${PRE_STATE} in exit mode.`,
  );
}

/** The nomination the exit state carries; fails closed when absent or invalid. */
export async function readNomination(
  git: Git,
  exitState: string,
): Promise<Nomination> {
  const shown = await git(["show", `${exitState}:${NOMINATION_FILE}`]);
  if (shown.exitCode !== 0)
    throw new Error(
      `The exit state ${exitState} carries no ${NOMINATION_FILE}; commit the nominated alphas with it.`,
    );
  const parsed = nominationSchema.safeParse(parseJson(shown.stdout));
  if (!parsed.success)
    throw new Error(
      `${NOMINATION_FILE} at ${exitState} is invalid: ${z.prettifyError(parsed.error)}`,
    );
  return parsed.data;
}

interface SourceChecks {
  git: Git;
  registryGitHead: RegistryGitHead;
  siteScope: PathScope;
}

/** Read-only check of committed HEAD before spending time certifying an alpha. */
export async function preflightAlphas(options: SourceChecks): Promise<string> {
  const head = await succeed(options.git, [
    "rev-parse",
    "--verify",
    "HEAD^{commit}",
  ]);
  if ((await preMode(options.git, head)) !== "pre")
    throw new Error(
      "Alpha preflight requires prerelease mode, not an exit or stable commit.",
    );
  await compareSources(options, head, { kind: "preflight" });
  return head;
}

/**
 * Proves the commit about to be published as stable is the nominated alphas'
 * source plus only what the prerelease exit itself writes.
 *
 * For each nominated alpha, npm must record its commit as the version's
 * source, that commit must declare the version, the exit state must still
 * declare it (a later alpha needs a new nomination), and the release must
 * descend from it. Then the trees are compared: the whole tree against the
 * Brain alpha, and against the Site alpha only what the site lane builds
 * from (`siteScope`). They may differ only in:
 *
 * - package.json files, in their `version` and in the ranges they give other
 *   packages whose manifests changed (the version step's internal pins);
 * - CHANGELOG.md files;
 * - `.changeset/pre.json`, the `.changeset/pre/` archive, changesets the exit
 *   consumed (deleted), and the nomination file;
 * - the nomination record under `docs/public-release/evidence/`.
 *
 * Anything else fails closed, every unexpected path listed.
 */
export async function verifyStableCandidate(
  options: SourceChecks & { release: string },
): Promise<{ release: string; exitState: string; nomination: Nomination }> {
  const { git } = options;
  const release = await succeed(git, [
    "rev-parse",
    "--verify",
    `${options.release}^{commit}`,
  ]);
  const exitState = await exitStateCommit(git, release);
  const nomination = await readNomination(git, exitState);
  await compareSources(options, release, {
    kind: "exit",
    exitState,
    nomination,
  });
  return { release, exitState, nomination };
}

async function compareSources(
  options: SourceChecks,
  release: string,
  check:
    | { kind: "preflight" }
    | { kind: "exit"; exitState: string; nomination: Nomination },
): Promise<void> {
  const { git, registryGitHead } = options;
  const exitState = check.kind === "exit" ? check.exitState : release;
  const lanes = [
    {
      name: "@rizom/brain",
      manifest: BRAIN_MANIFEST,
      scope: (): boolean => true,
    },
    {
      name: "@rizom/site",
      manifest: SITE_MANIFEST,
      scope: options.siteScope,
    },
  ] as const;
  await lanes.reduce<Promise<void>>(async (previous, lane) => {
    await previous;
    const current = (await manifestAt(git, exitState, lane.manifest))?.version;
    const version =
      check.kind === "exit"
        ? check.nomination[lane.name].version
        : nomineeSchema.shape.version.parse(current);
    const label = `${lane.name}@${version}`;
    const gitHead = await registryGitHead(lane.name, version);
    if (gitHead === undefined)
      throw new Error(`npm records no source commit for ${label}.`);
    const nominee =
      check.kind === "exit"
        ? check.nomination[lane.name]
        : { version, commit: commitSchema.parse(gitHead) };
    if (gitHead !== nominee.commit)
      throw new Error(
        `npm records ${label} as published from ${gitHead}, not the nominated ${nominee.commit}.`,
      );
    const present = await git(["cat-file", "-e", `${nominee.commit}^{commit}`]);
    if (present.exitCode !== 0)
      throw new Error(
        `${label} was published from ${nominee.commit}, which this clone does not have.`,
      );
    const declared = (await manifestAt(git, nominee.commit, lane.manifest))
      ?.version;
    if (declared !== nominee.version)
      throw new Error(
        `${label} names ${nominee.commit} as its source, but that commit declares ${declared ?? "no"} version.`,
      );
    if (current !== nominee.version)
      throw new Error(
        `The exit state ${exitState} declares ${lane.name}@${current ?? "no version"}, not the nominated ${nominee.version}. Nominate the alpha it declares.`,
      );

    const source = check.kind === "exit" ? "nominated" : "published";
    const descends = await git([
      "merge-base",
      "--is-ancestor",
      nominee.commit,
      release,
    ]);
    if (descends.exitCode === 1)
      throw new Error(
        `${release} does not descend from the ${source} ${label} (${nominee.commit}).`,
      );
    if (descends.exitCode !== 0) throw failure("git merge-base", descends);

    const unexpected = (
      await unexpectedPaths(git, nominee.commit, release)
    ).filter(({ path }) => lane.scope(path));
    if (unexpected.length > 0)
      throw new Error(
        `${release} differs from the ${source} ${label} (${nominee.commit}) beyond what the prerelease exit writes:\n${unexpected
          .map(({ status, path }) => `- ${status} ${path}`)
          .join("\n")}`,
      );
  }, Promise.resolve());
}

async function preMode(git: Git, commit: string): Promise<string | undefined> {
  const shown = await git(["show", `${commit}:${PRE_STATE}`]);
  if (shown.exitCode !== 0) return undefined;
  return preStateSchema.parse(parseJson(shown.stdout)).mode;
}

async function unexpectedPaths(
  git: Git,
  candidate: string,
  release: string,
): Promise<ChangedPath[]> {
  const listed = await succeed(git, [
    "diff",
    "--name-status",
    "--no-renames",
    "-z",
    candidate,
    release,
  ]);
  const fields = listed.split("\0").filter((field) => field !== "");
  const changed: ChangedPath[] = fields.flatMap((field, index) =>
    index % 2 === 0 ? [{ status: field, path: fields[index + 1] ?? "" }] : [],
  );

  const manifests = changed.filter(
    ({ status, path }) => status === "M" && basename(path) === "package.json",
  );
  const pairs = await Promise.all(
    manifests.map(async ({ path }) => ({
      path,
      before: await manifestAt(git, candidate, path),
      after: await manifestAt(git, release, path),
    })),
  );
  const rewritten = new Set(
    pairs.flatMap(({ before, after }) =>
      [before?.name, after?.name].filter(
        (name): name is string => name !== undefined,
      ),
    ),
  );
  const versionOnly = new Set(
    pairs
      .filter(
        ({ before, after }) =>
          before !== undefined &&
          after !== undefined &&
          Bun.deepEquals(
            withoutVersions(before, rewritten),
            withoutVersions(after, rewritten),
          ),
      )
      .map(({ path }) => path),
  );

  if (
    changed.some(({ status, path }) => status === "M" && path === "bun.lock")
  ) {
    const [before, after] = await Promise.all(
      [candidate, release].map((commit) =>
        succeed(git, ["show", `${commit}:bun.lock`]),
      ),
    );
    if (
      before &&
      after &&
      lockMatchesVersions(
        before,
        after,
        pairs.filter(({ path }) => versionOnly.has(path)),
      )
    )
      versionOnly.add("bun.lock");
  }
  return changed.filter(
    ({ status, path }) => !versionOnly.has(path) && !exitWrites(status, path),
  );
}

const lockSchema = z.looseObject({
  workspaces: z.record(z.string(), manifestSchema),
});

/** Replay only exact, manifest-backed version changes on the old lockfile.
 * Resolutions, integrity hashes and all other build inputs must still match. */
function lockMatchesVersions(
  beforeText: string,
  afterText: string,
  pairs: {
    path: string;
    before: Manifest | undefined;
    after: Manifest | undefined;
  }[],
): boolean {
  let expected: z.output<typeof lockSchema>;
  let actual: z.output<typeof lockSchema>;
  try {
    expected = lockSchema.parse(Bun.JSONC.parse(beforeText));
    actual = lockSchema.parse(Bun.JSONC.parse(afterText));
  } catch {
    return false;
  }
  let updated = false;
  const bumps = new Map<string, { from: string; to: string }>();
  for (const { before, after } of pairs) {
    if (
      before?.name &&
      before.name === after?.name &&
      before.version &&
      after.version &&
      before.version !== after.version
    )
      bumps.set(before.name, { from: before.version, to: after.version });
  }
  for (const { path, before, after } of pairs) {
    const entry = expected.workspaces[dirname(path)];
    if (!entry || !before?.name || entry.name !== before.name || !after)
      continue;
    const bump = bumps.get(before.name);
    if (bump && entry.version === bump.from) {
      entry.version = bump.to;
      updated = true;
    }
    for (const field of dependencyFields) {
      const pins = entry[field];
      if (!pins) continue;
      for (const [name, pin] of Object.entries(pins)) {
        const target = bumps.get(name);
        if (
          pin === target?.from &&
          before[field]?.[name] === pin &&
          after[field]?.[name] === target.to
        )
          pins[name] = target.to;
      }
    }
  }
  return updated && Bun.deepEquals(expected, actual, true);
}

/** What the version step of a prerelease exit, or the nomination, writes. */
function exitWrites(status: string, path: string): boolean {
  if (basename(path) === "CHANGELOG.md") return true;
  if (
    path === PRE_STATE ||
    path === NOMINATION_FILE ||
    path.startsWith(".changeset/pre/")
  )
    return true;
  // Changesets pending in the exit state, which the version step consumes:
  // the changes they describe are compared on their own.
  if (/^\.changeset\/[^/]+\.md$/u.test(path) && path !== ".changeset/README.md")
    return status === "A" || status === "D";
  return path.startsWith(NOMINATION_RECORD);
}

/** A manifest with its version, and its pins on rewritten packages, blanked. */
function withoutVersions(
  manifest: Manifest,
  rewritten: ReadonlySet<string>,
): Manifest {
  const { version: _version, ...rest } = manifest;
  return {
    ...rest,
    ...Object.fromEntries(
      dependencyFields.flatMap((field) => {
        const ranges = manifest[field];
        if (ranges === undefined) return [];
        return [
          [
            field,
            Object.fromEntries(
              Object.entries(ranges).map(([name, range]) => [
                name,
                rewritten.has(name) ? "*" : range,
              ]),
            ),
          ],
        ];
      }),
    ),
  };
}

async function manifestAt(
  git: Git,
  commit: string,
  path: string,
): Promise<Manifest | undefined> {
  const shown = await git(["show", `${commit}:${path}`]);
  if (shown.exitCode !== 0) return undefined;
  return manifestSchema.parse(parseJson(shown.stdout));
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error(`Invalid JSON: ${String(error)}`, { cause: error });
  }
}

async function succeed(git: Git, args: readonly string[]): Promise<string> {
  const result = await git(args);
  if (result.exitCode !== 0) throw failure(`git ${args[0]}`, result);
  return result.stdout;
}

function failure(command: string, result: GitResult): Error {
  return new Error(`${command} failed (${result.exitCode}): ${result.stderr}`);
}

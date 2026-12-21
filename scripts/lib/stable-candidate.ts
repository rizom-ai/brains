import { basename } from "node:path";
import { z } from "@brains/utils/zod";
import type { Git, GitResult } from "./version-commit";

/** The CLI's manifest, whose version names the nominated alpha. */
export const BRAIN_MANIFEST = "packages/brain-cli/package.json";

/**
 * Written after the candidate by construction: the record that nominates it.
 * Nothing imports it, so it reaches no package.
 */
const NOMINATION_RECORD = "docs/public-release/evidence/";

const commitPattern = /^[0-9a-f]{40}$/u;
const alphaPattern = /^\d+\.\d+\.\d+-alpha\.\d+$/u;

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

/** The commit npm records for a published `@rizom/brain` version. */
export type RegistryGitHead = (version: string) => Promise<string | undefined>;

interface ChangedPath {
  status: string;
  path: string;
}

/**
 * Proves the commit about to be published as stable is the nominated alpha's
 * source plus only what the prerelease exit itself writes.
 *
 * `nominated` is the alpha's `@rizom/brain` version, resolved to the commit
 * npm records as its gitHead, or that commit itself. The release must descend
 * from it, and the two trees may differ only in:
 *
 * - package.json files, in their `version` and in the ranges they give other
 *   packages whose manifests changed (the version step's internal pins);
 * - CHANGELOG.md files;
 * - `.changeset/pre.json`, the `.changeset/pre/` archive, and changesets the
 *   exit consumed (deleted);
 * - the nomination record under `docs/public-release/evidence/`.
 *
 * Anything else fails closed, every unexpected path listed.
 */
export async function verifyStableCandidate(options: {
  git: Git;
  nominated: string;
  release: string;
  registryGitHead: RegistryGitHead;
}): Promise<{ candidate: string; release: string }> {
  const { git, nominated, registryGitHead } = options;
  const candidate = await resolveCandidate(git, nominated, registryGitHead);
  const release = await succeed(git, [
    "rev-parse",
    "--verify",
    `${options.release}^{commit}`,
  ]);

  const descends = await git([
    "merge-base",
    "--is-ancestor",
    candidate,
    release,
  ]);
  if (descends.exitCode === 1)
    throw new Error(
      `${release} does not descend from the nominated candidate ${candidate}.`,
    );
  if (descends.exitCode !== 0) throw failure("git merge-base", descends);

  const unexpected = await unexpectedPaths(git, candidate, release);
  if (unexpected.length > 0)
    throw new Error(
      `${release} differs from the nominated candidate ${candidate} beyond what the prerelease exit writes:\n${unexpected
        .map(({ status, path }) => `- ${status} ${path}`)
        .join("\n")}`,
    );
  return { candidate, release };
}

async function resolveCandidate(
  git: Git,
  nominated: string,
  registryGitHead: RegistryGitHead,
): Promise<string> {
  if (commitPattern.test(nominated)) {
    return succeed(git, ["rev-parse", "--verify", `${nominated}^{commit}`]);
  }
  if (!alphaPattern.test(nominated))
    throw new Error(
      `The nominated candidate must be an @rizom/brain alpha version (such as 0.2.0-alpha.1055) or a full commit id, received: ${nominated}`,
    );
  const gitHead = await registryGitHead(nominated);
  if (gitHead === undefined || !commitPattern.test(gitHead))
    throw new Error(
      `npm records no source commit for @rizom/brain@${nominated}.`,
    );
  const found = await git(["rev-parse", "--verify", `${gitHead}^{commit}`]);
  if (found.exitCode !== 0)
    throw new Error(
      `@rizom/brain@${nominated} was published from ${gitHead}, which this clone does not have.`,
    );
  const declared = (await manifestAt(git, found.stdout, BRAIN_MANIFEST))
    ?.version;
  if (declared !== nominated)
    throw new Error(
      `@rizom/brain@${nominated} names ${gitHead} as its source, but that commit declares ${declared ?? "no"} version.`,
    );
  return found.stdout;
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

  return changed.filter(
    ({ status, path }) => !versionOnly.has(path) && !exitWrites(status, path),
  );
}

/** What the version step of a prerelease exit, or the nomination, writes. */
function exitWrites(status: string, path: string): boolean {
  if (basename(path) === "CHANGELOG.md") return true;
  if (path === ".changeset/pre.json" || path.startsWith(".changeset/pre/"))
    return true;
  if (
    status === "D" &&
    /^\.changeset\/[^/]+\.md$/u.test(path) &&
    path !== ".changeset/README.md"
  )
    return true;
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
  return manifestSchema.parse(JSON.parse(shown.stdout));
}

async function succeed(git: Git, args: readonly string[]): Promise<string> {
  const result = await git(args);
  if (result.exitCode !== 0) throw failure(`git ${args[0]}`, result);
  return result.stdout;
}

function failure(command: string, result: GitResult): Error {
  return new Error(`${command} failed (${result.exitCode}): ${result.stderr}`);
}

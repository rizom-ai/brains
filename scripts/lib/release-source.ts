import type { Git, GitResult } from "./version-commit";

/** The identity release workflows commit version bumps under. */
export const RELEASE_BOT_EMAIL =
  "41898282+github-actions[bot]@users.noreply.github.com";

/** Subjects of the version commits, and of their merges into a moved main. */
const RELEASE_SUBJECT = /^(?:Merge )?chore\(release\): /u;

/** Separates commits in `git log` output; file names cannot contain it. */
const RECORD = "\u0001";

/**
 * What a release run publishes from.
 *
 * - `sha`: the commit to check out and version.
 * - `verified`: the commit whose CI run must have passed. What lies between
 *   it and `sha` is release version commits, or changes that CI never runs
 *   for (docs and markdown, for Core CI).
 */
export type ReleaseSource =
  | { release: true; sha: string; verified: string }
  | { release: false; reason: string };

/** Whether a push touching this path runs the lane's CI. */
export type PathScope = (path: string) => boolean;

interface MainCommit {
  sha: string;
  email: string;
  subject: string;
  /** Changed against its first parent: what landing it changed on main. */
  files: string[];
}

/**
 * A workflow's `on.push.paths` as GitHub reads it: patterns in order, `!`
 * excludes, and the last pattern that matches a path decides.
 */
export function pushPathFilter(patterns: readonly string[]): PathScope {
  const rules = patterns.map((pattern) => {
    const excludes = pattern.startsWith("!");
    return {
      excludes,
      glob: new Bun.Glob(excludes ? pattern.slice(1) : pattern),
    };
  });
  return (path) =>
    rules.reduce(
      (included, rule) => (rule.glob.match(path) ? !rule.excludes : included),
      false,
    );
}

const isReleaseCommit = (commit: MainCommit): boolean =>
  commit.email === RELEASE_BOT_EMAIL && RELEASE_SUBJECT.test(commit.subject);

/**
 * Decides what a release run may publish.
 *
 * A run chained off CI knows the commit CI passed (`verified`). It releases
 * main when everything after that commit is release version commits, as when
 * the other release lane versioned first, or changes the lane's CI never runs
 * for. When a newer commit landed that CI does run for, this run skips: that
 * commit's own CI run releases both, and only if it passes.
 *
 * A manual run (`verified` absent) releases main and names the newest commit
 * CI ran for, whose run must have passed.
 */
export async function releaseSource(options: {
  git: Git;
  verified: string | undefined;
  main: string;
  inScope: PathScope;
}): Promise<ReleaseSource> {
  const { git, main, inScope } = options;
  const tip = await succeed(git, ["rev-parse", `${main}^{commit}`]);
  const tested = (commit: MainCommit): boolean =>
    !isReleaseCommit(commit) && commit.files.some(inScope);

  if (options.verified === undefined) {
    const firstParents = await commits(git, ["--first-parent", tip]);
    const newest = firstParents.find(tested);
    if (!newest)
      return {
        release: false,
        reason: `main (${tip}) has no commit its CI ran for.`,
      };
    return { release: true, sha: tip, verified: newest.sha };
  }

  const verified = await succeed(git, [
    "rev-parse",
    `${options.verified}^{commit}`,
  ]);
  const onMain = await git(["merge-base", "--is-ancestor", verified, tip]);
  if (onMain.exitCode === 1)
    return {
      release: false,
      reason: `The verified commit ${verified} is not on main (${tip}).`,
    };
  if (onMain.exitCode !== 0) throw failure("git merge-base", onMain);

  const newer = (await commits(git, [`${verified}..${tip}`])).find(tested);
  if (newer)
    return {
      release: false,
      reason: `main has a newer commit, ${newer.sha} (${newer.subject}), than the verified ${verified}. Its own CI run releases both, once it passes.`,
    };
  return { release: true, sha: tip, verified };
}

const PRE_STATE = ".changeset/pre.json";
const BRAIN_MANIFEST = "packages/brain-cli/package.json";

/**
 * The stable version commit of a graduation that has not finished, if any.
 *
 * Stable graduation versions every package in one commit, which deletes the
 * prerelease state its parent left in `exit` mode, and then publishes site
 * before core. A run that fails after pushing that commit leaves core
 * unpublished. A release of any later commit would see a plain stable line
 * and publish core without the site-first order, so the core release
 * resumes at that commit until its Brain version is on npm.
 */
export async function unfinishedGraduation(options: {
  git: Git;
  main: string;
  isPublished: (brainVersion: string) => Promise<boolean>;
}): Promise<string | undefined> {
  const { git, main } = options;
  // In prerelease mode there is nothing to graduate; npm is never asked.
  if ((await git(["cat-file", "-e", `${main}:${PRE_STATE}`])).exitCode === 0)
    return undefined;
  const removal = await succeed(git, [
    "log",
    "-1",
    "--format=%H",
    "--diff-filter=D",
    main,
    "--",
    PRE_STATE,
  ]);
  if (removal === "") return undefined;
  const parentState = await git(["show", `${removal}^:${PRE_STATE}`]);
  if (
    parentState.exitCode !== 0 ||
    !/"mode":\s*"exit"/u.test(parentState.stdout)
  )
    return undefined;
  const manifest: unknown = JSON.parse(
    await succeed(git, ["show", `${removal}:${BRAIN_MANIFEST}`]),
  );
  const version =
    typeof manifest === "object" && manifest !== null && "version" in manifest
      ? manifest.version
      : undefined;
  if (typeof version !== "string")
    throw new Error(`${BRAIN_MANIFEST} has no version at ${removal}.`);
  return (await options.isPublished(version)) ? undefined : removal;
}

/**
 * What Site Release publishes when the Site CI run that triggered it was
 * pinned to a commit instead of checking main's tip.
 *
 * Core Release pins Site CI to the stable version commit, so that a
 * graduation resumed after main has moved still checks and publishes that
 * commit. Nothing else may be pinned: a pin that is not the unfinished
 * graduation is refused, and outside one every run releases what
 * releaseSource chooses.
 */
export async function graduationSource(options: {
  git: Git;
  main: string;
  pinned: string;
  isPublished: (brainVersion: string) => Promise<boolean>;
}): Promise<ReleaseSource> {
  const { pinned } = options;
  if ((await unfinishedGraduation(options)) !== pinned)
    throw new Error(
      `Site CI was pinned to ${pinned}, which is not an unfinished stable graduation on ${options.main}.`,
    );
  return { release: true, sha: pinned, verified: pinned };
}

async function commits(
  git: Git,
  range: readonly string[],
): Promise<MainCommit[]> {
  const out = await succeed(git, [
    "log",
    `--format=${RECORD}%H%x00%ae%x00%s`,
    "--name-only",
    "--diff-merges=first-parent",
    ...range,
  ]);
  return out
    .split(RECORD)
    .filter((record) => record.trim() !== "")
    .map((record) => {
      const [header = "", ...files] = record.split("\n");
      const [sha = "", email = "", subject = ""] = header.split("\0");
      return { sha, email, subject, files: files.filter((f) => f !== "") };
    });
}

async function succeed(git: Git, args: readonly string[]): Promise<string> {
  const result = await git(args);
  if (result.exitCode !== 0) throw failure(`git ${args[0]}`, result);
  return result.stdout;
}

function failure(command: string, result: GitResult): Error {
  return new Error(`${command} failed (${result.exitCode}): ${result.stderr}`);
}

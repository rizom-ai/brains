import { unfinishedGraduation, type Graduation } from "./graduation";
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

/** Whether the lane's CI started on main for any of these commits. */
export type CiStarted = (commits: readonly string[]) => Promise<boolean>;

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
 * What landed after `verified` is read along main's first parents: a merged
 * branch counts for what it changed on main, not for the commits inside it,
 * which may hold all of main when the branch took main in. And a newer commit
 * is waited for only when its CI run exists. Without one nothing would ever
 * release either, so this run releases what precedes that commit, unless main
 * was versioned since.
 *
 * A manual run (`verified` absent) releases main and names the newest commit
 * CI ran for, whose run must have passed.
 */
export async function releaseSource(options: {
  git: Git;
  verified: string | undefined;
  main: string;
  inScope: PathScope;
  startedCi: CiStarted;
}): Promise<ReleaseSource> {
  const { git, main, inScope, startedCi } = options;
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

  const later = await commits(git, ["--first-parent", `${verified}..${tip}`]);
  const newer = later.find(tested);
  if (!newer) return { release: true, sha: tip, verified };
  // A push runs CI at its last commit, so the run may be at any later one.
  const oldest = later.map(tested).lastIndexOf(true);
  const waitedFor = later.slice(0, oldest + 1);
  if (await startedCi(waitedFor.map(({ sha }) => sha)))
    return {
      release: false,
      reason: `main has a newer commit, ${newer.sha} (${newer.subject}), than the verified ${verified}. Its own CI run releases both, once it passes.`,
    };
  // A version commit up there may have given out the numbers this run would.
  if (waitedFor.some(isReleaseCommit))
    throw new Error(
      `main has a newer commit, ${newer.sha} (${newer.subject}), that no run of this lane's CI started for, and a version commit since the verified ${verified}. Dispatch that CI on main: the release follows once it passes.`,
    );
  const before = later[oldest + 1]?.sha ?? verified;
  const holdsVerified = await git([
    "merge-base",
    "--is-ancestor",
    verified,
    before,
  ]);
  if (holdsVerified.exitCode > 1)
    throw failure("git merge-base", holdsVerified);
  return {
    release: true,
    sha: holdsVerified.exitCode === 0 ? before : verified,
    verified,
  };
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
export function graduationSource(options: {
  graduation: Graduation | undefined;
  main: string;
  pinned: string;
}): ReleaseSource {
  const { graduation, pinned } = options;
  if (unfinishedGraduation(graduation) !== pinned)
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

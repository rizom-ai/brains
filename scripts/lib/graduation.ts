import {
  UNFINISHED_GRADUATION,
  graduationStage,
  resolveReleaseWorkflowMode,
  type GraduationStage,
  type ReleaseLane,
  type ReleaseWorkflowMode,
} from "@brains/build-tools";
import { z } from "@brains/utils/zod";
import {
  laneOnNpm,
  lanePackagesAt,
  missingPackages,
  type LanePackage,
  type PublishedLookup,
} from "./lane-published";
import type { Git } from "./version-commit";

export const PRE_STATE = ".changeset/pre.json";
export const BRAIN_MANIFEST = "packages/brain-cli/package.json";

/**
 * Gives up an unfinished graduation: `{ "commit", "reason" }`, where the
 * commit is its stable version commit. A reviewed commit adds it to main;
 * nothing writes it by itself.
 */
export const ABANDONMENT_FILE = ".changeset/abandoned-graduation.json";

const abandonmentSchema = z.strictObject({
  commit: z
    .string()
    .regex(/^[0-9a-f]{40}$/u, "must be a full 40-character commit id"),
  reason: z.string().trim().min(1, "must say why"),
});
const preStateSchema = z.looseObject({ mode: z.string() });
const versionSchema = z.looseObject({ version: z.string() });

/** Where a stable graduation is; the commits are full ids. */
export type Graduation =
  | { stage: "prerelease" }
  /** `exitState` carries pre.json in exit mode and the nomination. */
  | { stage: "exit"; exitState: string }
  | {
      stage: Exclude<GraduationStage, "prerelease" | "exit">;
      exitState: string;
      /** Versions every package as stable and removes pre.json. */
      versionCommit: string;
    };

/**
 * The stage of the graduation that `commit`'s history holds, read from
 * pre.json there and before the commit that removed it, from npm for every
 * package that commit versioned, and from the abandonment file. Undefined on
 * a stable line no exit led to.
 *
 * npm is asked only about a version commit, and only when `isPublished` is
 * given; without it such a graduation reads as `versioned`.
 */
export async function readGraduation(options: {
  git: Git;
  commit: string;
  isPublished?: PublishedLookup;
}): Promise<Graduation | undefined> {
  const { git, isPublished } = options;
  const commit = await commitId(git, options.commit);
  const preMode = await preModeAt(git, commit);
  if (preMode !== undefined) {
    const stage = graduationStage({ preMode });
    if (stage === "exit") return { stage, exitState: commit };
    return stage === "prerelease" ? { stage } : undefined;
  }
  const exit = await lastExit(git, commit);
  if (exit === undefined) return undefined;
  const { versionCommit } = exit;
  const stage = graduationStage({
    preMode,
    removedMode: "exit",
    ...(isPublished && {
      onNpm: await onNpm(git, versionCommit, isPublished),
    }),
    abandoned: await gaveUp(git, commit, versionCommit),
  });
  return stage === undefined || stage === "prerelease" || stage === "exit"
    ? undefined
    : { stage, ...exit };
}

/**
 * The graduation a release of exactly `release` is part of: its exit state or
 * its version commit. A later commit is an ordinary stable release.
 */
export async function graduationOfRelease(
  git: Git,
  release: string,
): Promise<Graduation | undefined> {
  const graduation = await readGraduation({ git, commit: release });
  return graduation !== undefined &&
    "versionCommit" in graduation &&
    graduation.versionCommit !== (await commitId(git, release))
    ? undefined
    : graduation;
}

/**
 * The version commit core releases before anything newer, if any.
 *
 * It versions every package, and site is published from it before core. A run
 * that fails after pushing it leaves packages unpublished, and a release of
 * any later commit would publish those from newer source, without the
 * site-first order. So core resumes there until npm has every core package,
 * or until main says that the graduation is given up.
 */
export function unfinishedGraduation(
  graduation: Graduation | undefined,
): string | undefined {
  return graduation !== undefined &&
    "versionCommit" in graduation &&
    UNFINISHED_GRADUATION.includes(graduation.stage)
    ? graduation.versionCommit
    : undefined;
}

/**
 * How a release of exactly `release` runs. A stable one names the brain's
 * version in its exit state: the last alpha before the stable release.
 */
export async function releaseMode(
  git: Git,
  release: string,
): Promise<{ mode: ReleaseWorkflowMode; brainAlpha?: string }> {
  const graduation = await graduationOfRelease(git, release);
  const mode = resolveReleaseWorkflowMode(graduation?.stage);
  if (graduation === undefined || !("exitState" in graduation)) return { mode };
  const manifest = await succeed(git, [
    "show",
    `${graduation.exitState}:${BRAIN_MANIFEST}`,
  ]);
  return {
    mode,
    brainAlpha: versionSchema.parse(parseJson(manifest)).version,
  };
}

/**
 * The packages that a release of `release` would publish at a version that a
 * stable version commit before it gave them, and that npm does not have. Such
 * a version is published from that commit or not at all, so this holds for a
 * graduation that is given up as well.
 */
export async function withheldVersions(options: {
  git: Git;
  release: string;
  lane: ReleaseLane;
  /** The lane's packages at the versions the release would publish. */
  packages: readonly LanePackage[];
  isPublished: PublishedLookup;
}): Promise<{ versionCommit: string; packages: LanePackage[] } | undefined> {
  const { git, lane, isPublished } = options;
  const release = await commitId(git, options.release);
  const versionCommit = (await lastExit(git, release))?.versionCommit;
  if (versionCommit === undefined || versionCommit === release)
    return undefined;
  const given = await lanePackagesAt(git, versionCommit, lane);
  const packages = await missingPackages(
    options.packages.filter(({ name, version }) =>
      given.some((pkg) => pkg.name === name && pkg.version === version),
    ),
    isPublished,
  );
  return packages.length === 0 ? undefined : { versionCommit, packages };
}

/** The last commit that removed pre.json and its parent, if that was an exit. */
async function lastExit(
  git: Git,
  commit: string,
): Promise<{ exitState: string; versionCommit: string } | undefined> {
  const removal = await succeed(git, [
    "log",
    "-1",
    "--format=%H",
    "--diff-filter=D",
    commit,
    "--",
    PRE_STATE,
  ]);
  if (removal === "") return undefined;
  const exitState = await commitId(git, `${removal}^`);
  const removedMode = await preModeAt(git, exitState);
  return graduationStage({ preMode: undefined, removedMode }) === undefined
    ? undefined
    : { exitState, versionCommit: removal };
}

async function onNpm(
  git: Git,
  versionCommit: string,
  isPublished: PublishedLookup,
): Promise<NonNullable<Parameters<typeof graduationStage>[0]["onNpm"]>> {
  const lane = async (name: ReleaseLane): ReturnType<typeof laneOnNpm> =>
    laneOnNpm(await lanePackagesAt(git, versionCommit, name), isPublished);
  const core = await lane("core");
  // Core follows the site lane, so any of core on npm means all of site.
  return { core, site: core === "none" ? await lane("site") : "all" };
}

async function gaveUp(
  git: Git,
  commit: string,
  versionCommit: string,
): Promise<boolean> {
  const shown = await showAt(git, commit, ABANDONMENT_FILE);
  if (shown === undefined) return false;
  const parsed = abandonmentSchema.safeParse(parseJson(shown));
  if (!parsed.success)
    throw new Error(
      `${ABANDONMENT_FILE} at ${commit} is invalid: ${z.prettifyError(parsed.error)}`,
    );
  return parsed.data.commit === versionCommit;
}

/** The mode in `.changeset/pre.json` at a commit; undefined without one. */
async function preModeAt(
  git: Git,
  commit: string,
): Promise<string | undefined> {
  const shown = await showAt(git, commit, PRE_STATE);
  return shown === undefined
    ? undefined
    : preStateSchema.parse(parseJson(shown)).mode;
}

async function showAt(
  git: Git,
  commit: string,
  path: string,
): Promise<string | undefined> {
  const listed = await succeed(git, ["ls-tree", "--name-only", commit, path]);
  return listed === ""
    ? undefined
    : succeed(git, ["show", `${commit}:${path}`]);
}

const commitId = (git: Git, revision: string): Promise<string> =>
  succeed(git, ["rev-parse", "--verify", `${revision}^{commit}`]);

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error(`Invalid JSON: ${String(error)}`, { cause: error });
  }
}

async function succeed(git: Git, args: readonly string[]): Promise<string> {
  const result = await git(args);
  if (result.exitCode !== 0)
    throw new Error(
      `git ${args[0]} failed (${result.exitCode}): ${result.stderr}`,
    );
  return result.stdout;
}

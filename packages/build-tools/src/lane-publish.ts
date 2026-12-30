import { existsSync } from "node:fs";
import { rename } from "node:fs/promises";
import { join } from "node:path";
import { runWithPreparedPublishManifests } from "./publish-workspace";
import {
  packageMatchesReleaseLane,
  preparedManifestPackageDirs,
  restoreHiddenPackages,
  runWithScopedReleasePackages,
  type ReleaseLane,
  type WorkspacePackageLike,
} from "./release-lanes";

/** Every version of a package on the registry; none for an unpublished one. */
export type PublishedVersions = (name: string) => Promise<readonly string[]>;

export interface LanePublishOptions {
  repositoryRoot: string;
  packages: readonly WorkspacePackageLike[];
  lane: ReleaseLane;
  /** The registry lookup; npm by default. */
  publishedVersions?: PublishedVersions;
}

/** Asks npm, which answers E404 for a package it has never published. */
const npmPublishedVersions: PublishedVersions = async (name) => {
  const child = Bun.spawn(["npm", "view", name, "versions", "--json"], {
    stdout: "pipe",
    stderr: "pipe",
  });
  const [exitCode, stdout, stderr] = await Promise.all([
    child.exited,
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
  ]);
  if (exitCode !== 0) {
    if (`${stdout}${stderr}`.includes("E404")) return [];
    throw new Error(`npm view ${name} versions failed: ${stderr.trim()}`);
  }
  // npm answers a single version as a string, several as a list.
  const versions: unknown = JSON.parse(stdout);
  const list = Array.isArray(versions) ? versions : [versions];
  return list.filter(
    (version): version is string => typeof version === "string",
  );
};

/** A version without a prerelease part, such as 0.2.0. */
const isStableVersion = (version: string): boolean => !version.includes("-");

/** Where the prerelease state waits while a lane publishes. */
const PUBLISHING_PRE_STATE = "pre.json.publishing";

/**
 * Before the first stable release, publish to `latest`, the tag third parties
 * install, for every package.
 *
 * In prerelease mode changesets chooses each package's dist-tag from its
 * registry history: `latest` when every published version is a prerelease
 * of the pre tag, the pre tag (`alpha`) otherwise. One non-alpha version,
 * such as the `0.0.0-stage` placeholder a trusted-publishing bootstrap
 * leaves, sent `@rizom/brain-ui` to `alpha` while the rest of its fixed group
 * went to `latest`. `changeset publish --tag` is refused in prerelease mode,
 * and the prerelease state feeds only that choice once versions are written,
 * so the state waits aside for the publish and every package lands on
 * `latest`. Restored on success or failure; a state already set aside means a
 * publish died mid-run, and this refuses rather than guessing which is current.
 *
 * Once any package of the lane has a stable version, `latest` belongs to the
 * stable line: a later prerelease line, such as 0.3.0-alpha, keeps the
 * prerelease state, so changesets publishes it to the pre tag.
 */
async function runWithLatestDistTag<T>(
  repositoryRoot: string,
  laneNames: readonly string[],
  publishedVersions: PublishedVersions,
  publish: () => Promise<T>,
): Promise<T> {
  const preState = join(repositoryRoot, ".changeset", "pre.json");
  const aside = join(repositoryRoot, ".changeset", PUBLISHING_PRE_STATE);
  if (existsSync(aside)) {
    throw new Error(
      `${aside} exists: an earlier publish did not restore the prerelease state. Restore it to .changeset/pre.json before publishing.`,
    );
  }
  if (!existsSync(preState)) return publish();
  const released = await Promise.all(laneNames.map(publishedVersions));
  if (released.some((versions) => versions.some(isStableVersion)))
    return publish();

  await rename(preState, aside);
  try {
    return await publish();
  } finally {
    await rename(aside, preState);
  }
}

/**
 * Run one lane's publish the way a release does: the other lane's packages
 * hidden, this lane's publish manifests prepared, and every package
 * published to `latest` until the lane has a stable release. Packages of this
 * lane that a killed publish left hidden are shown again first.
 */
export async function runLanePublish<T>(
  {
    repositoryRoot,
    packages: workspace,
    lane,
    publishedVersions = npmPublishedVersions,
  }: LanePublishOptions,
  publish: () => Promise<T>,
): Promise<T> {
  const packages = await restoreHiddenPackages(workspace);
  const laneNames = packages
    .filter(
      (pkg) =>
        pkg.packageJson.private !== true &&
        packageMatchesReleaseLane(pkg.packageJson.name, lane),
    )
    .map((pkg) => pkg.packageJson.name);
  return runWithScopedReleasePackages(packages, lane, () =>
    runWithPreparedPublishManifests(
      preparedManifestPackageDirs(packages, lane),
      () =>
        runWithLatestDistTag(
          repositoryRoot,
          laneNames,
          publishedVersions,
          publish,
        ),
    ),
  );
}

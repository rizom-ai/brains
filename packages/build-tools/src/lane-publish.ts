import { existsSync } from "node:fs";
import { readFile, rename } from "node:fs/promises";
import { join } from "node:path";
import { parsePrereleaseState } from "./prerelease-history";
import { runWithPreparedPublishManifests } from "./publish-workspace";
import {
  packageMatchesReleaseLane,
  preparedManifestPackageDirs,
  runWithScopedReleasePackages,
  type ReleaseLane,
  type WorkspacePackageLike,
} from "./release-lanes";

export interface LanePublishOptions {
  repositoryRoot: string;
  packages: readonly WorkspacePackageLike[];
  lane: ReleaseLane;
}

/** Changesets takes one explicit tag for the whole publish invocation. */
async function runWithPublishTag<T>(
  { repositoryRoot, packages, lane }: LanePublishOptions,
  publish: (tag: string) => Promise<T>,
): Promise<T> {
  const preState = join(repositoryRoot, ".changeset", "pre.json");
  const aside = `${preState}.publishing`;
  if (existsSync(aside)) {
    throw new Error(
      `${aside} exists: an earlier publish did not restore the prerelease state. Restore it to .changeset/pre.json before publishing.`,
    );
  }
  const state = parsePrereleaseState(
    existsSync(preState) ? await readFile(preState, "utf8") : undefined,
  );
  if (state && (state.mode !== "pre" || state.tag !== "alpha")) {
    throw new Error(
      `Cannot publish from prerelease state ${state.mode}:${state.tag}`,
    );
  }
  const tag = state?.tag ?? "latest";
  const allowed = state ? /^\d+\.\d+\.\d+-alpha\.\d+$/u : /^\d+\.\d+\.\d+$/u;
  for (const { packageJson } of packages) {
    const { name, version } = packageJson;
    if (packageJson.private || !packageMatchesReleaseLane(name, lane)) continue;
    if (!version || !allowed.test(version)) {
      throw new Error(`Refusing to publish ${name}@${version} to ${tag}`);
    }
  }
  if (!state) return publish(tag);

  // Changesets rejects --tag in pre mode, but its default can send an
  // alpha-only package to latest. Set the state aside only after validating
  // the versions, and always pass the explicit prerelease tag.
  await rename(preState, aside);
  try {
    return await publish(tag);
  } finally {
    await rename(aside, preState);
  }
}

/** Hide the other lane and prepare this lane's manifests for publication. */
export async function runLanePublish<T>(
  options: LanePublishOptions,
  publish: (tag: string) => Promise<T>,
): Promise<T> {
  const { packages, lane } = options;
  return runWithScopedReleasePackages(packages, lane, () =>
    runWithPreparedPublishManifests(
      preparedManifestPackageDirs(packages, lane),
      () => runWithPublishTag(options, publish),
    ),
  );
}

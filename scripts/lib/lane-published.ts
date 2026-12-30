import {
  packageMatchesReleaseLane,
  type LaneOnNpm,
  type ReleaseLane,
} from "@brains/build-tools";
import { z } from "@brains/utils/zod";
import { NEVER_SERVED_ADVICE } from "./registry-propagation";
import type { Git } from "./version-commit";

/** One package a lane publishes, at the version it publishes. */
export interface LanePackage {
  name: string;
  version: string;
}

/** Whether the registry serves `name@version`. */
export type PublishedLookup = (
  name: string,
  version: string,
) => Promise<boolean>;

export interface WorkspacePackage {
  packageJson: {
    name: string;
    version: string;
    private?: boolean | undefined;
  };
}

/** Every public package the lane's release publishes, at its workspace version. */
export function lanePackages(
  packages: readonly WorkspacePackage[],
  lane: ReleaseLane,
): LanePackage[] {
  return packages
    .filter(
      ({ packageJson }) =>
        packageJson.private !== true &&
        packageMatchesReleaseLane(packageJson.name, lane),
    )
    .map(({ packageJson: { name, version } }) => ({ name, version }));
}

const rootManifestSchema = z.looseObject({ workspaces: z.array(z.string()) });
const packageManifestSchema = z.looseObject({
  name: z.string(),
  version: z.string(),
  private: z.boolean().optional(),
});

/** The lane's packages as `commit` holds them, whatever is checked out. */
export async function lanePackagesAt(
  git: Git,
  commit: string,
  lane: ReleaseLane,
): Promise<LanePackage[]> {
  const { workspaces } = rootManifestSchema.parse(
    JSON.parse(await succeed(git, ["show", `${commit}:package.json`])),
  );
  const manifests = workspaces.map(
    (pattern) => new Bun.Glob(`${pattern}/package.json`),
  );
  const files = await succeed(git, ["ls-tree", "-r", "--name-only", commit]);
  const packages = await Promise.all(
    files
      .split("\n")
      .filter((file) => manifests.some((manifest) => manifest.match(file)))
      .map(async (file) => ({
        packageJson: packageManifestSchema.parse(
          JSON.parse(await succeed(git, ["show", `${commit}:${file}`])),
        ),
      })),
  );
  return lanePackages(packages, lane);
}

/** The packages the registry does not serve at their version yet. */
export async function missingPackages(
  packages: readonly LanePackage[],
  isPublished: PublishedLookup,
): Promise<LanePackage[]> {
  const published = await Promise.all(
    packages.map(({ name, version }) => isPublished(name, version)),
  );
  return packages.filter((_, index) => !published[index]);
}

/** How many of these packages the registry serves at their version. */
export async function laneOnNpm(
  packages: readonly LanePackage[],
  isPublished: PublishedLookup,
): Promise<LaneOnNpm> {
  const missing = await missingPackages(packages, isPublished);
  if (missing.length === 0) return "all";
  return missing.length === packages.length ? "none" : "part";
}

export function describePackages(packages: readonly LanePackage[]): string {
  return packages.map(({ name, version }) => `${name}@${version}`).join(", ");
}

/** What a failed publish of the lane left to do. */
export async function failedPublishReport(
  packages: readonly LanePackage[],
  isPublished: PublishedLookup,
): Promise<string> {
  const missing = await missingPackages(packages, isPublished);
  return missing.length === 0
    ? "The publish failed, but npm serves every package of the lane. Start this release again to finish it."
    : `Not on npm: ${describePackages(missing)}. ${NEVER_SERVED_ADVICE}`;
}

async function succeed(git: Git, args: readonly string[]): Promise<string> {
  const result = await git(args);
  if (result.exitCode !== 0)
    throw new Error(
      `git ${args[0]} failed (${result.exitCode}): ${result.stderr}`,
    );
  return result.stdout;
}

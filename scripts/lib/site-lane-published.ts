import { isSiteReleasePackage } from "@brains/build-tools";

/** One package the site lane publishes, at the version it publishes. */
export interface SiteLanePackage {
  name: string;
  version: string;
}

/** Whether the registry serves `name@version`. */
export type PublishedLookup = (
  name: string,
  version: string,
) => Promise<boolean>;

interface WorkspacePackage {
  packageJson: { name: string; version: string; private?: boolean };
}

/** Every public package Site Release publishes, at its workspace version. */
export function siteLanePackages(
  packages: readonly WorkspacePackage[],
): SiteLanePackage[] {
  return packages
    .filter(
      ({ packageJson }) =>
        packageJson.private !== true && isSiteReleasePackage(packageJson.name),
    )
    .map(({ packageJson: { name, version } }) => ({ name, version }));
}

/** The site-lane packages the registry does not serve at their version yet. */
export async function missingSiteLanePackages(
  packages: readonly SiteLanePackage[],
  isPublished: PublishedLookup,
): Promise<SiteLanePackage[]> {
  const published = await Promise.all(
    packages.map(({ name, version }) => isPublished(name, version)),
  );
  return packages.filter((_, index) => !published[index]);
}

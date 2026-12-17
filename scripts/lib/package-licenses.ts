/** The slice of a workspace package the license check reads. */
export interface LicensedPackage {
  /** Package name, as in its manifest. */
  name: string;
  /** True when the manifest is `"private": true`, so npm never sees it. */
  private: boolean;
  /** The manifest's `license` field. */
  license: string | undefined;
  /** The text of the `LICENSE` file in the package directory, if there is one. */
  licenseText: string | undefined;
}

export interface PackageLicenseInput {
  packages: readonly LicensedPackage[];
  /** The repository README, which names the Apache-licensed packages. */
  readme: string;
  /** Canonical license text by SPDX identifier. */
  canonicalTexts: Readonly<Record<string, string>>;
}

const APACHE = "Apache-2.0";

/**
 * The packages the README's License section names as Apache-licensed: the
 * backticked package names on its "SDK and contract packages" line.
 */
export function readmeApachePackages(readme: string): string[] {
  const line = readme
    .split("\n")
    .find(
      (candidate) => candidate.startsWith("- **") && candidate.includes(APACHE),
    );
  if (line === undefined) {
    throw new Error(
      "README has no License bullet naming the Apache-2.0 packages",
    );
  }
  return [...line.matchAll(/`(@[a-z0-9-]+\/[a-z0-9-]+)`/g)].flatMap(
    ([, name]) => (name === undefined ? [] : [name]),
  );
}

/**
 * Where the licenses a package declares, ships and is documented under
 * disagree.
 *
 * A published tarball is the only thing most users ever hold, so a package
 * npm publishes carries its own license text: a `license` field, and a
 * `LICENSE` file beside the manifest (npm packs that file whatever `files`
 * says) whose text is the canonical text for that license. The README names
 * the Apache-licensed packages, so every published Apache package is on that
 * list; the list may also name private packages, and each name on it is a
 * workspace package that is Apache-licensed and carries the text too.
 */
export function findPackageLicenseProblems({
  packages,
  readme,
  canonicalTexts,
}: PackageLicenseInput): string[] {
  const listed = readmeApachePackages(readme);
  const byName = new Map(packages.map((pkg) => [pkg.name, pkg]));

  const textProblems = packages
    .filter((pkg) => !pkg.private || listed.includes(pkg.name))
    .flatMap((pkg) => {
      if (pkg.license === undefined) {
        return [`${pkg.name} has no license field`];
      }
      const canonical = canonicalTexts[pkg.license];
      if (canonical === undefined) {
        return [
          `${pkg.name} declares ${pkg.license}, which has no canonical text`,
        ];
      }
      if (pkg.licenseText === undefined) {
        return [`${pkg.name} has no LICENSE file (${pkg.license})`];
      }
      return pkg.licenseText === canonical
        ? []
        : [`${pkg.name}'s LICENSE is not the ${pkg.license} text`];
    });

  const unlisted = packages
    .filter(
      (pkg) =>
        !pkg.private && pkg.license === APACHE && !listed.includes(pkg.name),
    )
    .map(
      (pkg) =>
        `${pkg.name} is published under ${APACHE} but the README does not list it`,
    );

  const mislisted = listed.flatMap((name) => {
    const pkg = byName.get(name);
    if (pkg === undefined) {
      return [`README lists ${name} as ${APACHE}, but no such package exists`];
    }
    return pkg.license === APACHE
      ? []
      : [
          `README lists ${name} as ${APACHE}, but its manifest says ${pkg.license ?? "nothing"}`,
        ];
  });

  return [...textProblems, ...unlisted, ...mislisted].sort();
}

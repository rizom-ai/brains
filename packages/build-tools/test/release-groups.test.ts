import assembleReleasePlan from "@changesets/assemble-release-plan";
import { readConfig } from "@changesets/config";
import { getPackages } from "@manypkg/get-packages";
import { describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  assertCoordinatedStableReleasePlan,
  assertReleaseConfigReferencesWorkspacePackages,
  assertReleasePlanMatchesLane,
  inferReleaseLane,
  isSiteReleasePackage,
  preparedManifestPackageDirs,
  resolveReleaseVersionStrategy,
  resolveReleaseWorkflowMode,
  runWithScopedReleasePackages,
} from "../src/release-lanes";
import { z } from "@brains/utils/zod";
import { caughtError } from "@brains/test-utils";

const repositoryRoot = join(import.meta.dir, "../../..");

async function readChangesetsConfig(
  root: string,
  packages: Awaited<ReturnType<typeof getPackages>>,
): Promise<NonNullable<Awaited<ReturnType<typeof readConfig>>["config"]>> {
  const result = await readConfig(root, packages);
  if (result.config === undefined) {
    throw new Error(result.errors.join("\n"));
  }
  return result.config;
}

/**
 * The manifest fields these release checks read.
 *
 * `@manypkg/get-packages` types `packageJson` with a handful of known fields
 * and no index signature, so reading `scripts` or `publishPeerDependencies`
 * used to mean asserting the whole manifest into a bag of unknowns — which
 * also erased the fields the type did describe. Parsing keeps every read
 * checked, and a manifest whose `scripts` stopped being strings fails here.
 */
const manifestSchema = z.looseObject({
  name: z.string(),
  private: z.boolean().optional(),
  scripts: z.record(z.string(), z.string()).optional(),
  publishPeerDependencies: z.record(z.string(), z.string()).optional(),
  dependencies: z.record(z.string(), z.string()).optional(),
  devDependencies: z.record(z.string(), z.string()).optional(),
  peerDependencies: z.record(z.string(), z.string()).optional(),
  optionalDependencies: z.record(z.string(), z.string()).optional(),
  repository: z.looseObject({ url: z.string() }).optional(),
});

async function releasePlanFor(
  name: string,
): Promise<{ name: string; private: boolean }[]> {
  const packages = await getPackages(repositoryRoot);
  const config = await readChangesetsConfig(repositoryRoot, packages);
  const privatePackages = new Set(
    packages.packages
      .filter(({ packageJson }) => packageJson.private === true)
      .map(({ packageJson }) => packageJson.name),
  );
  const plan = assembleReleasePlan(
    [
      {
        id: "release-group-test",
        summary: "Validate the independent release groups.",
        releases: [{ name, type: "patch" }],
      },
    ],
    packages,
    config,
    undefined,
  );

  return plan.releases
    .filter((release) => release.type !== "none")
    .map((release) => ({
      name: release.name,
      private: privatePackages.has(release.name),
    }));
}

async function releasedPackagesFor(name: string): Promise<Set<string>> {
  return new Set((await releasePlanFor(name)).map((release) => release.name));
}

async function publishedPackagesFor(name: string): Promise<Set<string>> {
  return new Set(
    (await releasePlanFor(name))
      .filter((release) => !release.private)
      .map((release) => release.name),
  );
}

const isPublicSiteOrTheme = isSiteReleasePackage;

test("deployable site and theme inventory declares brain compatibility", async () => {
  const packages = await getPackages(repositoryRoot);
  const deployablePackages = packages.packages
    .filter(({ packageJson }) => {
      const { scripts } = manifestSchema.parse(packageJson);
      return (
        packageJson.private !== true &&
        scripts?.["prepack"] === "publish-manifest prepare" &&
        (packageJson.name.startsWith("@rizom/site-") ||
          packageJson.name.startsWith("@rizom/theme-"))
      );
    })
    .sort((a, b) => a.packageJson.name.localeCompare(b.packageJson.name));

  expect(deployablePackages.map(({ packageJson }) => packageJson.name)).toEqual(
    [
      "@rizom/site-books",
      "@rizom/site-docs",
      "@rizom/site-paperstage",
      "@rizom/site-rizom-ai",
      "@rizom/site-rizom-work",
      "@rizom/site-seminar",
      "@rizom/site-thefourth",
      "@rizom/theme-books",
      "@rizom/theme-default",
      "@rizom/theme-rizom-ai",
      "@rizom/theme-thefourth",
    ],
  );
  for (const { packageJson } of deployablePackages) {
    const manifest = manifestSchema.parse(packageJson);
    const peers = manifest.publishPeerDependencies;
    expect(peers?.["@rizom/brain"]).toBeString();

    // The external authoring contract has the host runtime provide one React
    // tree and renderer; deployable sites publish both as peers rather than
    // installing private copies next to the host.
    if (packageJson.name.startsWith("@rizom/site-")) {
      const dependencies = manifest.dependencies;
      expect(peers?.["react"]).toBeString();
      expect(peers?.["react-dom"]).toBeString();
      expect(dependencies?.["react"]).toBeUndefined();
      expect(dependencies?.["react-dom"]).toBeUndefined();
    }
  }

  const canaryPackage = packages.packages.find(
    ({ packageJson }) => packageJson.name === "@rizom/site-smoke-canary",
  );
  const extractedCanary = manifestSchema.parse(canaryPackage?.packageJson);
  expect(extractedCanary.private).toBe(true);
  expect(extractedCanary.scripts).toBeUndefined();
  expect(extractedCanary.repository?.url).toBe(
    "git+https://github.com/rizom-ai/site-smoke-canary.git",
  );
});

test("public packages do not depend on private workspace packages", async () => {
  const packages = await getPackages(repositoryRoot);
  const privateNames = new Set(
    packages.packages
      .filter(({ packageJson }) => packageJson.private === true)
      .map(({ packageJson }) => packageJson.name),
  );
  const offenders = packages.packages
    .filter(({ packageJson }) => packageJson.private !== true)
    .flatMap(({ packageJson }) => {
      const manifest = manifestSchema.parse(packageJson);
      return (
        ["dependencies", "peerDependencies", "optionalDependencies"] as const
      ).flatMap((field) => {
        const dependencies = manifest[field];
        return Object.keys(dependencies ?? {})
          .filter((name) => privateNames.has(name))
          .map((name) => `${packageJson.name} ${field} ${name}`);
      });
    })
    .sort();

  expect(offenders).toEqual([]);
});

test("publishable packages do not restore their manifest mid-publish", async () => {
  // npm derives the registry packument from the on-disk package.json AFTER
  // postpack runs, while the tarball is packed from the prepared manifest. A
  // `postpack: publish-manifest restore` therefore ships a correct tarball with
  // a broken packument (authoring-only fields retained, workspace: ranges
  // unresolved) — the alpha.144/145 and alpha.231/232 failures. Restoring is
  // the release wrapper's job (runWithPreparedPublishManifests), once, after
  // the whole publish completes.
  const packages = await getPackages(repositoryRoot);
  const offenders = packages.packages
    .filter(({ packageJson }) => {
      const { scripts } = manifestSchema.parse(packageJson);
      return (
        packageJson.private !== true &&
        scripts?.["postpack"]?.startsWith("publish-manifest restore") === true
      );
    })
    .map(({ packageJson }) => packageJson.name);

  expect(offenders).toEqual([]);
});

test("public site and theme packages release independently", async () => {
  const siteRelease = await publishedPackagesFor("@rizom/site-rizom-work");
  expect([...siteRelease].filter(isPublicSiteOrTheme)).toEqual([
    "@rizom/site-rizom-work",
  ]);
  expect(() =>
    assertReleasePlanMatchesLane(
      "site",
      [...siteRelease].map((name) => ({ name })),
    ),
  ).not.toThrow();
  expect(siteRelease.has("@rizom/brain")).toBe(false);

  const themeRelease = await publishedPackagesFor("@rizom/theme-rizom-ai");
  expect([...themeRelease].filter(isPublicSiteOrTheme)).toEqual([
    "@rizom/theme-rizom-ai",
  ]);
  expect(() =>
    assertReleasePlanMatchesLane(
      "site",
      [...themeRelease].map((name) => ({ name })),
    ),
  ).not.toThrow();
  expect(themeRelease.has("@rizom/brain")).toBe(false);
});

test("fixed release group packages never depend on the site lane", async () => {
  // A fixed-group package with a bump-propagating dependency on a site or
  // theme package re-arms the site→core release bridge, whether the package
  // itself is public or not. Type-only usage belongs in devDependencies.
  const packages = await getPackages(repositoryRoot);
  const config = await readChangesetsConfig(repositoryRoot, packages);
  const fixedPackages = new Set(config.fixed.flat());
  const offenders: string[] = [];

  for (const { packageJson } of packages.packages) {
    if (!fixedPackages.has(packageJson.name)) {
      continue;
    }
    const manifest = manifestSchema.parse(packageJson);
    for (const field of ["dependencies", "peerDependencies"] as const) {
      const deps = manifest[field];
      for (const dependencyName of Object.keys(deps ?? {})) {
        if (isSiteReleasePackage(dependencyName)) {
          offenders.push(`${packageJson.name} ${field} ${dependencyName}`);
        }
      }
    }
  }

  expect(offenders).toEqual([]);
});

test("brain-only changes do not version public site or theme packages", async () => {
  const releases = await releasedPackagesFor("@rizom/brain");

  expect([...releases].filter(isPublicSiteOrTheme)).toEqual([]);
  expect(() =>
    assertReleasePlanMatchesLane(
      "core",
      [...releases].map((name) => ({ name })),
    ),
  ).not.toThrow();
  expect(releases.has("@brains/core")).toBe(true);
  expect(releases.has("@rizom/ops")).toBe(true);
});

test("the public UI package releases with the brain in the core lane", async () => {
  // Core packages render with it and @rizom/brain bundles it, so it versions
  // with them; a site-lane release would re-arm the site→core bridge.
  expect(inferReleaseLane([{ name: "@rizom/brain-ui" }])).toBe("core");

  const uiRelease = await publishedPackagesFor("@rizom/brain-ui");
  expect(uiRelease.has("@rizom/brain")).toBe(true);
  expect([...uiRelease].filter(isPublicSiteOrTheme)).toEqual([]);
  expect(() =>
    assertReleasePlanMatchesLane(
      "core",
      [...uiRelease].map((name) => ({ name })),
    ),
  ).not.toThrow();

  expect(
    (await publishedPackagesFor("@rizom/brain")).has("@rizom/brain-ui"),
  ).toBe(true);
});

test("each lane's publish prepares the manifests of its own publishable packages", async () => {
  const packages = await getPackages(repositoryRoot);
  const names = (lane: "core" | "site"): string[] =>
    preparedManifestPackageDirs(packages.packages, lane)
      .map(
        (dir) =>
          packages.packages.find((workspace) => workspace.dir === dir)
            ?.packageJson.name ?? dir,
      )
      .sort();

  expect(names("core")).toEqual(["@rizom/brain-ui"]);
  expect(names("site")).toEqual([
    "@rizom/site",
    "@rizom/site-books",
    "@rizom/site-docs",
    "@rizom/site-paperstage",
    "@rizom/site-rizom-ai",
    "@rizom/site-rizom-work",
    "@rizom/site-seminar",
    "@rizom/site-thefourth",
    "@rizom/theme-books",
    "@rizom/theme-default",
    "@rizom/theme-rizom-ai",
    "@rizom/theme-thefourth",
  ]);
});

test("release lane is inferred from a changeset's own packages", () => {
  expect(
    inferReleaseLane([
      { name: "@rizom/site-rizom-ai" },
      { name: "@rizom/theme-rizom-ai" },
    ]),
  ).toBe("site");
  expect(
    inferReleaseLane([{ name: "@brains/core" }, { name: "@rizom/brain" }]),
  ).toBe("core");
  expect(() => inferReleaseLane([])).toThrow(
    "Cannot infer a release lane from a changeset without packages",
  );
  expect(() =>
    inferReleaseLane([
      { name: "@rizom/brain" },
      { name: "@rizom/site-rizom-ai" },
    ]),
  ).toThrow("core (@rizom/brain) and site (@rizom/site-rizom-ai)");
});

test("release lane guard rejects core/site plan crossover", () => {
  expect(() =>
    assertReleasePlanMatchesLane("core", [
      { name: "@rizom/brain" },
      { name: "@rizom/site-rizom-ai" },
    ]),
  ).toThrow("@rizom/site-rizom-ai");
  expect(() =>
    assertReleasePlanMatchesLane("site", [
      { name: "@rizom/theme-rizom-ai" },
      { name: "@brains/core" },
      { name: "@rizom/brain" },
    ]),
  ).toThrow("@brains/core, @rizom/brain");
  // Private packages can never be published, so their version bumps are
  // allowed to ride along in either lane's plan.
  expect(() =>
    assertReleasePlanMatchesLane("site", [
      { name: "@rizom/site-rizom-ai" },
      { name: "@brains/relay", private: true },
    ]),
  ).not.toThrow();
});

test("stable prerelease exit is versioned globally by the core lane", () => {
  expect(resolveReleaseVersionStrategy("core", "exit")).toBe("stable");
  expect(resolveReleaseVersionStrategy("site", "exit")).toBe("defer");
  expect(resolveReleaseVersionStrategy("core", "pre")).toBe("lane");
  expect(resolveReleaseVersionStrategy("site", undefined)).toBe("lane");

  expect(resolveReleaseWorkflowMode("exit", "pre")).toBe("stable-exit");
  expect(resolveReleaseWorkflowMode(undefined, "exit")).toBe("stable-version");
  expect(resolveReleaseWorkflowMode("pre", "pre")).toBe("standard");
  // Once a later commit hides the exit from HEAD^, ordinary core-first
  // releases remain blocked until the stable pair has been verified.
  expect(() => resolveReleaseWorkflowMode(undefined, undefined)).toThrow(
    "stable",
  );
  expect(() => resolveReleaseWorkflowMode(undefined, "pre")).toThrow("stable");
  expect(resolveReleaseWorkflowMode(undefined, undefined, true)).toBe(
    "standard",
  );
});

test("coordinated stable plan accepts both lanes but only stable versions", () => {
  expect(() =>
    assertCoordinatedStableReleasePlan([
      { name: "@rizom/brain", type: "minor", newVersion: "0.2.0" },
      {
        name: "@rizom/site-rizom-ai",
        type: "patch",
        newVersion: "0.2.0",
      },
      {
        name: "private-fixture",
        type: "patch",
        private: true,
        newVersion: "0.2.0-alpha.1",
      },
    ]),
  ).not.toThrow();
  expect(() =>
    assertCoordinatedStableReleasePlan([
      {
        name: "@rizom/brain",
        type: "minor",
        newVersion: "0.2.0-alpha.240",
      },
    ]),
  ).toThrow("@rizom/brain@0.2.0-alpha.240");
  expect(() => assertCoordinatedStableReleasePlan([])).toThrow(
    "produced no public package releases",
  );
});

test("publish scope restores opposite-lane manifests after failure", async () => {
  const dir = await mkdtemp(join(tmpdir(), "release-lane-scope-"));
  const coreDir = join(dir, "core");
  const siteDir = join(dir, "site");
  await Promise.all([
    mkdir(coreDir, { recursive: true }),
    mkdir(siteDir, { recursive: true }),
  ]);
  const coreManifest = '{\n  "name": "@rizom/brain"\n}\n';
  const siteManifest = '{\n  "name": "@rizom/site-example"\n}\n';
  await writeFile(join(coreDir, "package.json"), coreManifest);
  await writeFile(join(siteDir, "package.json"), siteManifest);

  try {
    let publishError: unknown;
    try {
      await runWithScopedReleasePackages(
        [
          { dir: coreDir, packageJson: { name: "@rizom/brain" } },
          { dir: siteDir, packageJson: { name: "@rizom/site-example" } },
        ],
        "site",
        async () => {
          const hidden = manifestSchema.parse(
            JSON.parse(await readFile(join(coreDir, "package.json"), "utf8")),
          );
          expect(hidden.private).toBe(true);
          throw new Error("publish failed");
        },
      );
    } catch (error) {
      publishError = error;
    }
    expect(caughtError(publishError).message).toBe("publish failed");
    expect(await readFile(join(coreDir, "package.json"), "utf8")).toBe(
      coreManifest,
    );
    expect(await readFile(join(siteDir, "package.json"), "utf8")).toBe(
      siteManifest,
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("normal dependency propagation still applies across release groups", async () => {
  const releases = await releasedPackagesFor("@rizom/theme-default");

  expect(releases.has("@rizom/theme-default")).toBe(true);
  expect(releases.has("@rizom/theme-rizom-ai")).toBe(true);
});

describe("assertReleaseConfigReferencesWorkspacePackages", () => {
  const workspace = ["@brains/core", "@rizom/site", "@rizom/site-rizom-ai"];

  test("accepts entries that name live workspace packages", () => {
    expect(() =>
      assertReleaseConfigReferencesWorkspacePackages(workspace, [
        {
          source: ".changeset/config.json",
          names: ["@brains/core", "!@brains/core"],
        },
        { source: ".syncpackrc.json", names: ["@rizom/site"] },
      ]),
    ).not.toThrow();
  });

  test("ignores globs and empty entries, which name no single package", () => {
    expect(() =>
      assertReleaseConfigReferencesWorkspacePackages(workspace, [
        {
          source: ".changeset/config.json",
          names: ["@brains/*", "!@rizom/site-*", ""],
        },
      ]),
    ).not.toThrow();
  });

  test("rejects entries naming packages that left the workspace", () => {
    expect(() =>
      assertReleaseConfigReferencesWorkspacePackages(workspace, [
        {
          source: ".changeset/config.json",
          names: ["!@brains/rover", "!@brains/relay"],
        },
        { source: ".syncpackrc.json", names: ["@rizom/site-rizom-work"] },
      ]),
    ).toThrow(
      /\.changeset\/config\.json: @brains\/relay, @brains\/rover[\s\S]*\.syncpackrc\.json: @rizom\/site-rizom-work/,
    );
  });
});

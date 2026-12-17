#!/usr/bin/env bun
import { join, relative } from "node:path";
import {
  packageMatchesReleaseLane,
  type ReleaseLane,
} from "@brains/build-tools";
import { z } from "@brains/utils/zod";
import { getPackages } from "@manypkg/get-packages";
import { packageIdentitySchema } from "./lib/published-artifact";
import {
  readRegistryTags,
  RegistryNotReady,
  untilPublished,
} from "./lib/registry-propagation";
import type { WorkspacePackage } from "./lib/site-publish-targets";
import { gitIn, type Git } from "./lib/version-commit";

const tagsSchema = z.record(z.string(), z.string());

export async function verifyReleaseTags(options: {
  packages: readonly WorkspacePackage[];
  lane: ReleaseLane;
  previousVersion: (dir: string) => Promise<string | undefined>;
  tags: (name: string) => Promise<unknown>;
  deadlineMs?: number;
}): Promise<number> {
  const targets = options.packages.filter(
    ({ packageJson }) =>
      !packageJson.private &&
      packageMatchesReleaseLane(packageJson.name, options.lane),
  );
  if (!targets.length) throw new Error(`No public packages in ${options.lane}`);
  const verified = await Promise.all(
    targets.map(async ({ dir, packageJson }) => {
      const { name, version } = packageJson;
      const prerelease = version.includes("-");
      // Leave previously published alphas alone. For any version published
      // under this policy, verify its tags even on a no-op or retry.
      if (prerelease && (await options.previousVersion(dir)) === version)
        return false;
      const expected = prerelease ? "alpha" : "latest";
      await untilPublished(
        async () => {
          const tags = tagsSchema.parse(await options.tags(name));
          if (prerelease && tags["latest"] === version) {
            throw new Error(`${name}@${version} is a prerelease tagged latest`);
          }
          if (tags[expected] !== version) {
            throw new RegistryNotReady(
              `${name}: expected ${expected}=${version}, found ${tags[expected] ?? "no tag"}`,
            );
          }
        },
        options.deadlineMs === undefined
          ? {}
          : { deadlineMs: options.deadlineMs },
      );
      return true;
    }),
  );
  return verified.filter(Boolean).length;
}

export async function historicalVersion(
  root: string,
  git: Git,
): Promise<(dir: string) => Promise<string | undefined>> {
  // Compare against the versions before this gate landed on main. HEAD^
  // would silently exempt a failed publication on the next unrelated push.
  const first = await git([
    "log",
    "--first-parent",
    "--diff-filter=A",
    "-1",
    "--format=%H",
    "--",
    "scripts/verify-release-tags.ts",
  ]);
  if (first.exitCode !== 0 || !first.stdout) return async () => undefined;
  const revision = `${first.stdout}^`;
  return async (dir) => {
    const result = await git([
      "show",
      `${revision}:${join(relative(root, dir), "package.json")}`,
    ]);
    // A new package or unavailable history still requires verification.
    return result.exitCode === 0
      ? packageIdentitySchema.parse(JSON.parse(result.stdout)).version
      : undefined;
  };
}

if (import.meta.main) {
  const root = process.cwd();
  const lane = z.enum(["core", "site"]).parse(process.argv[2]);
  const count = await verifyReleaseTags({
    packages: (await getPackages(root)).packages,
    lane,
    previousVersion: await historicalVersion(root, gitIn(root)),
    tags: readRegistryTags,
  });
  console.log(`Verified dist-tags for ${count} ${lane} packages.`);
}

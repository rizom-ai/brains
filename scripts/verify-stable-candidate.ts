#!/usr/bin/env bun
/**
 * Fails unless a prerelease exit releases exactly the nominated alphas'
 * source plus what the exit writes; see verifyStableCandidate. The
 * nomination is `.changeset/stable-candidate.json` in the exit state.
 *
 * Usage: bun scripts/verify-stable-candidate.ts [--preflight | <release commit>]
 *
 * The release commit defaults to HEAD: the exit-state commit itself, or the
 * stable version commit that follows it. Run from that checkout, with the
 * full history and read access to npm.
 */
import { relative } from "node:path";
import { packageMatchesReleaseLane } from "@brains/build-tools";
import { getErrorMessage } from "@brains/utils/error";
import { getPackages } from "@manypkg/get-packages";
import {
  preflightAlphas,
  siteLaneScope,
  verifyStableCandidate,
} from "./lib/stable-candidate";
import { npmGitHead } from "./lib/npm-git-head";
import { gitIn } from "./lib/version-commit";

const [release = "HEAD", ...rest] = process.argv.slice(2);
if (rest.length > 0) {
  console.error(
    "Usage: bun scripts/verify-stable-candidate.ts [--preflight | <release commit>]",
  );
  process.exit(2);
}

const rootDir = process.cwd();
const { packages } = await getPackages(rootDir);
const siteScope = siteLaneScope(
  packages.map(({ packageJson, dir }) => ({
    name: packageJson.name,
    dir: relative(rootDir, dir).split("\\").join("/"),
    dependencies: [
      ...Object.keys(packageJson.dependencies ?? {}),
      ...Object.keys(packageJson.devDependencies ?? {}),
    ],
  })),
  packages
    .filter(
      ({ packageJson }) =>
        packageJson.private !== true &&
        packageMatchesReleaseLane(packageJson.name, "site"),
    )
    .map(({ packageJson }) => packageJson.name),
);

const checks = { git: gitIn(rootDir), registryGitHead: npmGitHead, siteScope };
const preflight = release === "--preflight";
try {
  if (preflight) {
    const head = await preflightAlphas(checks);
    console.log(
      `${head} matches the published alpha sources. No nomination or release authorization was checked.`,
    );
    process.exit(0);
  }
  const verified = await verifyStableCandidate({ ...checks, release });
  const pair = Object.entries(verified.nomination)
    .map(([name, { version }]) => `${name}@${version}`)
    .join(" and ");
  console.log(
    `${verified.release} releases the nominated ${pair}, plus the prerelease exit.`,
  );
} catch (error) {
  const message = getErrorMessage(error);
  console.error(
    preflight
      ? `Alpha source preflight failed: ${message}`
      : `::error title=Stable payload is not the nominated candidate::${message.replaceAll("\n", "%0A")}`,
  );
  process.exit(1);
}

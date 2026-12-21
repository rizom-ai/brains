#!/usr/bin/env bun
/**
 * Fails unless a prerelease exit releases exactly the nominated alphas'
 * source plus what the exit writes; see verifyStableCandidate. The
 * nomination is `.changeset/stable-candidate.json` in the exit state.
 *
 * Usage: bun scripts/verify-stable-candidate.ts [<release commit>]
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
  siteLaneScope,
  verifyStableCandidate,
  type RegistryGitHead,
} from "./lib/stable-candidate";
import { gitIn } from "./lib/version-commit";

const [release = "HEAD", ...rest] = process.argv.slice(2);
if (rest.length > 0) {
  console.error(
    "Usage: bun scripts/verify-stable-candidate.ts [<release commit>]",
  );
  process.exit(2);
}

/** npm answers E404 for a version it never published. */
const registryGitHead: RegistryGitHead = async (name, version) => {
  const child = Bun.spawn(["npm", "view", `${name}@${version}`, "gitHead"], {
    stdout: "pipe",
    stderr: "pipe",
  });
  const [exitCode, stdout, stderr] = await Promise.all([
    child.exited,
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
  ]);
  if (exitCode !== 0) {
    if (`${stdout}${stderr}`.includes("E404")) return undefined;
    throw new Error(`npm view ${name}@${version} failed: ${stderr.trim()}`);
  }
  const gitHead = stdout.trim();
  return gitHead === "" ? undefined : gitHead;
};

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

try {
  const verified = await verifyStableCandidate({
    git: gitIn(rootDir),
    release,
    registryGitHead,
    siteScope,
  });
  const pair = Object.entries(verified.nomination)
    .map(([name, { version }]) => `${name}@${version}`)
    .join(" and ");
  console.log(
    `${verified.release} releases the nominated ${pair}, plus the prerelease exit.`,
  );
} catch (error) {
  console.error(
    `::error title=Stable payload is not the nominated candidate::${getErrorMessage(error).replaceAll("\n", "%0A")}`,
  );
  process.exit(1);
}

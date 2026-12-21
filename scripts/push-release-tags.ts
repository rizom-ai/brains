#!/usr/bin/env bun
/**
 * Tags the versions a release lane published, `name@version` on the commit
 * npm records as each version's source, and pushes the tags to origin; see
 * pushReleaseTags.
 *
 * Usage: bun scripts/push-release-tags.ts <core|site>
 *
 * Needs the full history: tagging starts at the commit that added this
 * script, and versions published before it stay untagged.
 */
import { packageMatchesReleaseLane } from "@brains/build-tools";
import { getErrorMessage } from "@brains/utils/error";
import { getPackages } from "@manypkg/get-packages";
import { npmGitHead } from "./lib/npm-git-head";
import { pushReleaseTags } from "./lib/release-tags";
import { gitIn } from "./lib/version-commit";

const [lane, ...rest] = process.argv.slice(2);
if ((lane !== "core" && lane !== "site") || rest.length > 0) {
  console.error("Usage: bun scripts/push-release-tags.ts <core|site>");
  process.exit(2);
}

const rootDir = process.cwd();
const git = gitIn(rootDir);

try {
  const added = await git([
    "log",
    "--diff-filter=A",
    "--format=%H",
    "HEAD",
    "--",
    "scripts/push-release-tags.ts",
  ]);
  const epoch = added.stdout.split("\n").filter(Boolean).at(-1);
  if (added.exitCode !== 0 || epoch === undefined)
    throw new Error(
      "Cannot find the commit that added scripts/push-release-tags.ts; check out the full history.",
    );

  const { packages } = await getPackages(rootDir);
  await pushReleaseTags({
    git,
    epoch,
    publishedFrom: npmGitHead,
    packages: packages
      .filter(
        ({ packageJson }) =>
          packageJson.private !== true &&
          packageMatchesReleaseLane(packageJson.name, lane),
      )
      .map(({ packageJson }) => ({
        name: packageJson.name,
        version: packageJson.version,
      })),
  });
} catch (error) {
  console.error(
    `::error title=Release tags failed::${getErrorMessage(error).replaceAll("\n", "%0A")}`,
  );
  process.exit(1);
}

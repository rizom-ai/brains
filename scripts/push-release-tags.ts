#!/usr/bin/env bun
/**
 * Tags the versions a release lane just published, `name@version` on the
 * checked-out version commit, and pushes the tags to origin; see
 * pushReleaseTags.
 *
 * Usage: bun scripts/push-release-tags.ts <core|site>
 */
import { relative, join } from "node:path";
import { packageMatchesReleaseLane } from "@brains/build-tools";
import { getErrorMessage } from "@brains/utils/error";
import { getPackages } from "@manypkg/get-packages";
import { pushReleaseTags } from "./lib/release-tags";
import { gitIn } from "./lib/version-commit";

const [lane, ...rest] = process.argv.slice(2);
if ((lane !== "core" && lane !== "site") || rest.length > 0) {
  console.error("Usage: bun scripts/push-release-tags.ts <core|site>");
  process.exit(2);
}

const rootDir = process.cwd();
const { packages } = await getPackages(rootDir);
const published = packages
  .filter(
    ({ packageJson }) =>
      packageJson.private !== true &&
      packageMatchesReleaseLane(packageJson.name, lane),
  )
  .map(({ packageJson, dir }) => ({
    name: packageJson.name,
    version: packageJson.version,
    manifest: relative(rootDir, join(dir, "package.json")),
  }));

await pushReleaseTags({ git: gitIn(rootDir), packages: published }).catch(
  (error: unknown) => {
    console.error(
      `::error title=Release tags failed::${getErrorMessage(error).replaceAll("\n", "%0A")}`,
    );
    process.exit(1);
  },
);

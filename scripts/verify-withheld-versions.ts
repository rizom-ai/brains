#!/usr/bin/env bun
/**
 * Fails when this release would publish a version that a stable version commit
 * before it gave a package and that npm does not have; see withheldVersions.
 *
 * Usage: bun scripts/verify-withheld-versions.ts <core|site>
 *
 * Runs after the version step and before its commit, so nothing is pushed or
 * published when it fails.
 */
import { getErrorMessage } from "@brains/utils/error";
import { getPackages } from "@manypkg/get-packages";
import { ABANDONMENT_FILE, withheldVersions } from "./lib/graduation";
import { describePackages, lanePackages } from "./lib/lane-published";
import { npmServes } from "./lib/npm-serves";
import { gitIn } from "./lib/version-commit";

const [lane, ...rest] = process.argv.slice(2);
if ((lane !== "core" && lane !== "site") || rest.length > 0) {
  console.error("Usage: bun scripts/verify-withheld-versions.ts <core|site>");
  process.exit(2);
}

try {
  const { packages } = await getPackages(process.cwd());
  const withheld = await withheldVersions({
    git: gitIn(process.cwd()),
    release: "HEAD",
    lane,
    packages: lanePackages(packages, lane),
    isPublished: npmServes,
  });
  if (withheld !== undefined)
    throw new Error(
      `${describePackages(withheld.packages)} got that version in the stable version commit ${withheld.versionCommit} and was never published, so only that commit may publish it. Start Core Release to finish that release, then start this one again. If main gives it up in ${ABANDONMENT_FILE}, land a ${lane}-- changeset for each of these packages, so that they get a new version.`,
    );
  console.log(`No withheld ${lane} versions.`);
} catch (error) {
  console.error(
    `::error title=Withheld stable versions::${getErrorMessage(error)}`,
  );
  process.exit(1);
}

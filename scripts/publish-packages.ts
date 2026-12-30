#!/usr/bin/env bun
import { runLanePublish, type ReleaseLane } from "@brains/build-tools";
import { getErrorMessage } from "@brains/utils/error";
import { getPackages } from "@manypkg/get-packages";
import { failedPublishReport, lanePackagesAt } from "./lib/lane-published";
import { npmServes } from "./lib/npm-serves";
import { gitIn } from "./lib/version-commit";

const rootDir = process.cwd();
const lane = parseLane(process.argv[2]);
const packages = await getPackages(rootDir);

const exitCode = await runLanePublish(
  { repositoryRoot: rootDir, packages: packages.packages, lane },
  async () => {
    const child = Bun.spawn(
      [process.execPath, "run", "changeset:publish:raw"],
      {
        cwd: rootDir,
        env: process.env,
        stdin: "inherit",
        stdout: "inherit",
        stderr: "inherit",
      },
    );
    return child.exited;
  },
);

if (exitCode !== 0) {
  // npm's own error is above; a failed lookup must not take its place.
  const report = await lanePackagesAt(gitIn(rootDir), "HEAD", lane)
    .then((lanePackages) => failedPublishReport(lanePackages, npmServes))
    .catch((error: unknown) => getErrorMessage(error));
  console.error(`::error title=Publish failed::${report}`);
}
process.exit(exitCode);

function parseLane(value: string | undefined): ReleaseLane {
  if (value === "core" || value === "site") {
    return value;
  }
  throw new Error(
    "Publish lane must be either core or site; unscoped publishing is forbidden",
  );
}

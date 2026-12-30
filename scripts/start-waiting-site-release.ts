#!/usr/bin/env bun
/**
 * Core Release's last step: starts Site Release when a site version on main
 * waited for this core release; see startWaitingSiteRelease.
 *
 * MAIN_REF is main as just fetched (origin/main by default).
 */
import { getErrorMessage } from "@brains/utils/error";
import { dispatchOnMain } from "./lib/dispatch-workflow";
import { npmServes } from "./lib/npm-serves";
import { gitIn } from "./lib/version-commit";
import { startWaitingSiteRelease } from "./lib/waiting-site-release";

await startWaitingSiteRelease({
  git: gitIn(process.cwd()),
  main: process.env["MAIN_REF"] ?? "origin/main",
  isPublished: npmServes,
  dispatch: dispatchOnMain,
}).catch((error: unknown) => {
  console.error(
    `::error title=Waiting site version not released::${getErrorMessage(error)} Core is published. Dispatch Site Release on main.`,
  );
  process.exit(1);
});

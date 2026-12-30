import {
  describePackages,
  lanePackagesAt,
  missingPackages,
  type PublishedLookup,
} from "./lane-published";
import type { Git } from "./version-commit";

/**
 * Starts Site Release when main holds a site version that npm does not have.
 *
 * Site Release pushes its version commit and publishes only once npm has the
 * core version beside it. When that core release failed, the site version
 * stays on main unpublished, and nothing starts its lane again. So Core
 * Release does, as soon as it has published. The caller holds the lock both
 * lanes publish under, so no site release is halfway while this looks.
 */
export async function startWaitingSiteRelease(options: {
  git: Git;
  main: string;
  isPublished: PublishedLookup;
  /** Dispatches a workflow on main. */
  dispatch: (workflowFile: string) => Promise<void>;
  log?: (line: string) => void;
}): Promise<void> {
  const { git, main, isPublished, dispatch } = options;
  const log = options.log ?? console.log;
  const waiting = await missingPackages(
    await lanePackagesAt(git, main, "site"),
    isPublished,
  );
  if (waiting.length === 0) {
    log("No site version waits for this core release.");
    return;
  }
  await dispatch("site-release.yml");
  log(`Started Site Release for ${describePackages(waiting)}.`);
}

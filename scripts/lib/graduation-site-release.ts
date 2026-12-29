/**
 * Stable graduation publishes the site lane before core, from the one global
 * version commit. Core Release owns that commit and may be resuming it after
 * main has moved on, but a workflow dispatch names a branch, never a commit:
 * a dispatched Site CI run always starts on main's tip. So the commit travels
 * as the `sha` input. Site CI checks that commit out and names its run after
 * it, and Site Release reads the commit back from the run that triggered it.
 */

/** Site CI's `run-name` for a run pinned to this commit. */
export const pinnedSiteCiTitle = (sha: string): string => `Site CI at ${sha}`;

/** Site Release's `run-name` for the run that follows that Site CI run. */
export const pinnedSiteReleaseTitle = (sha: string): string =>
  `Site Release after ${pinnedSiteCiTitle(sha)}`;

/** The workflow runs on main, as far as the graduation needs them. */
export interface WorkflowRuns {
  /** The newest run of this workflow with this title, if any. */
  latest: (workflowFile: string, title: string) => Promise<string | undefined>;
  /** Dispatches the workflow on main. */
  dispatch: (
    workflowFile: string,
    inputs: Record<string, string>,
  ) => Promise<void>;
  /** Waits for the run to end; whether it succeeded. */
  succeeded: (runId: string) => Promise<boolean>;
}

const POLLS = 60;
const POLL_MS = 5_000;

/**
 * Has Site CI check, and Site Release publish, the site lane at `sha`, and
 * returns once every site-lane package is on npm. A retry dispatches nothing
 * when they all are already: a published @rizom/site with an unpublished
 * theme is an unfinished site release.
 */
export async function publishGraduationSiteLane(options: {
  sha: string;
  runs: WorkflowRuns;
  /** Whether the whole site lane is on npm; `wait` allows for propagation. */
  sitePublished: (wait: boolean) => Promise<boolean>;
  sleep?: (ms: number) => Promise<void>;
  log?: (line: string) => void;
}): Promise<void> {
  const { sha, runs, sitePublished } = options;
  const sleep = options.sleep ?? Bun.sleep;
  const log = options.log ?? console.log;

  if (await sitePublished(false)) {
    log("The stable site lane is already published.");
    return;
  }

  // A run newer than the one an earlier attempt left behind under this title.
  const newRun = async (
    workflowFile: string,
    title: string,
    previous: string | undefined,
    label: string,
    polls = POLLS,
  ): Promise<string> => {
    const run = await runs.latest(workflowFile, title);
    if (run !== undefined && run !== previous) return run;
    if (polls <= 1)
      throw new Error(`Timed out waiting for ${label} at ${sha}.`);
    await sleep(POLL_MS);
    return newRun(workflowFile, title, previous, label, polls - 1);
  };
  const pass = async (
    workflowFile: string,
    title: string,
    previous: string | undefined,
    label: string,
  ): Promise<void> => {
    const run = await newRun(workflowFile, title, previous, label);
    log(`Waiting for ${label} run ${run}.`);
    if (!(await runs.succeeded(run)))
      throw new Error(`${label} failed on ${sha} (run ${run}).`);
  };

  const ciTitle = pinnedSiteCiTitle(sha);
  const releaseTitle = pinnedSiteReleaseTitle(sha);
  const previousCi = await runs.latest("site-ci.yml", ciTitle);
  const previousRelease = await runs.latest("site-release.yml", releaseTitle);
  await runs.dispatch("site-ci.yml", { sha });
  await pass("site-ci.yml", ciTitle, previousCi, "Site CI");
  await pass("site-release.yml", releaseTitle, previousRelease, "Site Release");

  if (!(await sitePublished(true)))
    throw new Error(
      "Site Release completed without publishing every site-lane package.",
    );
  log("Verified the stable site lane on npm.");
}

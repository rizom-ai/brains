import { z } from "@brains/utils/zod";
import { pinnedSiteCiTitle } from "./graduation-site-release";

/** A CI workflow's runs on main, as GitHub's API lists them. */
export const ciRunsSchema = z.looseObject({
  workflow_runs: z.array(
    z.looseObject({
      event: z.string(),
      head_sha: z.string(),
      display_title: z.string(),
    }),
  ),
});
export type CiRuns = z.output<typeof ciRunsSchema>;

/**
 * Whether one of these runs checks one of the commits for a release of main.
 * A run pinned to a stable version commit starts on main's tip and checks
 * another commit, and a pull request's run releases nothing.
 */
export function startedFor(runs: CiRuns, commits: readonly string[]): boolean {
  return runs.workflow_runs.some(
    ({ event, head_sha, display_title }) =>
      commits.includes(head_sha) &&
      (event === "push" ||
        (event === "workflow_dispatch" &&
          !display_title.startsWith(pinnedSiteCiTitle("")))),
  );
}

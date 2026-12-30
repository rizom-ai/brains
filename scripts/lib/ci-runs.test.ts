import { describe, expect, test } from "bun:test";
import { ciRunsSchema, startedFor, type CiRuns } from "./ci-runs";

const [newest, older, oldest] = ["c", "b", "a"].map((id) => id.repeat(40));

const runs = (
  ...listed: { event: string; head_sha: string | undefined; title?: string }[]
): CiRuns =>
  ciRunsSchema.parse({
    total_count: listed.length,
    workflow_runs: listed.map(({ event, head_sha, title }) => ({
      event,
      head_sha,
      display_title: title ?? "feat: something",
      status: "in_progress",
    })),
  });

describe("startedFor", () => {
  const commits = [newest ?? "", older ?? ""];

  test("finds a run a push started at any of the commits", () => {
    expect(startedFor(runs({ event: "push", head_sha: newest }), commits)).toBe(
      true,
    );
    expect(startedFor(runs({ event: "push", head_sha: older }), commits)).toBe(
      true,
    );
    expect(startedFor(runs(), commits)).toBe(false);
    expect(startedFor(runs({ event: "push", head_sha: oldest }), commits)).toBe(
      false,
    );
  });

  test("counts a run dispatched on main", () => {
    expect(
      startedFor(
        runs({ event: "workflow_dispatch", head_sha: newest }),
        commits,
      ),
    ).toBe(true);
  });

  test("passes over runs that release nothing of these commits", () => {
    // A fork's branch named main, and a run pinned to a version commit.
    expect(
      startedFor(
        runs(
          { event: "pull_request", head_sha: newest },
          {
            event: "workflow_dispatch",
            head_sha: newest,
            title: `Site CI at ${oldest}`,
          },
        ),
        commits,
      ),
    ).toBe(false);
  });
});

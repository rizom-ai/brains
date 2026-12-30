import { describe, expect, it } from "bun:test";
import {
  findKeyed,
  jobPlaceOf,
  type LatestJobs,
  type QueueReads,
  type QueuedJob,
} from "../src/job-place";

const job = (
  id: string,
  status: QueuedJob["status"],
  priority: number,
  createdAt: number,
  type = "paperstage-piece:draw",
): QueuedJob => ({ id, type, status, priority, createdAt });

function queue(jobs: QueuedJob[]): QueueReads {
  return {
    getStatus: async (id) => jobs.find((other) => other.id === id) ?? null,
    getActiveJobs: async (types) =>
      jobs.filter(
        (other) =>
          (other.status === "pending" || other.status === "processing") &&
          (types === undefined || types.includes(other.type)),
      ),
  };
}

describe("a job's place in its queue", () => {
  it("counts the jobs of its type still waiting before it", async () => {
    const jobs = [
      job("running", "processing", -10, 1),
      job("older", "pending", -10, 2),
      job("urgent", "pending", -20, 9),
      job("mine", "pending", -10, 5),
      job("newer", "pending", -10, 6),
      job("background", "pending", 0, 1),
      job("other-type", "pending", -10, 1, "paperstage:write-outline"),
    ];

    expect(await jobPlaceOf(queue(jobs), "mine")).toEqual({
      status: "pending",
      ahead: 2,
    });
  });

  it("puts nothing ahead of a job that runs, and knows no job it lost", async () => {
    const jobs = [job("mine", "processing", 0, 1)];

    expect(await jobPlaceOf(queue(jobs), "mine")).toEqual({
      status: "processing",
      ahead: 0,
    });
    expect(await jobPlaceOf(queue(jobs), "gone")).toBeNull();
  });
});

describe("a job whose id was never written down", () => {
  const DRAW = "paperstage-piece:draw";

  /** The queue's latest jobs, newest first: each a type, the key it was queued under and when. */
  const latest = (
    jobs: { id: string; type: string; key?: string; createdAt: number }[],
  ): LatestJobs => ({
    getRecentJobs: async (types) =>
      jobs
        .filter(({ type }) => types?.includes(type))
        .map(({ id, key, createdAt }) => ({
          id,
          createdAt,
          metadata: key === undefined ? {} : { deduplicationKey: key },
        })),
  });

  it("is found by the key it was queued under", async () => {
    const find = findKeyed(
      latest([
        { id: "newer", type: DRAW, key: "drawn-2", createdAt: 9 },
        { id: "bare", type: DRAW, createdAt: 8 },
        { id: "other-type", type: "note:draw", key: "drawn-1", createdAt: 7 },
        { id: "mine", type: DRAW, key: "drawn-1", createdAt: 5 },
      ]),
      [DRAW],
    );
    expect(await find("drawn-1", 5)).toBe("mine");
    expect(await find("drawn-3", 0)).toBeUndefined();
  });

  it("is not one from before it was asked for", async () => {
    const find = findKeyed(
      latest([{ id: "earlier", type: DRAW, key: "drawn-1", createdAt: 5 }]),
      [DRAW],
    );
    expect(await find("drawn-1", 6)).toBeUndefined();
  });
});

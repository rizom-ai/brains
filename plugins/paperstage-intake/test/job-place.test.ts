import { describe, expect, it } from "bun:test";
import { jobPlaceOf, type QueueReads, type QueuedJob } from "../src/job-place";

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

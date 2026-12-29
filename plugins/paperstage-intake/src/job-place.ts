import type { ServiceRuntime } from "@brains/sdk/internal/service-runtime";

/** What a job's place reads of it, as the queue reports it. */
export type QueuedJob = Pick<
  NonNullable<Awaited<ReturnType<ServiceRuntime["jobs"]["getStatus"]>>>,
  "id" | "type" | "status" | "priority" | "createdAt"
>;

/** The queue as a job's place reads it. */
export interface QueueReads {
  getStatus(jobId: string): Promise<QueuedJob | null>;
  getActiveJobs(types?: string[]): Promise<QueuedJob[]>;
}

/** Where a visitor's job stands: its status, and while it waits, how many
 * of its type wait ahead of it. */
export interface JobPlace {
  readonly status: string;
  readonly ahead: number;
}

/**
 * A job's place in its type's queue; null once the queue no longer holds it.
 * Ahead: the jobs of its type still waiting that will be claimed before it,
 * by priority, then age.
 */
export async function jobPlaceOf(
  jobs: QueueReads,
  jobId: string,
): Promise<JobPlace | null> {
  const job = await jobs.getStatus(jobId);
  if (!job) return null;
  return { status: job.status, ahead: await aheadOf(jobs, job) };
}

/** How many jobs of its type wait to be claimed before a waiting job; none
 * once it runs. */
export async function aheadOf(
  jobs: Pick<QueueReads, "getActiveJobs">,
  job: QueuedJob,
): Promise<number> {
  if (job.status !== "pending") return 0;
  const active = await jobs.getActiveJobs([job.type]);
  return active.filter(
    (other) =>
      other.id !== job.id &&
      other.status === "pending" &&
      (other.priority < job.priority ||
        (other.priority === job.priority && other.createdAt < job.createdAt)),
  ).length;
}

import { SdkError, type SdkErrorCode } from "@brains/contracts";
import { and, eq, inArray, isNull, sql, type SQL } from "drizzle-orm";
import { ACTIVE_JOB_STATES } from "./job-machine";
import { jobQueue } from "./schema/job-queue";
import type { JobStatusType } from "./schemas";

/** A code's public form, stored as the JSON a raw statement writes. */
export function publicFailure(code: SdkErrorCode): string {
  return JSON.stringify(new SdkError(code).toJSON());
}

/** Allocate a globally increasing cursor value within the serialized write. */
export function nextRuntimeUpdatedAt(now: number): SQL<number> {
  return sql<number>`max(${now}, coalesce((select max(${jobQueue.runtimeUpdatedAt}) from ${jobQueue}), 0) + 1)`;
}

/**
 * The condition on every write to a claimed job: it is in one of the states
 * the write's step is taken from, and the attempt still owns it. Without an
 * attempt, no attempt may own it. A pending job never has one.
 */
export function attemptWriteGuard(
  jobId: string,
  attemptId?: string,
  from: readonly JobStatusType[] = ACTIVE_JOB_STATES,
): SQL | undefined {
  return and(
    eq(jobQueue.id, jobId),
    inArray(jobQueue.status, [...from]),
    attemptId ? eq(jobQueue.attemptId, attemptId) : isNull(jobQueue.attemptId),
  );
}

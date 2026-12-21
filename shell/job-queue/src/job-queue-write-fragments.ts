import { SdkError, type SdkErrorCode } from "@brains/contracts";
import { and, eq, isNull, or, sql, type SQL } from "drizzle-orm";
import { jobQueue } from "./schema/job-queue";
import { JOB_STATUS } from "./schemas";

/** A code's public form, stored as the JSON a raw statement writes. */
export function publicFailure(code: SdkErrorCode): string {
  return JSON.stringify(new SdkError(code).toJSON());
}

/** Allocate a globally increasing cursor value within the serialized write. */
export function nextRuntimeUpdatedAt(now: number): SQL<number> {
  return sql<number>`max(${now}, coalesce((select max(${jobQueue.runtimeUpdatedAt}) from ${jobQueue}), 0) + 1)`;
}

export function attemptWriteGuard(
  jobId: string,
  attemptId?: string,
): SQL | undefined {
  return attemptId
    ? and(
        eq(jobQueue.id, jobId),
        eq(jobQueue.status, JOB_STATUS.PROCESSING),
        eq(jobQueue.attemptId, attemptId),
      )
    : and(
        eq(jobQueue.id, jobId),
        isNull(jobQueue.attemptId),
        or(
          eq(jobQueue.status, JOB_STATUS.PENDING),
          eq(jobQueue.status, JOB_STATUS.PROCESSING),
        ),
      );
}

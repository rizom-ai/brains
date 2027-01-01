import { SdkError } from "@brains/contracts";
import type { Logger } from "@brains/utils/logger";
import { isRecord } from "@brains/utils/is-record";
import { retryWithBackoff } from "@brains/utils/retry-backoff";
import { JOB_STATUS } from "./schemas";
import type { IJobQueueService, JobInfo } from "./types";

export const RECONCILIATION_REQUIRED =
  "Reconciliation required: the handler succeeded but its result could not be recorded. Verify the effects before retrying.";

type Completion = "completed" | "flagged" | "stale" | "abandoned";

/** Once a handler has succeeded, retry only bookkeeping, never its effects. */
export async function persistCompletion(
  queue: IJobQueueService,
  logger: Logger,
  job: JobInfo,
  attemptId: string,
  result: unknown,
  leaseDurationMs: number,
): Promise<Completion> {
  const identity = { jobId: job.id, type: job.type, attemptId };
  try {
    return (await queue.complete(job.id, result, attemptId))
      ? "completed"
      : "stale";
  } catch (error) {
    // A write error may include the whole result. Keep it out of job status,
    // progress events, batch errors and logs.
    logger.error("Could not confirm job completion", {
      ...identity,
      errorType: error instanceof Error ? error.name : typeof error,
    });
  }

  const reason = new SdkError("conflict", {
    publicMessage: RECONCILIATION_REQUIRED,
  });
  const flag = async (): Promise<Completion> => {
    try {
      if (await queue.flagForReconciliation(job.id, attemptId, reason)) {
        return "flagged";
      }
    } catch (error) {
      // The handler heartbeat has stopped. Keep other workers from reclaiming
      // the job during backoff if the database still accepts lease writes.
      await queue.renewAttemptLease(job.id, attemptId, leaseDurationMs);
      throw error;
    }

    // Either write may have committed before its acknowledgement was lost.
    // Only the attempt that actually settled the row owns its callbacks.
    const stored = await queue.getStatus(job.id);
    if (stored?.attemptId !== attemptId) return "stale";
    if (stored.status === JOB_STATUS.COMPLETED) return "completed";
    if (
      stored.status === JOB_STATUS.FAILED &&
      isRecord(stored.lastErrorPublic) &&
      stored.lastErrorPublic["reconciliationRequired"] === true
    ) {
      return "flagged";
    }
    return "stale";
  };

  try {
    return await flag();
  } catch (error) {
    // The same lock may still block the much smaller terminal write. Keep
    // this attempt in the worker's executing set while the queue is open.
    logger.error(
      "Reconciliation required; could not persist the flag",
      identity,
    );
    const outcome = await retryWithBackoff(flag, error, {
      firstDelayMs: 250,
      maxDelayMs: Math.min(2_000, leaseDurationMs / 2),
      signal: queue.closeSignal,
    });
    return outcome.kind === "succeeded" ? outcome.value : "abandoned";
  }
}

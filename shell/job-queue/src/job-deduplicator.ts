import type { DeduplicationStrategy } from "./schema/types";
import { JOB_STATUS } from "./schemas";

export interface DeduplicationCandidate {
  id: string;
  status: "pending" | "processing";
  createdAt: number;
}

/**
 * SQL already matched the type, key and claimable version. Prefer pending
 * work; only coalescing can join a running job. Keep the existing locale
 * tie-break for jobs admitted in the same millisecond, not SQLite's binary
 * ordering of mixed-case IDs.
 */
export function findDuplicate(
  candidates: readonly DeduplicationCandidate[],
  strategy: Exclude<DeduplicationStrategy, "none" | "once">,
): DeduplicationCandidate | undefined {
  let best: DeduplicationCandidate | undefined;
  for (const job of candidates) {
    if (job.status === JOB_STATUS.PROCESSING && strategy !== "coalesce")
      continue;
    if (job.status !== best?.status) {
      if (!best || job.status === JOB_STATUS.PENDING) best = job;
      continue;
    }
    if (
      job.createdAt > best.createdAt ||
      (job.createdAt === best.createdAt && job.id.localeCompare(best.id) > 0)
    ) {
      best = job;
    }
  }
  return best;
}

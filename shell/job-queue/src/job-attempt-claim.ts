import {
  and,
  asc,
  eq,
  exists,
  gt,
  inArray,
  isNull,
  lte,
  notExists,
  notInArray,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import type { LibSQLDatabase } from "drizzle-orm/libsql";
import type { Logger } from "@brains/utils/logger";
import { brainVersionSortKey, type BrainVersion } from "./brain-version";
import {
  nextRuntimeUpdatedAt,
  publicFailure,
} from "./job-queue-write-fragments";
import { jobMachine } from "./job-machine";
import { jobQueue, jobWorkerSessions } from "./schema/job-queue";
import type { JobQueue } from "./schema/job-queue";
import { JOB_STATUS } from "./schemas";

export interface JobAttemptClaim {
  now: number;
  attemptId: string;
  workerSlotId: string;
  workerSessionId: string;
  leaseDurationMs: number;
  executableTypes: readonly string[];
  /** Types claimed only while no other job of the type holds a live lease. */
  exclusiveTypes?: readonly string[] | undefined;
  /** Jobs the claiming worker is still running; never claimed again by it. */
  executingJobIds?: readonly string[] | undefined;
  /**
   * The claiming worker's brain version. It claims no job a newer brain
   * queued, and nothing while a live session of a newer brain exists.
   * Without a version the claim is not gated.
   */
  brainVersion?: BrainVersion | undefined;
}

/**
 * Claims the next job a worker may run, in one statement: the highest
 * priority due job or reclaimable attempt of a type it executes, gated by
 * its session, its stable slot's newest instance and its brain version.
 */
export class JobAttemptClaimer {
  private readonly db: LibSQLDatabase<Record<string, unknown>>;
  private readonly write: <T>(
    name: string,
    operation: () => Promise<T>,
  ) => Promise<T>;
  private readonly logger: Logger;

  constructor(
    db: LibSQLDatabase<Record<string, unknown>>,
    write: <T>(name: string, operation: () => Promise<T>) => Promise<T>,
    logger: Logger,
  ) {
    this.db = db;
    this.write = write;
    this.logger = logger;
  }

  /**
   * Atomically claim the highest-priority executable pending or reclaimable job.
   * A superseded session is reclaimable immediately; any other attempt once
   * its lease expires, since a live worker renews the leases it still runs.
   * The claimer is never handed a job it names as still executing.
   * A reclaim past the job's retries fails it instead and returns it with
   * status failed, so the caller can surface that terminal failure.
   */
  public async claimNextReady(
    claim: JobAttemptClaim,
  ): Promise<JobQueue | null> {
    const {
      now,
      attemptId,
      workerSlotId,
      workerSessionId,
      leaseDurationMs,
      executableTypes,
      exclusiveTypes = [],
      executingJobIds = [],
      brainVersion,
    } = claim;
    const versionGate = brainVersion
      ? this.brainVersionGate(brainVersion, now)
      : { admissible: undefined, noNewerWorker: undefined };

    const claimingSession = this.db
      .select({ slotId: jobWorkerSessions.slotId })
      .from(jobWorkerSessions)
      .where(
        and(
          eq(jobWorkerSessions.slotId, workerSlotId),
          eq(jobWorkerSessions.sessionId, workerSessionId),
          gt(jobWorkerSessions.expiresAt, now),
        ),
      );
    const noNewerInstance = this.noNewerLiveInstance(
      workerSlotId,
      workerSessionId,
      now,
    );
    const matchingOwnerSession = this.db
      .select({ slotId: jobWorkerSessions.slotId })
      .from(jobWorkerSessions)
      .where(
        and(
          eq(jobWorkerSessions.slotId, jobQueue.workerSlotId),
          eq(jobWorkerSessions.sessionId, jobQueue.workerSessionId),
        ),
      );
    const processingReclaimable = and(
      inArray(jobQueue.status, [...jobMachine.steps.reclaim.from]),
      or(
        isNull(jobQueue.attemptId),
        notExists(matchingOwnerSession),
        lte(jobQueue.leaseExpiresAt, now),
      ),
    );
    // Another job of the same type running under a live lease: an exclusive
    // type waits in the queue until it settles or its lease lapses.
    const running = alias(jobQueue, "running");
    const liveSibling = this.db
      .select({ id: running.id })
      .from(running)
      .where(
        and(
          eq(running.type, jobQueue.type),
          eq(running.status, JOB_STATUS.PROCESSING),
          gt(running.leaseExpiresAt, now),
          sql`${running.id} <> ${jobQueue.id}`,
        ),
      );
    const exclusiveFree =
      exclusiveTypes.length === 0
        ? undefined
        : or(
            notInArray(jobQueue.type, [...exclusiveTypes]),
            notExists(liveSibling),
          );
    const terminalReclaim = sql`${jobQueue.status} = ${JOB_STATUS.PROCESSING} AND ${jobQueue.retryCount} + 1 > ${jobQueue.maxRetries}`;

    const candidate = this.db
      .select({ id: jobQueue.id })
      .from(jobQueue)
      .where(
        and(
          inArray(jobQueue.type, executableTypes),
          // An expired lease on a job this worker still runs is the worker's
          // own stall, not an abandoned attempt: its heartbeat renews it.
          executingJobIds.length === 0
            ? undefined
            : notInArray(jobQueue.id, [...executingJobIds]),
          exclusiveFree,
          versionGate.admissible,
          or(
            and(
              inArray(jobQueue.status, [...jobMachine.steps.claim.from]),
              lte(jobQueue.scheduledFor, now),
            ),
            processingReclaimable,
          ),
        ),
      )
      .orderBy(asc(jobQueue.priority), asc(jobQueue.createdAt))
      .limit(1);

    const result = await this.write("claim", async () =>
      this.db
        .update(jobQueue)
        .set({
          status: sql`CASE WHEN ${terminalReclaim} THEN ${jobMachine.steps.expire.to} ELSE ${jobMachine.steps.claim.to} END`,
          retryCount: sql`CASE WHEN ${jobQueue.status} = ${JOB_STATUS.PROCESSING} THEN ${jobQueue.retryCount} + 1 ELSE ${jobQueue.retryCount} END`,
          lastError: sql`CASE WHEN ${jobQueue.status} = ${JOB_STATUS.PROCESSING} THEN 'Attempt lease expired' ELSE ${jobQueue.lastError} END`,
          lastErrorPublic: sql`CASE WHEN ${jobQueue.status} = ${JOB_STATUS.PROCESSING} THEN ${publicFailure("deadline_exceeded")} ELSE ${jobQueue.lastErrorPublic} END`,
          startedAt: sql`CASE WHEN ${terminalReclaim} THEN ${jobQueue.startedAt} ELSE ${now} END`,
          completedAt: sql`CASE WHEN ${terminalReclaim} THEN ${now} ELSE NULL END`,
          attemptId: sql`CASE WHEN ${terminalReclaim} THEN ${jobQueue.attemptId} ELSE ${attemptId} END`,
          workerSlotId: sql`CASE WHEN ${terminalReclaim} THEN ${jobQueue.workerSlotId} ELSE ${workerSlotId} END`,
          workerSessionId: sql`CASE WHEN ${terminalReclaim} THEN ${jobQueue.workerSessionId} ELSE ${workerSessionId} END`,
          leaseExpiresAt: sql`CASE WHEN ${terminalReclaim} THEN ${jobQueue.leaseExpiresAt} ELSE ${now + leaseDurationMs} END`,
          attemptHeartbeatAt: sql`CASE WHEN ${terminalReclaim} THEN ${jobQueue.attemptHeartbeatAt} ELSE ${now} END`,
          runtimeUpdatedAt: sql`CASE WHEN ${terminalReclaim} THEN ${nextRuntimeUpdatedAt(now)} ELSE ${jobQueue.runtimeUpdatedAt} END`,
        })
        .where(
          and(
            inArray(jobQueue.id, candidate),
            exists(claimingSession),
            noNewerInstance,
            versionGate.noNewerWorker,
          ),
        )
        .returning(),
    );

    const claimed = result[0];
    if (!claimed) return null;
    if (claimed.status === jobMachine.steps.expire.to) return claimed;

    this.logger.debug("Job claimed", {
      jobId: claimed.id,
      attemptId: claimed.attemptId,
      workerSlotId,
      workerSessionId,
    });
    return claimed;
  }

  /**
   * No live session of the claimer's stable slot started after it, ties
   * broken by slot. Two processes of one stable worker overlap during a
   * redeploy of the same version: the newest takes new work while the older
   * one only finishes what it holds, so one process claims at a time.
   */
  private noNewerLiveInstance(
    workerSlotId: string,
    workerSessionId: string,
    now: number,
  ): SQL {
    const claimer = alias(jobWorkerSessions, "claimer");
    const peer = alias(jobWorkerSessions, "peer");
    const newerInstance = this.db
      .select({ slotId: peer.slotId })
      .from(peer)
      .innerJoin(
        claimer,
        and(
          eq(claimer.slotId, workerSlotId),
          eq(claimer.sessionId, workerSessionId),
        ),
      )
      .where(
        and(
          eq(peer.stableSlotId, claimer.stableSlotId),
          gt(peer.expiresAt, now),
          or(
            gt(peer.startedAt, claimer.startedAt),
            and(
              eq(peer.startedAt, claimer.startedAt),
              gt(peer.slotId, claimer.slotId),
            ),
          ),
        ),
      );
    return notExists(newerInstance);
  }

  /**
   * The claim conditions for a worker of `version`: a job is admissible when
   * an older or equal brain queued it, or it predates versions; the worker
   * claims nothing while a live session of a newer brain exists. Both hold
   * inside the claim statement, so a newer job or worker appearing
   * concurrently is never missed. Reclaiming an expired attempt is a claim
   * too, so recovery obeys the same gate.
   */
  private brainVersionGate(
    version: BrainVersion,
    now: number,
  ): { admissible: SQL | undefined; noNewerWorker: SQL } {
    const sortKey = brainVersionSortKey(version);
    const newerLiveSession = this.db
      .select({ slotId: jobWorkerSessions.slotId })
      .from(jobWorkerSessions)
      .where(
        and(
          gt(jobWorkerSessions.expiresAt, now),
          gt(jobWorkerSessions.brainVersionSortKey, sortKey),
        ),
      );
    return {
      admissible: or(
        isNull(jobQueue.brainVersionSortKey),
        lte(jobQueue.brainVersionSortKey, sortKey),
      ),
      noNewerWorker: notExists(newerLiveSession),
    };
  }
}

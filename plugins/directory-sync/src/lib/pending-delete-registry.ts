import type { ClassRuntimeState } from "@brains/sdk/internal/service-runtime";
import { z } from "@brains/utils/zod";
import { entityStateKey } from "./sync-base";

export interface PendingDeleteTarget {
  entityType: string;
  entityId: string;
  filePath: string;
}

/** A remote deletion a pull recorded, the batch that deletes it, and when. */
export interface PendingDelete extends PendingDeleteTarget {
  batchId: string;
  recordedAt: number;
}

/**
 * Where the batch holding a deletion's delete job stands: still queued or
 * running, ended (completed or failed), or absent from the queue.
 */
export type DeleteBatchState = "queued" | "ended" | "absent";

/** The state of the batch a deletion was recorded for, by its id. */
export type DeleteBatchLookup = (batchId: string) => Promise<DeleteBatchState>;

/**
 * How long a deletion whose batch the queue does not hold stays pending.
 * The pull records it just before queueing its batch, so this covers the
 * queueing; past it, no delete job is coming and nothing is held back.
 */
export const UNQUEUED_DELETE_GRACE_MS: number = 60 * 60 * 1000;

const NAMESPACE = "directory-sync.pending-delete";
const pendingDeleteSchema: z.ZodObject<{
  entityType: z.ZodString;
  entityId: z.ZodString;
  filePath: z.ZodString;
  batchId: z.ZodString;
  recordedAt: z.ZodNumber;
}> = z.object({
  entityType: z.string().min(1),
  entityId: z.string().min(1),
  filePath: z.string().min(1),
  batchId: z.string().min(1),
  recordedAt: z.number(),
});

/** Where the recorded deletions are kept, by entity. */
interface PendingDeleteStore {
  get(key: string): Promise<PendingDelete | null>;
  set(key: string, value: PendingDelete): Promise<void>;
  delete(key: string): Promise<unknown>;
}

/**
 * The remote deletions a pull recorded whose delete jobs have not finished:
 * until one does, an export of its entity would write back the file the
 * remote removed. A deletion lasts as long as what it waits for: its delete
 * job clears it, and it ends once that job's batch has ended or never came.
 */
export class PendingDeleteRegistry {
  private readonly store: PendingDeleteStore;
  private readonly batchState: DeleteBatchLookup;
  private readonly now: () => number;

  constructor(
    store: PendingDeleteStore,
    batchState: DeleteBatchLookup,
    now: () => number = Date.now,
  ) {
    this.store = store;
    this.batchState = batchState;
    this.now = now;
  }

  async record(target: PendingDeleteTarget, batchId: string): Promise<void> {
    await this.store.set(entityStateKey(target.entityType, target.entityId), {
      entityType: target.entityType,
      entityId: target.entityId,
      filePath: target.filePath,
      batchId,
      recordedAt: this.now(),
    });
  }

  /** The deletion recorded for this entity, while it is still pending. */
  async get(
    entityType: string,
    entityId: string,
  ): Promise<PendingDelete | undefined> {
    const key = entityStateKey(entityType, entityId);
    const pending = await this.store.get(key);
    if (!pending) return undefined;
    if (await this.stillPending(pending)) return pending;
    await this.store.delete(key);
    return undefined;
  }

  async complete(
    entityType: string,
    entityId: string,
    filePath: string,
  ): Promise<void> {
    const key = entityStateKey(entityType, entityId);
    if ((await this.store.get(key))?.filePath !== filePath) return;
    await this.store.delete(key);
  }

  private async stillPending(pending: PendingDelete): Promise<boolean> {
    const state = await this.batchState(pending.batchId);
    if (state === "queued") return true;
    if (state === "ended") return false;
    return this.now() - pending.recordedAt < UNQUEUED_DELETE_GRACE_MS;
  }
}

/** A batch's state as the job queue reports it. */
export function deleteBatchStateOf(jobs: {
  getBatchStatus(batchId: string): Promise<{ status: string } | null>;
}): DeleteBatchLookup {
  return async (batchId) => {
    const batch = await jobs.getBatchStatus(batchId);
    if (!batch) return "absent";
    return batch.status === "completed" || batch.status === "failed"
      ? "ended"
      : "queued";
  };
}

/**
 * Deletions in runtime-state, which every process of the brain shares: the
 * pull that records one runs on the web process, the delete job that
 * completes it on the worker. The job queue both read says where its batch is.
 */
export function runtimeStatePendingDeletes(
  runtimeState: ClassRuntimeState,
  batchState: DeleteBatchLookup,
  now?: () => number,
): PendingDeleteRegistry {
  return new PendingDeleteRegistry(
    runtimeState.scoped({ namespace: NAMESPACE, schema: pendingDeleteSchema }),
    batchState,
    now,
  );
}

/**
 * Deletions held in memory, for a directory-sync run on its own. With no
 * job queue to ask, a deletion lasts until its delete job completes it.
 */
export function memoryPendingDeletes(
  now?: () => number,
  batchState: DeleteBatchLookup = async () => "queued",
): PendingDeleteRegistry {
  const pending = new Map<string, PendingDelete>();
  return new PendingDeleteRegistry(
    {
      get: async (key) => pending.get(key) ?? null,
      set: async (key, value): Promise<void> => {
        pending.set(key, value);
      },
      delete: async (key) => pending.delete(key),
    },
    batchState,
    now,
  );
}

import type { ClassRuntimeState } from "@brains/sdk/internal/service-runtime";
import { z } from "@brains/utils/zod";
import { entityStateKey } from "./sync-base";

export interface PendingDeleteTarget {
  entityType: string;
  entityId: string;
  filePath: string;
}

/** A remote deletion a pull recorded, and when. */
export interface PendingDelete extends PendingDeleteTarget {
  recordedAt: number;
}

/**
 * How long a recorded remote deletion holds back its entity's exports. Its
 * delete job clears it well before; this only bounds one whose completion
 * was lost, so it cannot hold the entity's exports back for good.
 */
export const PENDING_DELETE_LIFETIME_MS: number = 60 * 60 * 1000;

const NAMESPACE = "directory-sync.pending-delete";
const pendingDeleteSchema: z.ZodObject<{
  entityType: z.ZodString;
  entityId: z.ZodString;
  filePath: z.ZodString;
  recordedAt: z.ZodNumber;
}> = z.object({
  entityType: z.string().min(1),
  entityId: z.string().min(1),
  filePath: z.string().min(1),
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
 * remote removed.
 */
export class PendingDeleteRegistry {
  private readonly store: PendingDeleteStore;
  private readonly now: () => number;

  constructor(store: PendingDeleteStore, now: () => number = Date.now) {
    this.store = store;
    this.now = now;
  }

  async record(target: PendingDeleteTarget): Promise<void> {
    await this.store.set(entityStateKey(target.entityType, target.entityId), {
      entityType: target.entityType,
      entityId: target.entityId,
      filePath: target.filePath,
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
    if (this.now() - pending.recordedAt < PENDING_DELETE_LIFETIME_MS) {
      return pending;
    }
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
}

/**
 * Deletions in runtime-state, which every process of the brain shares: the
 * pull that records one runs on the web process, the delete job that
 * completes it on the worker.
 */
export function runtimeStatePendingDeletes(
  runtimeState: ClassRuntimeState,
  now?: () => number,
): PendingDeleteRegistry {
  return new PendingDeleteRegistry(
    runtimeState.scoped({ namespace: NAMESPACE, schema: pendingDeleteSchema }),
    now,
  );
}

/** Deletions held in memory, for a directory-sync run on its own. */
export function memoryPendingDeletes(
  now?: () => number,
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
    now,
  );
}

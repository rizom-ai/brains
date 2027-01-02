import {
  internalFullScope,
  type ContentVisibility,
} from "@brains/sdk/internal/service-runtime";
import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";

import { LinkedPathError } from "./content-links";
import { EntityPlacementError } from "./entity-placement-error";
import { NotUtf8Error } from "./text-file";
import type {
  PendingDelete,
  PendingDeleteTarget,
} from "./pending-delete-registry";

/**
 * Whether an export was refused for where its file would go: an ID with no
 * place of its own, or a place where a symbolic link stands in front or a file
 * in another encoding is.
 */
export function isRefusedExport(
  error: unknown,
): error is EntityPlacementError | LinkedPathError | NotUtf8Error {
  return (
    error instanceof EntityPlacementError ||
    error instanceof LinkedPathError ||
    error instanceof NotUtf8Error
  );
}

export interface DurableEntityExportIntent {
  entityType: string;
  entityId: string;
  operation: "upsert" | "delete";
  revision: string;
  markedAt: number;
}

export interface DurableEntityExportDeps<TCheckpoint = unknown> {
  listPendingEntityExports(): Promise<DurableEntityExportIntent[]>;
  getEntity(request: {
    entityType: string;
    id: string;
    visibilityScope?: ContentVisibility;
    source?: true;
  }): Promise<BaseEntity | null>;
  writeEntity(entity: BaseEntity): Promise<void>;
  deleteEntityFile(entityType: string, entityId: string): Promise<void>;
  /** The remote deletion a pull recorded for this entity, while it is pending. */
  pendingRemoteDelete(
    entityType: string,
    entityId: string,
  ): Promise<PendingDelete | undefined>;
  /** The remote deletion is over: its entity is gone, or was created again. */
  completeRemoteDelete(target: PendingDeleteTarget): Promise<void>;
  commitAndPush?(): Promise<{
    pushed: boolean;
    checkpoint: TCheckpoint | null;
  }>;
  saveCheckpoint?(checkpoint: TCheckpoint): Promise<void>;
  acknowledgeEntityExports(request: {
    intents: readonly DurableEntityExportIntent[];
  }): Promise<number>;
}

/** A change that could not be exported now: it stays pending. */
export interface DurableEntityExportFailure {
  intent: DurableEntityExportIntent;
  error: unknown;
}

export interface DurableEntityExportResult {
  processed: number;
  acknowledged: number;
  pushed: boolean;
  failures: DurableEntityExportFailure[];
}

/**
 * Materialize the latest durable entity mutations and acknowledge them only
 * after the directory's Git checkpoint has crossed those file writes. An
 * entity whose file cannot be changed is set aside, so the others still go.
 */
export async function drainDurableEntityExports<TCheckpoint = unknown>(
  deps: DurableEntityExportDeps<TCheckpoint>,
): Promise<DurableEntityExportResult> {
  const pending = await deps.listPendingEntityExports();
  const processed: DurableEntityExportIntent[] = [];
  const unresolved: DurableEntityExportIntent[] = [];
  const failures: DurableEntityExportFailure[] = [];
  let changedFiles = false;

  /** Whether it changed the entity's file; one that fails is set aside. */
  const materialize = async (
    intent: DurableEntityExportIntent,
    effect: () => Promise<void>,
  ): Promise<boolean> => {
    try {
      await effect();
      processed.push(intent);
      return true;
    } catch (error) {
      // A refusal settles the intent: retrying cannot make an ID exportable,
      // and a link or a file someone pushed must not hold up cleanup. Other
      // failures stay pending.
      if (isRefusedExport(error)) processed.push(intent);
      else failures.push({ intent, error });
      return false;
    }
  };

  for (const intent of pending) {
    const remoteDelete = await deps.pendingRemoteDelete(
      intent.entityType,
      intent.entityId,
    );

    if (intent.operation === "delete") {
      if (remoteDelete) {
        // The entity is gone, so its remote deletion is done, whichever
        // process ran it; the pull already removed the file.
        await deps.completeRemoteDelete(remoteDelete);
        processed.push(intent);
        continue;
      }
      const changed = await materialize(intent, () =>
        deps.deleteEntityFile(intent.entityType, intent.entityId),
      );
      changedFiles ||= changed;
      continue;
    }

    const entity = await deps.getEntity({
      entityType: intent.entityType,
      id: intent.entityId,
      visibilityScope: internalFullScope(
        "directory sync drains durable exports across all visibility tiers",
      ),
      // As stored: a declared type reads back its body alone, and the file is
      // its stored document, frontmatter it does not write included.
      source: true,
    });
    if (remoteDelete) {
      // Until its delete job runs, the entity the remote deleted would only
      // write back the file the pull removed. One created since is another.
      if (!entity || !createdSince(entity, remoteDelete)) {
        processed.push(intent);
        continue;
      }
      await deps.completeRemoteDelete(remoteDelete);
    }
    if (!entity) {
      // A delete committed after the listing replaces this intent; the next
      // pass exports it. Whether one did is checked once the rest is settled.
      unresolved.push(intent);
      continue;
    }
    const changed = await materialize(intent, () => deps.writeEntity(entity));
    changedFiles ||= changed;
  }

  let pushed = false;
  if (changedFiles && deps.commitAndPush) {
    const result = await deps.commitAndPush();
    pushed = result.pushed;
    if (result.checkpoint === null) {
      throw new Error(
        "Git export did not return a confirmed checkpoint; durable intents remain pending",
      );
    }
    if (!deps.saveCheckpoint) {
      throw new Error(
        "Git export checkpoint persistence is unavailable; durable intents remain pending",
      );
    }
    await deps.saveCheckpoint(result.checkpoint);
  }

  const acknowledged =
    processed.length > 0
      ? await deps.acknowledgeEntityExports({ intents: processed })
      : 0;
  failures.push(...(await notSuperseded(deps, unresolved)));
  return { processed: processed.length, acknowledged, pushed, failures };
}

/** Whether the entity was created after its remote deletion was recorded. */
function createdSince(
  entity: BaseEntity,
  remoteDelete: PendingDelete,
): boolean {
  return Date.parse(entity.created) > remoteDelete.recordedAt;
}

/** An upsert still pending at the same revision has no entity to write. */
async function notSuperseded(
  deps: Pick<DurableEntityExportDeps, "listPendingEntityExports">,
  unresolved: readonly DurableEntityExportIntent[],
): Promise<DurableEntityExportFailure[]> {
  if (unresolved.length === 0) return [];
  const pending = await deps.listPendingEntityExports();
  return unresolved
    .filter((intent) =>
      pending.some(
        (current) =>
          current.entityType === intent.entityType &&
          current.entityId === intent.entityId &&
          current.revision === intent.revision,
      ),
    )
    .map((intent) => ({
      intent,
      error: new Error(
        `Durable entity export cannot resolve upsert target ${intent.entityType}:${intent.entityId} at revision ${intent.revision}`,
      ),
    }));
}

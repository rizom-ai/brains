import { writeOnCurrent } from "@brains/utils/write-on-current";
import { failedGeneration } from "./generation-machine";
import { internalFullScope } from "./internal-scope";
import type {
  BaseEntity,
  DeleteEntityRequest,
  EntityAdapter,
  EntityMutationResult,
  GetEntityRequest,
  UpdateEntityRequest,
} from "./types";

interface EntryWriter {
  getEntity(request: GetEntityRequest): Promise<BaseEntity | null>;
  updateEntity(
    request: UpdateEntityRequest<BaseEntity>,
  ): Promise<EntityMutationResult>;
}

interface PlaceholderWriter extends EntryWriter {
  deleteEntity(request: DeleteEntityRequest): Promise<boolean>;
}

/** An entry no job will write, and the reason to give for it. */
export interface UnwrittenEntry {
  entityType: string;
  id: string;
  adapter: EntityAdapter<BaseEntity> | undefined;
  reason: string;
}

/** Mark an entry failed while it still waits for its job, and no other. */
export async function failWaitingEntry(
  service: EntryWriter,
  { entityType, id, adapter, reason }: UnwrittenEntry,
): Promise<void> {
  await writeOnCurrent<BaseEntity>({
    read: () =>
      service.getEntity({
        entityType,
        id,
        visibilityScope: internalFullScope(
          "mark a placeholder no job will fill as failed",
        ),
      }),
    change: (entity) => failedGeneration(entity, reason, adapter),
    write: (entity, expectedContentHash) =>
      service.updateEntity({
        entity,
        options: {
          expectedContentHash,
          generationFailure: true,
          carriesNoReadContent: true,
        },
      }),
  });
}

/**
 * Take back the placeholder of a job the queue refused. It goes only while
 * the store proves that it is still the empty one that was made for the job;
 * one that holds text stays, marked failed, as nothing will come to it.
 */
export async function discardUnqueued(
  service: PlaceholderWriter,
  entry: UnwrittenEntry,
): Promise<void> {
  const removed = await service.deleteEntity({
    entityType: entry.entityType,
    id: entry.id,
    options: { unqueuedStub: true },
  });
  if (!removed) await failWaitingEntry(service, entry);
}

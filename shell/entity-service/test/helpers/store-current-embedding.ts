import { internalFullScope } from "../../src/internal-scope";
import type { EntityService, StoreEmbeddingData } from "../../src/types";

/** Index a stored entry under this vector, as the embedding of its text. */
export async function storeCurrentEmbedding(
  service: EntityService,
  data: Omit<StoreEmbeddingData, "contentHash">,
): Promise<void> {
  const entity = await service.getEntity({
    entityType: data.entityType,
    id: data.entityId,
    visibilityScope: internalFullScope("a fixture indexes any entry"),
  });
  if (!entity)
    throw new Error(`${data.entityType}/${data.entityId} is not stored`);
  await service.storeEmbedding({ ...data, contentHash: entity.contentHash });
}

import { canonicalContentVisibilitySchema } from "@brains/entity-service";
import type { EntityPluginContext } from "./context";
import type { EntityEvalFixtures } from "./entity-definition-contract";
import { waitForEmbeddingsToDrain } from "./embedding-drain";

/**
 * Fixture control for one declaring type: seed what an eval measures, wait
 * for embeddings, and reset this type's records plus what was seeded.
 */
export function createEvalFixtures(
  context: EntityPluginContext,
  entityType: string,
): EntityEvalFixtures {
  const seeded = new Map<string, { entityType: string; id: string }>();
  const key = (type: string, id: string): string => `${type}\u0000${id}`;
  return Object.freeze({
    async seed(
      entity: Parameters<EntityEvalFixtures["seed"]>[0],
    ): Promise<void> {
      await context.entityService.createEntity({
        entity: {
          id: entity.id,
          entityType: entity.entityType,
          content: entity.content,
          visibility: canonicalContentVisibilitySchema.parse(
            entity.visibility ?? "public",
          ),
          metadata: { ...entity.metadata },
        },
      });
      seeded.set(key(entity.entityType, entity.id), {
        entityType: entity.entityType,
        id: entity.id,
      });
    },
    async reset(
      options?: Parameters<EntityEvalFixtures["reset"]>[0],
    ): Promise<void> {
      const visibilityScope = canonicalContentVisibilitySchema.parse(
        options?.visibilityScope ?? "public",
      );
      const stored = await context.entityService.listEntities({
        entityType,
        options: { filter: { visibilityScope } },
      });
      const targets = new Map([
        ...stored.map(
          (entity): [string, { entityType: string; id: string }] => [
            key(entity.entityType, entity.id),
            { entityType: entity.entityType, id: entity.id },
          ],
        ),
        ...seeded,
      ]);
      await Promise.all(
        [...targets.values()].map((target) =>
          context.entityService.deleteEntity(target),
        ),
      );
      seeded.clear();
    },
    settleEmbeddings: (): Promise<void> =>
      waitForEmbeddingsToDrain(context.jobs),
  });
}

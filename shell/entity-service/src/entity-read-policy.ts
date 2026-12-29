import type { PublishGate } from "./published-condition";
import type { EntityRegistry as IEntityRegistry, SearchOptions } from "./types";

/** Every registered type's publish gate, for reads that span types. */
export function declaredPublishGates(
  entityRegistry: IEntityRegistry,
): Record<string, PublishGate> {
  return Object.fromEntries(
    entityRegistry.getAllEntityTypes().flatMap((entityType) => {
      const statuses = publishedStatusesFor(entityRegistry, entityType);
      return statuses ? [[entityType, statuses]] : [];
    }),
  );
}

/**
 * The adapter-declared publish-gate statuses for a type, if any. What
 * "published" means belongs to the entity type — queries consult this
 * instead of the shell hardcoding every plugin's lifecycle vocabulary.
 */
export function publishedStatusesFor(
  entityRegistry: IEntityRegistry,
  entityType: string,
): PublishGate | undefined {
  if (!entityRegistry.hasEntityType(entityType)) {
    return undefined;
  }
  const adapter = entityRegistry.getAdapter(entityType);
  if (adapter.publishedStatuses) return adapter.publishedStatuses;
  return adapter.unpublishedStatuses
    ? { except: adapter.unpublishedStatuses }
    : undefined;
}

/**
 * A search naming no types leaves out types that opted out of broad search;
 * a search naming types is taken as asked.
 */
export function withBroadSearchExclusions(
  entityRegistry: IEntityRegistry,
  options: SearchOptions | undefined,
): SearchOptions | undefined {
  if (options?.types && options.types.length > 0) return options;
  const optedOut = entityRegistry
    .getAllEntityTypes()
    .filter(
      (type) =>
        entityRegistry.getEntityTypeConfig(type).includeInBroadSearch === false,
    );
  if (optedOut.length === 0) return options;
  return {
    ...options,
    excludeTypes: [...(options?.excludeTypes ?? []), ...optedOut],
  };
}

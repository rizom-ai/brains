import type {
  BaseEntity,
  ContentVisibility,
  EntitySchema,
  ICoreEntityService,
  ListOptions,
} from "./types";

/** What a scoped read view limits every read to. */
export interface EntityReadScope {
  /** Only what each type counts as published. */
  publishedOnly?: boolean | undefined;
  /** No wider than this visibility. */
  visibilityScope?: ContentVisibility | undefined;
}

type RawReads = Pick<ICoreEntityService, "getEntityRaw">;
type SemanticReads = Pick<
  ICoreEntityService,
  "nearestToEntity" | "projectSemanticSpace"
>;

/** Services that offer raw lookups get them scoped too; read-only views have none. */
function hasRawReads(service: object): service is RawReads {
  return (
    "getEntityRaw" in service && typeof service.getEntityRaw === "function"
  );
}

/** Services that read embeddings get those reads scoped too. */
function hasSemanticReads(service: object): service is SemanticReads {
  return (
    "nearestToEntity" in service &&
    typeof service.nearestToEntity === "function" &&
    "projectSemanticSpace" in service &&
    typeof service.projectSemanticSpace === "function"
  );
}

type ScopedReads = Pick<
  ICoreEntityService,
  | "listEntities"
  | "countEntities"
  | "getEntity"
  | "search"
  | "getEntityCounts"
  | "getEntityTypes"
>;

/**
 * A read view of an entity service for people who may see only part of a
 * brain — a production site build, a visitor. Listings, counts, lookups,
 * search and the semantic reads (neighbours, projections) all apply the
 * scope; the configured values win over a caller's, so code handed the view
 * cannot widen it, and kept targets it passes admit nothing. Explicit status filters intersect the publish gate; a
 * conflicting filter returns no records rather than bypassing it.
 */
export function scopeEntityReads<T extends ScopedReads>(
  base: T,
  scope: EntityReadScope,
): T {
  const { publishedOnly, visibilityScope } = scope;
  if (!publishedOnly && !visibilityScope) return base;

  /** The configured scope in place of a caller's, kept targets included. */
  const configured = { visibilityScope, keptTargets: undefined };

  const scopedFilter = (
    filter: ListOptions["filter"] | undefined,
  ): ListOptions["filter"] | undefined =>
    visibilityScope ? { ...filter, ...configured } : filter;

  const scopedListOptions = (options: ListOptions | undefined): ListOptions => {
    const filter = scopedFilter(options?.filter);
    return {
      ...options,
      ...(publishedOnly && { publishedOnly: true }),
      ...(filter && { filter }),
    };
  };

  // The view stands in front of the service rather than wrapping it: a
  // proxy must hand back a frozen target's own values unchanged, and a
  // runtime's read view is frozen.
  const standIn: T = Object.create(base);
  return new Proxy(standIn, {
    get(_standIn, prop): unknown {
      const target = base;
      // A schema the caller passes still parses what the scoped read returns.
      if (prop === "listEntities") {
        return (
          request: Parameters<ScopedReads["listEntities"]>[0],
          schema?: EntitySchema<BaseEntity>,
        ) => {
          const scoped = {
            entityType: request.entityType,
            options: scopedListOptions(request.options),
          };
          return schema
            ? target.listEntities(scoped, schema)
            : target.listEntities(scoped);
        };
      }
      if (prop === "countEntities") {
        return (request: Parameters<ScopedReads["countEntities"]>[0]) =>
          target.countEntities({
            entityType: request.entityType,
            options: scopedListOptions(request.options),
          });
      }
      if (prop === "getEntity") {
        return (
          request: Parameters<ScopedReads["getEntity"]>[0],
          schema?: EntitySchema<BaseEntity>,
        ) => {
          // The configured scope always replaces the caller's; unset, the
          // store fails closed to public.
          const scoped = {
            ...request,
            ...configured,
            ...(publishedOnly && { publishedOnly: true }),
          };
          return schema
            ? target.getEntity(scoped, schema)
            : target.getEntity(scoped);
        };
      }
      // The raw form skips image inlining, never the scope.
      if (prop === "getEntityRaw" && hasRawReads(target)) {
        return (request: Parameters<RawReads["getEntityRaw"]>[0]) =>
          target.getEntityRaw({
            ...request,
            ...configured,
            ...(publishedOnly && { publishedOnly: true }),
          });
      }
      if (prop === "search") {
        return (
          request: Parameters<ScopedReads["search"]>[0],
          schema?: EntitySchema<BaseEntity>,
        ) => {
          const scoped = {
            ...request,
            options: {
              ...request.options,
              ...(visibilityScope && configured),
              ...(publishedOnly && { publishedOnly: true }),
            },
          };
          return schema ? target.search(scoped, schema) : target.search(scoped);
        };
      }
      if (prop === "nearestToEntity" && hasSemanticReads(target)) {
        return (request: Parameters<SemanticReads["nearestToEntity"]>[0]) =>
          target.nearestToEntity({
            ...request,
            ...(visibilityScope && configured),
            ...(publishedOnly && { publishedOnly: true }),
          });
      }
      if (prop === "projectSemanticSpace" && hasSemanticReads(target)) {
        return (
          request: Parameters<SemanticReads["projectSemanticSpace"]>[0],
        ) =>
          target.projectSemanticSpace({
            ...request,
            ...(visibilityScope && configured),
            ...(publishedOnly && { publishedOnly: true }),
          });
      }
      if (prop === "getEntityCounts") {
        return async (callerScope?: ContentVisibility) => {
          const countScope = visibilityScope ?? callerScope;
          if (!publishedOnly) return target.getEntityCounts(countScope);
          const counts = await Promise.all(
            target.getEntityTypes().map(async (entityType) => ({
              entityType,
              count: await target.countEntities({
                entityType,
                options: {
                  publishedOnly: true,
                  ...(countScope && {
                    filter: { visibilityScope: countScope },
                  }),
                },
              }),
            })),
          );
          return counts.filter(({ count }) => count > 0);
        };
      }
      // Everything else reads through, bound so class methods keep `this`.
      const value = Reflect.get(target, prop);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}

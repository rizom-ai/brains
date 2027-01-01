import type {
  BaseEntity,
  ContentVisibility,
  EntityReadOptions,
  EntitySharingTarget,
  GetEntityRequest,
  SourceReadOption,
} from "@brains/contracts";
import type { EntityIdPath, EntityIdPathInput } from "./entity-id-path";

/**
 * Search result type
 */
export interface SearchResult<T extends BaseEntity = BaseEntity> {
  entity: T;
  score: number;
  excerpt: string;
}

/**
 * Sort field specification for multi-field sorting
 */
export interface SortField {
  /** Field to sort by - "created", "updated", or a metadata field name */
  field: string;
  /** Sort direction */
  direction: "asc" | "desc";
  /** Sort NULL values before non-NULL values (default: false / SQLite default) */
  nullsFirst?: boolean;
  /** Sort NULL values after non-NULL values, whatever the direction */
  nullsLast?: boolean;
}

/**
 * List entities options
 * Generic over metadata type for type-safe filtering
 */

export interface ListOptions<
  TMetadata = Record<string, unknown>,
> extends EntityReadOptions {
  limit?: number;
  offset?: number;
  /** Multi-field sorting - supports system fields (created, updated) and metadata fields */
  sortFields?: SortField[];
  filter?: {
    /** Intersect a bounded candidate set (up to 500 IDs) with the read scope. */
    ids?: readonly string[] | undefined;
    /** Exclusive lower bound in binary ID order, for ascending ID pages. */
    afterId?: string | undefined;
    /** Exclude historical entries before pagination. */
    currentOnly?: boolean;
    // Typed metadata filter - partial match on metadata fields
    metadata?: Partial<TMetadata>;
    /** String metadata fields that start with a prefix, e.g. `{ slug: "book/" }`: an index range on an indexed field. */
    metadataPrefix?: Record<string, string> | undefined;
    /** Array metadata fields holding one element with all these string fields, e.g. `{ assignedTo: { id: "ana" } }`. */
    metadataIncludes?: Record<string, Record<string, string>> | undefined;
    /** Literal substring search through serialized content, including frontmatter. */
    contentContains?: string | undefined;
    /** Exact visibility, intersected with visibilityScope rather than widening it. */
    visibility?: ContentVisibility | undefined;
    visibilityScope?: ContentVisibility | undefined;
    /** Restricted records kept for the reader's groups, admitted beside the scope. */
    keptTargets?: readonly EntitySharingTarget[] | undefined;
  };
  /** Only entities with metadata.status = "published", and what `keptTargets` admits. */
  publishedOnly?: boolean;
  source?: SourceReadOption;
}

/**
 * A query's meaning as another brain embedded it: the vector of exactly
 * the words searched, with the model, size and prompt revision that made it.
 */
export interface SearchQueryVector {
  /** Canonical `provider:model`. */
  model: string;
  dimensions: number;
  promptRevision: number;
  values: number[];
}

/**
 * Search options
 */
export interface SearchOptions extends EntityReadOptions {
  limit?: number;
  offset?: number;
  types?: string[];
  excludeTypes?: string[];
  sortBy?: "relevance" | "created" | "updated";
  sortDirection?: "asc" | "desc";
  /** Score multipliers per entity type - applied after initial search */
  weight?: Record<string, number>;
  visibilityScope?: ContentVisibility | undefined;
  /** Restricted records kept for the reader's groups, admitted beside the scope. */
  keptTargets?: readonly EntitySharingTarget[] | undefined;
  /** Include queued/failed generation stubs in search results (default: false) */
  includeUngenerated?: boolean;
  /** Include superseded and frozen records for historical questions. */
  includeHistory?: boolean;
  /** Only entities their type counts as published, as for published-only listings (default: false) */
  publishedOnly?: boolean;
  /** Minimum relevance score to return. Omit for no score cutoff. */
  minScore?: number;
  /**
   * The query's vector, made elsewhere. Compared directly, with no
   * embedding call, when it is of this brain's model, size and prompt
   * revision and holds that many finite numbers; otherwise the query is
   * embedded as usual. The query's words are matched either way.
   */
  vector?: SearchQueryVector | undefined;
}

export type GetEntityRawRequest = GetEntityRequest;

export interface ProjectionOwnedEntityRequest {
  entityType: string;
  id: string;
}

export interface ListEntitiesRequest {
  entityType: string;
  options?: ListOptions | undefined;
}

export interface QueryEntityHierarchyRequest {
  entityType: string;
  /** Exact membership in a registered grouping, intersected with the caller's read scope. */
  membership?: { grouping: string; value: string } | undefined;
  /** Null/omitted means the collection root; segments identify stored identity. */
  prefix?: EntityIdPathInput | null | undefined;
  /** Search matching entries throughout the prefix; no folder rows in this mode. */
  includeDescendants?: boolean | undefined;
  /** Omitted fails closed to public, including folder names and counts. */
  visibilityScope?: ContentVisibility | undefined;
  /** Restricted records kept for the reader's groups, admitted beside the scope. */
  keptTargets?: readonly EntitySharingTarget[] | undefined;
  limit?: number | undefined;
  offset?: number | undefined;
  sortFields?: SortField[] | undefined;
  filter?:
    | {
        currentOnly?: boolean;
        metadata?: Record<string, unknown> | undefined;
        contentContains?: string | undefined;
        visibility?: ContentVisibility | undefined;
      }
    | undefined;
  signal?: AbortSignal | undefined;
  source?: SourceReadOption;
}

export interface EntityHierarchyPage {
  prefix: EntityIdPath | null;
  folders: Array<{
    path: EntityIdPath;
    name: string;
    descendantCount: number;
  }>;
  /** Only direct children, with derived paths kept outside durable entity data. */
  entities: Array<{ entity: BaseEntity; path: EntityIdPath }>;
  offset: number;
  totalEntities: number;
}

export interface CountEntitiesRequest {
  entityType: string;
  options?: Pick<ListOptions, "publishedOnly" | "filter"> | undefined;
}

export interface EntitySearchRequest {
  query: string;
  options?: SearchOptions | undefined;
}

export interface SearchWithDistancesRequest {
  query: string;
  /** Only these entity types; empty or omitted includes all types. */
  types?: string[] | undefined;
  /** Only results at most this cosine distance from the query. */
  maxDistance?: number | undefined;
}

export interface SemanticEntityReference {
  entityId: string;
  entityType: string;
}

export interface NearestToEntityRequest {
  /** The entity whose stored embedding the others are measured from. */
  origin: SemanticEntityReference;
  /** Entity types to consider; the origin itself is never returned. */
  types: string[];
  /** Only entries at most this cosine distance from the origin. */
  maxDistance?: number | undefined;
  limit?: number | undefined;
  /** Undefined fails closed to public-only visibility, origin included. */
  visibilityScope?: ContentVisibility | undefined;
  /** Restricted records kept for the reader's groups, origin included. */
  keptTargets?: readonly EntitySharingTarget[] | undefined;
  /** Only entries their type counts as published, as for published-only listings. */
  publishedOnly?: boolean | undefined;
  /**
   * Carry each entry's metadata, so a caller that needs only its fields
   * loads no entry: a theme page reads up to thousands of neighbours.
   */
  includeMetadata?: boolean | undefined;
}

/** An entity near another, closest first. */
export interface NearestEntity {
  entityId: string;
  entityType: string;
  distance: number;
  /** Present when the request asked for it. */
  metadata?: Record<string, unknown>;
}

export interface ProjectSemanticSpaceRequest {
  /** Entity types to include as projected points. Empty or omitted includes all types. */
  types?: string[];
  /**
   * Only these entities, when given: a bounded map reads a few hundred
   * vectors instead of the whole corpus. Unknown or invisible ones are skipped.
   */
  entities?: SemanticEntityReference[];
  /** Optional entity used as the semantic origin. Missing origins fall back to the point centroid. */
  origin?: SemanticEntityReference;
  /** Include pairwise neighbors at or below this cosine distance. */
  maxNeighborDistance?: number;
  /** Undefined fails closed to public-only visibility. */
  visibilityScope?: ContentVisibility | undefined;
  /** Restricted records kept for the reader's groups, origin included. */
  keptTargets?: readonly EntitySharingTarget[] | undefined;
  /**
   * Only entities their type counts as published, origin included, as for
   * published-only listings.
   */
  publishedOnly?: boolean | undefined;
}

export interface SemanticSpacePoint extends SemanticEntityReference {
  /** Coordinates on the first two principal components of the semantic space. */
  coordinates: [number, number];
  /** Cosine distance from the requested origin or the fallback centroid. */
  distanceToOrigin: number;
}

export interface SemanticSpaceNeighbor {
  source: SemanticEntityReference;
  target: SemanticEntityReference;
  distance: number;
}

export type SemanticSpaceOrigin =
  ({ kind: "entity" } & SemanticEntityReference) | { kind: "centroid" };

export interface SemanticSpaceDistanceRange {
  min: number;
  max: number;
}

export interface SemanticSpaceProjection {
  origin: SemanticSpaceOrigin;
  points: SemanticSpacePoint[];
  neighbors: SemanticSpaceNeighbor[];
  /** Observed origin-distance extent for projection-independent scaling. */
  distanceRange: SemanticSpaceDistanceRange;
}

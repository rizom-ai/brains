import type { EntityDB } from "./db";
import { readAs } from "./typed-read";
import type { EntityQueries } from "./entity-queries";
import type {
  EntityGroupingCatalog,
  EntityGroupingUsage,
  QueryGroupingCatalogRequest,
  QueryGroupingMembersRequest,
  QueryGroupingUsageRequest,
} from "./entity-grouping";
import {
  publishedStatusesFor,
  withBroadSearchExclusions,
} from "./entity-read-policy";
import type { EntitySearch } from "./entity-search";
import type { EntitySerializer } from "./entity-serializer";
import type {
  ReadableEntriesRequest,
  RecordWithGroups,
} from "./entity-service-types";
import type { EntityServiceGroupings } from "./entity-service-groupings";
import {
  currentSharingTarget,
  prepareSharingTarget,
  readGrantedEntityData,
  type SharingRecord,
  type SharingTarget,
} from "./entity-sharing";
import {
  type ContentResolver,
  shouldResolveContent,
} from "./lib/content-resolver";
import type {
  BaseEntity,
  ContentVisibility,
  CountEntitiesRequest,
  EntityGroupingMembers,
  EntityHierarchyPage,
  EntityRegistry as IEntityRegistry,
  EntitySchema,
  EntitySearchRequest,
  EntityWriteSnapshot,
  GetEntityRawRequest,
  GetEntityRequest,
  ICoreEntityService,
  ListEntitiesRequest,
  NearestEntity,
  NearestToEntityRequest,
  ProjectSemanticSpaceRequest,
  QueryEntityHierarchyRequest,
  SearchOptions,
  SearchQueryVector,
  SearchResult,
  SearchWithDistancesRequest,
  SemanticSpaceProjection,
} from "./types";

export interface EntityServiceReadsDeps {
  initialize: () => Promise<void>;
  db: EntityDB;
  entityRegistry: IEntityRegistry;
  entitySerializer: EntitySerializer;
  entityQueries: EntityQueries;
  entitySearch: EntitySearch;
  contentResolver: ContentResolver;
  groupings: EntityServiceGroupings;
  /** The service a resolved reference is read back through. */
  entityService: ICoreEntityService;
}

/**
 * The entity service's reads and searches. Each waits for the databases;
 * where they apply it honors a type's publish gate, brings its groupings
 * current, resolves references in content, and parses with a caller's schema.
 */
export class EntityServiceReads {
  private readonly initialize: () => Promise<void>;
  private readonly db: EntityDB;
  private readonly entityRegistry: IEntityRegistry;
  private readonly entitySerializer: EntitySerializer;
  private readonly entityQueries: EntityQueries;
  private readonly entitySearch: EntitySearch;
  private readonly contentResolver: ContentResolver;
  private readonly groupings: EntityServiceGroupings;
  private readonly entityService: ICoreEntityService;

  constructor(deps: EntityServiceReadsDeps) {
    this.initialize = deps.initialize;
    this.db = deps.db;
    this.entityRegistry = deps.entityRegistry;
    this.entitySerializer = deps.entitySerializer;
    this.entityQueries = deps.entityQueries;
    this.entitySearch = deps.entitySearch;
    this.contentResolver = deps.contentResolver;
    this.groupings = deps.groupings;
    this.entityService = deps.entityService;
  }

  public async getEntity(
    request: GetEntityRequest,
    schema?: EntitySchema<BaseEntity>,
  ): Promise<BaseEntity | null> {
    request.signal?.throwIfAborted();
    await this.initialize();
    const { entityType, visibilityScope } = request;
    const entity = await this.getEntityRaw(request);
    if (!entity) {
      return null;
    }

    const resolved = await this.resolveEntityContent(
      entityType,
      entity,
      visibilityScope,
    );
    request.signal?.throwIfAborted();
    return schema ? readAs(schema, resolved) : resolved;
  }

  private async resolveEntityContent(
    entityType: string,
    entity: BaseEntity,
    visibilityScope: ContentVisibility | undefined,
  ): Promise<BaseEntity> {
    if (shouldResolveContent(entityType) && entity.content) {
      const result = await this.contentResolver.resolve(
        entity.content,
        this.entityService,
        visibilityScope,
      );
      if (result.resolvedCount > 0) {
        return { ...entity, content: result.content };
      }
    }
    return entity;
  }

  public async sharingTarget(
    record: SharingRecord,
    prepare = false,
  ): Promise<SharingTarget | null> {
    await this.initialize();
    return prepare && record.visibility !== "public"
      ? prepareSharingTarget(
          this.db,
          { entityType: record.entityType, entityId: record.id },
          record,
        )
      : currentSharingTarget(this.db, record);
  }

  /** Return source only. Never follow references using the recipient's grant. */
  public async readGrantedEntity(
    grant: SharingTarget,
  ): Promise<BaseEntity | null> {
    await this.initialize();
    await this.entityRegistry.ensureGroupingsCurrent(grant.entityType);
    const data = await readGrantedEntityData(
      this.db,
      grant,
      undefined,
      this.entityRegistry,
    );
    return data ? this.entitySerializer.convertToEntity(data, true) : null;
  }

  public async getEntityRaw(
    request: GetEntityRawRequest,
    schema?: EntitySchema<BaseEntity>,
  ): Promise<BaseEntity | null> {
    request.signal?.throwIfAborted();
    await this.initialize();
    const { entityType, id, visibilityScope } = request;
    await this.entityRegistry.ensureGroupingsCurrent(entityType);
    const entityData = await this.entityQueries.getEntityData(
      entityType,
      id,
      visibilityScope,
      request,
      request.publishedOnly
        ? {
            publishedStatuses: publishedStatusesFor(
              this.entityRegistry,
              entityType,
            ),
          }
        : undefined,
      request.keptTargets,
    );
    if (!entityData) {
      return null;
    }

    const entity = await this.entitySerializer.convertToEntity(
      entityData,
      request.source,
    );
    request.signal?.throwIfAborted();
    return entity && schema ? readAs(schema, entity) : entity;
  }

  public async listEntities(
    request: ListEntitiesRequest,
    schema?: EntitySchema<BaseEntity>,
  ): Promise<BaseEntity[]> {
    request.options?.signal?.throwIfAborted();
    await this.initialize();
    const { entityType, options } = request;
    const rows = await this.entityQueries.listEntities(
      entityType,
      options,
      publishedStatusesFor(this.entityRegistry, entityType),
    );
    return schema ? rows.map((entity) => readAs(schema, entity)) : rows;
  }

  public async queryEntityHierarchy(
    request: QueryEntityHierarchyRequest,
  ): Promise<EntityHierarchyPage> {
    request.signal?.throwIfAborted();
    await this.initialize();
    return this.entityQueries.queryEntityHierarchy(request);
  }

  public async queryGroupingCatalog(
    request: QueryGroupingCatalogRequest,
  ): Promise<EntityGroupingCatalog> {
    request.signal?.throwIfAborted();
    await this.initialize();
    await this.groupings.beforeGroupingRead();
    return this.entityQueries.queryGroupingCatalog(request);
  }

  public async queryGroupingMembers(
    request: QueryGroupingMembersRequest,
  ): Promise<EntityGroupingMembers> {
    request.signal?.throwIfAborted();
    await this.initialize();
    await this.groupings.beforeGroupingRead();
    return this.entityQueries.queryGroupingMembers(request);
  }

  public async queryGroupingUsage(
    request: QueryGroupingUsageRequest,
  ): Promise<EntityGroupingUsage> {
    request.signal?.throwIfAborted();
    await this.initialize();
    await this.groupings.beforeGroupingRead();
    return this.entityQueries.queryGroupingUsage(request);
  }

  public async getEntityWriteSnapshot(
    request: GetEntityRequest,
  ): Promise<EntityWriteSnapshot | null> {
    await this.initialize();
    return this.entityQueries.getEntityWriteSnapshot(request);
  }

  public async listRecordsWithGroups(): Promise<RecordWithGroups[]> {
    await this.initialize();
    return this.entityQueries.listRecordsWithGroups();
  }

  public async readableEntries(
    request: ReadableEntriesRequest,
  ): Promise<Pick<BaseEntity, "entityType" | "id">[]> {
    await this.initialize();
    return this.entityQueries.readableEntries(request);
  }

  public async countEntities(request: CountEntitiesRequest): Promise<number> {
    await this.initialize();
    const { entityType, options } = request;
    return this.entityQueries.countEntities(
      entityType,
      options,
      publishedStatusesFor(this.entityRegistry, entityType),
    );
  }

  public async getEntityCounts(
    visibilityScope?: ContentVisibility,
    keptTargets?: readonly SharingTarget[],
  ): Promise<Array<{ entityType: string; count: number }>> {
    await this.initialize();
    return this.entityQueries.getEntityCounts(visibilityScope, keptTargets);
  }

  public async search(
    request: EntitySearchRequest,
    schema?: EntitySchema<BaseEntity>,
  ): Promise<SearchResult<BaseEntity>[]> {
    request.options?.signal?.throwIfAborted();
    await this.initialize();
    const results = await this.entitySearch.search(
      request.query,
      withBroadSearchExclusions(this.entityRegistry, request.options),
    );
    request.options?.signal?.throwIfAborted();
    return schema
      ? results.map((result) => ({
          ...result,
          entity: readAs(schema, result.entity),
        }))
      : results;
  }

  public async searchEntities(
    entityType: string,
    query: string,
    options?: Pick<SearchOptions, "limit">,
  ): Promise<SearchResult[]> {
    await this.initialize();
    return this.entitySearch.searchEntities(entityType, query, options);
  }

  public async embedSearchQuery(
    query: string,
  ): Promise<SearchQueryVector | undefined> {
    await this.initialize();
    return this.entitySearch.embedSearchQuery(query);
  }

  public async searchWithDistances(
    request: SearchWithDistancesRequest,
  ): Promise<
    Array<{ entityId: string; entityType: string; distance: number }>
  > {
    await this.initialize();
    return this.entitySearch.searchWithDistances(request.query, {
      types: request.types,
      maxDistance: request.maxDistance,
    });
  }

  public async nearestToEntity(
    request: NearestToEntityRequest,
  ): Promise<NearestEntity[]> {
    await this.initialize();
    return this.entitySearch.nearestToEntity(request);
  }

  public async projectSemanticSpace(
    request: ProjectSemanticSpaceRequest,
  ): Promise<SemanticSpaceProjection> {
    await this.initialize();
    return this.entitySearch.projectSemanticSpace(request);
  }
}

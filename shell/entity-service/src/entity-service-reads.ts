import type { EntityDB } from "./db";
import type { EntityQueries } from "./entity-queries";
import {
  publishedStatusesFor,
  withBroadSearchExclusions,
} from "./entity-read-policy";
import type { EntitySearch } from "./entity-search";
import type { EntitySerializer } from "./entity-serializer";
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
  EntityRegistry as IEntityRegistry,
  EntitySchema,
  EntitySearchRequest,
  GetEntityRawRequest,
  GetEntityRequest,
  ICoreEntityService,
  ListEntitiesRequest,
  SearchResult,
} from "./types";

export interface EntityServiceReadsDeps {
  initialize: () => Promise<void>;
  db: EntityDB;
  entityRegistry: IEntityRegistry;
  entitySerializer: EntitySerializer;
  entityQueries: EntityQueries;
  entitySearch: EntitySearch;
  contentResolver: ContentResolver;
  /** The service a resolved reference is read back through. */
  entityService: ICoreEntityService;
}

/**
 * The entity service's reads that do more than ask the database: each waits
 * for the databases, honors a type's publish gate, brings its groupings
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
  private readonly entityService: ICoreEntityService;

  constructor(deps: EntityServiceReadsDeps) {
    this.initialize = deps.initialize;
    this.db = deps.db;
    this.entityRegistry = deps.entityRegistry;
    this.entitySerializer = deps.entitySerializer;
    this.entityQueries = deps.entityQueries;
    this.entitySearch = deps.entitySearch;
    this.contentResolver = deps.contentResolver;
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
    return schema ? schema.parse(resolved) : resolved;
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
    return entity && schema ? schema.parse(entity) : entity;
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
    return schema ? rows.map((entity) => schema.parse(entity)) : rows;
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
          entity: schema.parse(result.entity),
        }))
      : results;
  }
}

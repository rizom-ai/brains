import { deleteEntityFts } from "./entity-fts";
import type { EntityDB } from "./db";
import {
  publishedStatusCondition,
  type PublishGate,
} from "./published-condition";
import type {
  EntityReadOptions,
  EntityHierarchyPage,
  QueryEntityHierarchyRequest,
  EntityGroupingMembers,
  EntityRegistry,
} from "./types";
import type {
  ReadableEntriesRequest,
  RecordWithGroups,
} from "./entity-service-types";
import type {
  QueryGroupingCatalogRequest,
  QueryGroupingMembersRequest,
  EntityGroupingCatalog,
  EntityGroupingUsage,
  QueryGroupingUsageRequest,
} from "./entity-grouping";
import { EntityGroupingQueries } from "./entity-grouping-queries";
import { queryEntityHierarchy } from "./entity-hierarchy-query";
import { listOptionsSchema, type ListOptions } from "./entity-list-options";
import {
  buildOrderByClauses,
  buildWhereConditions,
} from "./entity-query-conditions";
import type { EmbeddingDB } from "./db/embedding-db";
import {
  type BaseEntity,
  type ContentVisibility,
  type EntityWriteSnapshot,
  type GetEntityRequest,
} from "./types";
import { entities } from "./schema/entities";
import type { SharingTarget } from "./entity-sharing";
import { admitKept } from "./kept-targets";
import { readerConditions, writerConditions } from "./reader-conditions";
import { currentEntities, frozenColumn } from "./current-entities";
import { entityRevision } from "./entity-revision";
import { embeddings } from "./schema/embeddings";
import {
  idsCarryingFrontmatterFields,
  reconcileDeclaredMetadata,
} from "./stored-row-scans";
import {
  eq,
  and,
  asc,
  sql,
  isNotNull,
  not,
  getTableColumns,
  type SQL,
} from "drizzle-orm";
import { type Logger } from "@brains/utils/logger";
import type { EntitySerializer } from "./entity-serializer";
import { readEntityRow, type EntityData } from "./entity-data";

/**
 * EntityQueries handles database query operations for entities
 * Extracted from EntityService for single responsibility
 */
export interface EntityQueryDeps {
  db: EntityDB;
  entityRegistry: EntityRegistry;
  serializer: EntitySerializer;
  logger: Logger;
  /** Embedding DB for delete cascading (separate from entity DB). */
  embeddingDb: EmbeddingDB;
}

export class EntityQueries {
  private db: EntityDB;
  private embeddingDb: EmbeddingDB;
  private serializer: EntitySerializer;
  private logger: Logger;
  private entityRegistry: EntityRegistry;
  private readonly groupingQueries: EntityGroupingQueries;

  constructor(deps: EntityQueryDeps) {
    this.db = deps.db;
    this.entityRegistry = deps.entityRegistry;
    this.embeddingDb = deps.embeddingDb;
    this.serializer = deps.serializer;
    this.logger = deps.logger.child("EntityQueries");
    this.groupingQueries = new EntityGroupingQueries(deps);
  }

  /**
   * Get an entity by ID from database.
   * Fail closed: undefined visibilityScope filters to public-only.
   */
  public async getEntityData(
    entityType: string,
    id: string,
    visibilityScope?: ContentVisibility,
    options: EntityReadOptions = {},
    publishGate?: { publishedStatuses: PublishGate | undefined },
    keptTargets?: readonly SharingTarget[],
  ): Promise<EntityData | null> {
    return this.readRow(
      entityType,
      id,
      [
        ...readerConditions(visibilityScope, keptTargets, [entityType]),
        ...(publishGate
          ? [
              admitKept(
                publishedStatusCondition(publishGate.publishedStatuses),
                keptTargets,
                [entityType],
              ),
            ]
          : []),
      ],
      options,
    );
  }

  private async readRow(
    entityType: string,
    id: string,
    admitted: SQL[],
    options: EntityReadOptions,
  ): Promise<EntityData | null> {
    options.signal?.throwIfAborted();
    this.logger.debug(`Getting entity of type ${entityType} with ID ${id}`);

    const conditions: SQL[] = [
      eq(entities.id, id),
      eq(entities.entityType, entityType),
      ...admitted,
    ];

    const result = await this.db
      .select({
        ...getTableColumns(entities),
        ...frozenColumn(this.entityRegistry, entityType),
        id: sql<ArrayBuffer>`CAST(${entities.id} AS BLOB)`,
      })
      .from(entities)
      .where(and(...conditions))
      .limit(1);
    options.signal?.throwIfAborted();

    if (result.length === 0) {
      this.logger.debug(`Entity of type ${entityType} with ID ${id} not found`);
      return null;
    }

    const row = result[0];
    if (!row) {
      return null;
    }

    // As in hierarchy reads, bypass the driver's NUL-truncating text decoding.
    // Preserve a leading BOM too: the stored ID is opaque identity, not a text file.
    const idDecoder = new TextDecoder("utf-8", { ignoreBOM: true });
    return readEntityRow({ ...row, id: idDecoder.decode(row.id) });
  }

  /**
   * The stored row and the revision derived from it, from one scoped read.
   * It prepares a write, so kept targets admit nothing here.
   */
  public async getEntityWriteSnapshot(
    request: GetEntityRequest,
  ): Promise<EntityWriteSnapshot | null> {
    const data = await this.readRow(
      request.entityType,
      request.id,
      writerConditions(request.visibilityScope),
      request,
    );
    if (!data) return null;
    // As stored when asked: a declared type otherwise reads back its body.
    const entity = await this.serializer.convertToEntity(data, request.source);
    if (!entity) throw new Error("Cannot deserialize entity write snapshot");
    return { entity, revision: entityRevision(data) };
  }

  /**
   * List entities by type with pagination
   */
  public async listEntities(
    entityType: string,
    options: ListOptions = {},
    publishedStatuses?: PublishGate,
  ): Promise<BaseEntity[]> {
    const validatedOptions = listOptionsSchema.parse(options);
    const { limit, offset, sortFields, filter, publishedOnly, signal, source } =
      validatedOptions;
    signal?.throwIfAborted();
    // Sharing keys stay out of the log.
    const { keptTargets, ...loggedFilter } = filter ?? {};
    this.logger.debug(
      `Listing entities of type ${entityType} (limit: ${limit}, offset: ${offset}, filter: ${JSON.stringify(filter && loggedFilter)}, publishedOnly: ${publishedOnly})`,
    );

    const whereConditions = buildWhereConditions(
      entityType,
      publishedOnly,
      filter?.metadata,
      filter?.visibilityScope,
      publishedStatuses,
      filter?.contentContains,
      filter?.visibility,
      filter?.metadataPrefix,
      filter?.metadataIncludes,
      keptTargets,
    );
    if (filter?.currentOnly)
      whereConditions.push(currentEntities(this.entityRegistry, entityType));
    const orderByClauses = buildOrderByClauses(sortFields);

    const query = this.db
      .select({
        ...getTableColumns(entities),
        ...(!filter?.currentOnly &&
          frozenColumn(this.entityRegistry, entityType)),
      })
      .from(entities)
      .where(and(...whereConditions))
      .orderBy(...orderByClauses)
      .offset(offset);

    const result = limit !== undefined ? await query.limit(limit) : await query;

    signal?.throwIfAborted();
    // Convert from database format to entities
    const entityList = await this.serializer.convertToEntities(
      result.map(readEntityRow),
      entityType,
      source,
    );

    signal?.throwIfAborted();
    this.logger.debug(
      `Listed ${entityList.length} entities of type ${entityType}`,
    );

    return entityList;
  }

  public queryGroupingCatalog(
    request: QueryGroupingCatalogRequest,
  ): Promise<EntityGroupingCatalog> {
    return this.groupingQueries.queryGroupingCatalog(request);
  }

  public queryGroupingMembers(
    request: QueryGroupingMembersRequest,
  ): Promise<EntityGroupingMembers> {
    return this.groupingQueries.queryGroupingMembers(request);
  }

  public queryGroupingUsage(
    request: QueryGroupingUsageRequest,
  ): Promise<EntityGroupingUsage> {
    return this.groupingQueries.queryGroupingUsage(request);
  }

  public queryEntityHierarchy(
    request: QueryEntityHierarchyRequest,
  ): Promise<EntityHierarchyPage> {
    return queryEntityHierarchy(
      {
        db: this.db,
        entityRegistry: this.entityRegistry,
        serializer: this.serializer,
      },
      request,
    );
  }

  /**
   * Count entities of a specific type with optional filters
   * Used for database-level pagination
   */
  public async countEntities(
    entityType: string,
    options: {
      publishedOnly?: boolean | undefined;
      filter?:
        | {
            metadata?: Record<string, unknown> | undefined;
            metadataPrefix?: Record<string, string> | undefined;
            metadataIncludes?:
              Record<string, Record<string, string>> | undefined;
            currentOnly?: boolean;
            contentContains?: string | undefined;
            visibility?: ContentVisibility | undefined;
            visibilityScope?: ContentVisibility | undefined;
            keptTargets?: readonly SharingTarget[] | undefined;
          }
        | undefined;
    } = {},
    publishedStatuses?: PublishGate,
  ): Promise<number> {
    const validatedOptions = listOptionsSchema.parse(options);
    const whereConditions = buildWhereConditions(
      entityType,
      validatedOptions.publishedOnly,
      validatedOptions.filter?.metadata,
      validatedOptions.filter?.visibilityScope,
      publishedStatuses,
      validatedOptions.filter?.contentContains,
      validatedOptions.filter?.visibility,
      validatedOptions.filter?.metadataPrefix,
      validatedOptions.filter?.metadataIncludes,
      validatedOptions.filter?.keptTargets,
    );
    if (validatedOptions.filter?.currentOnly)
      whereConditions.push(currentEntities(this.entityRegistry, entityType));

    const result = await this.db
      .select({ count: sql<number>`COUNT(*)` })
      .from(entities)
      .where(and(...whereConditions));

    return Number(result[0]?.count ?? 0);
  }

  /**
   * Get entity counts grouped by type.
   * Fail closed: undefined visibilityScope filters to public-only.
   */
  public async getEntityCounts(
    visibilityScope?: ContentVisibility,
    keptTargets?: readonly SharingTarget[],
  ): Promise<Array<{ entityType: string; count: number }>> {
    this.logger.debug("Getting entity counts by type");

    const conditions = readerConditions(visibilityScope, keptTargets);

    const baseQuery = this.db
      .select({
        entityType: entities.entityType,
        count: sql<number>`COUNT(*)`.as("count"),
      })
      .from(entities);

    const result = await (conditions.length > 0
      ? baseQuery.where(and(...conditions)).groupBy(entities.entityType)
      : baseQuery.groupBy(entities.entityType));

    this.logger.debug(`Found ${result.length} entity types`);

    return result.map((row) => ({
      entityType: row.entityType,
      count: Number(row.count),
    }));
  }

  /**
   * Check if entity exists
   */
  public async entityExists(entityType: string, id: string): Promise<boolean> {
    const result = await this.db
      .select({ id: entities.id })
      .from(entities)
      .where(and(eq(entities.entityType, entityType), eq(entities.id, id)))
      .limit(1);

    return result.length > 0;
  }

  /** Ids of a type's stored rows at any visibility but the given one, in id order. */
  public async idsNotAtVisibility(
    entityType: string,
    visibility: ContentVisibility,
  ): Promise<string[]> {
    const rows = await this.db
      .select({ id: entities.id })
      .from(entities)
      .where(
        and(
          eq(entities.entityType, entityType),
          not(eq(entities.visibility, visibility)),
        ),
      )
      .orderBy(asc(entities.id));
    return rows.map((row) => row.id);
  }

  public idsCarryingFrontmatterFields(
    entityType: string,
    fields: readonly string[],
  ): Promise<string[]> {
    return idsCarryingFrontmatterFields(this.db, entityType, fields);
  }

  public reconcileDeclaredMetadata(entityType: string): Promise<number> {
    return reconcileDeclaredMetadata(
      { db: this.db, serializer: this.serializer, logger: this.logger },
      entityType,
    );
  }

  public async listRecordsWithGroups(): Promise<RecordWithGroups[]> {
    const rows = await this.db
      .select({
        entityType: entities.entityType,
        id: entities.id,
        groups: entities.groups,
      })
      .from(entities)
      .where(isNotNull(entities.groups))
      .orderBy(asc(entities.entityType), asc(entities.id));
    return rows.flatMap(({ groups, ...address }) =>
      groups?.length ? [{ ...address, groups }] : [],
    );
  }

  public async readableEntries({
    entries,
    visibilityScope,
  }: ReadableEntriesRequest): Promise<Pick<EntityData, "entityType" | "id">[]> {
    if (!entries.length) return [];
    const asked = JSON.stringify(
      entries.map(({ entityType, id }) => [id, entityType]),
    );
    return this.db
      .select({ entityType: entities.entityType, id: entities.id })
      .from(entities)
      .where(
        and(
          sql`(${entities.id}, ${entities.entityType}) IN (
            SELECT value ->> 0, value ->> 1 FROM json_each(${asked})
          )`,
          ...readerConditions(visibilityScope),
        ),
      );
  }

  /** The ids of a type's stored rows, whether or not the type is registered. */
  public async listStoredIds(entityType: string): Promise<string[]> {
    const rows = await this.db
      .select({ id: entities.id })
      .from(entities)
      .where(eq(entities.entityType, entityType));
    return rows.map((row) => row.id);
  }

  /**
   * Delete an entity by type and ID
   */
  public async deleteEntity(entityType: string, id: string): Promise<boolean> {
    this.logger.debug(`Deleting entity of type ${entityType} with ID ${id}`);

    // First check if entity exists
    const exists = await this.entityExists(entityType, id);

    if (!exists) {
      this.logger.debug(
        `Entity of type ${entityType} with ID ${id} not found for deletion`,
      );
      return false;
    }

    // Delete embedding first (no foreign key constraint, so manual cascade)
    // Uses embedding DB (which may be separate from entity DB)
    await this.embeddingDb
      .delete(embeddings)
      .where(
        and(eq(embeddings.entityType, entityType), eq(embeddings.entityId, id)),
      );

    // Delete FTS5 index entry
    await deleteEntityFts(this.db, entityType, id);

    // Delete entity
    await this.db
      .delete(entities)
      .where(and(eq(entities.entityType, entityType), eq(entities.id, id)));

    this.logger.debug(`Deleted entity of type ${entityType} with ID ${id}`);
    return true;
  }
}

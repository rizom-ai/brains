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
import type { RecordWithGroups } from "./entity-service-types";
import type {
  QueryGroupingCatalogRequest,
  QueryGroupingMembersRequest,
  EntityGroupingCatalog,
  EntityGroupingUsage,
  QueryGroupingUsageRequest,
} from "./entity-grouping";
import {
  queryGroupingCatalogSchema,
  queryGroupingMembersSchema,
  queryGroupingUsageSchema,
} from "./entity-grouping";
import {
  decodeEntityIdPath,
  entityIdHierarchyExpressions,
  storedEntityIdPathSchema,
} from "./entity-id-path";
import type { EmbeddingDB } from "./db/embedding-db";
import {
  type BaseEntity,
  type ContentVisibility,
  type EntityWriteSnapshot,
  type GetEntityRequest,
} from "./types";
import { entities } from "./schema/entities";
import type { SharingTarget } from "./entity-sharing";
import { admitKept, keptTargetsSchema } from "./kept-targets";
import { readerConditions, writerConditions } from "./reader-conditions";
import { currentEntities, frozenColumn } from "./current-entities";
import { withoutFrontmatterFields } from "./frontmatter-extensions";
import { entityRevision } from "./entity-revision";
import { canonicalProjectionJson } from "./projection-write-intent-applier";
import { embeddings } from "./schema/embeddings";
import {
  eq,
  and,
  desc,
  asc,
  gt,
  sql,
  isNotNull,
  inArray,
  not,
  getTableColumns,
  type SQL,
} from "drizzle-orm";
import { getErrorMessage } from "@brains/utils/error";
import { type Logger } from "@brains/utils/logger";
import { z } from "@brains/utils/zod";
import type { EntitySerializer } from "./entity-serializer";
import { readEntityRow, type EntityData } from "./entity-data";

/**
 * Schema for sort field
 */
const sortFieldSchema: z.ZodObject<{
  field: z.ZodString;
  direction: z.ZodEnum<{ asc: "asc"; desc: "desc" }>;
  nullsFirst: z.ZodOptional<z.ZodBoolean>;
  nullsLast: z.ZodOptional<z.ZodBoolean>;
}> = z.object({
  field: z.string(),
  direction: z.enum(["asc", "desc"]),
  nullsFirst: z.boolean().optional(),
  nullsLast: z.boolean().optional(),
});

/**
 * Schema for list entities options
 */
const listOptionsSchema: z.ZodObject<{
  limit: z.ZodOptional<z.ZodNumber>;
  offset: z.ZodDefault<z.ZodOptional<z.ZodNumber>>;
  sortFields: z.ZodOptional<z.ZodArray<typeof sortFieldSchema>>;
  filter: z.ZodOptional<
    z.ZodObject<{
      metadata: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
      metadataPrefix: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodString>>;
      metadataIncludes: z.ZodOptional<
        z.ZodRecord<z.ZodString, z.ZodRecord<z.ZodString, z.ZodString>>
      >;
      currentOnly: z.ZodOptional<z.ZodBoolean>;
      contentContains: z.ZodOptional<z.ZodString>;
      visibility: z.ZodOptional<
        z.ZodEnum<{
          public: "public";
          shared: "shared";
          restricted: "restricted";
        }>
      >;
      visibilityScope: z.ZodOptional<
        z.ZodEnum<{
          public: "public";
          shared: "shared";
          restricted: "restricted";
        }>
      >;
      keptTargets: z.ZodOptional<typeof keptTargetsSchema>;
    }>
  >;
  publishedOnly: z.ZodOptional<z.ZodBoolean>;
  signal: z.ZodOptional<z.ZodCustom<AbortSignal>>;
  source: z.ZodOptional<z.ZodBoolean>;
}> = z.object({
  limit: z.number().int().positive().optional(),
  offset: z.number().int().min(0).optional().default(0),
  sortFields: z.array(sortFieldSchema).optional(),
  filter: z
    .object({
      metadata: z.record(z.string(), z.unknown()).optional(),
      /** String metadata fields that start with a prefix, found by range. */
      metadataPrefix: z.record(z.string(), z.string().min(1)).optional(),
      /** Array metadata fields holding an element with all these string fields. */
      metadataIncludes: z
        .record(z.string(), z.record(z.string(), z.string()))
        .optional(),
      currentOnly: z.boolean().optional(),
      contentContains: z.string().max(200).optional(),
      visibility: z.enum(["public", "shared", "restricted"]).optional(),
      visibilityScope: z.enum(["public", "shared", "restricted"]).optional(),
      keptTargets: keptTargetsSchema.optional(),
    })
    .optional(),
  /** Filter to only entities with metadata.status = "published" */
  publishedOnly: z.boolean().optional(),
  signal: z.instanceof(AbortSignal).optional(),
  source: z.boolean().optional(),
});

type ListOptions = z.input<typeof listOptionsSchema>;

const hierarchyRequestSchema = z.object({
  membership: queryGroupingMembersSchema
    .pick({ grouping: true, value: true })
    .strict()
    .optional(),
  entityType: z.string().min(1),
  prefix: storedEntityIdPathSchema.nullable().optional(),
  includeDescendants: z.boolean().default(false),
  visibilityScope: z.enum(["public", "shared", "restricted"]).optional(),
  keptTargets: keptTargetsSchema.optional(),
  limit: z.number().int().min(1).max(100).default(50),
  offset: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).default(0),
  sortFields: listOptionsSchema.shape.sortFields,
  filter: listOptionsSchema.shape.filter
    .unwrap()
    .omit({ visibilityScope: true, keptTargets: true })
    .optional(),
  signal: z.instanceof(AbortSignal).optional(),
  source: listOptionsSchema.shape.source,
});

const MAX_HIERARCHY_FOLDERS = 1000;

function groupingMembership(array: SQL, value: string): SQL {
  return sql`EXISTS (SELECT 1 FROM json_each(${array}) AS j WHERE j.type = 'text' AND j.value = ${value})`;
}

/** Case-insensitive substring match over stored content, used by every read. */
function contentContainsCondition(term: string): SQL {
  return sql`instr(lower(${entities.content}), lower(${term.trim()})) > 0`;
}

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

/** Stored rows are scanned for retired frontmatter fields this many at a time. */
const STORED_FIELD_SCAN_PAGE = 200;

export class EntityQueries {
  private db: EntityDB;
  private embeddingDb: EmbeddingDB;
  private serializer: EntitySerializer;
  private logger: Logger;
  private entityRegistry: EntityRegistry;

  constructor(deps: EntityQueryDeps) {
    this.db = deps.db;
    this.entityRegistry = deps.entityRegistry;
    this.embeddingDb = deps.embeddingDb;
    this.serializer = deps.serializer;
    this.logger = deps.logger.child("EntityQueries");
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

    const whereConditions = this.buildWhereConditions(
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
    const orderByClauses = this.buildOrderByClauses(sortFields);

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

  /** One catalog row per exact value; duplicate array elements never inflate counts. */
  public async queryGroupingCatalog(
    request: QueryGroupingCatalogRequest,
  ): Promise<EntityGroupingCatalog> {
    const input = queryGroupingCatalogSchema.parse(request);
    input.signal?.throwIfAborted();
    const { conditions, array } = this.groupingConditions(input);
    const source = sql`(SELECT DISTINCT ${entities.entityType}, ${entities.id}, j.value AS value
      FROM ${entities}, json_each(${array}) AS j
      WHERE ${and(...conditions)} AND j.type = 'text') AS grouping_values`;
    const counts = await this.db
      .select({ total: sql<number>`COUNT(DISTINCT grouping_values.value)` })
      .from(source);
    input.signal?.throwIfAborted();
    const rows = await this.db
      .select({
        value: sql<ArrayBuffer>`CAST(grouping_values.value AS BLOB)`,
        count: sql<number>`COUNT(*)`,
      })
      .from(source)
      .groupBy(sql`grouping_values.value`)
      // Readers scan this list alphabetically; BINARY would file every
      // capitalised value ahead of every lowercase one. Membership stays exact.
      .orderBy(
        sql`grouping_values.value COLLATE NOCASE ASC`,
        sql`grouping_values.value COLLATE BINARY ASC`,
      )
      .limit(input.limit)
      .offset(input.offset);
    input.signal?.throwIfAborted();
    const decoder = new TextDecoder("utf-8", { ignoreBOM: true });
    return {
      values: rows.map((row) => ({
        value: decoder.decode(row.value),
        count: Number(row.count),
      })),
      total: Number(counts[0]?.total ?? 0),
    };
  }

  public async queryGroupingMembers(
    request: QueryGroupingMembersRequest,
  ): Promise<EntityGroupingMembers> {
    const input = queryGroupingMembersSchema.parse(request);
    input.signal?.throwIfAborted();
    const { conditions, array } = this.groupingConditions(input);
    conditions.push(groupingMembership(array, input.value));
    if (input.q?.trim()) conditions.push(contentContainsCondition(input.q));
    const where = and(...conditions);
    const counts = await this.db
      .select({ total: sql<number>`COUNT(*)` })
      .from(entities)
      .where(where);
    input.signal?.throwIfAborted();
    const column = input.sort.startsWith("created-")
      ? entities.created
      : entities.updated;
    const order = input.sort.endsWith("-asc") ? asc(column) : desc(column);
    const rows = await this.db
      .select({
        ...getTableColumns(entities),
        id: sql<ArrayBuffer>`CAST(${entities.id} AS BLOB)`,
      })
      .from(entities)
      .where(where)
      .orderBy(order, asc(entities.entityType), asc(entities.id))
      .limit(input.limit)
      .offset(input.offset);
    input.signal?.throwIfAborted();
    const decoder = new TextDecoder("utf-8", { ignoreBOM: true });
    const page: BaseEntity[] = [];
    for (const row of rows) {
      input.signal?.throwIfAborted();
      const entity = await this.serializer.convertToEntity(
        readEntityRow({ ...row, id: decoder.decode(row.id) }),
        input.source,
      );
      if (entity) page.push(entity);
    }
    input.signal?.throwIfAborted();
    return { entities: page, total: Number(counts[0]?.total ?? 0) };
  }

  public async queryGroupingUsage(
    request: QueryGroupingUsageRequest,
  ): Promise<EntityGroupingUsage> {
    const input = queryGroupingUsageSchema.parse(request);
    input.signal?.throwIfAborted();
    const { conditions, array } = this.groupingConditions(input);
    // Count entity rows, never joined memberships or concatenated identities.
    // All aggregates share one statement/snapshot. EXISTS also ignores duplicate
    // historical values and non-text elements without normalizing stored content.
    conditions.push(
      sql`EXISTS (SELECT 1 FROM json_each(${array}) AS j WHERE j.type = 'text')`,
    );
    const columns: Record<string, SQL<number>> = {
      entries: sql<number>`COUNT(*)`,
    };
    for (const [index, value] of input.values.entries()) {
      columns[`value_${index}`] = sql<number>`COALESCE(SUM(CASE WHEN EXISTS (
        SELECT 1 FROM json_each(${array}) AS j WHERE j.type = 'text' AND j.value = ${value}
      ) THEN 1 ELSE 0 END), 0)`;
    }
    const [row] = await this.db
      .select(columns)
      .from(entities)
      .where(and(...conditions));
    input.signal?.throwIfAborted();
    return {
      entries: Number(row?.["entries"] ?? 0),
      values: input.values.map(
        (value, index): { value: string; count: number } => ({
          value,
          count: Number(row?.[`value_${index}`] ?? 0),
        }),
      ),
    };
  }

  private groupingConditions(
    input: Pick<
      z.output<typeof queryGroupingCatalogSchema>,
      "grouping" | "entityTypes" | "visibilityScope" | "keptTargets"
    >,
  ): { conditions: SQL[]; array: SQL } {
    const { types, array } = this.groupingSource(
      input.grouping,
      input.entityTypes,
    );
    return {
      conditions: [
        inArray(entities.entityType, types),
        ...readerConditions(input.visibilityScope, input.keptTargets, types),
      ],
      array,
    };
  }

  private groupingSource(
    key: string,
    entityTypes: readonly string[],
  ): { types: string[]; array: SQL } {
    const grouping = this.entityRegistry.getGrouping(key);
    const admitted = new Set(entityTypes);
    const types = grouping.types.filter((type) => admitted.has(type));
    const path = `$.${grouping.field}`;
    // Protect json_each itself: scalar strings extracted from JSON aren't JSON documents.
    const array = sql`CASE WHEN json_type(${entities.metadata}, ${path}) = 'array' THEN json_extract(${entities.metadata}, ${path}) ELSE '[]' END`;
    return { types, array };
  }

  /** Immediate folders are grouped in SQLite; only direct entries are paginated. */
  public async queryEntityHierarchy(
    request: QueryEntityHierarchyRequest,
  ): Promise<EntityHierarchyPage> {
    const input = hierarchyRequestSchema.parse(request);
    const { entityType, filter, limit, offset, signal, sortFields } = input;
    const prefix = input.prefix ?? null;
    signal?.throwIfAborted();
    const path = entityIdHierarchyExpressions(entities.id, prefix);
    const conditions = this.buildWhereConditions(
      entityType,
      undefined,
      filter?.metadata,
      input.visibilityScope,
      undefined,
      filter?.contentContains,
      filter?.visibility,
      filter?.metadataPrefix,
      filter?.metadataIncludes,
      input.keptTargets,
    );
    if (filter?.currentOnly)
      conditions.push(currentEntities(this.entityRegistry, entityType));
    if (input.membership) {
      const { types, array } = this.groupingSource(input.membership.grouping, [
        entityType,
      ]);
      conditions.push(
        types.length
          ? groupingMembership(array, input.membership.value)
          : sql`false`,
      );
    }
    conditions.push(path.withinPrefix);

    const folders = input.includeDescendants
      ? []
      : await this.db
          .select({
            name: path.childName,
            count: sql<number>`COUNT(*)`,
          })
          .from(entities)
          .where(and(...conditions, not(path.directChild)))
          .groupBy(path.childName)
          .orderBy(asc(path.childName))
          .limit(MAX_HIERARCHY_FOLDERS + 1);
    signal?.throwIfAborted();
    if (folders.length > MAX_HIERARCHY_FOLDERS) {
      throw new Error(
        `Entity hierarchy exceeds ${MAX_HIERARCHY_FOLDERS} immediate folders`,
      );
    }

    const direct = and(
      ...conditions,
      ...(input.includeDescendants ? [] : [path.directChild]),
    );
    const counts = await this.db
      .select({ count: sql<number>`COUNT(*)` })
      .from(entities)
      .where(direct);
    signal?.throwIfAborted();
    // The driver truncates NUL-containing text results. Identity fields travel
    // as bytes and are decoded here; this does not modify stored rows.
    const rows = await this.db
      .select({
        ...getTableColumns(entities),
        id: sql<ArrayBuffer>`CAST(${entities.id} AS BLOB)`,
      })
      .from(entities)
      .where(direct)
      .orderBy(
        ...this.buildOrderByClauses(
          sortFields ?? [{ field: "id", direction: "asc" }],
        ),
      )
      .limit(limit)
      .offset(offset);
    signal?.throwIfAborted();
    const decoder = new TextDecoder("utf-8", { ignoreBOM: true });
    const page = await this.serializer.convertToEntities(
      rows.map((row) => readEntityRow({ ...row, id: decoder.decode(row.id) })),
      entityType,
      input.source,
    );
    signal?.throwIfAborted();
    return {
      prefix,
      folders: folders.map((folder) => {
        const name = decoder.decode(folder.name);
        return {
          path: prefix ? [prefix[0], ...prefix.slice(1), name] : [name],
          name,
          descendantCount: Number(folder.count),
        };
      }),
      entities: page.map((entity) => ({
        entity,
        path: decodeEntityIdPath(entity.id),
      })),
      offset,
      totalEntities: Number(counts[0]?.count ?? 0),
    };
  }

  /**
   * Build WHERE conditions for entity queries.
   * Shared by listEntities, countEntities and hierarchy queries.
   */
  private buildWhereConditions(
    entityType: string,
    publishedOnly?: boolean,
    metadataFilter?: Record<string, unknown>,
    visibilityScope?: ContentVisibility,
    publishedStatuses?: PublishGate,
    contentContains?: string,
    visibility?: ContentVisibility,
    metadataPrefix?: Record<string, string>,
    metadataIncludes?: Record<string, Record<string, string>>,
    keptTargets?: readonly SharingTarget[],
  ): SQL[] {
    const conditions: SQL[] = [eq(entities.entityType, entityType)];

    if (publishedOnly) {
      conditions.push(
        admitKept(publishedStatusCondition(publishedStatuses), keptTargets, [
          entityType,
        ]),
      );
    }

    conditions.push(
      ...readerConditions(visibilityScope, keptTargets, [entityType]),
    );

    if (visibility) conditions.push(eq(entities.visibility, visibility));
    if (contentContains?.trim()) {
      conditions.push(contentContainsCondition(contentContains));
    }

    if (metadataFilter) {
      for (const [key, value] of Object.entries(metadataFilter)) {
        if (value !== undefined) {
          conditions.push(sql`${metadataField(key)} = ${value}`);
        }
      }
    }

    Object.entries(metadataPrefix ?? {}).forEach(([key, prefix]) =>
      conditions.push(metadataPrefixCondition(key, prefix)),
    );
    Object.entries(metadataIncludes ?? {}).forEach(([key, element]) =>
      conditions.push(metadataIncludesCondition(key, element)),
    );

    return conditions;
  }

  /**
   * Build ORDER BY clauses from sortFields, ending on the entity id.
   * Supports system fields (id, created, updated) and metadata fields via json_extract.
   * Entities that tie on the requested sort list by id, ascending, so the
   * order and every page under a limit never follow the order rows were written.
   */
  private buildOrderByClauses(sortFields?: ListOptions["sortFields"]): SQL[] {
    // Default: sort by updated desc
    const requested =
      !sortFields || sortFields.length === 0
        ? [desc(entities.updated)]
        : this.buildSortFieldClauses(sortFields);
    return [...requested, asc(entities.id)];
  }

  private buildSortFieldClauses(
    sortFields: NonNullable<ListOptions["sortFields"]>,
  ): SQL[] {
    return sortFields.flatMap(({ field, direction, nullsFirst, nullsLast }) => {
      const orderFn = direction === "desc" ? desc : asc;

      // System fields
      if (field === "id") {
        return [orderFn(entities.id)];
      }

      if (field === "created") {
        const fieldExpr = entities.created;
        if (nullsFirst) {
          return [asc(isNotNull(fieldExpr)), orderFn(fieldExpr)];
        }
        return [orderFn(fieldExpr)];
      }

      if (field === "updated") {
        const fieldExpr = entities.updated;
        if (nullsFirst) {
          return [asc(isNotNull(fieldExpr)), orderFn(fieldExpr)];
        }
        return [orderFn(fieldExpr)];
      }

      // Metadata fields - use json_extract
      const fieldExpression = sql`json_extract(${entities.metadata}, '$.' || ${field})`;

      // Handle nullsFirst: put NULL values before non-NULL values
      if (nullsFirst) {
        return [
          asc(isNotNull(fieldExpression)), // Always ASC: false (NULL) before true (NOT NULL)
          orderFn(fieldExpression),
        ];
      }
      if (nullsLast) {
        return [desc(isNotNull(fieldExpression)), orderFn(fieldExpression)];
      }

      return [orderFn(fieldExpression)];
    });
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
    const whereConditions = this.buildWhereConditions(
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

  /** The ids of a type's stored rows, whether or not the type is registered. */
  /**
   * Ids of stored entities of a type whose content, as stored, still carries
   * any of the given frontmatter fields. Reads raw rows, in id order.
   */
  public async idsCarryingFrontmatterFields(
    entityType: string,
    fields: readonly string[],
    after?: string,
  ): Promise<string[]> {
    const rows = await this.db
      .select({ id: entities.id, content: entities.content })
      .from(entities)
      .where(
        and(
          eq(entities.entityType, entityType),
          after === undefined ? undefined : gt(entities.id, after),
        ),
      )
      .orderBy(asc(entities.id))
      .limit(STORED_FIELD_SCAN_PAGE);
    const carrying = rows
      .filter(
        (row) => withoutFrontmatterFields(row.content, fields) !== row.content,
      )
      .map((row) => row.id);
    const tail = rows.at(-1);
    return tail && rows.length === STORED_FIELD_SCAN_PAGE
      ? [
          ...carrying,
          ...(await this.idsCarryingFrontmatterFields(
            entityType,
            fields,
            tail.id,
          )),
        ]
      : carrying;
  }

  /**
   * Re-derive one declared type's stored metadata from its stored markdown,
   * page by page, writing the metadata column alone: content, hash and
   * `updated` stay, so no export, re-import or embedding follows. A row
   * whose markdown does not decode is logged and left. Returns how many
   * rows it wrote.
   */
  public async reconcileDeclaredMetadata(
    entityType: string,
    after?: string,
  ): Promise<number> {
    const rows = await this.db
      .select({
        id: entities.id,
        content: entities.content,
        metadata: entities.metadata,
      })
      .from(entities)
      .where(
        and(
          eq(entities.entityType, entityType),
          after === undefined ? undefined : gt(entities.id, after),
        ),
      )
      .orderBy(asc(entities.id))
      .limit(STORED_FIELD_SCAN_PAGE);
    const stale = rows.flatMap((row) => {
      try {
        const decoded =
          this.serializer.deserializeEntity(row.content, entityType).metadata ??
          {};
        return canonicalProjectionJson(decoded) ===
          canonicalProjectionJson(row.metadata)
          ? []
          : [{ id: row.id, metadata: decoded }];
      } catch (error) {
        // A row whose stored markdown no longer decodes keeps its metadata:
        // reads already leave it out, and an edit or import that fixes the
        // file writes the metadata with it. Logged so the row can be found.
        this.logger.warn("Stored entity metadata could not be re-derived", {
          entityType,
          id: row.id,
          error: getErrorMessage(error),
        });
        return [];
      }
    });
    await stale.reduce<Promise<void>>(async (previous, { id, metadata }) => {
      await previous;
      await this.db
        .update(entities)
        .set({ metadata })
        .where(and(eq(entities.entityType, entityType), eq(entities.id, id)));
    }, Promise.resolve());
    const tail = rows.at(-1);
    return tail && rows.length === STORED_FIELD_SCAN_PAGE
      ? stale.length +
          (await this.reconcileDeclaredMetadata(entityType, tail.id))
      : stale.length;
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

/** A metadata key is a name, or names joined by dots for a nested field. */
const METADATA_KEY = /^[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z_][A-Za-z0-9_]*)*$/;

/**
 * A metadata field as SQL. The path is written into the statement, not bound:
 * SQLite uses an index on an expression only where the query repeats it
 * exactly, and a bound path never does. The key's shape keeps the literal safe.
 */
function metadataField(key: string): SQL {
  if (!METADATA_KEY.test(key)) {
    throw new Error(`Invalid metadata filter key: ${key}`);
  }
  return sql`json_extract(${entities.metadata}, ${sql.raw(`'$.${key}'`)})`;
}

/**
 * An array metadata field holding one element whose fields all equal the
 * given values, such as a card assigned to a member: `{ assignedTo: { id } }`.
 * A field that is not an array holds nothing.
 */
function metadataIncludesCondition(
  key: string,
  element: Record<string, string>,
): SQL {
  if (!METADATA_KEY.test(key)) {
    throw new Error(`Invalid metadata filter key: ${key}`);
  }
  const path = sql.raw(`'$.${key}'`);
  const matches = Object.entries(element).map(([field, value]) => {
    if (!METADATA_KEY.test(field)) {
      throw new Error(`Invalid metadata filter key: ${field}`);
    }
    return sql`json_extract(value, ${sql.raw(`'$.${field}'`)}) = ${value}`;
  });
  // Protect json_each itself: scalar strings extracted from JSON aren't JSON documents.
  return sql`EXISTS (SELECT 1 FROM json_each(CASE WHEN json_type(${entities.metadata}, ${path}) = 'array' THEN json_extract(${entities.metadata}, ${path}) ELSE '[]' END) WHERE json_type(value) = 'object'${matches.length ? sql` AND ${sql.join(matches, sql` AND `)}` : sql``})`;
}

/**
 * A string metadata field that starts with a prefix, as a range: SQLite uses
 * an index on the field for `>=` and `<`, never for `LIKE` on an expression.
 * A book's sections are found by their slugs this way, at the cost of the
 * book alone rather than every section of every book.
 */
function metadataPrefixCondition(key: string, prefix: string): SQL {
  const field = metadataField(key);
  const upper = prefixUpperBound(prefix);
  return upper === null
    ? sql`${field} >= ${prefix}`
    : sql`${field} >= ${prefix} AND ${field} < ${upper}`;
}

/**
 * The least string above every string that starts with the prefix, in
 * SQLite's binary order of UTF-8 text, which is code point order. Null when
 * no string is (a prefix of only the last code point).
 */
function prefixUpperBound(prefix: string): string | null {
  const codePoints = Array.from(prefix);
  const last = codePoints.at(-1)?.codePointAt(0);
  if (last === undefined) return null;
  const head = codePoints.slice(0, -1).join("");
  if (last === 0x10ffff) return head === "" ? null : prefixUpperBound(head);
  // Surrogate code points are not characters; the next one is U+E000.
  const next = last + 1 === 0xd800 ? 0xe000 : last + 1;
  return head + String.fromCodePoint(next);
}

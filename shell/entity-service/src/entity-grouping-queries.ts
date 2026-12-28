import {
  and,
  asc,
  desc,
  getTableColumns,
  inArray,
  sql,
  type SQL,
} from "drizzle-orm";
import type { z } from "@brains/utils/zod";
import type { EntityDB } from "./db";
import { readEntityRow } from "./entity-data";
import type {
  EntityGroupingCatalog,
  EntityGroupingUsage,
  QueryGroupingCatalogRequest,
  QueryGroupingMembersRequest,
  QueryGroupingUsageRequest,
} from "./entity-grouping";
import {
  queryGroupingCatalogSchema,
  queryGroupingMembersSchema,
  queryGroupingUsageSchema,
} from "./entity-grouping";
import { contentContainsCondition } from "./entity-query-conditions";
import type { EntitySerializer } from "./entity-serializer";
import { readerConditions } from "./reader-conditions";
import { entities } from "./schema/entities";
import type {
  BaseEntity,
  EntityGroupingMembers,
  EntityRegistry,
} from "./types";

export function groupingMembership(array: SQL, value: string): SQL {
  return sql`EXISTS (SELECT 1 FROM json_each(${array}) AS j WHERE j.type = 'text' AND j.value = ${value})`;
}

/** The entity types a grouping covers among those asked for, and its stored values. */
export function groupingSource(
  entityRegistry: EntityRegistry,
  key: string,
  entityTypes: readonly string[],
): { types: string[]; array: SQL } {
  const grouping = entityRegistry.getGrouping(key);
  const admitted = new Set(entityTypes);
  const types = grouping.types.filter((type) => admitted.has(type));
  const path = `$.${grouping.field}`;
  // Protect json_each itself: scalar strings extracted from JSON aren't JSON documents.
  const array = sql`CASE WHEN json_type(${entities.metadata}, ${path}) = 'array' THEN json_extract(${entities.metadata}, ${path}) ELSE '[]' END`;
  return { types, array };
}

export interface EntityGroupingQueryDeps {
  db: EntityDB;
  entityRegistry: EntityRegistry;
  serializer: EntitySerializer;
}

/** A grouping's values, its members, and how often each value is used. */
export class EntityGroupingQueries {
  private readonly db: EntityDB;
  private readonly entityRegistry: EntityRegistry;
  private readonly serializer: EntitySerializer;

  constructor(deps: EntityGroupingQueryDeps) {
    this.db = deps.db;
    this.entityRegistry = deps.entityRegistry;
    this.serializer = deps.serializer;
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
    const { types, array } = groupingSource(
      this.entityRegistry,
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
}

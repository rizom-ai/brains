import { and, asc, getTableColumns, not, sql } from "drizzle-orm";
import { z } from "@brains/utils/zod";
import { currentEntities } from "./current-entities";
import type { EntityDB } from "./db";
import { readEntityRow } from "./entity-data";
import { queryGroupingMembersSchema } from "./entity-grouping";
import { groupingMembership, groupingSource } from "./entity-grouping-queries";
import {
  decodeEntityIdPath,
  entityIdHierarchyExpressions,
  storedEntityIdPathSchema,
} from "./entity-id-path";
import { listOptionsSchema } from "./entity-list-options";
import {
  buildOrderByClauses,
  buildWhereConditions,
} from "./entity-query-conditions";
import type { EntitySerializer } from "./entity-serializer";
import { keptTargetsSchema } from "./kept-targets";
import { entities } from "./schema/entities";
import type {
  EntityHierarchyPage,
  EntityRegistry,
  QueryEntityHierarchyRequest,
} from "./types";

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

export interface EntityHierarchyQueryDeps {
  db: EntityDB;
  entityRegistry: EntityRegistry;
  serializer: EntitySerializer;
}

/** Immediate folders are grouped in SQLite; only direct entries are paginated. */
export async function queryEntityHierarchy(
  { db, entityRegistry, serializer }: EntityHierarchyQueryDeps,
  request: QueryEntityHierarchyRequest,
): Promise<EntityHierarchyPage> {
  const input = hierarchyRequestSchema.parse(request);
  const { entityType, filter, limit, offset, signal, sortFields } = input;
  const prefix = input.prefix ?? null;
  signal?.throwIfAborted();
  const path = entityIdHierarchyExpressions(entities.id, prefix);
  const conditions = buildWhereConditions(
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
    conditions.push(currentEntities(entityRegistry, entityType));
  if (input.membership) {
    const { types, array } = groupingSource(
      entityRegistry,
      input.membership.grouping,
      [entityType],
    );
    conditions.push(
      types.length
        ? groupingMembership(array, input.membership.value)
        : sql`false`,
    );
  }
  conditions.push(path.withinPrefix);

  const folders = input.includeDescendants
    ? []
    : await db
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
  const counts = await db
    .select({ count: sql<number>`COUNT(*)` })
    .from(entities)
    .where(direct);
  signal?.throwIfAborted();
  // The driver truncates NUL-containing text results. Identity fields travel
  // as bytes and are decoded here; this does not modify stored rows.
  const rows = await db
    .select({
      ...getTableColumns(entities),
      id: sql<ArrayBuffer>`CAST(${entities.id} AS BLOB)`,
    })
    .from(entities)
    .where(direct)
    .orderBy(
      ...buildOrderByClauses(sortFields ?? [{ field: "id", direction: "asc" }]),
    )
    .limit(limit)
    .offset(offset);
  signal?.throwIfAborted();
  const decoder = new TextDecoder("utf-8", { ignoreBOM: true });
  const page = await serializer.convertToEntities(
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

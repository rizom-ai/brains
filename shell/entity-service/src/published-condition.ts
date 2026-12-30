import { sql, type SQL } from "drizzle-orm";
import { entities } from "./schema/entities";

const statusExpr = sql`json_extract(${entities.metadata}, '$.status')`;

/**
 * Which statuses count as published for a type that says: exactly these
 * (a record with no status is not published), or every status but these
 * (a record with no status is).
 */
export type PublishGate =
  readonly string[] | { readonly except: readonly string[] };

function listed(statuses: readonly string[]): SQL {
  return sql.join(
    statuses.map((status) => sql`${status}`),
    sql`, `,
  );
}

/**
 * The publish gate for one entity type. A type that declares its published
 * statuses gets exactly those — no status is not published; one that
 * declares its unpublished statuses gets every other status and no status.
 * Any other type keeps the default lifecycle: published, active, or no
 * status at all.
 */
export function publishedStatusCondition(gate?: PublishGate): SQL {
  if (gate && "except" in gate && gate.except.length > 0) {
    return sql`(${statusExpr} IS NULL OR ${statusExpr} NOT IN (${listed(gate.except)}))`;
  }
  if (Array.isArray(gate) && gate.length > 0) {
    return sql`${statusExpr} IN (${listed(gate)})`;
  }
  return sql`(${statusExpr} = 'published' OR ${statusExpr} = 'active' OR ${statusExpr} IS NULL)`;
}

/** Whether a status counts as published, by the same gate. */
export function countsAsPublished(
  status: string | undefined,
  gate?: PublishGate,
): boolean {
  if (gate && "except" in gate && gate.except.length > 0)
    return status === undefined || !gate.except.includes(status);
  if (gate && !("except" in gate) && gate.length > 0)
    return status !== undefined && gate.includes(status);
  return status === undefined || status === "published" || status === "active";
}

/** Whether a type declared a gate of its own. */
function declares(gate: PublishGate): boolean {
  return "except" in gate ? gate.except.length > 0 : gate.length > 0;
}

/**
 * The publish gate across entity types, for queries such as search that span
 * them: each declaring type (`gates`, by type) by its own gate, every other
 * type by the default lifecycle.
 */
export function publishedAcrossTypesCondition(
  gates: Record<string, PublishGate>,
): SQL {
  const declared = Object.entries(gates).filter(([, gate]) => declares(gate));
  if (declared.length === 0) return publishedStatusCondition();
  const byType = declared.map(
    ([entityType, gate]) =>
      sql`(${entities.entityType} = ${entityType} AND ${publishedStatusCondition(gate)})`,
  );
  const undeclared = sql`(${entities.entityType} NOT IN (${sql.join(
    declared.map(([entityType]) => sql`${entityType}`),
    sql`, `,
  )}) AND ${publishedStatusCondition()})`;
  return sql`(${sql.join([...byType, undeclared], sql` OR `)})`;
}

import {
  asc,
  desc,
  eq,
  gt,
  inArray,
  isNotNull,
  sql,
  type SQL,
} from "drizzle-orm";
import type { ListOptions } from "./entity-list-options";
import { admitKept } from "./kept-targets";
import {
  publishedStatusCondition,
  type PublishGate,
} from "./published-condition";
import { readerConditions } from "./reader-conditions";
import { entities } from "./schema/entities";

/** Case-insensitive substring match over stored content, used by every read. */
export function contentContainsCondition(term: string): SQL {
  const text = term.trim();
  // SQLite lower() only folds ASCII. For accented and other cased letters
  // match their single-code-point forms, still before COUNT and paging.
  // GLOB is case-sensitive; quote every metacharacter in the literal term.
  if (/\P{ASCII}/u.test(text)) {
    const literal = Array.from(text, (letter) => {
      if ("*?[".includes(letter)) return `[${letter}]`;
      const forms = new Set(
        [letter, letter.toLowerCase(), letter.toUpperCase()].filter(
          (form) => Array.from(form).length === 1,
        ),
      );
      return forms.size > 1 ? `[${[...forms].join("")}]` : letter;
    }).join("");
    return sql`${entities.content} GLOB ${`*${literal}*`}`;
  }
  return sql`instr(lower(${entities.content}), lower(${text})) > 0`;
}

/**
 * Build WHERE conditions for entity queries.
 * Shared by listEntities, countEntities and hierarchy queries.
 */
export function buildWhereConditions(
  entityType: string,
  publishedOnly?: boolean,
  filter?: ListOptions["filter"],
  publishedStatuses?: PublishGate,
): SQL[] {
  const {
    ids,
    afterId,
    metadata: metadataFilter,
    visibilityScope,
    contentContains,
    visibility,
    metadataPrefix,
    metadataIncludes,
    keptTargets,
  } = filter ?? {};
  const conditions: SQL[] = [eq(entities.entityType, entityType)];
  if (ids) conditions.push(inArray(entities.id, [...ids]));
  if (afterId !== undefined) conditions.push(gt(entities.id, afterId));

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
export function buildOrderByClauses(
  sortFields?: ListOptions["sortFields"],
): SQL[] {
  // Default: sort by updated desc
  const requested =
    !sortFields || sortFields.length === 0
      ? [desc(entities.updated)]
      : buildSortFieldClauses(sortFields);
  return sortFields?.some(({ field }) => field === "id")
    ? requested
    : [...requested, asc(entities.id)];
}

function buildSortFieldClauses(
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

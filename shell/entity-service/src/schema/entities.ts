import { sql } from "drizzle-orm";
import {
  sqliteTable,
  text,
  integer,
  primaryKey,
  check,
  index,
  type SQLiteTableWithColumns,
} from "drizzle-orm/sqlite-core";
import type {
  SqliteIntegerColumn,
  SqliteJsonColumn,
  SqliteTextColumn,
} from "@brains/db";
import type { ActorRef } from "@brains/contracts";

type EntityTextColumn<
  TName extends string,
  TNotNull extends boolean,
  THasDefault extends boolean = false,
  TData = string,
  TEnumValues extends [string, ...string[]] = [string, ...string[]],
> = SqliteTextColumn<
  "entities",
  TName,
  TNotNull,
  THasDefault,
  false,
  false,
  TData,
  TEnumValues
>;

type EntityIntegerColumn<
  TName extends string,
  THasDefault extends boolean,
  THasRuntimeDefault extends boolean,
> = SqliteIntegerColumn<
  "entities",
  TName,
  true,
  THasDefault,
  THasRuntimeDefault
>;

type EntityJsonColumn<
  TName extends string,
  TData,
  THasDefault extends boolean,
  TExtraConfig extends object,
> = SqliteJsonColumn<"entities", TName, TData, true, TExtraConfig, THasDefault>;

type EntitiesTable = SQLiteTableWithColumns<{
  name: "entities";
  schema: undefined;
  columns: {
    id: EntityTextColumn<"id", true>;
    entityType: EntityTextColumn<"entityType", true>;
    content: EntityTextColumn<"content", true>;
    contentHash: EntityTextColumn<"contentHash", true>;
    sharingKey: EntityTextColumn<"sharing_key", false>;
    generationStub: EntityTextColumn<"generation_stub", false>;
    visibility: EntityTextColumn<
      "visibility",
      true,
      true,
      "public" | "shared" | "restricted",
      ["public", "shared", "restricted"]
    >;
    groups: SqliteJsonColumn<
      "entities",
      "groups",
      string[],
      false,
      { $type: string[] }
    >;
    fromBrains: SqliteJsonColumn<
      "entities",
      "from_brains",
      string[],
      false,
      { $type: string[] }
    >;
    quotedBrains: SqliteJsonColumn<
      "entities",
      "quoted_brains",
      string[],
      false,
      { $type: string[] }
    >;
    createdBy: SqliteJsonColumn<
      "entities",
      "created_by",
      ActorRef,
      false,
      { $type: ActorRef }
    >;
    updatedBy: SqliteJsonColumn<
      "entities",
      "updated_by",
      ActorRef,
      false,
      { $type: ActorRef }
    >;
    metadata: EntityJsonColumn<
      "metadata",
      Record<string, unknown>,
      true,
      { $type: Record<string, unknown> }
    >;
    created: EntityIntegerColumn<"created", true, true>;
    updated: EntityIntegerColumn<"updated", true, true>;
  };
  dialect: "sqlite";
}>;

/**
 * Main entities table for entity data
 * Embeddings are stored separately in the embeddings table
 * to allow immediate entity persistence while embeddings are generated async
 */
export const entities: EntitiesTable = sqliteTable(
  "entities",
  {
    // Core fields
    id: text("id").notNull(),
    entityType: text("entityType").notNull(),

    // Content with frontmatter
    content: text("content").notNull(),

    // Content hash for change detection (SHA256 hex)
    // Used by plugins to detect if content has changed without comparing full text
    contentHash: text("contentHash").notNull(),

    // Private grant binding. NULL until sharing is prepared; not part of EntityData.
    sharingKey: text("sharing_key"),
    // Private lifecycle evidence, never accepted from Markdown or returned in metadata.
    generationStub: text("generation_stub"),

    // Visibility boundary for read/search/derivation policies
    visibility: text("visibility", {
      enum: ["public", "shared", "restricted"],
    })
      .notNull()
      .default("public"),

    // Names of the people groups a record is kept for. NULL when none.
    groups: text("groups", { mode: "json" }).$type<string[]>(),

    // Brains whose shared content it was written from. NULL when none.
    fromBrains: text("from_brains", { mode: "json" }).$type<string[]>(),
    // Those of them it names only for the entry it quotes, and gives up when
    // that entry does. Never leaves the store. NULL when none.
    quotedBrains: text("quoted_brains", { mode: "json" }).$type<string[]>(),

    // Who made the record, from the write that created it; never from what
    // the writer says, and no update sets it. NULL when the brain was not told.
    createdBy: text("created_by", { mode: "json" }).$type<ActorRef>(),
    updatedBy: text("updated_by", { mode: "json" }).$type<ActorRef>(),

    // Metadata from frontmatter (includes title, tags, and entity-specific fields)
    metadata: text("metadata", { mode: "json" })
      .$type<Record<string, unknown>>()
      .notNull()
      .default(sql`'{}'`),

    // Timestamps (stored as Unix milliseconds for consistency)
    created: integer("created")
      .notNull()
      .$defaultFn(() => Date.now()),
    updated: integer("updated")
      .notNull()
      .$defaultFn(() => Date.now()),

    // NOTE: embedding column has been moved to separate 'embeddings' table
    // This allows entities to be persisted immediately while embeddings
    // are generated asynchronously in background jobs
  },
  (table) => {
    return {
      // Composite primary key on id + entityType
      pk: primaryKey({ columns: [table.id, table.entityType] }),
      // Seek directly into one type's next page, in binary ID order.
      typeIdIdx: index("entities_type_id_idx").on(table.entityType, table.id),
      generationStubIdx: index("entities_generation_stub_idx")
        .on(table.generationStub)
        .where(sql`${table.generationStub} IS NOT NULL`),
      visibilityCheck: check(
        "entities_visibility_check",
        sql`${table.visibility} IN ('public', 'shared', 'restricted')`,
      ),
      // A page is found by its type and slug, once for every page a site
      // build renders; its type alone leads the index for a listing by type.
      typeSlugIdx: index("entities_type_slug_idx").on(
        table.entityType,
        sql`json_extract(${table.metadata}, '$.slug')`,
      ),
    };
  },
);

/**
 * Type exports
 * Using drizzle's built-in type inference instead of z.infer due to compatibility issues
 */
export type InsertEntity = typeof entities.$inferInsert;
export type Entity = typeof entities.$inferSelect;

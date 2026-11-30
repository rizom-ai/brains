import {
  integer,
  sqliteTable,
  text,
  type SQLiteTableWithColumns,
} from "drizzle-orm/sqlite-core";
import type { SqliteIntegerColumn, SqliteTextColumn } from "@brains/db";

type ReadText<
  TName extends string,
  TNotNull extends boolean,
  TPrimaryKey extends boolean = false,
> = SqliteTextColumn<
  "entity_read_text",
  TName,
  TNotNull,
  false,
  TPrimaryKey,
  false
>;
type ReadInteger<
  TName extends string,
  TNotNull extends boolean,
> = SqliteIntegerColumn<"entity_read_text", TName, TNotNull, false, false>;
type EntityReadTextTable = SQLiteTableWithColumns<{
  name: "entity_read_text";
  schema: undefined;
  columns: {
    contentHash: ReadText<"content_hash", true, true>;
    status: ReadText<"status", true>;
    text: ReadText<"text", false>;
    unit: ReadText<"unit", false>;
    partsRead: ReadInteger<"parts_read", false>;
    partsTotal: ReadInteger<"parts_total", false>;
    error: ReadText<"error", false>;
    readAt: ReadInteger<"read_at", true>;
  };
  dialect: "sqlite";
}>;

/**
 * Text read from stored files, one row per file. An asset-backed entry's
 * content hash names its file, so entries that share a file share a reading.
 * Derived data: rebuilt by reading the files again, never written to them.
 * `status` is `read`, `no-text` (a file with no text layer, such as a scanned
 * PDF) or `failed` (the last attempt failed and nothing was read before it).
 */
export const entityReadText: EntityReadTextTable = sqliteTable(
  "entity_read_text",
  {
    contentHash: text("content_hash").primaryKey(),
    status: text("status").notNull(),
    text: text("text"),
    unit: text("unit"),
    partsRead: integer("parts_read"),
    partsTotal: integer("parts_total"),
    error: text("error"),
    readAt: integer("read_at").notNull(),
  },
);

import {
  index,
  primaryKey,
  sqliteTable,
  text,
  type SQLiteTableWithColumns,
} from "drizzle-orm/sqlite-core";
import type { SqliteTextColumn } from "@brains/db";

type AttachmentText<
  TName extends string,
  TEnumValues extends [string, ...string[]] = [string, ...string[]],
> = SqliteTextColumn<
  "entity_attachments",
  TName,
  true,
  false,
  false,
  false,
  TEnumValues[number],
  TEnumValues
>;
type EntityAttachmentsTable = SQLiteTableWithColumns<{
  name: "entity_attachments";
  schema: undefined;
  columns: {
    attachedType: AttachmentText<"attached_type">;
    attachedId: AttachmentText<"attached_id">;
    entryType: AttachmentText<"entry_type">;
    entryId: AttachmentText<"entry_id">;
    how: AttachmentText<"how", ["made", "named", "version"]>;
  };
  dialect: "sqlite";
}>;

/**
 * What belongs to which entry, one row for each pair: a file `made` from the
 * entry, as the file records; a file the entry has `named`, in its text or
 * its header; and a language `version` of it, by its id. Who may read one
 * of these depends on who may read its entries.
 *
 * Derived data, written with the row it is taken from and taken anew from
 * every row when a brain starts.
 */
export const entityAttachments: EntityAttachmentsTable = sqliteTable(
  "entity_attachments",
  {
    attachedType: text("attached_type").notNull(),
    attachedId: text("attached_id").notNull(),
    entryType: text("entry_type").notNull(),
    entryId: text("entry_id").notNull(),
    how: text("how", { enum: ["made", "named", "version"] }).notNull(),
  },
  (table) => [
    // Every read of a row asks for its entries.
    primaryKey({
      columns: [
        table.attachedType,
        table.attachedId,
        table.entryType,
        table.entryId,
        table.how,
      ],
    }),
    index("entity_attachments_entry_idx").on(table.entryType, table.entryId),
  ],
);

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
    withoutEntry: AttachmentText<"without_entry", ["closed", "as-stored"]>;
  };
  dialect: "sqlite";
}>;

/**
 * Which entry a file or a language version came from, one row for each pair:
 * a file made from the entry, fetched for it, chosen for it or uploaded into
 * it, and a version by its id. An entry that only shows a file is not here.
 * Who may read one of these depends on who may read the entries it came from.
 *
 * `withoutEntry` is what it is when that entry is not stored: closed to all
 * but an Admin, or as it is stored itself.
 *
 * An upload for an entry that has no id yet has an empty one here, until the
 * entry is saved with it.
 */
export const entityAttachments: EntityAttachmentsTable = sqliteTable(
  "entity_attachments",
  {
    attachedType: text("attached_type").notNull(),
    attachedId: text("attached_id").notNull(),
    entryType: text("entry_type").notNull(),
    entryId: text("entry_id").notNull(),
    withoutEntry: text("without_entry", {
      enum: ["closed", "as-stored"],
    }).notNull(),
  },
  (table) => [
    // Every read of a row asks for its entries.
    primaryKey({
      columns: [
        table.attachedType,
        table.attachedId,
        table.entryType,
        table.entryId,
      ],
    }),
    index("entity_attachments_entry_idx").on(table.entryType, table.entryId),
  ],
);

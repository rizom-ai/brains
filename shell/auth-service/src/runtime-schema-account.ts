import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core";
import type {
  AuthIntegerColumn,
  AuthTable,
  AuthTextColumn,
} from "./runtime-schema-columns";

import { authUsers } from "./runtime-schema-identity";

export type AuthAccountPluginSettingsTable = AuthTable<
  "auth_account_plugin_settings",
  {
    packageName: AuthTextColumn<
      "auth_account_plugin_settings",
      "package_name",
      true
    >;
    definitionId: AuthTextColumn<
      "auth_account_plugin_settings",
      "definition_id",
      true
    >;
    actorId: AuthTextColumn<"auth_account_plugin_settings", "actor_id", true>;
    payload: AuthTextColumn<"auth_account_plugin_settings", "payload", true>;
    revision: AuthIntegerColumn<
      "auth_account_plugin_settings",
      "revision",
      true
    >;
    createdAt: AuthIntegerColumn<
      "auth_account_plugin_settings",
      "created_at",
      true
    >;
    updatedAt: AuthIntegerColumn<
      "auth_account_plugin_settings",
      "updated_at",
      true
    >;
  }
>;

export const authAccountPluginSettings: AuthAccountPluginSettingsTable =
  sqliteTable(
    "auth_account_plugin_settings",
    {
      packageName: text("package_name").notNull(),
      definitionId: text("definition_id").notNull(),
      actorId: text("actor_id")
        .notNull()
        .references(() => authUsers.id, { onDelete: "cascade" }),
      payload: text("payload").notNull(),
      revision: integer("revision").notNull(),
      createdAt: integer("created_at").notNull(),
      updatedAt: integer("updated_at").notNull(),
    },
    (table) => ({
      primaryKey: primaryKey({
        columns: [table.packageName, table.definitionId, table.actorId],
      }),
      actorIdIdx: index("idx_auth_account_plugin_settings_actor_id").on(
        table.actorId,
      ),
      revisionCheck: check(
        "auth_account_plugin_settings_revision_check",
        sql`${table.revision} > 0`,
      ),
    }),
  );

export type AuthAuditEventsTable = AuthTable<
  "auth_audit_events",
  {
    id: AuthTextColumn<"auth_audit_events", "id", true, true>;
    actorUserId: AuthTextColumn<"auth_audit_events", "actor_user_id", false>;
    action: AuthTextColumn<"auth_audit_events", "action", true>;
    targetType: AuthTextColumn<"auth_audit_events", "target_type", false>;
    targetId: AuthTextColumn<"auth_audit_events", "target_id", false>;
    metadataJson: AuthTextColumn<"auth_audit_events", "metadata_json", false>;
    createdAt: AuthIntegerColumn<"auth_audit_events", "created_at", true>;
  }
>;

export const authAuditEvents: AuthAuditEventsTable = sqliteTable(
  "auth_audit_events",
  {
    id: text("id").primaryKey(),
    actorUserId: text("actor_user_id").references(() => authUsers.id, {
      onDelete: "set null",
    }),
    action: text("action").notNull(),
    targetType: text("target_type"),
    targetId: text("target_id"),
    metadataJson: text("metadata_json"),
    createdAt: integer("created_at").notNull(),
  },
  (table) => ({
    actorUserIdIdx: index("idx_auth_audit_events_actor_user_id").on(
      table.actorUserId,
    ),
  }),
);

import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import type {
  AuthBooleanColumn,
  AuthIntegerColumn,
  AuthTable,
  AuthTextColumn,
} from "./runtime-schema-columns";

import { authPeople } from "./runtime-schema-identity";

export type A2aPeerTrustTable = AuthTable<
  "a2a_peer_trust",
  {
    domain: AuthTextColumn<"a2a_peer_trust", "domain", true, true>;
    keyFingerprint: AuthTextColumn<"a2a_peer_trust", "key_fingerprint", true>;
    grantedLevel: AuthTextColumn<
      "a2a_peer_trust",
      "granted_level",
      true,
      false,
      "public" | "trusted",
      ["public", "trusted"]
    >;
    createdAt: AuthIntegerColumn<"a2a_peer_trust", "created_at", true>;
    updatedAt: AuthIntegerColumn<"a2a_peer_trust", "updated_at", true>;
  }
>;

export const a2aPeerTrust: A2aPeerTrustTable = sqliteTable(
  "a2a_peer_trust",
  {
    domain: text("domain").primaryKey(),
    keyFingerprint: text("key_fingerprint").notNull(),
    grantedLevel: text("granted_level", {
      enum: ["public", "trusted"],
    }).notNull(),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => ({
    grantedLevelCheck: check(
      "a2a_peer_trust_granted_level_check",
      sql`${table.grantedLevel} IN ('public', 'trusted')`,
    ),
  }),
);

export type EntityReadGrantsTable = AuthTable<
  "entity_read_grants",
  {
    id: AuthTextColumn<"entity_read_grants", "id", true, true>;
    personId: AuthTextColumn<"entity_read_grants", "person_id", true>;
    entityType: AuthTextColumn<"entity_read_grants", "entity_type", true>;
    entityId: AuthTextColumn<"entity_read_grants", "entity_id", true>;
    sharingKey: AuthTextColumn<"entity_read_grants", "sharing_key", true>;
    grantedBy: AuthTextColumn<"entity_read_grants", "granted_by", true>;
    createdAt: AuthIntegerColumn<"entity_read_grants", "created_at", true>;
  }
>;

/** An exact exception for a person, never an interface role or a bearer token. */
export const entityReadGrants: EntityReadGrantsTable = sqliteTable(
  "entity_read_grants",
  {
    id: text("id").primaryKey(),
    personId: text("person_id")
      .notNull()
      .references(() => authPeople.id, { onDelete: "cascade" }),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    sharingKey: text("sharing_key").notNull(),
    // Attribution survives deletion of the granting Admin.
    grantedBy: text("granted_by").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [
    uniqueIndex("idx_entity_read_grants_person_instance").on(
      table.personId,
      table.entityType,
      table.entityId,
      table.sharingKey,
    ),
    index("idx_entity_read_grants_instance").on(
      table.entityType,
      table.entityId,
      table.sharingKey,
    ),
  ],
);

export type AuthPeopleGroupsTable = AuthTable<
  "auth_people_groups",
  {
    id: AuthTextColumn<"auth_people_groups", "id", true, true>;
    name: AuthTextColumn<"auth_people_groups", "name", true>;
    createdBy: AuthTextColumn<"auth_people_groups", "created_by", true>;
    createdAt: AuthIntegerColumn<"auth_people_groups", "created_at", true>;
    hasRoom: AuthBooleanColumn<"auth_people_groups", "has_room", true, true>;
  }
>;

/** A named set of people. The name grants nothing until a record is shared. */
export const authPeopleGroups: AuthPeopleGroupsTable = sqliteTable(
  "auth_people_groups",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    // Attribution survives deletion of the creating Admin.
    createdBy: text("created_by").notNull(),
    createdAt: integer("created_at").notNull(),
    // While a room follows who is in the group.
    hasRoom: integer("has_room", { mode: "boolean" }).notNull().default(false),
  },
  (table) => [
    uniqueIndex("idx_auth_people_groups_name").on(sql`lower(${table.name})`),
  ],
);

export type AuthPeopleGroupMembersTable = AuthTable<
  "auth_people_group_members",
  {
    id: AuthTextColumn<"auth_people_group_members", "id", true>;
    groupId: AuthTextColumn<"auth_people_group_members", "group_id", true>;
    personId: AuthTextColumn<"auth_people_group_members", "person_id", true>;
    addedBy: AuthTextColumn<"auth_people_group_members", "added_by", true>;
    createdAt: AuthIntegerColumn<
      "auth_people_group_members",
      "created_at",
      true
    >;
  }
>;

/**
 * Membership is live: it decides who reads the group's records right now.
 * Each stay has its own ID, so leaving and rejoining starts a new one.
 */
export const authPeopleGroupMembers: AuthPeopleGroupMembersTable = sqliteTable(
  "auth_people_group_members",
  {
    id: text("id").notNull(),
    groupId: text("group_id")
      .notNull()
      .references(() => authPeopleGroups.id, { onDelete: "cascade" }),
    personId: text("person_id")
      .notNull()
      .references(() => authPeople.id, { onDelete: "cascade" }),
    addedBy: text("added_by").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.groupId, table.personId] }),
    index("idx_auth_people_group_members_person").on(table.personId),
  ],
);

export type EntityGroupReadGrantsTable = AuthTable<
  "entity_group_read_grants",
  {
    id: AuthTextColumn<"entity_group_read_grants", "id", true, true>;
    groupId: AuthTextColumn<"entity_group_read_grants", "group_id", true>;
    entityType: AuthTextColumn<"entity_group_read_grants", "entity_type", true>;
    entityId: AuthTextColumn<"entity_group_read_grants", "entity_id", true>;
    sharingKey: AuthTextColumn<"entity_group_read_grants", "sharing_key", true>;
    grantedBy: AuthTextColumn<"entity_group_read_grants", "granted_by", true>;
    createdAt: AuthIntegerColumn<
      "entity_group_read_grants",
      "created_at",
      true
    >;
  }
>;

/** One record shared with a group: whoever is in it reads, no one else. */
export const entityGroupReadGrants: EntityGroupReadGrantsTable = sqliteTable(
  "entity_group_read_grants",
  {
    id: text("id").primaryKey(),
    groupId: text("group_id")
      .notNull()
      .references(() => authPeopleGroups.id, { onDelete: "cascade" }),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    sharingKey: text("sharing_key").notNull(),
    grantedBy: text("granted_by").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [
    uniqueIndex("idx_entity_group_read_grants_group_instance").on(
      table.groupId,
      table.entityType,
      table.entityId,
      table.sharingKey,
    ),
    index("idx_entity_group_read_grants_instance").on(
      table.entityType,
      table.entityId,
      table.sharingKey,
    ),
  ],
);

export type EntityGrantReceiptsTable = AuthTable<
  "entity_grant_receipts",
  {
    operationId: AuthTextColumn<
      "entity_grant_receipts",
      "operation_id",
      true,
      true
    >;
    requestHash: AuthTextColumn<"entity_grant_receipts", "request_hash", true>;
    grantId: AuthTextColumn<"entity_grant_receipts", "grant_id", true>;
    changed: AuthBooleanColumn<"entity_grant_receipts", "changed", true>;
    createdAt: AuthIntegerColumn<"entity_grant_receipts", "created_at", true>;
  }
>;

/** Independent of live grants: a retried operation must never resurrect one. */
export const entityGrantReceipts: EntityGrantReceiptsTable = sqliteTable(
  "entity_grant_receipts",
  {
    operationId: text("operation_id").primaryKey(),
    requestHash: text("request_hash").notNull(),
    grantId: text("grant_id").notNull(),
    changed: integer("changed", { mode: "boolean" }).notNull(),
    createdAt: integer("created_at").notNull(),
  },
);

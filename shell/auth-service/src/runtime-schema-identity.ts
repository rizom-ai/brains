import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import type {
  AuthIntegerColumn,
  AuthTable,
  AuthTextColumn,
} from "./runtime-schema-columns";

export type AuthPeopleTable = AuthTable<
  "auth_people",
  {
    id: AuthTextColumn<"auth_people", "id", true, true>;
    displayName: AuthTextColumn<"auth_people", "display_name", true>;
    profileEntityId: AuthTextColumn<"auth_people", "profile_entity_id", false>;
    createdAt: AuthIntegerColumn<"auth_people", "created_at", true>;
    updatedAt: AuthIntegerColumn<"auth_people", "updated_at", true>;
  }
>;

export const authPeople: AuthPeopleTable = sqliteTable(
  "auth_people",
  {
    id: text("id").primaryKey(),
    displayName: text("display_name").notNull(),
    profileEntityId: text("profile_entity_id"),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => ({
    profileEntityIdIdx: uniqueIndex("idx_auth_people_profile_entity_id").on(
      table.profileEntityId,
    ),
  }),
);

export type AuthBrainAnchorTable = AuthTable<
  "auth_brain_anchor",
  {
    id: AuthTextColumn<"auth_brain_anchor", "id", true, true>;
    kind: AuthTextColumn<
      "auth_brain_anchor",
      "kind",
      true,
      false,
      "person" | "collective",
      ["person", "collective"]
    >;
    subjectId: AuthTextColumn<"auth_brain_anchor", "subject_id", true>;
    displayName: AuthTextColumn<"auth_brain_anchor", "display_name", true>;
    profileEntityId: AuthTextColumn<
      "auth_brain_anchor",
      "profile_entity_id",
      false
    >;
    createdAt: AuthIntegerColumn<"auth_brain_anchor", "created_at", true>;
    updatedAt: AuthIntegerColumn<"auth_brain_anchor", "updated_at", true>;
  }
>;

export const authBrainAnchor: AuthBrainAnchorTable = sqliteTable(
  "auth_brain_anchor",
  {
    id: text("id").primaryKey(),
    kind: text("kind", { enum: ["person", "collective"] }).notNull(),
    subjectId: text("subject_id").notNull(),
    displayName: text("display_name").notNull(),
    profileEntityId: text("profile_entity_id"),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => ({
    singletonCheck: check(
      "auth_brain_anchor_singleton_check",
      sql`${table.id} = 'brain'`,
    ),
    kindCheck: check(
      "auth_brain_anchor_kind_check",
      sql`${table.kind} IN ('person', 'collective')`,
    ),
  }),
);

export type AuthUsersTable = AuthTable<
  "auth_users",
  {
    id: AuthTextColumn<"auth_users", "id", true, true>;
    personId: AuthTextColumn<"auth_users", "person_id", true>;
    displayName: AuthTextColumn<"auth_users", "display_name", true>;
    role: AuthTextColumn<
      "auth_users",
      "role",
      true,
      false,
      "admin" | "trusted" | "public",
      ["admin", "trusted", "public"]
    >;
    status: AuthTextColumn<
      "auth_users",
      "status",
      true,
      false,
      "active" | "invited" | "suspended",
      ["active", "invited", "suspended"]
    >;
    canonicalId: AuthTextColumn<"auth_users", "canonical_id", false>;
    username: AuthTextColumn<"auth_users", "username", false>;
    createdAt: AuthIntegerColumn<"auth_users", "created_at", true>;
    updatedAt: AuthIntegerColumn<"auth_users", "updated_at", true>;
  }
>;

export const authUsers: AuthUsersTable = sqliteTable(
  "auth_users",
  {
    id: text("id").primaryKey(),
    personId: text("person_id")
      .notNull()
      .references(() => authPeople.id, {
        onDelete: "restrict",
      }),
    displayName: text("display_name").notNull(),
    role: text("role", { enum: ["admin", "trusted", "public"] }).notNull(),
    status: text("status", {
      enum: ["active", "invited", "suspended"],
    }).notNull(),
    canonicalId: text("canonical_id"),
    /**
     * Assigned once, on first OpenID Connect use. Changed only when a client
     * says that their account there has another name.
     */
    username: text("username"),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => ({
    canonicalIdIdx: uniqueIndex("idx_auth_users_canonical_id").on(
      table.canonicalId,
    ),
    personIdIdx: uniqueIndex("idx_auth_users_person_id").on(table.personId),
    usernameIdx: uniqueIndex("idx_auth_users_username").on(table.username),
    roleCheck: check(
      "auth_users_role_check",
      sql`${table.role} IN ('admin', 'trusted', 'public')`,
    ),
    statusCheck: check(
      "auth_users_status_check",
      sql`${table.status} IN ('active', 'invited', 'suspended')`,
    ),
  }),
);

export type AuthRetiredUsernamesTable = AuthTable<
  "auth_retired_usernames",
  {
    username: AuthTextColumn<"auth_retired_usernames", "username", true, true>;
    retiredAt: AuthIntegerColumn<"auth_retired_usernames", "retired_at", true>;
  }
>;

/**
 * Usernames nobody gets any more: they name an account elsewhere, such as on
 * the brain's homeserver, that was somebody else's.
 */
export const authRetiredUsernames: AuthRetiredUsernamesTable = sqliteTable(
  "auth_retired_usernames",
  {
    username: text("username").primaryKey(),
    retiredAt: integer("retired_at").notNull(),
  },
);

export type PersonIdentityClaimsTable = AuthTable<
  "person_identity_claims",
  {
    id: AuthTextColumn<"person_identity_claims", "id", true, true>;
    personId: AuthTextColumn<"person_identity_claims", "person_id", true>;
    type: AuthTextColumn<"person_identity_claims", "type", true>;
    issuer: AuthTextColumn<"person_identity_claims", "issuer", false>;
    identityKeyHash: AuthTextColumn<
      "person_identity_claims",
      "identity_key_hash",
      true
    >;
    deliverySubject: AuthTextColumn<
      "person_identity_claims",
      "delivery_subject",
      false
    >;
    label: AuthTextColumn<"person_identity_claims", "label", false>;
    visibility: AuthTextColumn<
      "person_identity_claims",
      "visibility",
      true,
      false,
      "private" | "trusted" | "public",
      ["private", "trusted", "public"]
    >;
    revokedAt: AuthIntegerColumn<"person_identity_claims", "revoked_at", false>;
    createdAt: AuthIntegerColumn<"person_identity_claims", "created_at", true>;
  }
>;

export const authIdentities: PersonIdentityClaimsTable = sqliteTable(
  "person_identity_claims",
  {
    id: text("id").primaryKey(),
    personId: text("person_id")
      .notNull()
      .references(() => authPeople.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    issuer: text("issuer"),
    identityKeyHash: text("identity_key_hash").notNull(),
    deliverySubject: text("delivery_subject"),
    label: text("label"),
    visibility: text("visibility", {
      enum: ["private", "trusted", "public"],
    }).notNull(),
    revokedAt: integer("revoked_at"),
    createdAt: integer("created_at").notNull(),
  },
  (table) => ({
    activeKeyIdx: uniqueIndex("idx_person_identity_claims_active_key")
      .on(table.identityKeyHash)
      .where(sql`revoked_at IS NULL AND type <> 'oauth'`),
    // An account on another brain is one brain's: its key alone is ambiguous.
    activeIssuerKeyIdx: uniqueIndex(
      "idx_person_identity_claims_active_issuer_key",
    )
      .on(table.issuer, table.identityKeyHash)
      .where(sql`revoked_at IS NULL AND type = 'oauth'`),
    keyIdx: index("idx_person_identity_claims_key").on(table.identityKeyHash),
    personIdIdx: index("idx_person_identity_claims_person_id").on(
      table.personId,
    ),
    visibilityCheck: check(
      "person_identity_claims_visibility_check",
      sql`${table.visibility} IN ('private', 'trusted', 'public')`,
    ),
  }),
);

export type AuthIdentityEvidenceTable = AuthTable<
  "auth_identity_evidence",
  {
    id: AuthTextColumn<"auth_identity_evidence", "id", true, true>;
    claimId: AuthTextColumn<"auth_identity_evidence", "claim_id", true>;
    sourceKind: AuthTextColumn<
      "auth_identity_evidence",
      "source_kind",
      true,
      false,
      "admin" | "agent" | "migration" | "provider",
      ["admin", "agent", "migration", "provider"]
    >;
    sourceId: AuthTextColumn<"auth_identity_evidence", "source_id", false>;
    assurance: AuthTextColumn<
      "auth_identity_evidence",
      "assurance",
      true,
      false,
      "asserted" | "verified",
      ["asserted", "verified"]
    >;
    verifiedAt: AuthIntegerColumn<
      "auth_identity_evidence",
      "verified_at",
      false
    >;
    createdAt: AuthIntegerColumn<"auth_identity_evidence", "created_at", true>;
  }
>;

export const authIdentityEvidence: AuthIdentityEvidenceTable = sqliteTable(
  "auth_identity_evidence",
  {
    id: text("id").primaryKey(),
    claimId: text("claim_id")
      .notNull()
      .references(() => authIdentities.id, { onDelete: "cascade" }),
    sourceKind: text("source_kind", {
      enum: ["admin", "agent", "migration", "provider"],
    }).notNull(),
    sourceId: text("source_id"),
    assurance: text("assurance", {
      enum: ["asserted", "verified"],
    }).notNull(),
    verifiedAt: integer("verified_at"),
    createdAt: integer("created_at").notNull(),
  },
  (table) => ({
    claimIdIdx: index("idx_auth_identity_evidence_claim_id").on(table.claimId),
    verifiedIdx: index("idx_auth_identity_evidence_verified").on(
      table.claimId,
      table.assurance,
    ),
    sourceKindCheck: check(
      "auth_identity_evidence_source_kind_check",
      sql`${table.sourceKind} IN ('admin', 'agent', 'migration', 'provider')`,
    ),
    assuranceCheck: check(
      "auth_identity_evidence_assurance_check",
      sql`${table.assurance} IN ('asserted', 'verified')`,
    ),
    verificationCheck: check(
      "auth_identity_evidence_verification_check",
      sql`(${table.assurance} = 'asserted' AND ${table.verifiedAt} IS NULL)
          OR (${table.assurance} = 'verified' AND ${table.verifiedAt} IS NOT NULL)`,
    ),
  }),
);

export type PersonExternalPeersTable = AuthTable<
  "person_external_peers",
  {
    peerId: AuthTextColumn<"person_external_peers", "peer_id", true, true>;
    personId: AuthTextColumn<"person_external_peers", "person_id", true>;
    verificationStatus: AuthTextColumn<
      "person_external_peers",
      "verification_status",
      true,
      false,
      "unverified" | "verified",
      ["unverified", "verified"]
    >;
    createdByUserId: AuthTextColumn<
      "person_external_peers",
      "created_by_user_id",
      false
    >;
    createdAt: AuthIntegerColumn<"person_external_peers", "created_at", true>;
    updatedAt: AuthIntegerColumn<"person_external_peers", "updated_at", true>;
  }
>;

/**
 * Associates a local person with an independent external brain actor.
 * This relation grants no access and carries no representation semantics.
 */
export const personExternalPeers: PersonExternalPeersTable = sqliteTable(
  "person_external_peers",
  {
    peerId: text("peer_id").primaryKey(),
    personId: text("person_id")
      .notNull()
      .references(() => authPeople.id, { onDelete: "cascade" }),
    verificationStatus: text("verification_status", {
      enum: ["unverified", "verified"],
    }).notNull(),
    createdByUserId: text("created_by_user_id").references(() => authUsers.id, {
      onDelete: "set null",
    }),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => ({
    personIdIdx: index("idx_person_external_peers_person_id").on(
      table.personId,
    ),
    verificationStatusCheck: check(
      "person_external_peers_verification_status_check",
      sql`${table.verificationStatus} IN ('unverified', 'verified')`,
    ),
  }),
);

export type InterfacePrincipalGrantsTable = AuthTable<
  "interface_principal_grants",
  {
    id: AuthTextColumn<"interface_principal_grants", "id", true, true>;
    interfaceType: AuthTextColumn<
      "interface_principal_grants",
      "interface_type",
      true
    >;
    principalKeyHash: AuthTextColumn<
      "interface_principal_grants",
      "principal_key_hash",
      true
    >;
    label: AuthTextColumn<
      "interface_principal_grants",
      "label",
      true,
      false,
      string,
      [string, ...string[]],
      true
    >;
    permissionLevel: AuthTextColumn<
      "interface_principal_grants",
      "permission_level",
      true,
      false,
      "admin" | "trusted",
      ["admin", "trusted"]
    >;
    source: AuthTextColumn<
      "interface_principal_grants",
      "source",
      true,
      false,
      "config" | "admin",
      ["config", "admin"]
    >;
    createdAt: AuthIntegerColumn<
      "interface_principal_grants",
      "created_at",
      true
    >;
    updatedAt: AuthIntegerColumn<
      "interface_principal_grants",
      "updated_at",
      true
    >;
    revokedAt: AuthIntegerColumn<
      "interface_principal_grants",
      "revoked_at",
      false
    >;
  }
>;

export const interfacePrincipalGrants: InterfacePrincipalGrantsTable =
  sqliteTable(
    "interface_principal_grants",
    {
      id: text("id").primaryKey(),
      interfaceType: text("interface_type").notNull(),
      principalKeyHash: text("principal_key_hash").notNull(),
      label: text("label").notNull().default("Unnamed principal"),
      permissionLevel: text("permission_level", {
        enum: ["admin", "trusted"],
      }).notNull(),
      source: text("source", { enum: ["config", "admin"] }).notNull(),
      createdAt: integer("created_at").notNull(),
      updatedAt: integer("updated_at").notNull(),
      revokedAt: integer("revoked_at"),
    },
    (table) => ({
      activePrincipalIdx: uniqueIndex(
        "idx_interface_principal_grants_active_principal",
      )
        .on(table.interfaceType, table.principalKeyHash)
        .where(sql`revoked_at IS NULL`),
      permissionLevelCheck: check(
        "interface_principal_grants_permission_level_check",
        sql`${table.permissionLevel} IN ('admin', 'trusted')`,
      ),
      sourceCheck: check(
        "interface_principal_grants_source_check",
        sql`${table.source} IN ('config', 'admin')`,
      ),
    }),
  );

export type InterfaceAnchorBindingsTable = AuthTable<
  "interface_anchor_bindings",
  {
    id: AuthTextColumn<"interface_anchor_bindings", "id", true, true>;
    interfaceType: AuthTextColumn<
      "interface_anchor_bindings",
      "interface_type",
      true
    >;
    principalKeyHash: AuthTextColumn<
      "interface_anchor_bindings",
      "principal_key_hash",
      true
    >;
    source: AuthTextColumn<
      "interface_anchor_bindings",
      "source",
      true,
      false,
      "config" | "admin",
      ["config", "admin"]
    >;
    createdAt: AuthIntegerColumn<
      "interface_anchor_bindings",
      "created_at",
      true
    >;
    updatedAt: AuthIntegerColumn<
      "interface_anchor_bindings",
      "updated_at",
      true
    >;
    revokedAt: AuthIntegerColumn<
      "interface_anchor_bindings",
      "revoked_at",
      false
    >;
  }
>;

export const interfaceAnchorBindings: InterfaceAnchorBindingsTable =
  sqliteTable(
    "interface_anchor_bindings",
    {
      id: text("id").primaryKey(),
      interfaceType: text("interface_type").notNull(),
      principalKeyHash: text("principal_key_hash").notNull(),
      source: text("source", { enum: ["config", "admin"] }).notNull(),
      createdAt: integer("created_at").notNull(),
      updatedAt: integer("updated_at").notNull(),
      revokedAt: integer("revoked_at"),
    },
    (table) => ({
      activePrincipalIdx: uniqueIndex(
        "idx_interface_anchor_bindings_active_principal",
      )
        .on(table.interfaceType, table.principalKeyHash)
        .where(sql`revoked_at IS NULL`),
      sourceCheck: check(
        "interface_anchor_bindings_source_check",
        sql`${table.source} IN ('config', 'admin')`,
      ),
    }),
  );

export type AuthAccessSeedStateTable = AuthTable<
  "auth_access_seed_state",
  {
    id: AuthTextColumn<"auth_access_seed_state", "id", true, true>;
    seededAt: AuthIntegerColumn<"auth_access_seed_state", "seeded_at", true>;
    updatedAt: AuthIntegerColumn<"auth_access_seed_state", "updated_at", true>;
  }
>;

export const authAccessSeedState: AuthAccessSeedStateTable = sqliteTable(
  "auth_access_seed_state",
  {
    id: text("id").primaryKey(),
    seededAt: integer("seeded_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => ({
    singletonCheck: check(
      "auth_access_seed_state_singleton_check",
      sql`${table.id} = 'config'`,
    ),
  }),
);

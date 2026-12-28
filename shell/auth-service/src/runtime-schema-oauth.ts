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
  AuthIntegerColumn,
  AuthTable,
  AuthTextColumn,
} from "./runtime-schema-columns";

import { authUsers } from "./runtime-schema-identity";

export type OauthClientsTable = AuthTable<
  "oauth_clients",
  {
    clientId: AuthTextColumn<"oauth_clients", "client_id", true, true>;
    secretHash: AuthTextColumn<"oauth_clients", "secret_hash", false>;
    metadataJson: AuthTextColumn<"oauth_clients", "metadata_json", true>;
    createdAt: AuthIntegerColumn<"oauth_clients", "created_at", true>;
    updatedAt: AuthIntegerColumn<"oauth_clients", "updated_at", true>;
  }
>;

export const oauthClients: OauthClientsTable = sqliteTable("oauth_clients", {
  clientId: text("client_id").primaryKey(),
  secretHash: text("secret_hash"),
  metadataJson: text("metadata_json").notNull(),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

export type OauthAuthCodesTable = AuthTable<
  "oauth_auth_codes",
  {
    codeHash: AuthTextColumn<"oauth_auth_codes", "code_hash", true, true>;
    clientId: AuthTextColumn<"oauth_auth_codes", "client_id", true>;
    userId: AuthTextColumn<"oauth_auth_codes", "user_id", true>;
    redirectUri: AuthTextColumn<"oauth_auth_codes", "redirect_uri", true>;
    pkceChallenge: AuthTextColumn<"oauth_auth_codes", "pkce_challenge", true>;
    scope: AuthTextColumn<"oauth_auth_codes", "scope", true>;
    nonce: AuthTextColumn<"oauth_auth_codes", "nonce", false>;
    sessionId: AuthTextColumn<"oauth_auth_codes", "session_id", false>;
    expiresAt: AuthIntegerColumn<"oauth_auth_codes", "expires_at", true>;
    consumedAt: AuthIntegerColumn<"oauth_auth_codes", "consumed_at", false>;
    createdAt: AuthIntegerColumn<"oauth_auth_codes", "created_at", true>;
  }
>;

export const oauthAuthCodes: OauthAuthCodesTable = sqliteTable(
  "oauth_auth_codes",
  {
    codeHash: text("code_hash").primaryKey(),
    clientId: text("client_id")
      .notNull()
      .references(() => oauthClients.clientId, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    redirectUri: text("redirect_uri").notNull(),
    pkceChallenge: text("pkce_challenge").notNull(),
    scope: text("scope").notNull(),
    nonce: text("nonce"),
    /** The session that approved it. Null when the brain itself did. */
    sessionId: text("session_id"),
    expiresAt: integer("expires_at").notNull(),
    consumedAt: integer("consumed_at"),
    createdAt: integer("created_at").notNull(),
  },
  (table) => ({
    clientIdIdx: index("idx_oauth_auth_codes_client_id").on(table.clientId),
  }),
);

export type OauthRefreshTokensTable = AuthTable<
  "oauth_refresh_tokens",
  {
    tokenHash: AuthTextColumn<"oauth_refresh_tokens", "token_hash", true, true>;
    clientId: AuthTextColumn<"oauth_refresh_tokens", "client_id", true>;
    userId: AuthTextColumn<"oauth_refresh_tokens", "user_id", true>;
    scope: AuthTextColumn<"oauth_refresh_tokens", "scope", true>;
    expiresAt: AuthIntegerColumn<"oauth_refresh_tokens", "expires_at", true>;
    revokedAt: AuthIntegerColumn<"oauth_refresh_tokens", "revoked_at", false>;
    replacedByHash: AuthTextColumn<
      "oauth_refresh_tokens",
      "replaced_by_hash",
      false
    >;
    createdAt: AuthIntegerColumn<"oauth_refresh_tokens", "created_at", true>;
  }
>;

export const oauthRefreshTokens: OauthRefreshTokensTable = sqliteTable(
  "oauth_refresh_tokens",
  {
    tokenHash: text("token_hash").primaryKey(),
    clientId: text("client_id")
      .notNull()
      .references(() => oauthClients.clientId, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    scope: text("scope").notNull(),
    expiresAt: integer("expires_at").notNull(),
    revokedAt: integer("revoked_at"),
    replacedByHash: text("replaced_by_hash"),
    createdAt: integer("created_at").notNull(),
  },
  (table) => ({
    userIdIdx: index("idx_oauth_refresh_tokens_user_id").on(table.userId),
  }),
);

export type OauthSigningKeysTable = AuthTable<
  "oauth_signing_keys",
  {
    kid: AuthTextColumn<"oauth_signing_keys", "kid", true, true>;
    purpose: AuthTextColumn<
      "oauth_signing_keys",
      "purpose",
      true,
      false,
      "oauth" | "a2a",
      ["oauth", "a2a"]
    >;
    privateJwk: AuthTextColumn<"oauth_signing_keys", "private_jwk", true>;
    status: AuthTextColumn<
      "oauth_signing_keys",
      "status",
      true,
      false,
      "active" | "retired",
      ["active", "retired"]
    >;
    createdAt: AuthIntegerColumn<"oauth_signing_keys", "created_at", true>;
    retiredAt: AuthIntegerColumn<"oauth_signing_keys", "retired_at", false>;
  }
>;

export const oauthSigningKeys: OauthSigningKeysTable = sqliteTable(
  "oauth_signing_keys",
  {
    kid: text("kid").primaryKey(),
    purpose: text("purpose", { enum: ["oauth", "a2a"] }).notNull(),
    privateJwk: text("private_jwk").notNull(),
    status: text("status", { enum: ["active", "retired"] }).notNull(),
    createdAt: integer("created_at").notNull(),
    retiredAt: integer("retired_at"),
  },
  (table) => ({
    activePurposeIdx: uniqueIndex("idx_oauth_signing_keys_active_purpose")
      .on(table.purpose)
      .where(sql`status = 'active'`),
    purposeCheck: check(
      "oauth_signing_keys_purpose_check",
      sql`${table.purpose} IN ('oauth', 'a2a')`,
    ),
    statusCheck: check(
      "oauth_signing_keys_status_check",
      sql`${table.status} IN ('active', 'retired')`,
    ),
  }),
);

/**
 * Sign-ins a person approved for another brain: their approval of a client
 * that asked only to sign them in, remembered so the next sign-in through
 * this brain needs none. They see and remove each on their Account page.
 */
export type OauthSignInApprovalsTable = AuthTable<
  "oauth_sign_in_approvals",
  {
    userId: AuthTextColumn<"oauth_sign_in_approvals", "user_id", true>;
    clientId: AuthTextColumn<"oauth_sign_in_approvals", "client_id", true>;
    approvedAt: AuthIntegerColumn<
      "oauth_sign_in_approvals",
      "approved_at",
      true
    >;
  }
>;

export const oauthSignInApprovals: OauthSignInApprovalsTable = sqliteTable(
  "oauth_sign_in_approvals",
  {
    userId: text("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    // Not a reference: the client's row may be pruned and fetched again.
    clientId: text("client_id").notNull(),
    approvedAt: integer("approved_at").notNull(),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.userId, table.clientId] }),
  }),
);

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

import { authIdentities, authUsers } from "./runtime-schema-identity";

export type PasskeyCredentialsTable = AuthTable<
  "passkey_credentials",
  {
    id: AuthTextColumn<"passkey_credentials", "id", true, true>;
    userId: AuthTextColumn<"passkey_credentials", "user_id", true>;
    publicKey: AuthTextColumn<"passkey_credentials", "public_key", true>;
    counter: AuthIntegerColumn<"passkey_credentials", "counter", true>;
    name: AuthTextColumn<"passkey_credentials", "name", false>;
    transportsJson: AuthTextColumn<
      "passkey_credentials",
      "transports_json",
      false
    >;
    credentialDeviceType: AuthTextColumn<
      "passkey_credentials",
      "credential_device_type",
      false
    >;
    credentialBackedUp: AuthBooleanColumn<
      "passkey_credentials",
      "credential_backed_up",
      true
    >;
    createdAt: AuthIntegerColumn<"passkey_credentials", "created_at", true>;
    updatedAt: AuthIntegerColumn<"passkey_credentials", "updated_at", true>;
    revokedAt: AuthIntegerColumn<"passkey_credentials", "revoked_at", false>;
  }
>;

export const passkeyCredentials: PasskeyCredentialsTable = sqliteTable(
  "passkey_credentials",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    publicKey: text("public_key").notNull(),
    counter: integer("counter").notNull(),
    /** What its owner called it; null until they name it. */
    name: text("name"),
    transportsJson: text("transports_json"),
    credentialDeviceType: text("credential_device_type"),
    credentialBackedUp: integer("credential_backed_up", {
      mode: "boolean",
    }).notNull(),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
    revokedAt: integer("revoked_at"),
  },
  (table) => ({
    userIdIdx: index("idx_passkey_credentials_user_id").on(table.userId),
  }),
);

export type WebauthnChallengesTable = AuthTable<
  "webauthn_challenges",
  {
    challengeHash: AuthTextColumn<
      "webauthn_challenges",
      "challenge_hash",
      true,
      true
    >;
    userId: AuthTextColumn<"webauthn_challenges", "user_id", false>;
    kind: AuthTextColumn<
      "webauthn_challenges",
      "kind",
      true,
      false,
      "registration" | "authentication",
      ["registration", "authentication"]
    >;
    expiresAt: AuthIntegerColumn<"webauthn_challenges", "expires_at", true>;
    consumedAt: AuthIntegerColumn<"webauthn_challenges", "consumed_at", false>;
    createdAt: AuthIntegerColumn<"webauthn_challenges", "created_at", true>;
  }
>;

export const webauthnChallenges: WebauthnChallengesTable = sqliteTable(
  "webauthn_challenges",
  {
    challengeHash: text("challenge_hash").primaryKey(),
    userId: text("user_id").references(() => authUsers.id, {
      onDelete: "cascade",
    }),
    kind: text("kind", { enum: ["registration", "authentication"] }).notNull(),
    expiresAt: integer("expires_at").notNull(),
    consumedAt: integer("consumed_at"),
    createdAt: integer("created_at").notNull(),
  },
  (table) => ({
    userIdIdx: index("idx_webauthn_challenges_user_id").on(table.userId),
    kindCheck: check(
      "webauthn_challenges_kind_check",
      sql`${table.kind} IN ('registration', 'authentication')`,
    ),
  }),
);

export type AuthSessionsTable = AuthTable<
  "auth_sessions",
  {
    tokenHash: AuthTextColumn<"auth_sessions", "token_hash", true, true>;
    userId: AuthTextColumn<"auth_sessions", "user_id", true>;
    expiresAt: AuthIntegerColumn<"auth_sessions", "expires_at", true>;
    revokedAt: AuthIntegerColumn<"auth_sessions", "revoked_at", false>;
    createdAt: AuthIntegerColumn<"auth_sessions", "created_at", true>;
    device: AuthTextColumn<"auth_sessions", "device", false>;
    notificationDevice: AuthTextColumn<
      "auth_sessions",
      "notification_device",
      false
    >;
    notificationUntil: AuthIntegerColumn<
      "auth_sessions",
      "notification_until",
      false
    >;
  }
>;

export const authSessions: AuthSessionsTable = sqliteTable(
  "auth_sessions",
  {
    tokenHash: text("token_hash").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    expiresAt: integer("expires_at").notNull(),
    revokedAt: integer("revoked_at"),
    createdAt: integer("created_at").notNull(),
    /** A short browser-and-system name, e.g. "Firefox on macOS"; never the raw User-Agent. */
    device: text("device"),
    /** Hash of a non-login cookie. Only an explicit opt-in creates a binding. */
    notificationDevice: text("notification_device"),
    notificationUntil: integer("notification_until"),
  },
  (table) => ({
    userIdIdx: index("idx_auth_sessions_user_id").on(table.userId),
    notificationDeviceIdx: uniqueIndex(
      "idx_auth_sessions_notification_device",
    ).on(table.notificationDevice),
  }),
);

export type AuthAppPasswordsTable = AuthTable<
  "auth_app_passwords",
  {
    id: AuthTextColumn<"auth_app_passwords", "id", true, true>;
    userId: AuthTextColumn<"auth_app_passwords", "user_id", true>;
    label: AuthTextColumn<"auth_app_passwords", "label", true>;
    access: AuthTextColumn<
      "auth_app_passwords",
      "access",
      true,
      false,
      "read" | "write",
      ["read", "write"]
    >;
    secretHash: AuthTextColumn<"auth_app_passwords", "secret_hash", true>;
    createdAt: AuthIntegerColumn<"auth_app_passwords", "created_at", true>;
    expiresAt: AuthIntegerColumn<"auth_app_passwords", "expires_at", true>;
    lastUsedAt: AuthIntegerColumn<"auth_app_passwords", "last_used_at", false>;
    revokedAt: AuthIntegerColumn<"auth_app_passwords", "revoked_at", false>;
  }
>;

/**
 * A long-lived username and password a person creates for a client that can
 * only send HTTP Basic credentials, such as a WebDAV mount. Only the hash of
 * the password is kept.
 */
export const authAppPasswords: AuthAppPasswordsTable = sqliteTable(
  "auth_app_passwords",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    label: text("label").notNull(),
    access: text("access", { enum: ["read", "write"] }).notNull(),
    secretHash: text("secret_hash").notNull(),
    createdAt: integer("created_at").notNull(),
    expiresAt: integer("expires_at").notNull(),
    lastUsedAt: integer("last_used_at"),
    revokedAt: integer("revoked_at"),
  },
  (table) => ({
    userIdIdx: index("idx_auth_app_passwords_user_id").on(table.userId),
    accessCheck: check(
      "auth_app_passwords_access_check",
      sql`${table.access} IN ('read', 'write')`,
    ),
  }),
);

export type SetupTokensTable = AuthTable<
  "setup_tokens",
  {
    tokenHash: AuthTextColumn<"setup_tokens", "token_hash", true, true>;
    purpose: AuthTextColumn<"setup_tokens", "purpose", true>;
    targetUserId: AuthTextColumn<"setup_tokens", "target_user_id", false>;
    deliveryClaimId: AuthTextColumn<"setup_tokens", "delivery_claim_id", false>;
    expiresAt: AuthIntegerColumn<"setup_tokens", "expires_at", true>;
    consumedAt: AuthIntegerColumn<"setup_tokens", "consumed_at", false>;
    deliveryKeyHash: AuthTextColumn<"setup_tokens", "delivery_key_hash", false>;
    operatorIssued: AuthBooleanColumn<
      "setup_tokens",
      "operator_issued",
      true,
      true
    >;
    mailingTo: AuthTextColumn<"setup_tokens", "mailing_to", false>;
    createdAt: AuthIntegerColumn<"setup_tokens", "created_at", true>;
  }
>;

export const setupTokens: SetupTokensTable = sqliteTable(
  "setup_tokens",
  {
    tokenHash: text("token_hash").primaryKey(),
    purpose: text("purpose").notNull(),
    targetUserId: text("target_user_id").references(() => authUsers.id, {
      onDelete: "cascade",
    }),
    deliveryClaimId: text("delivery_claim_id").references(
      () => authIdentities.id,
      { onDelete: "cascade" },
    ),
    expiresAt: integer("expires_at").notNull(),
    consumedAt: integer("consumed_at"),
    deliveryKeyHash: text("delivery_key_hash"),
    /** Made by the operator at the machine, not by the brain or an admin. */
    operatorIssued: integer("operator_issued", { mode: "boolean" })
      .notNull()
      .default(false),
    /**
     * The hash of the address its mail was handed over for. Set before the
     * mail leaves, so a link that may have arrived is known by it even when
     * no delivery was recorded.
     */
    mailingTo: text("mailing_to"),
    createdAt: integer("created_at").notNull(),
  },
  (table) => ({
    targetUserIdIdx: index("idx_setup_tokens_target_user_id").on(
      table.targetUserId,
    ),
    deliveryClaimIdIdx: index("idx_setup_tokens_delivery_claim_id").on(
      table.deliveryClaimId,
    ),
    deliveryRequiresTargetCheck: check(
      "setup_tokens_delivery_requires_target_check",
      sql`${table.deliveryClaimId} IS NULL OR ${table.targetUserId} IS NOT NULL`,
    ),
  }),
);

export type SetupTokenDeliveriesTable = AuthTable<
  "setup_token_deliveries",
  {
    tokenHash: AuthTextColumn<"setup_token_deliveries", "token_hash", true>;
    recipientHash: AuthTextColumn<
      "setup_token_deliveries",
      "recipient_hash",
      true
    >;
    deliveredAt: AuthIntegerColumn<
      "setup_token_deliveries",
      "delivered_at",
      true
    >;
    deliveryId: AuthTextColumn<"setup_token_deliveries", "delivery_id", false>;
  }
>;

export const setupTokenDeliveries: SetupTokenDeliveriesTable = sqliteTable(
  "setup_token_deliveries",
  {
    tokenHash: text("token_hash")
      .notNull()
      .references(() => setupTokens.tokenHash, { onDelete: "cascade" }),
    recipientHash: text("recipient_hash").notNull(),
    deliveredAt: integer("delivered_at").notNull(),
    deliveryId: text("delivery_id"),
  },
  (table) => ({
    primaryKey: primaryKey({
      columns: [table.tokenHash, table.recipientHash],
    }),
    tokenHashIdx: index("idx_setup_token_deliveries_token_hash").on(
      table.tokenHash,
    ),
  }),
);

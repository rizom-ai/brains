export type {
  AuthIntegerColumn,
  AuthTable,
  AuthTextColumn,
} from "./runtime-schema-columns";
export * from "./runtime-schema-identity";
export * from "./runtime-schema-credentials";
export * from "./runtime-schema-oauth";
export * from "./runtime-schema-account";
export * from "./runtime-schema-sharing";
import {
  type AuthPeopleTable,
  authPeople,
  type AuthBrainAnchorTable,
  authBrainAnchor,
  type AuthUsersTable,
  authUsers,
  type AuthRetiredUsernamesTable,
  authRetiredUsernames,
  type PersonIdentityClaimsTable,
  authIdentities,
  type AuthIdentityEvidenceTable,
  authIdentityEvidence,
  type PersonExternalPeersTable,
  personExternalPeers,
  type InterfacePrincipalGrantsTable,
  interfacePrincipalGrants,
  type InterfaceAnchorBindingsTable,
  interfaceAnchorBindings,
  type AuthAccessSeedStateTable,
  authAccessSeedState,
} from "./runtime-schema-identity";
import {
  type PasskeyCredentialsTable,
  passkeyCredentials,
  type WebauthnChallengesTable,
  webauthnChallenges,
  type AuthSessionsTable,
  authSessions,
  type AuthAppPasswordsTable,
  authAppPasswords,
  type SetupTokensTable,
  setupTokens,
  type SetupTokenDeliveriesTable,
  setupTokenDeliveries,
} from "./runtime-schema-credentials";
import {
  type OauthClientsTable,
  oauthClients,
  type OauthAuthCodesTable,
  oauthAuthCodes,
  type OauthRefreshTokensTable,
  oauthRefreshTokens,
  type OauthSigningKeysTable,
  oauthSigningKeys,
} from "./runtime-schema-oauth";
import {
  type AuthAccountPluginSettingsTable,
  authAccountPluginSettings,
  type AuthAuditEventsTable,
  authAuditEvents,
} from "./runtime-schema-account";
import {
  type A2aPeerTrustTable,
  a2aPeerTrust,
  type EntityReadGrantsTable,
  entityReadGrants,
  type EntityGrantReceiptsTable,
  entityGrantReceipts,
  type AuthPeopleGroupsTable,
  authPeopleGroups,
  type AuthPeopleGroupMembersTable,
  authPeopleGroupMembers,
  type EntityGroupReadGrantsTable,
  entityGroupReadGrants,
} from "./runtime-schema-sharing";

export const authRuntimeSchema: {
  entityReadGrants: EntityReadGrantsTable;
  entityGrantReceipts: EntityGrantReceiptsTable;
  authPeopleGroups: AuthPeopleGroupsTable;
  authPeopleGroupMembers: AuthPeopleGroupMembersTable;
  entityGroupReadGrants: EntityGroupReadGrantsTable;
  a2aPeerTrust: A2aPeerTrustTable;
  authAccessSeedState: AuthAccessSeedStateTable;
  authAccountPluginSettings: AuthAccountPluginSettingsTable;
  authAppPasswords: AuthAppPasswordsTable;
  authAuditEvents: AuthAuditEventsTable;
  authBrainAnchor: AuthBrainAnchorTable;
  authIdentities: PersonIdentityClaimsTable;
  authIdentityEvidence: AuthIdentityEvidenceTable;
  authPeople: AuthPeopleTable;
  authRetiredUsernames: AuthRetiredUsernamesTable;
  authUsers: AuthUsersTable;
  interfaceAnchorBindings: InterfaceAnchorBindingsTable;
  interfacePrincipalGrants: InterfacePrincipalGrantsTable;
  oauthAuthCodes: OauthAuthCodesTable;
  oauthClients: OauthClientsTable;
  oauthRefreshTokens: OauthRefreshTokensTable;
  oauthSigningKeys: OauthSigningKeysTable;
  authSessions: AuthSessionsTable;
  passkeyCredentials: PasskeyCredentialsTable;
  personExternalPeers: PersonExternalPeersTable;
  setupTokenDeliveries: SetupTokenDeliveriesTable;
  setupTokens: SetupTokensTable;
  webauthnChallenges: WebauthnChallengesTable;
} = {
  entityReadGrants,
  entityGrantReceipts,
  authPeopleGroups,
  authPeopleGroupMembers,
  entityGroupReadGrants,
  a2aPeerTrust,
  authAccessSeedState,
  authAccountPluginSettings,
  authAppPasswords,
  authAuditEvents,
  authBrainAnchor,
  authIdentities,
  authIdentityEvidence,
  authPeople,
  authRetiredUsernames,
  authUsers,
  interfaceAnchorBindings,
  interfacePrincipalGrants,
  oauthAuthCodes,
  oauthClients,
  oauthRefreshTokens,
  oauthSigningKeys,
  authSessions,
  passkeyCredentials,
  personExternalPeers,
  setupTokenDeliveries,
  setupTokens,
  webauthnChallenges,
};

export type PersonExternalPeer = typeof personExternalPeers.$inferSelect;
export type InsertPersonExternalPeer = typeof personExternalPeers.$inferInsert;
export type InterfacePrincipalGrant =
  typeof interfacePrincipalGrants.$inferSelect;
export type InterfaceAnchorBinding =
  typeof interfaceAnchorBindings.$inferSelect;
export type AuthBrainAnchor = typeof authBrainAnchor.$inferSelect;
export type InsertAuthBrainAnchor = typeof authBrainAnchor.$inferInsert;
export type AuthPerson = typeof authPeople.$inferSelect;
export type InsertAuthPerson = typeof authPeople.$inferInsert;
export type AuthUser = typeof authUsers.$inferSelect;
export type InsertAuthUser = typeof authUsers.$inferInsert;
export type AuthIdentity = typeof authIdentities.$inferSelect;
export type InsertAuthIdentity = typeof authIdentities.$inferInsert;
export type AuthIdentityEvidence = typeof authIdentityEvidence.$inferSelect;
export type InsertAuthIdentityEvidence =
  typeof authIdentityEvidence.$inferInsert;

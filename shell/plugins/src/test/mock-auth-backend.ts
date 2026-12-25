import type { AuthBackend } from "../contracts/auth";

function unstubbed(method: string): () => Promise<never> {
  return () =>
    Promise.reject(new Error(`AuthBackend.${method} is not stubbed`));
}

/** An auth backend whose methods reject until a test stubs the ones it uses. */
export function createMockAuthBackend(
  overrides: Partial<AuthBackend> = {},
): AuthBackend {
  return {
    getIssuer: () => "https://brain.example",
    resolveSession: unstubbed("resolveSession"),
    authorizePreview: unstubbed("authorizePreview"),
    notificationDevice: unstubbed("notificationDevice"),
    resolveNotificationOwner: unstubbed("resolveNotificationOwner"),
    createAuthLoginResponse: () =>
      new Response("Authentication required", { status: 401 }),
    resolveBearerGrant: unstubbed("resolveBearerGrant"),
    resolveAppPassword: unstubbed("resolveAppPassword"),
    resolveIdentityAccess: unstubbed("resolveIdentityAccess"),
    entityReadGrants: {
      forPerson: unstubbed("forPerson"),
      forGroup: unstubbed("forGroup"),
      shareWithGroup: unstubbed("shareWithGroup"),
      keepForGroup: unstubbed("keepForGroup"),
      readers: unstubbed("readers"),
      audience: unstubbed("audience"),
      apply: unstubbed("apply"),
    },
    peopleGroups: {
      list: unstubbed("peopleGroups.list"),
      apply: unstubbed("peopleGroups.apply"),
    },
    listUsers: unstubbed("listUsers"),
    listAdminUsers: unstubbed("listAdminUsers"),
    getBrainAnchor: unstubbed("getBrainAnchor"),
    listInvitationChannels: unstubbed("listInvitationChannels"),
    updateUserRole: unstubbed("updateUserRole"),
    updateUserStatus: unstubbed("updateUserStatus"),
    deleteSuspendedUser: unstubbed("deleteSuspendedUser"),
    attachIdentity: unstubbed("attachIdentity"),
    detachIdentity: unstubbed("detachIdentity"),
    detachOwnIdentity: unstubbed("detachOwnIdentity"),
    listUserIdentities: unstubbed("listUserIdentities"),
    revokePasskey: unstubbed("revokePasskey"),
    startPasskeyRegistrationForUser: unstubbed(
      "startPasskeyRegistrationForUser",
    ),
    revokeUserSessionsAndRefreshTokens: unstubbed(
      "revokeUserSessionsAndRefreshTokens",
    ),
    createInvitation: unstubbed("createInvitation"),
    resendInvitation: unstubbed("resendInvitation"),
    cancelInvitation: unstubbed("cancelInvitation"),
    confirmManualInvitationDelivery: unstubbed(
      "confirmManualInvitationDelivery",
    ),
    inviteExternalPeerPerson: unstubbed("inviteExternalPeerPerson"),
    linkExternalPeer: unstubbed("linkExternalPeer"),
    unlinkExternalPeer: unstubbed("unlinkExternalPeer"),
    recordAuditEvent: unstubbed("recordAuditEvent"),
    queryAuditEvents: unstubbed("queryAuditEvents"),
    getA2APeerTrust: unstubbed("getA2APeerTrust"),
    listA2APeerTrust: unstubbed("listA2APeerTrust"),
    grantA2APeerTrust: unstubbed("grantA2APeerTrust"),
    revokeA2APeerTrust: unstubbed("revokeA2APeerTrust"),
    getA2ASigningKey: unstubbed("getA2ASigningKey"),
    provisionOAuthClient: unstubbed("provisionOAuthClient"),
    authorizeForUser: unstubbed("authorizeForUser"),
    ...overrides,
  };
}

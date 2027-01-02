import type {
  A2APeerTrustRecord,
  A2ASigningKey,
  AppendAuthAuditEventInput,
  AssignableMember,
  AuthAppPasswordGrant,
  AttachAuthIdentityInput,
  AuthIdentityDetail,
  AuthAdminRole,
  AuthAdminStatus,
  AuthAdminUserSummary,
  AuthAuditEvent,
  AuthAuditQuery,
  AuthAuditQueryResult,
  AuthBearerGrant,
  AuthBrainAnchorSummary,
  AuthIdentityAccessResolution,
  AuthInvitationAccess,
  AuthInvitationChannelSummary,
  AuthInvitationSummary,
  AuthMutationContext,
  AuthPrincipal,
  EntityReadGrantAccess,
  PeopleGroupAccess,
  CreateInvitationRequest,
  GrantA2APeerTrustInput,
  ProvisionOAuthClientInput,
  LinkExternalPeerRequest,
  ResolveAuthIdentityInput,
  UnlinkExternalPeerRequest,
  UserPasskeyRegistration,
} from "@brains/contracts";

/**
 * The brain's people, sessions, audit log and A2A trust, as auth-service
 * serves them to plugins. Mutations take the acting user for audit attribution.
 */
export interface AuthBackend {
  getIssuer(): string;
  resolveSession(request: Request): Promise<AuthPrincipal | undefined>;
  /** Only null admits the request to the private preview. */
  authorizePreview(request: Request): Promise<Response | null>;
  /** A device can receive reminders but can never authorize a request. */
  notificationDevice(
    request: Request,
    userId: string,
    action: "status" | "enable" | "disable",
  ): Promise<{ deviceId: string | null; cookie?: string } | undefined>;
  resolveNotificationOwner(
    userId: string,
    deviceId: string,
  ): Promise<AuthPrincipal | undefined>;
  createAuthLoginResponse(request: Request): Response;
  resolveBearerGrant(request: Request): Promise<AuthBearerGrant | undefined>;
  /**
   * The person behind a request's HTTP Basic app password, for a route whose
   * clients cannot sign in any other way. Only that route calls this: an app
   * password is never a session or a bearer token.
   */
  resolveAppPassword(
    request: Request,
  ): Promise<AuthAppPasswordGrant | undefined>;
  resolveIdentityAccess(
    input: ResolveAuthIdentityInput,
  ): Promise<AuthIdentityAccessResolution>;

  readonly entityReadGrants: EntityReadGrantAccess;
  readonly peopleGroups: PeopleGroupAccess;
  listUsers(): Promise<AuthPrincipal[]>;
  listAdminUsers(): Promise<AuthAdminUserSummary[]>;
  getBrainAnchor(): Promise<AuthBrainAnchorSummary>;
  listInvitationChannels(): Promise<AuthInvitationChannelSummary[]>;
  updateUserRole(
    userId: string,
    role: AuthAdminRole,
    context?: AuthMutationContext,
  ): Promise<AuthPrincipal>;
  updateUserStatus(
    userId: string,
    status: AuthAdminStatus,
    context?: AuthMutationContext,
  ): Promise<AuthPrincipal>;
  deleteSuspendedUser(
    userId: string,
    context?: AuthMutationContext,
  ): Promise<void>;
  attachIdentity(
    input: AttachAuthIdentityInput,
    context?: AuthMutationContext,
  ): Promise<unknown>;
  detachIdentity(
    identityId: string,
    context?: AuthMutationContext,
  ): Promise<unknown>;
  /** A person removes an identity of their own; their sessions stay. */
  detachOwnIdentity(input: {
    userId: string;
    identityId: string;
  }): Promise<void>;
  listUserIdentities(userId: string): Promise<AuthIdentityDetail[]>;
  revokePasskey(
    credentialId: string,
    context?: AuthMutationContext,
  ): Promise<void>;
  startPasskeyRegistrationForUser(
    userId: string,
    context?: AuthMutationContext,
  ): Promise<UserPasskeyRegistration>;
  revokeUserSessionsAndRefreshTokens(
    userId: string,
    context?: AuthMutationContext,
  ): Promise<{ sessions: number; refreshTokens: number }>;

  createInvitation(
    input: CreateInvitationRequest,
    context: AuthMutationContext,
  ): Promise<AuthInvitationAccess>;
  resendInvitation(
    invitationId: string,
    context: AuthMutationContext,
  ): Promise<AuthInvitationAccess>;
  cancelInvitation(
    invitationId: string,
    context: AuthMutationContext,
  ): Promise<AuthInvitationSummary>;
  confirmManualInvitationDelivery(
    invitationId: string,
    deliveryAttemptId: string,
    context: AuthMutationContext,
  ): Promise<AuthInvitationSummary>;
  linkExternalPeer(
    input: LinkExternalPeerRequest,
    context: AuthMutationContext,
  ): Promise<unknown>;
  unlinkExternalPeer(
    input: UnlinkExternalPeerRequest,
    context: AuthMutationContext,
  ): Promise<unknown>;

  recordAuditEvent(input: AppendAuthAuditEventInput): Promise<AuthAuditEvent>;
  queryAuditEvents(query: AuthAuditQuery): Promise<AuthAuditQueryResult>;

  getA2APeerTrust(domain: string): Promise<A2APeerTrustRecord | undefined>;
  listA2APeerTrust(): Promise<A2APeerTrustRecord[]>;
  grantA2APeerTrust(
    input: GrantA2APeerTrustInput,
    context?: AuthMutationContext,
  ): Promise<A2APeerTrustRecord>;
  revokeA2APeerTrust(
    domain: string,
    context?: AuthMutationContext,
  ): Promise<void>;
  getA2ASigningKey(): Promise<A2ASigningKey>;

  /**
   * Register or update a confidential OAuth client under an id and secret the
   * plugin chose, such as a homeserver that signs people in with the brain.
   */
  provisionOAuthClient(input: ProvisionOAuthClientInput): Promise<void>;

  /**
   * Sign one of the brain's people in to a provisioned client without a
   * browser: takes the authorize URL the client built and returns the
   * client's callback carrying a code. Refused for any other client.
   */
  authorizeForUser(input: {
    authorizeUrl: string;
    userId: string;
  }): Promise<string>;

  /**
   * Say which account a provisioned client signed a person in to. The brain
   * takes it for the one their username names, and a client whose accounts
   * outlive the brain's people can have given them another.
   */
  recordSignInAccount(input: {
    clientId: string;
    userId: string;
    account: string;
  }): Promise<void>;
}

/** Access to the brain's auth backend, when the brain runs one. */
export interface IAuthNamespace {
  /** The bound backend, or undefined when the brain runs without auth. */
  get(): AuthBackend | undefined;
  /** Bind the brain's one auth backend; the returned function unbinds it. */
  bindBackend(backend: AuthBackend): () => void;
  /** People work can be assigned to; empty without an auth backend. */
  listAssignableMembers(): Promise<AssignableMember[]>;
}

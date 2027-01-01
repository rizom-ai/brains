import { normalizeIssuer } from "@brains/plugins";
import type {
  A2APeerTrustRecord,
  AppendAuthAuditEventInput,
  AttachAuthIdentityInput,
  AuthAuditEvent,
  AuthAuditQuery,
  AuthAuditQueryResult,
  AuthAppPasswordGrant,
  AuthBearerGrant,
  AuthIdentityAccessResolution,
  AuthMutationContext,
  AuthPrincipal,
  EntityReadGrantAccess,
  PeopleGroupAccess,
  CreateInvitationRequest,
  GrantA2APeerTrustInput,
  LinkExternalPeerRequest,
  ResolveAuthIdentityInput,
  UnlinkExternalPeerRequest,
  UserPasskeyRegistration,
  VerifiedAccessToken,
} from "@brains/contracts";
import type { AuthBackend } from "@brains/plugins";
import type {
  A2ASigningKey,
  ProvisionOAuthClientInput,
} from "@brains/contracts";
import type {
  ActorRef,
  RuntimeInterfacePrincipalState,
} from "@brains/contracts";
import type {
  AccountSettingsRegistry,
  ChannelDeliveryProvider,
  ChannelDescriptor,
} from "@brains/plugins";
import type { Logger } from "@brains/utils/logger";
import { handleAuthAccountRequest } from "./account-endpoints";
import type {
  AuthAdministrationService,
  CreatedInvitationAccess,
} from "./administration-service";
import { handleAuthAdminRequest } from "./admin-endpoints";
import { adminOperations } from "./admin-operations";
import type {
  AuthAdminUserSummary,
  AuthIdentityProposalInput,
  AuthIdentityReconciliationResponse,
  AuthBrainAnchorSummary,
  AuthIdentityDetail,
  AuthInvitationChannelSummary,
  AuthInvitationSummary,
  AuthPasskeySummary,
  AuthSetupDeliveryInput,
} from "@brains/contracts";
import { AuthRequestRouter } from "./auth-request-router";
import { AuthRuntime } from "./auth-runtime";
import { AuthOperationScope } from "./auth-operation-scope";
import type { AuthIdentityRecord } from "./identity-store";

import type {
  ConfiguredInterfacePrincipals,
  ResolvedInterfacePrincipal,
} from "./interface-principal-store";
import type { PersonExternalPeer } from "./runtime-schema";
import type {
  AuthUserRole,
  AuthUserStatus,
  CreateAuthUserInput,
} from "./user-store";
import type {
  AuthSessionRecord,
  NotificationDevice,
  CreateAuthSessionOptions,
  CreateAuthSessionResult,
} from "./session-store";
import { absoluteUrl } from "./issuer";
import {
  PreviewLogin,
  previewAccess,
  type PreviewAccess,
} from "./preview-login";
import { unauthorizedHtmlResponse } from "./pages";
import type { PasskeySetupCoordinator } from "./passkey-setup-coordinator";
import type { AuthPrincipalService } from "./principal-service";
import type { PasskeySetupRequired } from "./setup-flow";
import type { HandedOutSetupLink } from "./setup-state-store";
import type {
  AuthorizationServerMetadata,
  JwksResponse,
  ProtectedResourceMetadata,
  RegisteredOAuthClient,
} from "./types";
import { getErrorMessage } from "@brains/utils/error";
import {
  authRuntimeOptions,
  type AuthServiceOptions,
} from "./auth-service-options";
import {
  authorizationServerMetadata,
  protectedResourceMetadata,
} from "./oauth-metadata";
import { invitationChannelSummaries } from "./invitation-channel-summaries";
import { SharingOperations } from "./sharing-operations";

export type { PasskeySetupRequired } from "./setup-flow";

export class AuthService implements AuthBackend {
  private readonly issuer: string;
  private readonly runtime: AuthRuntime;
  private readonly operations = new AuthOperationScope();
  private readonly requestRouter: AuthRequestRouter;
  private readonly previewLogin: PreviewLogin;
  private readonly getInvitationDeliveryProvider:
    ((channelType: string) => ChannelDeliveryProvider | undefined) | undefined;
  private readonly getChannelDescriptor:
    ((channelType: string) => ChannelDescriptor | undefined) | undefined;
  private readonly listChannelDescriptors:
    (() => ChannelDescriptor[]) | undefined;
  private readonly accountSettingsRegistry: AccountSettingsRegistry | undefined;
  private readonly logger: Logger | undefined;
  readonly entityReadGrants: EntityReadGrantAccess;
  readonly peopleGroups: PeopleGroupAccess;

  constructor(options: AuthServiceOptions) {
    this.issuer = normalizeIssuer(options.issuer);
    this.getInvitationDeliveryProvider = options.getInvitationDeliveryProvider;
    this.getChannelDescriptor = options.getChannelDescriptor;
    this.listChannelDescriptors = options.listChannelDescriptors;
    this.accountSettingsRegistry = options.accountSettingsRegistry;
    this.logger = options.logger;
    this.runtime = new AuthRuntime(
      authRuntimeOptions(options, this.issuer, (operation): Promise<void> =>
        this.operations.runBackground(operation),
      ),
    );
    const sharing = new SharingOperations({
      operations: this.operations,
      runtime: this.runtime,
      onPeopleGroupCreated: options.onPeopleGroupCreated,
    });
    this.entityReadGrants = sharing.entityReadGrants;
    this.peopleGroups = sharing.peopleGroups;
    this.previewLogin = new PreviewLogin({
      issuer: this.issuer,
      previewUrl: options.previewUrl,
      activeSession: async (
        request,
      ): Promise<
        { session: AuthSessionRecord; access: PreviewAccess } | undefined
      > => {
        const active = await this.runtime.resolveActiveSession(request);
        return (
          active && {
            session: active.session,
            access: previewAccess(active.user.role),
          }
        );
      },
      sessionAccess: async (id): Promise<PreviewAccess | undefined> => {
        const session = await this.runtime.sessionStore.getSessionById(id);
        const active = await this.runtime
          .getPrincipalService()
          .activeSession(session);
        return active && previewAccess(active.user.role);
      },
    });
    this.requestRouter = new AuthRequestRouter({
      previewLogin: this.previewLogin,
      setupFlow: this.runtime.setupFlow,
      oauthEndpoints: this.runtime.oauthEndpoints,
      webauthnEndpoints: this.runtime.webauthnEndpoints,
      brainSignIn: this.runtime.brainSignIn,
      handleAdminRequest: (request): Promise<Response> =>
        this.handleAdminRequest(request),
      handleAccountRequest: (request): Promise<Response> =>
        this.handleAccountRequest(request),
      revokeSession: async (request): Promise<void> => {
        await this.runtime.sessionStore.revokeSessionFromRequest(request);
      },
      getAuthorizationServerMetadata: (issuer): AuthorizationServerMetadata =>
        this.getAuthorizationServerMetadata(issuer),
      getProtectedResourceMetadata: (
        resource,
        issuer,
      ): ProtectedResourceMetadata =>
        this.getProtectedResourceMetadata(resource, issuer),
      getJwks: (): Promise<JwksResponse> => this.getJwks(),
    });
  }

  // An admitted operation on one of the services the runtime starts.
  private withAdministration<T>(
    run: (administration: AuthAdministrationService) => Promise<T>,
  ): Promise<T> {
    return this.operations.run(async () => {
      await this.runtime.ensureStarted();
      return run(this.runtime.getAdministrationService());
    });
  }

  private withPrincipals<T>(
    run: (principals: AuthPrincipalService) => Promise<T>,
  ): Promise<T> {
    return this.operations.run(async () => {
      await this.runtime.ensureStarted();
      return run(this.runtime.getPrincipalService());
    });
  }

  private withPasskeySetup<T>(
    run: (passkeySetup: PasskeySetupCoordinator) => Promise<T>,
  ): Promise<T> {
    return this.operations.run(async () => {
      await this.runtime.ensureStarted();
      return run(this.runtime.getPasskeySetupCoordinator());
    });
  }

  getIssuer(): string {
    return this.issuer;
  }

  initialize(): Promise<void> {
    return this.operations.run(() => this.runtime.initialize());
  }

  startInvitationDeliveryRecovery(): Promise<void> {
    return this.operations.run(() =>
      this.runtime.startInvitationDeliveryRecovery(),
    );
  }

  close(): Promise<void> {
    return this.operations.close(() => this.runtime.close());
  }

  async initializeConfiguredInterfacePrincipals(
    config: ConfiguredInterfacePrincipals,
  ): Promise<RuntimeInterfacePrincipalState> {
    return this.operations.run(async () => {
      await this.initialize();
      const store = this.runtime.getInterfacePrincipalStore();
      await store.seedConfigOnce(config);
      return store.listActiveState();
    });
  }

  async resolveInterfacePrincipal(
    interfaceType: string,
    subject: string,
  ): Promise<ResolvedInterfacePrincipal | undefined> {
    return this.operations.run(async () => {
      await this.initialize();
      return this.runtime
        .getInterfacePrincipalStore()
        .resolve(interfaceType, subject);
    });
  }

  getAccountSettingsBackend(): ReturnType<
    AuthRuntime["getAccountSettingsStore"]
  > {
    return this.runtime.getAccountSettingsStore();
  }

  hasPasskeyCredentials(): Promise<boolean> {
    return this.operations.run(() => this.runtime.hasPasskeyCredentials());
  }

  async revokePasskey(
    credentialId: string,
    context: AuthMutationContext = {},
  ): Promise<void> {
    return this.withAdministration((administration) =>
      administration.revokePasskey(credentialId, context),
    );
  }

  getJwks(): Promise<JwksResponse> {
    return this.operations.run(() => this.runtime.getJwks());
  }

  async getA2ASigningKey(): Promise<A2ASigningKey> {
    return this.operations.run(async () => {
      const privateJwk = await this.runtime.getA2APrivateJwk();
      return {
        privateJwk,
        keyId: absoluteUrl(
          this.issuer,
          `/.well-known/jwks.json#${privateJwk.kid}`,
        ),
      };
    });
  }

  async grantA2APeerTrust(
    input: GrantA2APeerTrustInput,
    context: AuthMutationContext = {},
  ): Promise<A2APeerTrustRecord> {
    return this.operations.run(async () => {
      await this.initialize();
      return this.runtime.peerTrustStore.grant(input, context);
    });
  }

  async getA2APeerTrust(
    domain: string,
  ): Promise<A2APeerTrustRecord | undefined> {
    return this.operations.run(async () => {
      await this.initialize();
      return this.runtime.peerTrustStore.get(domain);
    });
  }

  /** Every peer this brain has a grant for. */
  async listA2APeerTrust(): Promise<A2APeerTrustRecord[]> {
    return this.operations.run(async () => {
      await this.initialize();
      return this.runtime.peerTrustStore.list();
    });
  }

  async revokeA2APeerTrust(
    domain: string,
    context: AuthMutationContext = {},
  ): Promise<void> {
    return this.operations.run(async () => {
      await this.initialize();
      return this.runtime.peerTrustStore.revoke(domain, context);
    });
  }

  getAuthorizationServerMetadata(
    issuer: string = this.issuer,
  ): AuthorizationServerMetadata {
    return authorizationServerMetadata(issuer);
  }

  getProtectedResourceMetadata(
    resource: string,
    issuer: string = this.issuer,
  ): ProtectedResourceMetadata {
    return protectedResourceMetadata(resource, issuer);
  }

  async registerClient(input: unknown): Promise<RegisteredOAuthClient> {
    return this.operations.run(async () => {
      await this.initialize();
      return this.runtime.clientStore.registerClient(input);
    });
  }

  /** Register or update a plugin's confidential client; see the client store. */
  async provisionOAuthClient(input: ProvisionOAuthClientInput): Promise<void> {
    await this.operations.run(async () => {
      await this.initialize();
      await this.runtime.clientStore.provisionClient(input);
    });
  }

  /**
   * Sign one of the brain's people in to a client a plugin provisioned, such
   * as the brain's own homeserver, without the person at a browser. Takes the
   * authorize URL the client built and returns its callback with a code.
   * Only provisioned clients qualify: the plugin that owns one acts for the
   * brain, which could sign its people in there anyway.
   */
  async authorizeForUser(input: {
    authorizeUrl: string;
    userId: string;
  }): Promise<string> {
    return this.operations.run(async () => {
      await this.initialize();
      const url = new URL(input.authorizeUrl);
      const clientId = url.searchParams.get("client_id") ?? "";
      if (!(await this.runtime.clientStore.isProvisioned(clientId))) {
        throw new Error(`OAuth client ${clientId} is not provisioned`);
      }
      const user = await this.runtime
        .getUserStore()
        .ensureUsername(input.userId);
      if (user?.status !== "active") {
        throw new Error(`${input.userId} is not an active person`);
      }
      return this.runtime.oauthEndpoints.authorizeForSubject(
        url.searchParams,
        url.origin,
        user.id,
      );
    });
  }

  /** The account a provisioned client signed a person in to, by its name there. */
  async recordSignInAccount(input: {
    clientId: string;
    userId: string;
    account: string;
  }): Promise<void> {
    await this.operations.run(async () => {
      await this.initialize();
      await this.runtime.signInIdentities.recordSignInAccount(input);
    });
  }

  async getRegisteredClient(
    clientId: string,
  ): Promise<RegisteredOAuthClient | undefined> {
    return this.operations.run(async () => {
      await this.initialize();
      return this.runtime.clientStore.getClient(clientId);
    });
  }

  async createUser(
    input: CreateAuthUserInput,
    context: AuthMutationContext = {},
  ): Promise<AuthPrincipal> {
    return this.withAdministration((administration) =>
      administration.createUser(input, context),
    );
  }

  async cancelInvitation(
    invitationId: string,
    context: AuthMutationContext,
  ): Promise<AuthInvitationSummary> {
    return this.withAdministration((administration) =>
      administration.cancelInvitation(invitationId, context),
    );
  }

  async confirmManualInvitationDelivery(
    invitationId: string,
    deliveryAttemptId: string,
    context: AuthMutationContext,
  ): Promise<AuthInvitationSummary> {
    return this.withAdministration((administration) =>
      administration.confirmManualInvitationDelivery(
        invitationId,
        deliveryAttemptId,
        context,
      ),
    );
  }

  async createInvitation(
    input: CreateInvitationRequest,
    context: AuthMutationContext,
  ): Promise<CreatedInvitationAccess> {
    return this.withAdministration((administration) =>
      administration.createInvitation(input, context),
    );
  }

  async resendInvitation(
    invitationId: string,
    context: AuthMutationContext,
  ): Promise<CreatedInvitationAccess> {
    return this.withAdministration((administration) =>
      administration.resendInvitation(invitationId, context),
    );
  }

  async linkExternalPeer(
    input: LinkExternalPeerRequest,
    context: AuthMutationContext,
  ): Promise<PersonExternalPeer> {
    return this.withAdministration((administration) =>
      administration.linkExternalPeer(input, context),
    );
  }

  async unlinkExternalPeer(
    input: UnlinkExternalPeerRequest,
    context: AuthMutationContext,
  ): Promise<PersonExternalPeer> {
    return this.withAdministration((administration) =>
      administration.unlinkExternalPeer(input, context),
    );
  }

  async getBrainAnchor(): Promise<AuthBrainAnchorSummary> {
    return this.withAdministration((administration) =>
      administration.getBrainAnchor(),
    );
  }

  async listUsers(): Promise<AuthPrincipal[]> {
    return this.withAdministration((administration) =>
      administration.listUsers(),
    );
  }

  async listAdminUsers(): Promise<AuthAdminUserSummary[]> {
    return this.withAdministration((administration) =>
      administration.listAdminUsers(),
    );
  }

  async listInvitationChannels(): Promise<AuthInvitationChannelSummary[]> {
    return this.operations.run(async () => {
      await this.runtime.ensureStarted();
      const descriptors = this.listChannelDescriptors?.() ?? [];
      return invitationChannelSummaries(
        descriptors,
        this.getInvitationDeliveryProvider,
      );
    });
  }

  async reconcileIdentityProposals(
    claims: AuthIdentityProposalInput[],
  ): Promise<AuthIdentityReconciliationResponse> {
    return this.operations.run(async () => {
      await this.runtime.ensureStarted();
      return this.runtime.getIdentityReconciliationService().reconcile(claims);
    });
  }

  async listPersonExternalPeers(
    personId: string,
  ): Promise<PersonExternalPeer[]> {
    return this.withAdministration((administration) =>
      administration.listPersonExternalPeers(personId),
    );
  }

  async listUserIdentities(userId: string): Promise<AuthIdentityDetail[]> {
    return this.withAdministration((administration) =>
      administration.listUserIdentities(userId),
    );
  }

  async listUserPasskeys(userId: string): Promise<AuthPasskeySummary[]> {
    return this.withAdministration((administration) =>
      administration.listUserPasskeys(userId),
    );
  }

  async updateUserRole(
    userId: string,
    role: AuthUserRole,
    context: AuthMutationContext = {},
  ): Promise<AuthPrincipal> {
    return this.withAdministration((administration) =>
      administration.updateUserRole(userId, role, context),
    );
  }

  async updateUserStatus(
    userId: string,
    status: AuthUserStatus,
    context: AuthMutationContext = {},
  ): Promise<AuthPrincipal> {
    return this.withAdministration((administration) =>
      administration.updateUserStatus(userId, status, context),
    );
  }

  suspendUser(
    userId: string,
    context: AuthMutationContext = {},
  ): Promise<AuthPrincipal> {
    return this.updateUserStatus(userId, "suspended", context);
  }

  async deleteSuspendedUser(
    userId: string,
    context: AuthMutationContext = {},
  ): Promise<void> {
    return this.withAdministration((administration) =>
      administration.deleteSuspendedUser(userId, context),
    );
  }

  async revokeUserSessionsAndRefreshTokens(
    userId: string,
    context: AuthMutationContext = {},
  ): Promise<{ sessions: number; refreshTokens: number }> {
    return this.withAdministration((administration) =>
      administration.revokeUserGrants(userId, context),
    );
  }

  async attachIdentity(
    input: AttachAuthIdentityInput,
    context: AuthMutationContext = {},
  ): Promise<AuthIdentityRecord> {
    return this.operations.run(async () => {
      await this.runtime.ensureStarted();
      const descriptor = this.validateChannelSubject(input.type, input.subject);
      return this.runtime.getAdministrationService().attachIdentity(
        {
          ...input,
          ...(descriptor && !input.deliverySubject
            ? { deliverySubject: input.subject }
            : {}),
        },
        context,
      );
    });
  }

  /** A person removes an identity of their own; their sessions stay. */
  async detachOwnIdentity(input: {
    userId: string;
    identityId: string;
  }): Promise<void> {
    await this.operations.run(async () => {
      await this.runtime.ensureStarted();
      await this.runtime.getAdministrationService().detachOwnIdentity(input);
    });
  }

  async detachIdentity(
    identityId: string,
    context: AuthMutationContext = {},
  ): Promise<AuthIdentityRecord> {
    return this.withAdministration((administration) =>
      administration.detachIdentity(identityId, context),
    );
  }

  async recordAuditEvent(
    input: AppendAuthAuditEventInput,
  ): Promise<AuthAuditEvent> {
    return this.operations.run(async () => {
      await this.runtime.ensureStarted();
      return this.runtime.getAuditStore().append(input);
    });
  }

  async listAuditEvents(): Promise<AuthAuditEvent[]> {
    return this.withAdministration((administration) =>
      administration.listAuditEvents(),
    );
  }

  async queryAuditEvents(query: AuthAuditQuery): Promise<AuthAuditQueryResult> {
    return this.operations.run(async () => {
      await this.runtime.ensureStarted();
      return this.runtime.getAuditStore().query(query);
    });
  }

  async resolveActorPrincipal(
    actor: ActorRef,
  ): Promise<AuthPrincipal | undefined> {
    return this.withPrincipals((principals) => principals.resolveActor(actor));
  }

  async resolveIdentityAccess(
    input: ResolveAuthIdentityInput,
  ): Promise<AuthIdentityAccessResolution> {
    return this.withPrincipals((principals) =>
      principals.resolveIdentityAccess(input),
    );
  }

  async createAuthSession(
    subject?: string,
    options: CreateAuthSessionOptions = {},
  ): Promise<CreateAuthSessionResult> {
    return this.withPrincipals((principals) =>
      principals.createSession(subject, options),
    );
  }

  async getAuthSession(
    request: Request,
  ): Promise<AuthSessionRecord | undefined> {
    return this.withPrincipals((principals) => principals.getSession(request));
  }

  async notificationDevice(
    request: Request,
    userId: string,
    action: "status" | "enable" | "disable",
  ): Promise<NotificationDevice | undefined> {
    return this.operations.run(async () => {
      await this.runtime.ensureStarted();
      return this.runtime.sessionStore.notificationDevice(
        request,
        userId,
        action,
      );
    });
  }

  async resolveNotificationOwner(
    userId: string,
    deviceId: string,
  ): Promise<AuthPrincipal | undefined> {
    return this.operations.run(async () => {
      await this.runtime.ensureStarted();
      if (
        !(await this.runtime.sessionStore.ownsNotificationDevice(
          userId,
          deviceId,
        ))
      )
        return undefined;
      return this.runtime
        .getPrincipalService()
        .resolveActor({ kind: "user", userId });
    });
  }

  async resolveSession(request: Request): Promise<AuthPrincipal | undefined> {
    return this.withPrincipals((principals) =>
      principals.resolveSession(request),
    );
  }

  authorizePreview(request: Request): Promise<Response | null> {
    return this.operations.run(async () => {
      await this.runtime.ensureStarted();
      return this.previewLogin.authorize(request);
    });
  }

  createAuthLoginResponse(request: Request): Response {
    return unauthorizedHtmlResponse(request);
  }

  async verifyBearerToken(
    request: Request,
    options: { issuer?: string; audience?: string } = {},
  ): Promise<VerifiedAccessToken | undefined> {
    return this.withPrincipals((principals) =>
      principals.verifyBearerToken(request, options),
    );
  }

  async resolveBearerGrant(
    request: Request,
    options: { issuer?: string; audience?: string } = {},
  ): Promise<AuthBearerGrant | undefined> {
    return this.withPrincipals((principals) =>
      principals.resolveBearerGrant(request, options),
    );
  }

  async resolveAppPassword(
    request: Request,
  ): Promise<AuthAppPasswordGrant | undefined> {
    return this.withPrincipals((principals) =>
      principals.resolveAppPassword(request),
    );
  }

  async resolveBearerToken(
    request: Request,
    options: { issuer?: string; audience?: string } = {},
  ): Promise<AuthPrincipal | undefined> {
    return this.withPrincipals((principals) =>
      principals.resolveBearerToken(request, options),
    );
  }

  getSetupUrl(issuer: string = this.issuer): string | undefined {
    return this.runtime.setupFlow.getSetupUrl(issuer);
  }

  async startPasskeyRegistrationForUser(
    userId: string,
    context: AuthMutationContext = {},
    delivery?: AuthSetupDeliveryInput,
  ): Promise<UserPasskeyRegistration> {
    return this.operations.run(async () => {
      await this.runtime.ensureStarted();
      if (delivery) {
        this.validateChannelSubject(delivery.type, delivery.subject);
      }
      return this.runtime
        .getPasskeySetupCoordinator()
        .startRegistration(userId, context, delivery);
    });
  }

  async getPasskeySetupRequired(
    issuer: string = this.issuer,
  ): Promise<PasskeySetupRequired | undefined> {
    return this.withPasskeySetup((passkeySetup) =>
      passkeySetup.getPasskeySetupRequired(issuer),
    );
  }

  /**
   * A new first-passkey link that ends the one before it, even one that was
   * mailed; undefined once someone can sign in. Only for the operator at the
   * machine: no route or tool offers it.
   */
  async replaceSetupLink(): Promise<PasskeySetupRequired | undefined> {
    return this.withPasskeySetup((passkeySetup) =>
      passkeySetup.replaceSetupLink(),
    );
  }

  /** While nobody can sign in: whether the link was mailed or the operator's. */
  async handedOutSetupLink(): Promise<HandedOutSetupLink | undefined> {
    return this.withPasskeySetup((passkeySetup) =>
      passkeySetup.handedOutSetupLink(),
    );
  }

  /** Call before the setup link's mail leaves: it then outlives a restart. */
  async beginSetupEmail(
    setupTokenIdValue: string,
    recipient: string,
  ): Promise<void> {
    return this.withPasskeySetup((passkeySetup) =>
      passkeySetup.beginSetupEmail(setupTokenIdValue, recipient),
    );
  }

  /** The setup link's mail never left. */
  async cancelSetupEmail(setupTokenIdValue: string): Promise<void> {
    return this.withPasskeySetup((passkeySetup) =>
      passkeySetup.cancelSetupEmail(setupTokenIdValue),
    );
  }

  async hasSetupEmailDelivery(
    setupTokenIdValue: string,
    recipient: string,
  ): Promise<boolean> {
    return this.withPasskeySetup((passkeySetup) =>
      passkeySetup.hasSetupEmailDelivery(setupTokenIdValue, recipient),
    );
  }

  async recordSetupEmailDelivery(
    setupTokenIdValue: string,
    recipient: string,
    options: { deliveryId?: string } = {},
  ): Promise<void> {
    return this.withPasskeySetup((passkeySetup) =>
      passkeySetup.recordSetupEmailDelivery(
        setupTokenIdValue,
        recipient,
        options,
      ),
    );
  }

  /** `visitorAddress` is the host-resolved visitor (transport context),
   * never read from headers here. */
  async handleRequest(
    request: Request,
    visitorAddress?: string,
  ): Promise<Response> {
    return this.operations.run(async () => {
      await this.initialize();

      let requestIssuer: string;
      try {
        requestIssuer = this.resolveRequestIssuer(request);
      } catch (error) {
        this.logger?.warn("Rejected OAuth request from untrusted issuer", {
          error: getErrorMessage(error),
        });
        return new Response("Untrusted OAuth issuer", { status: 400 });
      }
      return this.requestRouter.handle(request, requestIssuer, visitorAddress);
    });
  }

  async handleWellKnownRequest(request: Request): Promise<Response> {
    return this.handleRequest(request);
  }

  private handleAccountRequest(request: Request): Promise<Response> {
    return handleAuthAccountRequest(request, {
      resolveSession: async (accountRequest) => {
        const resolved =
          await this.runtime.resolveActiveSession(accountRequest);
        return resolved
          ? { userId: resolved.user.id, sessionId: resolved.session.id }
          : undefined;
      },
      account: this.runtime.getAccountService(),
      ...(this.accountSettingsRegistry
        ? { accountSettings: this.accountSettingsRegistry }
        : {}),
    });
  }

  private handleAdminRequest(request: Request): Promise<Response> {
    return handleAuthAdminRequest(
      request,
      adminOperations(this, {
        getUserStore: () => this.runtime.getUserStore(),
        getChannelDescriptor: this.getChannelDescriptor,
      }),
    );
  }

  private validateChannelSubject(
    channelType: string,
    subject: string,
  ): ChannelDescriptor | undefined {
    const descriptor = this.getChannelDescriptor?.(channelType);
    if (
      descriptor?.subjectPattern &&
      !new RegExp(
        descriptor.subjectPattern.source,
        descriptor.subjectPattern.flags,
      ).test(subject.trim())
    ) {
      throw new Error(
        `Identity subject is invalid for channel: "${channelType}"`,
      );
    }
    return descriptor;
  }

  private resolveRequestIssuer(request: Request): string {
    return this.runtime.getPrincipalService().resolveRequestIssuer(request);
  }
}

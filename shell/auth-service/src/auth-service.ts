import { isLoopbackIssuer, normalizeIssuer } from "@brains/plugins";
import type { Sealer } from "@brains/plugins";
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
  CreateInvitationRequest,
  GrantA2APeerTrustInput,
  InviteExternalPeerPersonRequest,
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
import type { OnboardingDetails } from "./onboarding-emails";
import type {
  AccountSettingsRegistry,
  ChannelDeliveryProvider,
  ChannelDescriptor,
} from "@brains/plugins";
import type { Logger } from "@brains/utils/logger";
import { handleAuthAccountRequest } from "./account-endpoints";
import type {
  CreatedInvitationAccess,
  InvitedExternalPeerAccess,
} from "./administration-service";
import { handleAuthAdminRequest } from "./admin-endpoints";
import type {
  AuthAdminUserSummary,
  AuthIdentityProposalInput,
  AuthIdentityReconciliationResponse,
  AuthBrainAnchorConfigKind,
  AuthBrainAnchorSummary,
  AuthIdentitySummary,
  AuthInvitationChannelSummary,
  AuthInvitationSummary,
  AuthPasskeySummary,
  AuthSetupDeliveryInput,
} from "@brains/contracts";
import { AuthRequestRouter } from "./auth-request-router";
import { AuthRuntime } from "./auth-runtime";
import { AuthOperationScope } from "./auth-operation-scope";
import type { AuthIdentityRecord } from "./identity-store";
import { identitySummary } from "./identity-summary";

import type {
  ConfiguredInterfacePrincipals,
  ResolvedInterfacePrincipal,
} from "./interface-principal-store";
import type { AuthRuntimeReplicaOptions } from "./runtime-db";
import type { ClientMetadataDocumentResolver } from "./client-metadata-document";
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
import { PreviewLogin } from "./preview-login";
import { unauthorizedHtmlResponse } from "./pages";
import type { PasskeySetupRequired } from "./setup-flow";
import type {
  AuthorizationServerMetadata,
  JwksResponse,
  ProtectedResourceMetadata,
  RegisteredOAuthClient,
} from "./types";
import { getErrorMessage } from "@brains/utils/error";

export type { PasskeySetupRequired } from "./setup-flow";

const DEFAULT_ANCHOR_PROFILE_ENTITY_ID = "anchor-profile/anchor-profile";

export interface AuthServiceOptions {
  /** Runtime auth storage directory. Must not be the content/brain-data directory. */
  storageDir: string;
  /** Private remote libSQL primary for embedded-replica backup and PITR. */
  replica?: AuthRuntimeReplicaOptions;
  /** Anchor profile flavor declared by brain configuration. */
  anchor?: AuthBrainAnchorConfigKind;
  /** Studio profile reference projected into auth runtime state. */
  anchorProfileEntityId?: string;
  /** Resolve the current Studio profile name without copying profile content into auth. */
  resolveProfileDisplayName?: (
    profileEntityId: string,
  ) => Promise<string | undefined>;
  /** Public issuer origin, for example https://brain.example.com. */
  issuer?: string;
  /** The site's preview origin. It does not become an OAuth issuer. */
  previewUrl?: string;
  /** Additional trusted issuer origins, for example a preview host. */
  trustedIssuers?: string[];
  /** Allow localhost/127.0.0.1 request issuers. Defaults to true only for localhost issuers. */
  allowLocalhostIssuers?: boolean;
  /** First-passkey setup token lifetime in seconds. Defaults to 24 hours. */
  setupTokenTtlSeconds?: number;
  /** Where a person lands after registering their first passkey; defaults to "/". */
  resolveHomePath?: () => string;
  /** Whether this process issues and logs the first-passkey setup link at startup. */
  issuesSetupLinks?: boolean;
  /** The brain's purpose and links for onboarding emails. */
  getOnboardingDetails?: () => Promise<OnboardingDetails>;
  /** Resolve the registered delivery provider for an invitation channel. */
  getInvitationDeliveryProvider?: (
    channelType: string,
  ) => ChannelDeliveryProvider | undefined;
  /** Resolve serializable metadata for a registered invitation channel. */
  getChannelDescriptor?: (channelType: string) => ChannelDescriptor | undefined;
  /** List serializable channel metadata for Admin presentation. */
  listChannelDescriptors?: () => ChannelDescriptor[];
  /** Validate channel identity types against the finalized app registry. */
  isChannelTypeRegistered?: (channelType: string) => boolean;
  /** Start invitation recovery during initialize. Plugins defer this until channel registration finalizes. */
  autoStartInvitationDeliveryRecovery?: boolean;
  /** Interrupted invitation-delivery recovery cadence. Defaults to one minute. */
  invitationDeliveryRecoveryIntervalMs?: number;
  /** Age after which an unfinished invitation delivery is recoverable. Defaults to five minutes. */
  invitationDeliveryRecoveryStaleMs?: number;
  /** Stale unconsented OAuth-client maintenance interval. Defaults to one hour. */
  oauthClientMaintenanceIntervalMs?: number;
  /** Package-private resolver override for deterministic CIMD tests. */
  clientMetadataDocumentResolver?: ClientMetadataDocumentResolver;
  /** The shell's sealer for per-account plugin settings at rest. */
  accountSettingsSealer?: Sealer;
  /** Notify the app-scoped registry after an account is permanently removed. */
  onAccountDeleted?: (actorId: string) => void;
  accountSettingsRegistry?: AccountSettingsRegistry;
  logger?: Logger;
}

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

  constructor(options: AuthServiceOptions) {
    this.issuer = normalizeIssuer(options.issuer);
    this.getInvitationDeliveryProvider = options.getInvitationDeliveryProvider;
    this.getChannelDescriptor = options.getChannelDescriptor;
    this.listChannelDescriptors = options.listChannelDescriptors;
    this.accountSettingsRegistry = options.accountSettingsRegistry;
    this.logger = options.logger;
    const isChannelTypeRegistered =
      options.isChannelTypeRegistered ??
      (options.getChannelDescriptor
        ? (channelType: string): boolean =>
            Boolean(options.getChannelDescriptor?.(channelType))
        : undefined);
    this.runtime = new AuthRuntime({
      storageDir: options.storageDir,
      runBackgroundOperation: (operation): Promise<void> =>
        this.operations.runBackground(operation),
      ...(options.replica ? { replica: options.replica } : {}),
      issuer: this.issuer,
      trustedIssuers: new Set([
        this.issuer,
        ...(options.trustedIssuers ?? []).map((issuer) =>
          normalizeIssuer(issuer),
        ),
      ]),
      allowLocalhostIssuers:
        options.allowLocalhostIssuers ?? isLoopbackIssuer(this.issuer),
      anchor: options.anchor ?? "person",
      anchorProfileEntityId:
        options.anchorProfileEntityId ?? DEFAULT_ANCHOR_PROFILE_ENTITY_ID,
      ...(options.resolveProfileDisplayName
        ? { resolveProfileDisplayName: options.resolveProfileDisplayName }
        : {}),
      ...(options.resolveHomePath
        ? { resolveHomePath: options.resolveHomePath }
        : {}),
      ...(options.setupTokenTtlSeconds !== undefined
        ? { setupTokenTtlSeconds: options.setupTokenTtlSeconds }
        : {}),
      ...(options.issuesSetupLinks !== undefined
        ? { issuesSetupLinks: options.issuesSetupLinks }
        : {}),
      ...(options.getOnboardingDetails
        ? { getOnboardingDetails: options.getOnboardingDetails }
        : {}),
      ...(options.getInvitationDeliveryProvider
        ? {
            getInvitationDeliveryProvider:
              options.getInvitationDeliveryProvider,
          }
        : {}),
      ...(options.getChannelDescriptor
        ? { getChannelDescriptor: options.getChannelDescriptor }
        : {}),
      ...(isChannelTypeRegistered ? { isChannelTypeRegistered } : {}),
      ...(options.autoStartInvitationDeliveryRecovery !== undefined
        ? {
            autoStartInvitationDeliveryRecovery:
              options.autoStartInvitationDeliveryRecovery,
          }
        : {}),
      ...(options.invitationDeliveryRecoveryIntervalMs !== undefined
        ? {
            invitationDeliveryRecoveryIntervalMs:
              options.invitationDeliveryRecoveryIntervalMs,
          }
        : {}),
      ...(options.invitationDeliveryRecoveryStaleMs !== undefined
        ? {
            invitationDeliveryRecoveryStaleMs:
              options.invitationDeliveryRecoveryStaleMs,
          }
        : {}),
      ...(options.oauthClientMaintenanceIntervalMs !== undefined
        ? {
            oauthClientMaintenanceIntervalMs:
              options.oauthClientMaintenanceIntervalMs,
          }
        : {}),
      ...(options.clientMetadataDocumentResolver
        ? {
            clientMetadataDocumentResolver:
              options.clientMetadataDocumentResolver,
          }
        : {}),
      ...(options.accountSettingsSealer
        ? { accountSettingsSealer: options.accountSettingsSealer }
        : {}),
      ...(options.onAccountDeleted
        ? { onAccountDeleted: options.onAccountDeleted }
        : {}),
      ...(options.logger ? { logger: options.logger } : {}),
    });
    this.previewLogin = new PreviewLogin({
      issuer: this.issuer,
      previewUrl: options.previewUrl,
      activeSession: async (request): Promise<AuthSessionRecord | undefined> =>
        (await this.runtime.resolveActiveSession(request))?.session,
      isActive: async (id): Promise<boolean> => {
        const session = await this.runtime.sessionStore.getSessionById(id);
        return Boolean(
          await this.runtime.getPrincipalService().activeSession(session),
        );
      },
    });
    this.requestRouter = new AuthRequestRouter({
      previewLogin: this.previewLogin,
      setupFlow: this.runtime.setupFlow,
      oauthEndpoints: this.runtime.oauthEndpoints,
      webauthnEndpoints: this.runtime.webauthnEndpoints,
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
    return this.operations.run(async () => {
      await this.runtime.ensureStarted();
      await this.runtime
        .getAdministrationService()
        .revokePasskey(credentialId, context);
    });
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
    const normalized = normalizeIssuer(issuer);
    return {
      issuer: normalized,
      authorization_endpoint: absoluteUrl(normalized, "/authorize"),
      token_endpoint: absoluteUrl(normalized, "/token"),
      userinfo_endpoint: absoluteUrl(normalized, "/userinfo"),
      registration_endpoint: absoluteUrl(normalized, "/register"),
      revocation_endpoint: absoluteUrl(normalized, "/revoke"),
      jwks_uri: absoluteUrl(normalized, "/.well-known/jwks.json"),
      response_types_supported: ["code"],
      grant_types_supported: ["authorization_code", "refresh_token"],
      code_challenge_methods_supported: ["S256"],
      token_endpoint_auth_methods_supported: [
        "none",
        "client_secret_basic",
        "client_secret_post",
      ],
      client_id_metadata_document_supported: true,
      scopes_supported: ["openid", "profile", "email", "offline_access", "mcp"],
      subject_types_supported: ["public"],
      id_token_signing_alg_values_supported: ["ES256"],
      claims_supported: [
        "iss",
        "sub",
        "aud",
        "exp",
        "iat",
        "nonce",
        "name",
        "preferred_username",
      ],
    };
  }

  getProtectedResourceMetadata(
    resource: string,
    issuer: string = this.issuer,
  ): ProtectedResourceMetadata {
    return {
      resource,
      authorization_servers: [normalizeIssuer(issuer)],
      bearer_methods_supported: ["header"],
      resource_signing_alg_values_supported: ["ES256"],
      scopes_supported: ["mcp"],
    };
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
    return this.operations.run(async () => {
      await this.runtime.ensureStarted();
      return this.runtime.getAdministrationService().createUser(input, context);
    });
  }

  async cancelInvitation(
    invitationId: string,
    context: AuthMutationContext,
  ): Promise<AuthInvitationSummary> {
    return this.operations.run(async () => {
      await this.runtime.ensureStarted();
      return this.runtime
        .getAdministrationService()
        .cancelInvitation(invitationId, context);
    });
  }

  async confirmManualInvitationDelivery(
    invitationId: string,
    deliveryAttemptId: string,
    context: AuthMutationContext,
  ): Promise<AuthInvitationSummary> {
    return this.operations.run(async () => {
      await this.runtime.ensureStarted();
      return this.runtime
        .getAdministrationService()
        .confirmManualInvitationDelivery(
          invitationId,
          deliveryAttemptId,
          context,
        );
    });
  }

  async createInvitation(
    input: CreateInvitationRequest,
    context: AuthMutationContext,
  ): Promise<CreatedInvitationAccess> {
    return this.operations.run(async () => {
      await this.runtime.ensureStarted();
      return this.runtime
        .getAdministrationService()
        .createInvitation(input, context);
    });
  }

  async resendInvitation(
    invitationId: string,
    context: AuthMutationContext,
  ): Promise<CreatedInvitationAccess> {
    return this.operations.run(async () => {
      await this.runtime.ensureStarted();
      return this.runtime
        .getAdministrationService()
        .resendInvitation(invitationId, context);
    });
  }

  async inviteExternalPeerPerson(
    input: InviteExternalPeerPersonRequest,
    context: AuthMutationContext,
  ): Promise<InvitedExternalPeerAccess> {
    return this.operations.run(async () => {
      await this.runtime.ensureStarted();
      return this.runtime
        .getAdministrationService()
        .inviteExternalPeerPerson(input, context);
    });
  }

  async linkExternalPeer(
    input: LinkExternalPeerRequest,
    context: AuthMutationContext,
  ): Promise<PersonExternalPeer> {
    return this.operations.run(async () => {
      await this.runtime.ensureStarted();
      return this.runtime
        .getAdministrationService()
        .linkExternalPeer(input, context);
    });
  }

  async unlinkExternalPeer(
    input: UnlinkExternalPeerRequest,
    context: AuthMutationContext,
  ): Promise<PersonExternalPeer> {
    return this.operations.run(async () => {
      await this.runtime.ensureStarted();
      return this.runtime
        .getAdministrationService()
        .unlinkExternalPeer(input, context);
    });
  }

  async getBrainAnchor(): Promise<AuthBrainAnchorSummary> {
    return this.operations.run(async () => {
      await this.runtime.ensureStarted();
      return this.runtime.getAdministrationService().getBrainAnchor();
    });
  }

  private withReadGrants<T>(
    run: (store: EntityReadGrantAccess) => Promise<T>,
  ): Promise<T> {
    return this.operations.run(async () => {
      await this.runtime.ensureStarted();
      return run(this.runtime.getEntityReadGrants());
    });
  }

  readonly entityReadGrants: EntityReadGrantAccess = {
    forPerson: (id) => this.withReadGrants((store) => store.forPerson(id)),
    readers: (actor, target) =>
      this.withReadGrants((store) => store.readers(actor, target)),
    audience: (target, visibility) =>
      this.withReadGrants((store) => store.audience(target, visibility)),
    apply: (actor, input, stillCurrent) =>
      this.withReadGrants(async (store) => {
        const outcome = await store.apply(actor, input);
        if (input.action !== "grant" || !outcome.changed || outcome.replayed)
          return outcome;
        // Delivery is best effort, outside the grant transaction. Without an
        // instance check we cannot safely notify about a delayed grant.
        const notified = stillCurrent
          ? await this.runtime
              .notifyReader(outcome.grantId, stillCurrent)
              .catch(() => false)
          : false;
        return { ...outcome, notified };
      }),
  };

  async listUsers(): Promise<AuthPrincipal[]> {
    return this.operations.run(async () => {
      await this.runtime.ensureStarted();
      return this.runtime.getAdministrationService().listUsers();
    });
  }

  async listAdminUsers(): Promise<AuthAdminUserSummary[]> {
    return this.operations.run(async () => {
      await this.runtime.ensureStarted();
      return this.runtime.getAdministrationService().listAdminUsers();
    });
  }

  async listInvitationChannels(): Promise<AuthInvitationChannelSummary[]> {
    return this.operations.run(async () => {
      await this.runtime.ensureStarted();
      const descriptors = this.listChannelDescriptors?.() ?? [];
      const channels = await Promise.all(
        descriptors.map(async (descriptor) => {
          const deliveryModes: AuthInvitationChannelSummary["deliveryModes"] =
            [];
          try {
            const provider = this.getInvitationDeliveryProvider?.(
              descriptor.type,
            );
            if (provider && (await provider.isAvailable())) {
              deliveryModes.push("automatic");
            }
          } catch {
            // Dynamic provider failures make automatic delivery unavailable.
          }
          if (descriptor.manualDelivery === true) {
            deliveryModes.push("manual");
          }
          return {
            type: descriptor.type,
            displayName: descriptor.displayName,
            subjectLabel: descriptor.subjectLabel,
            ...(descriptor.subjectPattern
              ? { subjectPattern: descriptor.subjectPattern }
              : {}),
            deliveryModes,
          } satisfies AuthInvitationChannelSummary;
        }),
      );
      return channels;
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
    return this.operations.run(async () => {
      await this.runtime.ensureStarted();
      return this.runtime
        .getAdministrationService()
        .listPersonExternalPeers(personId);
    });
  }

  async listUserIdentities(userId: string): Promise<AuthIdentitySummary[]> {
    return this.operations.run(async () => {
      await this.runtime.ensureStarted();
      return this.runtime.getAdministrationService().listUserIdentities(userId);
    });
  }

  async listUserPasskeys(userId: string): Promise<AuthPasskeySummary[]> {
    return this.operations.run(async () => {
      await this.runtime.ensureStarted();
      return this.runtime.getAdministrationService().listUserPasskeys(userId);
    });
  }

  async updateUserRole(
    userId: string,
    role: AuthUserRole,
    context: AuthMutationContext = {},
  ): Promise<AuthPrincipal> {
    return this.operations.run(async () => {
      await this.runtime.ensureStarted();
      return this.runtime
        .getAdministrationService()
        .updateUserRole(userId, role, context);
    });
  }

  async updateUserStatus(
    userId: string,
    status: AuthUserStatus,
    context: AuthMutationContext = {},
  ): Promise<AuthPrincipal> {
    return this.operations.run(async () => {
      await this.runtime.ensureStarted();
      return this.runtime
        .getAdministrationService()
        .updateUserStatus(userId, status, context);
    });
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
    return this.operations.run(async () => {
      await this.runtime.ensureStarted();
      await this.runtime
        .getAdministrationService()
        .deleteSuspendedUser(userId, context);
    });
  }

  async revokeUserSessionsAndRefreshTokens(
    userId: string,
    context: AuthMutationContext = {},
  ): Promise<{ sessions: number; refreshTokens: number }> {
    return this.operations.run(async () => {
      await this.runtime.ensureStarted();
      return this.runtime
        .getAdministrationService()
        .revokeUserGrants(userId, context);
    });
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
    return this.operations.run(async () => {
      await this.runtime.ensureStarted();
      return this.runtime
        .getAdministrationService()
        .detachIdentity(identityId, context);
    });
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
    return this.operations.run(async () => {
      await this.runtime.ensureStarted();
      return this.runtime.getAdministrationService().listAuditEvents();
    });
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
    return this.operations.run(async () => {
      await this.runtime.ensureStarted();
      return this.runtime.getPrincipalService().resolveActor(actor);
    });
  }

  async resolveIdentityAccess(
    input: ResolveAuthIdentityInput,
  ): Promise<AuthIdentityAccessResolution> {
    return this.operations.run(async () => {
      await this.runtime.ensureStarted();
      return this.runtime.getPrincipalService().resolveIdentityAccess(input);
    });
  }

  async createAuthSession(
    subject?: string,
    options: CreateAuthSessionOptions = {},
  ): Promise<CreateAuthSessionResult> {
    return this.operations.run(async () => {
      await this.runtime.ensureStarted();
      return this.runtime.getPrincipalService().createSession(subject, options);
    });
  }

  async getAuthSession(
    request: Request,
  ): Promise<AuthSessionRecord | undefined> {
    return this.operations.run(async () => {
      await this.runtime.ensureStarted();
      return this.runtime.getPrincipalService().getSession(request);
    });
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
    return this.operations.run(async () => {
      await this.runtime.ensureStarted();
      return this.runtime.getPrincipalService().resolveSession(request);
    });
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
    return this.operations.run(async () => {
      await this.runtime.ensureStarted();
      return this.runtime
        .getPrincipalService()
        .verifyBearerToken(request, options);
    });
  }

  async resolveBearerGrant(
    request: Request,
    options: { issuer?: string; audience?: string } = {},
  ): Promise<AuthBearerGrant | undefined> {
    return this.operations.run(async () => {
      await this.runtime.ensureStarted();
      return this.runtime
        .getPrincipalService()
        .resolveBearerGrant(request, options);
    });
  }

  async resolveAppPassword(
    request: Request,
  ): Promise<AuthAppPasswordGrant | undefined> {
    return this.operations.run(async () => {
      await this.runtime.ensureStarted();
      return this.runtime.getPrincipalService().resolveAppPassword(request);
    });
  }

  async resolveBearerToken(
    request: Request,
    options: { issuer?: string; audience?: string } = {},
  ): Promise<AuthPrincipal | undefined> {
    return this.operations.run(async () => {
      await this.runtime.ensureStarted();
      return this.runtime
        .getPrincipalService()
        .resolveBearerToken(request, options);
    });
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
    return this.operations.run(async () => {
      await this.runtime.ensureStarted();
      return this.runtime
        .getPasskeySetupCoordinator()
        .getPasskeySetupRequired(issuer);
    });
  }

  async getPasskeySetupRequiredForDelivery(
    issuer: string = this.issuer,
  ): Promise<PasskeySetupRequired | undefined> {
    return this.operations.run(async () => {
      await this.runtime.ensureStarted();
      return this.runtime
        .getPasskeySetupCoordinator()
        .getPasskeySetupRequiredForDelivery(issuer);
    });
  }

  async hasSetupEmailDelivery(
    setupTokenIdValue: string,
    recipient: string,
  ): Promise<boolean> {
    return this.operations.run(async () => {
      await this.runtime.ensureStarted();
      return this.runtime
        .getPasskeySetupCoordinator()
        .hasSetupEmailDelivery(setupTokenIdValue, recipient);
    });
  }

  async recordSetupEmailDelivery(
    setupTokenIdValue: string,
    recipient: string,
    options: { deliveryId?: string } = {},
  ): Promise<void> {
    return this.operations.run(async () => {
      await this.runtime.ensureStarted();
      await this.runtime
        .getPasskeySetupCoordinator()
        .recordSetupEmailDelivery(setupTokenIdValue, recipient, options);
    });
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
    return handleAuthAdminRequest(request, {
      resolveSession: (adminRequest) => this.resolveSession(adminRequest),
      listUsers: () => this.listUsers(),
      getBrainAnchor: () => this.getBrainAnchor(),
      listAuditEvents: () => this.listAuditEvents(),
      listInvitationChannels: () => this.listInvitationChannels(),
      listAdminUsers: () => this.listAdminUsers(),
      reconcileIdentityProposals: (claims) =>
        this.reconcileIdentityProposals(claims),
      listPersonExternalPeers: (personId) =>
        this.listPersonExternalPeers(personId),
      listUserIdentities: (userId) => this.listUserIdentities(userId),
      listUserPasskeys: (userId) => this.listUserPasskeys(userId),
      cancelInvitation: (invitationId, actorUserId) =>
        this.cancelInvitation(invitationId, { actorUserId }),
      confirmManualInvitationDelivery: (
        invitationId,
        deliveryAttemptId,
        actorUserId,
      ) =>
        this.confirmManualInvitationDelivery(invitationId, deliveryAttemptId, {
          actorUserId,
        }),
      createInvitation: (input, actorUserId) =>
        this.createInvitation(input, { actorUserId }),
      createUser: (input, actorUserId) =>
        this.createUser(input, { actorUserId }),
      inviteExternalPeerPerson: (input, actorUserId) =>
        this.inviteExternalPeerPerson(input, { actorUserId }),
      resendInvitation: (invitationId, actorUserId) =>
        this.resendInvitation(invitationId, { actorUserId }),
      linkExternalPeer: (input, actorUserId) =>
        this.linkExternalPeer(input, { actorUserId }),
      unlinkExternalPeer: (input, actorUserId) =>
        this.unlinkExternalPeer(input, { actorUserId }),
      updateUserRole: (userId, role, actorUserId) =>
        this.updateUserRole(userId, role, { actorUserId }),
      updateUserStatus: (userId, status, actorUserId) =>
        this.updateUserStatus(userId, status, { actorUserId }),
      deleteUser: (userId, actorUserId) =>
        this.deleteSuspendedUser(userId, { actorUserId }),
      attachIdentity: async (input, actorUserId) =>
        identitySummary(
          await this.attachIdentity(input, { actorUserId }),
          input.userId,
          {
            genericChannelLabel: "omit",
            getChannelDescriptor: this.getChannelDescriptor,
          },
        ),
      detachIdentity: async (identityId, actorUserId) => {
        const identity = await this.detachIdentity(identityId, { actorUserId });
        const user = await this.runtime
          .getUserStore()
          .getUserByPersonId(identity.personId);
        if (!user) throw new Error("Identity person has no auth user");
        return identitySummary(identity, user.id, {
          genericChannelLabel: "omit",
          getChannelDescriptor: this.getChannelDescriptor,
        });
      },
      revokePasskey: (credentialId, actorUserId) =>
        this.revokePasskey(credentialId, { actorUserId }),
      startPasskeyRegistration: (userId, actorUserId, delivery) =>
        this.startPasskeyRegistrationForUser(userId, { actorUserId }, delivery),
      revokeUserSessionsAndRefreshTokens: (userId, actorUserId) =>
        this.revokeUserSessionsAndRefreshTokens(userId, { actorUserId }),
    });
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

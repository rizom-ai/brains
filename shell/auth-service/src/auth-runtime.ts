import { isLoopbackIssuer } from "@brains/plugins";
import type { Sealer } from "@brains/plugins";
import type {
  A2APrivateJwk,
  AuthIdentityLinkedPayload,
  UserPasskeyRegistration,
} from "@brains/contracts";
import type {
  ChannelDeliveryProvider,
  ChannelDescriptor,
} from "@brains/plugins";
import type { Logger } from "@brains/utils/logger";
import { AuthAccountService } from "./account-service";
import { AuthAccountSettingsStore } from "./account-settings-store";
import type { AuthBrainAnchorConfigKind } from "@brains/contracts";
import { AuthAdministrationService } from "./administration-service";
import { AuthAuditStore } from "./audit-store";
import { EntityReadGrantStore } from "./entity-read-grant-store";
import { PeopleGroupStore } from "./people-group-store";
import { sendGrantNotice } from "./entity-grant-notice";
import { RuntimeAuthorizationCodeStore } from "./auth-code-store";
import { RuntimeOAuthClientStore } from "./client-store";
import type { ClientMetadataDocumentResolver } from "./client-metadata-document";
import { AuthCredentialStore } from "./credential-store";
import { IdentityReconciliationService } from "./identity-reconciliation-service";
import {
  AuthIdentityStore,
  hashIdentityKey,
  normalizeIdentityKey,
} from "./identity-store";
import { InterfacePrincipalStore } from "./interface-principal-store";
import {
  AuthInvitationService,
  DEFAULT_INVITATION_DELIVERY_RECOVERY_STALE_MS,
} from "./invitation-service";
import {
  DEFAULT_INVITATION_DELIVERY_RECOVERY_INTERVAL_MS,
  InvitationDeliverySupervisor,
} from "./invitation-delivery-supervisor";
import { A2AKeyStore, AuthKeyStore } from "./key-store";
import { OAuthEndpoints, type OpenIdProfile } from "./oauth-endpoints";
import {
  PasskeyService,
  type PasskeyRegistrationUser,
} from "./passkey-service";
import { PasskeySetupCoordinator } from "./passkey-setup-coordinator";
import { PersonExternalPeerStore } from "./person-external-peer-store";
import { resolveProfileDisplayNameSafely } from "./profile-display-name";
import type { OnboardingContext } from "./invitation-delivery";
import { sharedWithMeUrl, type OnboardingDetails } from "./onboarding-emails";
import { RuntimeA2APeerTrustStore } from "./peer-trust-store";
import { AuthPrincipalService } from "./principal-service";
import { RuntimeAppPasswordStore } from "./app-password-store";
import { RuntimeRefreshTokenStore } from "./refresh-token-store";
import {
  AuthRuntimeDatabase,
  type AuthRuntimeReplicaOptions,
} from "./runtime-db";
import type { AuthUser } from "./runtime-schema";
import {
  RuntimeAuthSessionStore,
  type AuthSessionRecord,
} from "./session-store";
import { DEFAULT_SETUP_TOKEN_TTL_SECONDS, SetupFlow } from "./setup-flow";
import { RuntimeSetupStateStore } from "./setup-state-store";
import {
  targetedSetupFailureDescription,
  TargetedSetupService,
  type SetupIdentity,
} from "./targeted-setup-service";
import type { JwksResponse } from "./types";
import { AuthUserManagementService } from "./user-management-service";
import { AuthUserStore } from "./user-store";
import { WebAuthnEndpoints } from "./webauthn-endpoints";
import {
  BrainSignIn,
  type BrainSignInNetwork,
  type LinkedBrainAccount,
  type MatrixIgnoredReason,
} from "./brain-sign-in";
import { isSecureRequest } from "./secure-request";
import { SignInApprovalStore } from "./sign-in-approval-store";
import { isLinkedThrough, LinkedBrains } from "./linked-brains";

export interface AuthRuntimeOptions {
  storageDir: string;
  runBackgroundOperation: (operation: () => Promise<void>) => Promise<void>;
  replica?: AuthRuntimeReplicaOptions;
  issuer: string;
  trustedIssuers: Set<string>;
  allowLocalhostIssuers: boolean;
  anchor: AuthBrainAnchorConfigKind;
  anchorProfileEntityId: string;
  resolveProfileDisplayName?: (
    profileEntityId: string,
  ) => Promise<string | undefined>;
  setupTokenTtlSeconds?: number;
  /** Where a person lands after registering their first passkey; defaults to "/". */
  resolveHomePath?: () => string;
  /**
   * Whether this process issues and logs the first-passkey setup link at
   * startup. Only a process that serves `/setup` should: a token issued by
   * another process replaces the one whose link was already logged.
   */
  issuesSetupLinks?: boolean;
  getInvitationDeliveryProvider?: (
    channelType: string,
  ) => ChannelDeliveryProvider | undefined;
  getChannelDescriptor?: (channelType: string) => ChannelDescriptor | undefined;
  /** The brain's purpose and links for onboarding emails. */
  getOnboardingDetails?: () => Promise<OnboardingDetails>;
  isChannelTypeRegistered?: (channelType: string) => boolean;
  autoStartInvitationDeliveryRecovery?: boolean;
  invitationDeliveryRecoveryIntervalMs?: number;
  invitationDeliveryRecoveryStaleMs?: number;
  oauthClientMaintenanceIntervalMs?: number;
  clientMetadataDocumentResolver?: ClientMetadataDocumentResolver;
  /** Package-private network override for deterministic brain sign-in tests. */
  brainSignInNetwork?: BrainSignInNetwork;
  accountSettingsSealer?: Sealer;
  onAccountDeleted?: (actorId: string) => void;
  onIdentityLinked?: (linked: AuthIdentityLinkedPayload) => void;
  logger?: Logger;
}

export class AuthRuntime {
  readonly keyStore: AuthKeyStore;
  readonly a2aKeyStore: A2AKeyStore;
  readonly clientStore: RuntimeOAuthClientStore;
  readonly authCodeStore: RuntimeAuthorizationCodeStore;
  readonly sessionStore: RuntimeAuthSessionStore;
  readonly peerTrustStore: RuntimeA2APeerTrustStore;
  readonly passkeyService: PasskeyService;
  readonly setupFlow: SetupFlow;
  readonly oauthEndpoints: OAuthEndpoints;
  readonly webauthnEndpoints: WebAuthnEndpoints;
  readonly brainSignIn: BrainSignIn;
  readonly signInApprovals: SignInApprovalStore;

  private readonly runtimeDatabase: AuthRuntimeDatabase;
  private readonly runBackgroundOperation: AuthRuntimeOptions["runBackgroundOperation"];
  private readonly refreshTokenStore: RuntimeRefreshTokenStore;
  private readonly appPasswordStore: RuntimeAppPasswordStore;
  private readonly issuer: string;
  private readonly trustedIssuers: Set<string>;
  private readonly allowLocalhostIssuers: boolean;
  private readonly anchor: AuthBrainAnchorConfigKind;
  private readonly anchorProfileEntityId: string;
  private readonly setupTokenTtlSeconds: number;
  private readonly issuesSetupLinks: boolean;
  private readonly getOnboardingDetails:
    (() => Promise<OnboardingDetails>) | undefined;
  private readonly getInvitationDeliveryProvider:
    ((channelType: string) => ChannelDeliveryProvider | undefined) | undefined;
  private readonly getChannelDescriptor:
    ((channelType: string) => ChannelDescriptor | undefined) | undefined;
  private readonly isChannelTypeRegistered:
    ((channelType: string) => boolean) | undefined;
  private readonly autoStartInvitationDeliveryRecovery: boolean;
  private readonly invitationDeliveryRecoveryIntervalMs: number;
  private readonly invitationDeliveryRecoveryStaleMs: number;
  private readonly resolveProfileDisplayName:
    ((profileEntityId: string) => Promise<string | undefined>) | undefined;
  private readonly accountSettingsSealer: Sealer | undefined;
  private readonly onAccountDeleted: ((actorId: string) => void) | undefined;
  private readonly onIdentityLinked:
    ((linked: AuthIdentityLinkedPayload) => void) | undefined;
  private readonly logger: Logger | undefined;
  private accountSettingsStore: AuthAccountSettingsStore | undefined;
  private userStore: AuthUserStore | undefined;
  private identityStore: AuthIdentityStore | undefined;
  private linkedBrains: LinkedBrains | undefined;
  private identityReconciliationService:
    IdentityReconciliationService | undefined;
  private passkeySetupCoordinator: PasskeySetupCoordinator | undefined;
  private userManagementService: AuthUserManagementService | undefined;
  private principalService: AuthPrincipalService | undefined;
  private administrationService: AuthAdministrationService | undefined;
  private accountService: AuthAccountService | undefined;
  private invitationService: AuthInvitationService | undefined;
  private invitationDeliverySupervisor:
    InvitationDeliverySupervisor | undefined;
  private interfacePrincipalStore: InterfacePrincipalStore | undefined;
  private auditStore: AuthAuditStore | undefined;
  private lifecycleTail: Promise<void> = Promise.resolve();
  private initialization: Promise<void> | undefined;
  private firstAdminInitialization: Promise<AuthUser> | undefined;
  private closePromise: Promise<void> | undefined;

  constructor(options: AuthRuntimeOptions) {
    this.runBackgroundOperation = options.runBackgroundOperation;
    this.issuer = options.issuer;
    this.trustedIssuers = options.trustedIssuers;
    this.allowLocalhostIssuers = options.allowLocalhostIssuers;
    this.anchor = options.anchor;
    this.anchorProfileEntityId = options.anchorProfileEntityId;
    this.setupTokenTtlSeconds =
      options.setupTokenTtlSeconds ?? DEFAULT_SETUP_TOKEN_TTL_SECONDS;
    this.issuesSetupLinks = options.issuesSetupLinks ?? true;
    this.getInvitationDeliveryProvider = options.getInvitationDeliveryProvider;
    this.getOnboardingDetails = options.getOnboardingDetails;
    this.getChannelDescriptor = options.getChannelDescriptor;
    this.isChannelTypeRegistered = options.isChannelTypeRegistered;
    this.autoStartInvitationDeliveryRecovery =
      options.autoStartInvitationDeliveryRecovery ?? true;
    this.invitationDeliveryRecoveryIntervalMs =
      options.invitationDeliveryRecoveryIntervalMs ??
      DEFAULT_INVITATION_DELIVERY_RECOVERY_INTERVAL_MS;
    this.invitationDeliveryRecoveryStaleMs =
      options.invitationDeliveryRecoveryStaleMs ??
      DEFAULT_INVITATION_DELIVERY_RECOVERY_STALE_MS;
    this.resolveProfileDisplayName = options.resolveProfileDisplayName;
    this.accountSettingsSealer = options.accountSettingsSealer;
    this.onAccountDeleted = options.onAccountDeleted;
    this.onIdentityLinked = options.onIdentityLinked;
    this.logger = options.logger;
    this.runtimeDatabase = new AuthRuntimeDatabase({
      storageDir: options.storageDir,
      ...(options.replica ? { replica: options.replica } : {}),
    });
    this.keyStore = new AuthKeyStore(this.runtimeDatabase);
    this.a2aKeyStore = new A2AKeyStore(this.runtimeDatabase);
    this.clientStore = new RuntimeOAuthClientStore(
      this.runtimeDatabase,
      this.issuer,
    );
    this.authCodeStore = new RuntimeAuthorizationCodeStore(
      this.runtimeDatabase,
    );
    this.sessionStore = new RuntimeAuthSessionStore(this.runtimeDatabase);
    this.refreshTokenStore = new RuntimeRefreshTokenStore(this.runtimeDatabase);
    this.appPasswordStore = new RuntimeAppPasswordStore(this.runtimeDatabase);
    this.peerTrustStore = new RuntimeA2APeerTrustStore(this.runtimeDatabase);
    this.passkeyService = new PasskeyService({
      runtimeDatabase: this.runtimeDatabase,
      ...(options.logger ? { logger: options.logger } : {}),
    });
    const setupStateStore = new RuntimeSetupStateStore(this.runtimeDatabase);
    this.setupFlow = new SetupFlow({
      ...(options.resolveHomePath
        ? { resolveHomePath: options.resolveHomePath }
        : {}),
      setupStateStore,
      passkeyService: this.passkeyService,
      hasOtherSignIn: async (): Promise<boolean> =>
        (await this.linkedBrains?.exist()) ?? false,
      setupTokenTtlSeconds: this.setupTokenTtlSeconds,
      resolveSessionUserId: async (request): Promise<string | undefined> =>
        (await this.resolveActiveSession(request))?.user.id,
    });
    this.signInApprovals = new SignInApprovalStore(this.runtimeDatabase);
    this.brainSignIn = new BrainSignIn({
      ...(options.brainSignInNetwork
        ? { network: options.brainSignInNetwork }
        : {}),
      resolveSessionUserId: async (request): Promise<string | undefined> =>
        (await this.resolveActiveSession(request))?.user.id,
      hasLinkedIssuer: async (issuer): Promise<boolean> => {
        await this.ensureStarted();
        return required(this.identityStore).hasLinkedIssuer(issuer);
      },
      link: async (userId, account): Promise<void> => {
        await this.ensureStarted();
        await required(this.identityStore).attachIdentity({
          ...linkedBrainIdentity(account),
          userId,
        });
        await this.recordLinked(userId, account.issuer);
      },
      resolveLinked: async (
        issuer,
        subject,
      ): Promise<{ userId: string } | { refused: "unlinked" | "inactive" }> => {
        await this.ensureStarted();
        const access = await required(this.identityStore).resolveIdentityAccess(
          { type: "oauth", issuer, subject },
        );
        if (access.state === "resolved") return { userId: access.user.id };
        return { refused: access.state === "denied" ? "inactive" : "unlinked" };
      },
      linkMatrixAccount: (userId, account, matrixUserId): Promise<void> =>
        this.linkMatrixAccount(userId, account, matrixUserId),
      recordMatrixIgnored: async (reason, userId, issuer): Promise<void> => {
        await this.recordMatrixIgnored(reason, userId, issuer);
      },
      createSession: async (
        userId,
        account,
        request,
      ): Promise<{ cookie: string } | undefined> => {
        const session = await this.sessionStore.createSessionWhile(
          userId,
          isLinkedThrough(this.runtimeDatabase.db, { userId, ...account }),
          {
            browserRequest: request,
            secure: isSecureRequest(request),
            userAgent: request.headers.get("user-agent"),
          },
        );
        if (!session) return undefined;
        await this.getAuditStore().append({
          actorUserId: userId,
          action: "auth.brain_sign_in.signed_in",
          targetType: "user",
          targetId: userId,
        });
        return { cookie: session.cookie };
      },
      invitations: {
        open: async (
          request,
          token,
        ): Promise<{ userId: string } | { refused: string }> => {
          await this.ensureStarted();
          const setup = await this.setupFlow.resolveToken(token);
          if (!setup?.targetUserId)
            return { refused: "This invitation is no longer active" };
          if (await this.setupFlow.hasConflictingAccountSession(request, setup))
            return {
              refused: "Sign out before using someone else's invitation",
            };
          const { targetUserId: userId } = setup;
          try {
            await this.getPasskeySetupCoordinator().validateTargetedRegistration(
              { ...setup, targetUserId: userId },
            );
          } catch (error) {
            return { refused: targetedSetupFailureDescription(error) };
          }
          return { userId };
        },
        accept: async (token, userId, account): Promise<void> => {
          const setup = await this.setupFlow.resolveToken(token);
          if (setup?.targetUserId !== userId)
            throw new Error("The invitation is no longer active");
          await this.getPasskeySetupCoordinator().completeTargetedRegistration(
            { ...setup, targetUserId: userId },
            linkedBrainIdentity(account),
          );
          // They are in; what is written about it cannot undo that.
          await this.recordLinked(userId, account.issuer).catch(
            (error: unknown) =>
              this.logger?.warn("Could not audit a linked brain", {
                error,
                userId,
              }),
          );
        },
        homePath: (): string => this.setupFlow.homePath(),
      },
      recordFailure: async (reason, issuer): Promise<void> => {
        await this.ensureStarted();
        await this.getAuditStore().append({
          action: "auth.brain_sign_in.failed",
          metadata: { reason, ...(issuer ? { issuer } : {}) },
        });
      },
    });
    this.oauthEndpoints = new OAuthEndpoints({
      signInApprovals: this.signInApprovals,
      clientStore: this.clientStore,
      authCodeStore: this.authCodeStore,
      refreshTokenStore: this.refreshTokenStore,
      resolveSession: async (request): Promise<AuthSessionRecord | undefined> =>
        (await this.resolveActiveSession(request))?.session,
      keyStore: this.keyStore,
      getJwks: (): Promise<JwksResponse> => this.getJwks(),
      resolveProfile: async (subject): Promise<OpenIdProfile | undefined> => {
        const user = await this.getUserStore().ensureUsername(subject);
        if (user?.status !== "active" || !user.username) return undefined;
        const matrixUserId = await this.ownMatrixAccount(user.id);
        return {
          name: user.displayName,
          preferredUsername: user.username,
          ...(matrixUserId ? { matrixUserId } : {}),
        };
      },
      onCodeRedeemed: (input): Promise<void> =>
        this.recordSignInIdentity(input),
      ...(options.clientMetadataDocumentResolver
        ? {
            clientMetadataDocumentResolver:
              options.clientMetadataDocumentResolver,
          }
        : {}),
      ...(options.oauthClientMaintenanceIntervalMs !== undefined
        ? {
            clientMaintenanceIntervalMs:
              options.oauthClientMaintenanceIntervalMs,
          }
        : {}),
      runClientMaintenance: this.runBackgroundOperation,
      onClientMaintenanceError: (error): void => {
        this.logger?.warn("Failed to prune stale OAuth clients", { error });
      },
    });
    this.webauthnEndpoints = new WebAuthnEndpoints({
      passkeyService: this.passkeyService,
      sessionStore: this.sessionStore,
      setupFlow: this.setupFlow,
      recordAuditEvent: async (event): Promise<void> => {
        await this.getAuditStore().append(event);
      },
      validateTargetedRegistration: async (setup): Promise<void> => {
        await this.getPasskeySetupCoordinator().validateTargetedRegistration(
          setup,
        );
      },
      completeTargetedRegistration: async (setup): Promise<void> => {
        await this.getPasskeySetupCoordinator().completeTargetedRegistration(
          setup,
        );
      },
      registrationUserProvider: async (
        userId?: string,
      ): Promise<PasskeyRegistrationUser> => {
        const user = userId
          ? await this.getUserStore().getUser(userId)
          : await this.ensureFirstAdminUser();
        if (!user || user.status === "suspended") {
          throw new Error("Passkey registration user is unavailable");
        }
        return {
          subject: user.id,
          userName: user.displayName,
          userDisplayName: user.displayName,
        };
      },
    });
  }

  async initialize(): Promise<void> {
    if (this.initialization) return this.initialization;

    const initialization = this.startLifecycle(() => this.initializeInternal());
    this.initialization = initialization;
    try {
      await initialization;
    } catch (error) {
      if (this.initialization === initialization) {
        this.initialization = undefined;
      }
      throw error;
    }
  }

  close(): Promise<void> {
    if (!this.closePromise) {
      // Invalidate at admission, not during teardown: a later initialization
      // belongs to the next lifecycle and must keep its own cached promise.
      this.initialization = undefined;
      this.closePromise = this.enqueueLifecycle(() => this.closeInternal());
    }
    return this.closePromise;
  }

  ensureStarted(): Promise<void> {
    return this.startLifecycle(() => this.ensureStartedInternal());
  }

  private enqueueLifecycle<T>(task: () => Promise<T>): Promise<T> {
    const pending = this.lifecycleTail.then(task);
    this.lifecycleTail = pending
      .then(() => undefined)
      .catch(() => {
        // The caller owns the failure; keep the queue open for cleanup and retry.
      });
    return pending;
  }

  private startLifecycle<T>(task: () => Promise<T>): Promise<T> {
    this.closePromise = undefined;
    const initialization = this.initialization;
    return this.enqueueLifecycle(async () => {
      try {
        return await task();
      } catch (error) {
        if (this.initialization === initialization) {
          this.initialization = undefined;
        }
        try {
          await this.closeInternal();
        } catch (cleanupError) {
          throw new AggregateError(
            [error, cleanupError],
            "Auth startup and rollback failed",
            { cause: cleanupError },
          );
        }
        throw error;
      }
    });
  }

  private async ensureStartedInternal(): Promise<void> {
    if (this.userStore) return;

    await this.runtimeDatabase.start();
    const identityStore = new AuthIdentityStore(this.runtimeDatabase.db, {
      hasDeliveryProvider: (type): boolean =>
        this.getInvitationDeliveryProvider?.(type)?.channelType === type,
      ...(this.isChannelTypeRegistered
        ? { isChannelTypeRegistered: this.isChannelTypeRegistered }
        : {}),
    });
    this.userStore = new AuthUserStore(this.runtimeDatabase.db);
    this.identityStore = identityStore;
    this.identityReconciliationService = new IdentityReconciliationService({
      identities: identityStore,
      users: this.userStore,
    });
    this.linkedBrains = new LinkedBrains({
      db: this.runtimeDatabase.db,
      sessions: this.sessionStore,
      refreshTokens: this.refreshTokenStore,
      appPasswords: this.appPasswordStore,
      authCodes: this.authCodeStore,
    });
    const targetedSetupService = new TargetedSetupService(
      this.runtimeDatabase.db,
      identityStore,
    );
    this.interfacePrincipalStore = new InterfacePrincipalStore(
      this.runtimeDatabase.db,
    );
    const personExternalPeerStore = new PersonExternalPeerStore(
      this.runtimeDatabase.db,
    );
    this.auditStore = new AuthAuditStore(this.runtimeDatabase.db);
    this.invitationService = new AuthInvitationService({
      db: this.runtimeDatabase.db,
      issuer: this.issuer,
      setupTokenTtlSeconds: this.setupTokenTtlSeconds,
      deliveryRecoveryStaleMs: this.invitationDeliveryRecoveryStaleMs,
      audit: this.auditStore,
      ...(this.getInvitationDeliveryProvider
        ? { getDeliveryProvider: this.getInvitationDeliveryProvider }
        : {}),
      ...(this.getChannelDescriptor
        ? { getChannelDescriptor: this.getChannelDescriptor }
        : {}),
      getOnboardingContext: async (): Promise<OnboardingContext> => {
        const [brainName, details] = await Promise.all([
          this.profileDisplayName(this.anchorProfileEntityId),
          this.getOnboardingDetails?.(),
        ]);
        return {
          links: details?.links ?? {},
          ...(details?.purpose ? { purpose: details.purpose } : {}),
          ...(brainName ? { brainName } : {}),
        };
      },
    });
    this.invitationDeliverySupervisor = new InvitationDeliverySupervisor(
      this.invitationDeliveryRecoveryIntervalMs,
      (now): Promise<void> =>
        this.runBackgroundOperation(async () => {
          await this.getInvitationService().recoverInterruptedDeliveries(now);
        }),
      {
        onError: (error): void => {
          this.logger?.warn("Failed to recover invitation delivery", {
            error,
          });
        },
      },
    );
    this.passkeySetupCoordinator = new PasskeySetupCoordinator({
      issuer: this.issuer,
      users: this.userStore,
      identities: identityStore,
      audit: this.auditStore,
      setupFlow: this.setupFlow,
      targetedSetup: targetedSetupService,
      ...(this.getChannelDescriptor
        ? { getChannelDescriptor: this.getChannelDescriptor }
        : {}),
    });
    this.userManagementService = new AuthUserManagementService({
      users: this.userStore,
      audit: this.auditStore,
      sessions: this.sessionStore,
      refreshTokens: this.refreshTokenStore,
      consumeTargetedSetupTokensForUser: (userId): Promise<number> =>
        this.setupFlow.consumeTargetedSetupTokensForUser(userId),
      ...(this.onAccountDeleted
        ? { onUserDeleted: this.onAccountDeleted }
        : {}),
    });
    this.principalService = new AuthPrincipalService({
      appPasswords: this.appPasswordStore,
      audit: this.auditStore,
      issuer: this.issuer,
      trustedIssuers: this.trustedIssuers,
      allowLocalhostIssuers: this.allowLocalhostIssuers,
      users: this.userStore,
      identities: identityStore,
      sessions: this.sessionStore,
      ensureFirstAdminUser: (): Promise<AuthUser> =>
        this.ensureFirstAdminUser(),
      getJwks: (): Promise<JwksResponse> => this.getJwks(),
    });
    const credentialStore = new AuthCredentialStore(this.runtimeDatabase.db);
    this.accountService = new AuthAccountService({
      users: this.userStore,
      identities: identityStore,
      credentials: credentialStore,
      sessions: this.sessionStore,
      refreshTokens: this.refreshTokenStore,
      appPasswords: this.appPasswordStore,
      passkeys: this.passkeyService,
      audit: this.auditStore,
      signInApprovals: this.signInApprovals,
      linkedBrains: this.linkedBrains,
      ...(this.isChannelTypeRegistered
        ? { isChannelTypeRegistered: this.isChannelTypeRegistered }
        : {}),
    });
    this.administrationService = new AuthAdministrationService({
      configuredAnchorKind: this.anchor,
      ...(this.resolveProfileDisplayName
        ? { resolveProfileDisplayName: this.resolveProfileDisplayName }
        : {}),
      users: this.userStore,
      identities: identityStore,
      credentials: credentialStore,
      externalPeers: personExternalPeerStore,
      invitations: this.getInvitationService(),
      audit: this.auditStore,
      management: this.getUserManagementService(),
      linkedBrains: this.linkedBrains,
      ...(this.getChannelDescriptor
        ? { getChannelDescriptor: this.getChannelDescriptor }
        : {}),
      startPasskeyRegistration: (
        userId,
        context,
        delivery,
      ): Promise<UserPasskeyRegistration> =>
        this.getPasskeySetupCoordinator().startRegistration(
          userId,
          context,
          delivery,
        ),
    });
  }

  /**
   * A sign-in through a client that declares the identity it proves, such as
   * a homeserver keyed on the person's username, records that identity as a
   * verified claim on the person. The sign-in succeeds either way: a claim
   * of a channel this brain does not run is skipped.
   */
  private async recordSignInIdentity(input: {
    clientId: string;
    subject: string;
  }): Promise<void> {
    const claim = await this.clientStore.getIdentityClaim(input.clientId);
    if (!claim || !this.identityStore) return;
    if (
      this.isChannelTypeRegistered &&
      !this.isChannelTypeRegistered(claim.type)
    ) {
      return;
    }
    const user = await this.getUserStore().ensureUsername(input.subject);
    if (!user?.username) return;
    const subject = `${claim.subjectPrefix}${user.username}${claim.subjectSuffix}`;
    try {
      await this.identityStore.attachIdentity({
        userId: user.id,
        type: claim.type,
        subject,
        label: subject,
        verifiedAt: Date.now(),
        source: { kind: "provider", id: input.clientId },
      });
    } catch (error) {
      // Recording is a side effect of the sign-in, which already succeeded.
      this.logger?.warn("Could not record the identity a sign-in proved", {
        error,
        clientId: input.clientId,
      });
    }
  }

  /**
   * The person's account on this brain's own homeserver: one a sign-in through
   * the homeserver's client proved, never one made up from their username.
   */
  private async ownMatrixAccount(userId: string): Promise<string | undefined> {
    if (!this.identityStore || !this.isChannelTypeRegistered?.("matrix")) {
      return undefined;
    }
    for (const identity of await this.identityStore.listIdentities(userId)) {
      const { label } = identity;
      if (
        identity.type !== "matrix" ||
        identity.revokedAt !== null ||
        !label ||
        // The label is what it reads as; the key is what was proved.
        hashIdentityKey(
          normalizeIdentityKey({ type: "matrix", subject: label }),
        ) !== identity.identityKeyHash
      ) {
        continue;
      }
      for (const item of identity.evidence) {
        if (
          item.sourceKind !== "provider" ||
          item.sourceId === null ||
          item.assurance !== "verified"
        ) {
          continue;
        }
        const claim = await this.clientStore.getIdentityClaim(item.sourceId);
        if (claim?.type === "matrix" && label.endsWith(claim.subjectSuffix)) {
          return label;
        }
      }
    }
    return undefined;
  }

  /**
   * Links the Matrix account a linked brain speaks for. A side effect of a
   * sign-in that already succeeded: nothing here may undo it.
   */
  private async linkMatrixAccount(
    userId: string,
    account: LinkedBrainAccount,
    matrixUserId: string,
  ): Promise<void> {
    if (!this.linkedBrains || !this.isChannelTypeRegistered?.("matrix")) return;
    try {
      const outcome = await this.linkedBrains.attachMatrixAccount({
        userId,
        issuer: account.issuer,
        subject: account.subject,
        matrixUserId,
      });
      if (outcome.status === "taken") {
        await this.recordMatrixIgnored("taken", userId, account.issuer);
      }
      if (outcome.status !== "attached") return;
      await this.getAuditStore().append({
        actorUserId: userId,
        action: "auth.brain_sign_in.matrix_linked",
        targetType: "identity",
        targetId: outcome.identityId,
        metadata: { issuer: account.issuer },
      });
      this.onIdentityLinked?.({
        userId,
        identityId: outcome.identityId,
        type: "matrix",
      });
    } catch (error) {
      this.logger?.warn("Could not link the Matrix account of a linked brain", {
        error,
        userId,
      });
    }
  }

  private async recordLinked(userId: string, issuer: string): Promise<void> {
    await this.getAuditStore().append({
      actorUserId: userId,
      action: "auth.brain_sign_in.linked",
      targetType: "user",
      targetId: userId,
      metadata: { issuer },
    });
  }

  /** Part of the same side effect: failing to audit fails no sign-in. */
  private async recordMatrixIgnored(
    reason: MatrixIgnoredReason | "taken",
    userId: string,
    issuer: string,
  ): Promise<void> {
    try {
      await this.getAuditStore().append({
        actorUserId: userId,
        action: "auth.brain_sign_in.matrix_ignored",
        targetType: "user",
        targetId: userId,
        metadata: { reason, issuer },
      });
    } catch (error) {
      this.logger?.warn("Could not audit an ignored Matrix account", {
        error,
        userId,
        reason,
      });
    }
  }

  getUserStore(): AuthUserStore {
    return required(this.userStore);
  }

  getIdentityReconciliationService(): IdentityReconciliationService {
    return required(this.identityReconciliationService);
  }

  getPasskeySetupCoordinator(): PasskeySetupCoordinator {
    return required(this.passkeySetupCoordinator);
  }

  getPrincipalService(): AuthPrincipalService {
    return required(this.principalService);
  }

  getAdministrationService(): AuthAdministrationService {
    return required(this.administrationService);
  }

  getAccountService(): AuthAccountService {
    return required(this.accountService);
  }

  getInvitationService(): AuthInvitationService {
    return required(this.invitationService);
  }

  startInvitationDeliveryRecovery(): Promise<void> {
    return this.startLifecycle(async () => {
      await this.ensureStartedInternal();
      await this.invitationDeliverySupervisor?.start();
    });
  }

  getInterfacePrincipalStore(): InterfacePrincipalStore {
    return required(this.interfacePrincipalStore);
  }

  getEntityReadGrants(): EntityReadGrantStore {
    return new EntityReadGrantStore(this.runtimeDatabase.db);
  }

  getPeopleGroups(): PeopleGroupStore {
    return new PeopleGroupStore(this.runtimeDatabase.db);
  }

  async notifyReader(
    grantId: string,
    stillCurrent: () => Promise<boolean>,
  ): Promise<boolean> {
    if (!this.getInvitationDeliveryProvider) return false;
    const details = await this.getOnboardingDetails?.();
    const href = sharedWithMeUrl(this.issuer, details?.links?.studio);
    if (!href) return false;
    return sendGrantNotice(
      this.runtimeDatabase.db,
      grantId,
      href,
      this.getInvitationDeliveryProvider,
      stillCurrent,
    );
  }

  getAuditStore(): AuthAuditStore {
    return required(this.auditStore);
  }

  getAccountSettingsStore(): AuthAccountSettingsStore | undefined {
    if (!this.accountSettingsSealer) return undefined;
    this.accountSettingsStore ??= new AuthAccountSettingsStore(
      this.runtimeDatabase.db,
      this.accountSettingsSealer,
    );
    return this.accountSettingsStore;
  }

  hasPasskeyCredentials(): Promise<boolean> {
    return this.startLifecycle(async () => {
      await this.ensureStartedInternal();
      return this.setupFlow.isSetUp();
    });
  }

  getSetupUrl(issuer: string = this.issuer): string | undefined {
    return this.setupFlow.getSetupUrl(issuer);
  }

  getJwks(): Promise<JwksResponse> {
    return this.startLifecycle(async () => {
      await this.loadSigningKeys();
      const [oauthKey, a2aKey] = await Promise.all([
        this.keyStore.getPublicJwk(),
        this.a2aKeyStore.getPublicJwk(),
      ]);
      return { keys: [oauthKey, a2aKey] };
    });
  }

  getA2APrivateJwk(): Promise<A2APrivateJwk> {
    return this.startLifecycle(() => this.a2aKeyStore.getPrivateJwk());
  }

  private async loadSigningKeys(): Promise<void> {
    const keyResults = await Promise.allSettled([
      this.keyStore.getPrivateJwk(),
      this.a2aKeyStore.getPrivateJwk(),
    ]);
    // A failed sibling must not leave key work running past rollback.
    for (const result of keyResults) {
      if (result.status === "rejected") throw result.reason;
    }
  }

  private getUserManagementService(): AuthUserManagementService {
    return required(this.userManagementService);
  }

  private async initializeInternal(): Promise<void> {
    await this.ensureStartedInternal();
    if (this.autoStartInvitationDeliveryRecovery) {
      await this.invitationDeliverySupervisor?.start();
    }
    await this.projectConfiguredBrainAnchor();
    await this.loadSigningKeys();
    this.logger?.debug("Auth service signing keys loaded");

    if (this.issuesSetupLinks && !(await this.setupFlow.isSetUp())) {
      await this.setupFlow.ensureSetupToken();
      const setupUrl = this.getSetupUrl();
      if (setupUrl) {
        if (isLoopbackIssuer(this.issuer)) {
          this.logger?.warn(`Passkey setup required: ${setupUrl}`);
        } else {
          this.logger?.warn(
            "Passkey setup required. Ask through an Admin interface for the setup URL.",
          );
        }
      }
    }
    await this.oauthEndpoints.startClientMaintenance();
  }

  private async closeInternal(): Promise<void> {
    const errors: unknown[] = [];
    for (const close of [
      (): Promise<void> => this.oauthEndpoints.stopClientMaintenance(),
      (): Promise<void> =>
        this.invitationDeliverySupervisor?.close() ?? Promise.resolve(),
    ]) {
      try {
        await close();
      } catch (error) {
        errors.push(error);
      }
    }
    this.invitationDeliverySupervisor = undefined;
    this.accountSettingsStore = undefined;
    this.userStore = undefined;
    this.linkedBrains = undefined;
    this.identityReconciliationService = undefined;
    this.passkeySetupCoordinator = undefined;
    this.userManagementService = undefined;
    this.principalService = undefined;
    this.administrationService = undefined;
    this.accountService = undefined;
    this.invitationService = undefined;
    this.interfacePrincipalStore = undefined;
    this.auditStore = undefined;
    this.firstAdminInitialization = undefined;
    try {
      await this.runtimeDatabase.stop();
    } catch (error) {
      errors.push(error);
    }
    if (errors.length === 1) throw errors[0];
    if (errors.length > 1) {
      throw new AggregateError(errors, "Auth runtime shutdown failed");
    }
  }

  private profileDisplayName(
    profileEntityId: string | null,
  ): Promise<string | undefined> {
    return resolveProfileDisplayNameSafely(
      this.resolveProfileDisplayName,
      profileEntityId,
      this.logger,
    );
  }

  private async projectConfiguredBrainAnchor(): Promise<void> {
    const current = await this.getUserStore().getBrainAnchor();
    const profileDisplayName = await this.profileDisplayName(
      this.anchorProfileEntityId,
    );
    const displayName =
      profileDisplayName ??
      current?.displayName ??
      (this.anchor === "person"
        ? "Admin"
        : this.anchor === "team"
          ? "Team"
          : "Organization");
    await this.getUserStore().configureBrainAnchor({
      kind: this.anchor === "person" ? "person" : "collective",
      displayName,
      profileEntityId: this.anchorProfileEntityId,
      // Only a genuinely resolved profile name is authoritative for the
      // Anchor person's own account; fallbacks never overwrite local names.
      ...(profileDisplayName ? { subjectDisplayName: profileDisplayName } : {}),
    });
  }

  private async ensureFirstAdminUser(): Promise<AuthUser> {
    if (this.firstAdminInitialization) return this.firstAdminInitialization;

    const initialization = (async (): Promise<AuthUser> => {
      const existingUsers = await this.getUserStore().listUsers();
      const user = await this.getUserStore().ensureFirstAdminUser();
      await this.projectConfiguredBrainAnchor();
      if (!existingUsers.some((existing) => existing.id === user.id)) {
        await this.getAuditStore().append({
          action: "auth.user.created",
          targetType: "user",
          targetId: user.id,
          metadata: { role: user.role, status: user.status },
        });
      }
      return user;
    })();
    this.firstAdminInitialization = initialization;
    try {
      return await initialization;
    } finally {
      if (this.firstAdminInitialization === initialization) {
        this.firstAdminInitialization = undefined;
      }
    }
  }

  async resolveActiveSession(
    request: Request,
  ): Promise<{ session: AuthSessionRecord; user: AuthUser } | undefined> {
    await this.ensureStarted();
    return this.getPrincipalService().resolveActiveSession(request);
  }
}

function required<T>(value: T | undefined): T {
  if (!value) throw new Error("Auth service has not been initialized");
  return value;
}

/** An account on another brain, as the way in it is here. */
function linkedBrainIdentity(account: LinkedBrainAccount): SetupIdentity {
  return {
    type: "oauth",
    issuer: account.issuer,
    subject: account.subject,
    label: account.label,
    verifiedAt: Date.now(),
    source: { kind: "provider", id: account.issuer },
  };
}

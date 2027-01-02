import type { Sealer } from "@brains/plugins";
import type {
  A2APrivateJwk,
  AuthIdentityLinkedPayload,
} from "@brains/contracts";
import type {
  ChannelDeliveryProvider,
  ChannelDescriptor,
} from "@brains/plugins";
import type { Logger } from "@brains/utils/logger";
import type { AuthAccountService } from "./account-service";
import { AuthAccountSettingsStore } from "./account-settings-store";
import type { AuthBrainAnchorConfigKind } from "@brains/contracts";
import type { AuthAdministrationService } from "./administration-service";
import type { AuthAuditStore } from "./audit-store";
import {
  enterLifecycle,
  lifecycleServices,
  type AuthLifecycle,
} from "./auth-lifecycle";
import {
  createAuthRuntimeServices,
  type AuthRuntimeServices,
} from "./auth-runtime-services";
import { EntityReadGrantStore } from "./entity-read-grant-store";
import { PeopleGroupStore } from "./people-group-store";
import { sendGrantNotice } from "./entity-grant-notice";
import { FailedSignIns } from "./failed-sign-ins";
import { RuntimeAuthorizationCodeStore } from "./auth-code-store";
import { RuntimeOAuthClientStore } from "./client-store";
import type { ClientMetadataDocumentResolver } from "./client-metadata-document";
import type { IdentityReconciliationService } from "./identity-reconciliation-service";
import type { AuthIdentityStore } from "./identity-store";
import type { InterfacePrincipalStore } from "./interface-principal-store";
import {
  DEFAULT_INVITATION_DELIVERY_RECOVERY_STALE_MS,
  type AuthInvitationService,
} from "./invitation-service";
import { DEFAULT_INVITATION_DELIVERY_RECOVERY_INTERVAL_MS } from "./invitation-delivery-supervisor";
import { A2AKeyStore, AuthKeyStore } from "./key-store";
import { OAuthEndpoints, type OpenIdProfile } from "./oauth-endpoints";
import {
  PasskeyService,
  type PasskeyRegistrationUser,
} from "./passkey-service";
import type { PasskeySetupCoordinator } from "./passkey-setup-coordinator";
import { resolveProfileDisplayNameSafely } from "./profile-display-name";
import type { OnboardingContext } from "./invitation-delivery";
import { sharedWithMeUrl, type OnboardingDetails } from "./onboarding-emails";
import { RuntimeA2APeerTrustStore } from "./peer-trust-store";
import type { AuthPrincipalService } from "./principal-service";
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
import type { JwksResponse } from "./types";
import type { AuthUserStore } from "./user-store";
import { WebAuthnEndpoints } from "./webauthn-endpoints";
import type { BrainSignIn, BrainSignInNetwork } from "./brain-sign-in";
import { BrainSignInAccounts } from "./brain-sign-in-accounts";
import { SignInApprovalStore } from "./sign-in-approval-store";
import { SignInIdentities } from "./sign-in-identities";
import type { LinkedBrains } from "./linked-brains";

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
   * Whether `initialize` issues the first-passkey setup link. A token issued
   * by another process replaces the one whose link was already handed out.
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

/** Work that runs on its own while the runtime is started. */
type BackgroundWork = "invitation-delivery-recovery" | "client-maintenance";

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
  private readonly logger: Logger | undefined;
  readonly signInIdentities: SignInIdentities;
  private accountSettingsStore: AuthAccountSettingsStore | undefined;
  private lifecycle: AuthLifecycle = { state: "stopped" };
  /** Starts again when a failed call closed the runtime and the next opens it. */
  private readonly backgroundWork = new Set<BackgroundWork>();
  private identityStore: AuthIdentityStore | undefined;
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
    this.refreshTokenStore = new RuntimeRefreshTokenStore(
      this.runtimeDatabase,
      this.keyStore,
    );
    this.appPasswordStore = new RuntimeAppPasswordStore(this.runtimeDatabase);
    this.peerTrustStore = new RuntimeA2APeerTrustStore(this.runtimeDatabase);
    this.passkeyService = new PasskeyService({
      runtimeDatabase: this.runtimeDatabase,
      keyStore: this.keyStore,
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
        (await this.services?.linkedBrains.exist()) ?? false,
      setupTokenTtlSeconds: this.setupTokenTtlSeconds,
      resolveSessionUserId: async (request): Promise<string | undefined> =>
        (await this.resolveActiveSession(request))?.user.id,
    });
    this.signInApprovals = new SignInApprovalStore(this.runtimeDatabase);
    const failedSignIns = new FailedSignIns(() => this.getAuditStore());
    this.brainSignIn = new BrainSignInAccounts({
      ...(options.brainSignInNetwork
        ? { network: options.brainSignInNetwork }
        : {}),
      runtimeDatabase: this.runtimeDatabase,
      sessionStore: this.sessionStore,
      setupFlow: this.setupFlow,
      ensureStarted: (): Promise<void> => this.ensureStarted(),
      resolveActiveSession: (
        request,
      ): ReturnType<AuthRuntime["resolveActiveSession"]> =>
        this.resolveActiveSession(request),
      getIdentityStore: (): AuthIdentityStore => required(this.identityStore),
      getAuditStore: (): AuthAuditStore => this.getAuditStore(),
      failedSignIns,
      getPasskeySetupCoordinator: (): PasskeySetupCoordinator =>
        this.getPasskeySetupCoordinator(),
      getLinkedBrains: (): LinkedBrains | undefined =>
        this.services?.linkedBrains,
      isChannelTypeRegistered: this.isChannelTypeRegistered,
      onIdentityLinked: options.onIdentityLinked,
      logger: this.logger,
    }).createSignIn();
    this.signInIdentities = new SignInIdentities({
      clientStore: this.clientStore,
      getIdentityStore: (): AuthIdentityStore | undefined => this.identityStore,
      getUserStore: (): AuthUserStore => this.getUserStore(),
      isChannelTypeRegistered: this.isChannelTypeRegistered,
      logger: this.logger,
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
        const matrixUserId = await this.signInIdentities.ownMatrixAccount(
          user.id,
        );
        return {
          name: user.displayName,
          preferredUsername: user.username,
          ...(matrixUserId ? { matrixUserId } : {}),
        };
      },
      onCodeRedeemed: (input): Promise<void> =>
        this.signInIdentities.recordSignInIdentity(input),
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
      failedSignIns,
      validateTargetedRegistration: async (setup): Promise<void> => {
        await this.getPasskeySetupCoordinator().validateTargetedRegistration(
          setup,
        );
      },
      completeTargetedRegistration: async (setup, passkey): Promise<void> => {
        await this.getPasskeySetupCoordinator().completeTargetedRegistration(
          setup,
          { passkey },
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

  private get services(): AuthRuntimeServices | undefined {
    return lifecycleServices(this.lifecycle);
  }

  close(): Promise<void> {
    if (!this.closePromise) {
      // Invalidate at admission, not during teardown: a later initialization
      // belongs to the next lifecycle and must keep its own cached promise.
      this.initialization = undefined;
      this.closePromise = this.enqueueLifecycle(() => {
        this.backgroundWork.clear();
        return this.closeInternal();
      });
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
    if (this.lifecycle.state === "started") return;

    this.lifecycle = enterLifecycle(this.lifecycle, "start", {
      state: "starting",
    });
    await this.runtimeDatabase.start();
    const services = this.createServices();
    this.identityStore = services.identityStore;
    this.lifecycle = enterLifecycle(this.lifecycle, "ready", {
      state: "started",
      services,
    });
    for (const work of this.backgroundWork) {
      await this.startBackgroundWork(work);
    }
  }

  private async startBackgroundWork(work: BackgroundWork): Promise<void> {
    if (work === "client-maintenance") {
      await this.oauthEndpoints.startClientMaintenance();
    } else {
      await required(this.services).invitationDeliverySupervisor.start();
    }
    this.backgroundWork.add(work);
  }

  private createServices(): AuthRuntimeServices {
    return createAuthRuntimeServices({
      db: this.runtimeDatabase.db,
      issuer: this.issuer,
      trustedIssuers: this.trustedIssuers,
      allowLocalhostIssuers: this.allowLocalhostIssuers,
      anchor: this.anchor,
      setupTokenTtlSeconds: this.setupTokenTtlSeconds,
      invitationDeliveryRecoveryIntervalMs:
        this.invitationDeliveryRecoveryIntervalMs,
      invitationDeliveryRecoveryStaleMs: this.invitationDeliveryRecoveryStaleMs,
      sessionStore: this.sessionStore,
      refreshTokenStore: this.refreshTokenStore,
      appPasswordStore: this.appPasswordStore,
      authCodeStore: this.authCodeStore,
      passkeyService: this.passkeyService,
      setupFlow: this.setupFlow,
      signInApprovals: this.signInApprovals,
      brainSignIn: this.brainSignIn,
      getInvitationDeliveryProvider: this.getInvitationDeliveryProvider,
      getChannelDescriptor: this.getChannelDescriptor,
      isChannelTypeRegistered: this.isChannelTypeRegistered,
      resolveProfileDisplayName: this.resolveProfileDisplayName,
      onAccountDeleted: this.onAccountDeleted,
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
      runBackgroundOperation: this.runBackgroundOperation,
      ensureFirstAdminUser: (): Promise<AuthUser> =>
        this.ensureFirstAdminUser(),
      getJwks: (): Promise<JwksResponse> => this.getJwks(),
      getInvitationService: (): AuthInvitationService =>
        this.getInvitationService(),
      logger: this.logger,
    });
  }

  getUserStore(): AuthUserStore {
    return required(this.services).userStore;
  }

  getIdentityReconciliationService(): IdentityReconciliationService {
    return required(this.services).identityReconciliationService;
  }

  getPasskeySetupCoordinator(): PasskeySetupCoordinator {
    return required(this.services).passkeySetupCoordinator;
  }

  getPrincipalService(): AuthPrincipalService {
    return required(this.services).principalService;
  }

  getAdministrationService(): AuthAdministrationService {
    return required(this.services).administrationService;
  }

  getAccountService(): AuthAccountService {
    return required(this.services).accountService;
  }

  getInvitationService(): AuthInvitationService {
    return required(this.services).invitationService;
  }

  startInvitationDeliveryRecovery(): Promise<void> {
    return this.startLifecycle(async () => {
      await this.ensureStartedInternal();
      await this.startBackgroundWork("invitation-delivery-recovery");
    });
  }

  getInterfacePrincipalStore(): InterfacePrincipalStore {
    return required(this.services).interfacePrincipalStore;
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
    return required(this.services).auditStore;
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

  private async initializeInternal(): Promise<void> {
    await this.ensureStartedInternal();
    if (this.autoStartInvitationDeliveryRecovery) {
      await this.startBackgroundWork("invitation-delivery-recovery");
    }
    await this.projectConfiguredBrainAnchor();
    await this.loadSigningKeys();
    this.logger?.debug("Auth service signing keys loaded");

    if (this.issuesSetupLinks && !(await this.setupFlow.isSetUp())) {
      await this.setupFlow.ensureSetupToken();
    }
    await this.startBackgroundWork("client-maintenance");
  }

  private async closeInternal(): Promise<void> {
    const errors: unknown[] = [];
    this.lifecycle = enterLifecycle(this.lifecycle, "close", {
      state: "closing",
      services: this.services,
    });
    for (const close of [
      (): Promise<void> => this.oauthEndpoints.stopClientMaintenance(),
      (): Promise<void> =>
        this.services?.invitationDeliverySupervisor.close() ??
        Promise.resolve(),
    ]) {
      try {
        await close();
      } catch (error) {
        errors.push(error);
      }
    }
    this.lifecycle = { state: "closing", services: undefined };
    this.accountSettingsStore = undefined;
    this.firstAdminInitialization = undefined;
    try {
      await this.runtimeDatabase.stop();
    } catch (error) {
      errors.push(error);
    }
    this.lifecycle = enterLifecycle(this.lifecycle, "stop", {
      state: "stopped",
    });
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

import type {
  AuthBrainAnchorConfigKind,
  UserPasskeyRegistration,
} from "@brains/contracts";
import type {
  ChannelDeliveryProvider,
  ChannelDescriptor,
} from "@brains/plugins";
import type { Logger } from "@brains/utils/logger";
import { AuthAccountService } from "./account-service";
import { AuthAdministrationService } from "./administration-service";
import type { RuntimeAppPasswordStore } from "./app-password-store";
import { AuthAuditStore } from "./audit-store";
import type { RuntimeAuthorizationCodeStore } from "./auth-code-store";
import type { BrainSignIn } from "./brain-sign-in";
import { AuthCredentialStore } from "./credential-store";
import { IdentityReconciliationService } from "./identity-reconciliation-service";
import { AuthIdentityStore } from "./identity-store";
import { InterfacePrincipalStore } from "./interface-principal-store";
import type { OnboardingContext } from "./invitation-delivery";
import { InvitationDeliverySupervisor } from "./invitation-delivery-supervisor";
import { AuthInvitationService } from "./invitation-service";
import { LinkedBrains } from "./linked-brains";
import type { PasskeyService } from "./passkey-service";
import { PasskeySetupCoordinator } from "./passkey-setup-coordinator";
import { PersonExternalPeerStore } from "./person-external-peer-store";
import { AuthPrincipalService } from "./principal-service";
import type { RuntimeRefreshTokenStore } from "./refresh-token-store";
import type { AuthRuntimeDB } from "./runtime-db";
import type { AuthUser } from "./runtime-schema";
import type { RuntimeAuthSessionStore } from "./session-store";
import type { SetupFlow } from "./setup-flow";
import type { SignInApprovalStore } from "./sign-in-approval-store";
import { TargetedSetupService } from "./targeted-setup-service";
import type { JwksResponse } from "./types";
import { AuthUserManagementService } from "./user-management-service";
import { AuthUserStore } from "./user-store";

export interface AuthRuntimeServicesOptions {
  db: AuthRuntimeDB;
  issuer: string;
  trustedIssuers: Set<string>;
  allowLocalhostIssuers: boolean;
  anchor: AuthBrainAnchorConfigKind;
  setupTokenTtlSeconds: number;
  invitationDeliveryRecoveryIntervalMs: number;
  invitationDeliveryRecoveryStaleMs: number;
  sessionStore: RuntimeAuthSessionStore;
  refreshTokenStore: RuntimeRefreshTokenStore;
  appPasswordStore: RuntimeAppPasswordStore;
  authCodeStore: RuntimeAuthorizationCodeStore;
  passkeyService: PasskeyService;
  setupFlow: SetupFlow;
  signInApprovals: SignInApprovalStore;
  brainSignIn: BrainSignIn;
  getInvitationDeliveryProvider:
    ((channelType: string) => ChannelDeliveryProvider | undefined) | undefined;
  getChannelDescriptor:
    ((channelType: string) => ChannelDescriptor | undefined) | undefined;
  isChannelTypeRegistered: ((channelType: string) => boolean) | undefined;
  resolveProfileDisplayName:
    ((profileEntityId: string) => Promise<string | undefined>) | undefined;
  onAccountDeleted: ((actorId: string) => void) | undefined;
  getOnboardingContext: () => Promise<OnboardingContext>;
  runBackgroundOperation: (operation: () => Promise<void>) => Promise<void>;
  ensureFirstAdminUser: () => Promise<AuthUser>;
  getJwks: () => Promise<JwksResponse>;
  /** The services of the lifetime a deferred call runs in; these throw outside one. */
  getInvitationService: () => AuthInvitationService;
  getPasskeySetupCoordinator: () => PasskeySetupCoordinator;
  logger: Logger | undefined;
}

export interface AuthRuntimeServices {
  userStore: AuthUserStore;
  identityStore: AuthIdentityStore;
  linkedBrains: LinkedBrains;
  identityReconciliationService: IdentityReconciliationService;
  passkeySetupCoordinator: PasskeySetupCoordinator;
  principalService: AuthPrincipalService;
  administrationService: AuthAdministrationService;
  accountService: AuthAccountService;
  invitationService: AuthInvitationService;
  invitationDeliverySupervisor: InvitationDeliverySupervisor;
  interfacePrincipalStore: InterfacePrincipalStore;
  auditStore: AuthAuditStore;
}

/** Builds the services that need an open database: one set per runtime lifetime. */
export function createAuthRuntimeServices(
  options: AuthRuntimeServicesOptions,
): AuthRuntimeServices {
  const identityStore = new AuthIdentityStore(options.db, {
    hasDeliveryProvider: (type): boolean =>
      options.getInvitationDeliveryProvider?.(type)?.channelType === type,
    ...(options.isChannelTypeRegistered
      ? { isChannelTypeRegistered: options.isChannelTypeRegistered }
      : {}),
  });
  const userStore = new AuthUserStore(options.db);
  const identityReconciliationService = new IdentityReconciliationService({
    identities: identityStore,
    users: userStore,
  });
  const linkedBrains = new LinkedBrains({
    db: options.db,
    sessions: options.sessionStore,
    refreshTokens: options.refreshTokenStore,
    appPasswords: options.appPasswordStore,
    authCodes: options.authCodeStore,
  });
  const targetedSetupService = new TargetedSetupService(
    options.db,
    identityStore,
  );
  const interfacePrincipalStore = new InterfacePrincipalStore(options.db);
  const personExternalPeerStore = new PersonExternalPeerStore(options.db);
  const auditStore = new AuthAuditStore(options.db);
  const invitationService = new AuthInvitationService({
    db: options.db,
    issuer: options.issuer,
    setupTokenTtlSeconds: options.setupTokenTtlSeconds,
    deliveryRecoveryStaleMs: options.invitationDeliveryRecoveryStaleMs,
    audit: auditStore,
    ...(options.getInvitationDeliveryProvider
      ? { getDeliveryProvider: options.getInvitationDeliveryProvider }
      : {}),
    ...(options.getChannelDescriptor
      ? { getChannelDescriptor: options.getChannelDescriptor }
      : {}),
    getOnboardingContext: options.getOnboardingContext,
  });
  const invitationDeliverySupervisor = new InvitationDeliverySupervisor(
    options.invitationDeliveryRecoveryIntervalMs,
    (now): Promise<void> =>
      options.runBackgroundOperation(async () => {
        await options.getInvitationService().recoverInterruptedDeliveries(now);
      }),
    {
      onError: (error): void => {
        options.logger?.warn("Failed to recover invitation delivery", {
          error,
        });
      },
    },
  );
  const passkeySetupCoordinator = new PasskeySetupCoordinator({
    issuer: options.issuer,
    users: userStore,
    identities: identityStore,
    audit: auditStore,
    setupFlow: options.setupFlow,
    targetedSetup: targetedSetupService,
    ...(options.getChannelDescriptor
      ? { getChannelDescriptor: options.getChannelDescriptor }
      : {}),
  });
  const userManagementService = new AuthUserManagementService({
    users: userStore,
    audit: auditStore,
    sessions: options.sessionStore,
    refreshTokens: options.refreshTokenStore,
    authCodes: options.authCodeStore,
    endPendingBrainSignIns: (userId): void =>
      options.brainSignIn.endPendingFor(userId),
    consumeTargetedSetupTokensForUser: (userId): Promise<number> =>
      options.setupFlow.consumeTargetedSetupTokensForUser(userId),
    ...(options.onAccountDeleted
      ? { onUserDeleted: options.onAccountDeleted }
      : {}),
  });
  const principalService = new AuthPrincipalService({
    appPasswords: options.appPasswordStore,
    audit: auditStore,
    issuer: options.issuer,
    trustedIssuers: options.trustedIssuers,
    allowLocalhostIssuers: options.allowLocalhostIssuers,
    users: userStore,
    identities: identityStore,
    sessions: options.sessionStore,
    refreshTokens: options.refreshTokenStore,
    ensureFirstAdminUser: (): Promise<AuthUser> =>
      options.ensureFirstAdminUser(),
    getJwks: (): Promise<JwksResponse> => options.getJwks(),
  });
  const credentialStore = new AuthCredentialStore(options.db);
  const accountService = new AuthAccountService({
    users: userStore,
    identities: identityStore,
    credentials: credentialStore,
    sessions: options.sessionStore,
    refreshTokens: options.refreshTokenStore,
    authCodes: options.authCodeStore,
    endPendingBrainSignIns: (userId): void =>
      options.brainSignIn.endPendingFor(userId),
    appPasswords: options.appPasswordStore,
    passkeys: options.passkeyService,
    audit: auditStore,
    signInApprovals: options.signInApprovals,
    linkedBrains: linkedBrains,
    ...(options.isChannelTypeRegistered
      ? { isChannelTypeRegistered: options.isChannelTypeRegistered }
      : {}),
  });
  const administrationService = new AuthAdministrationService({
    configuredAnchorKind: options.anchor,
    ...(options.resolveProfileDisplayName
      ? { resolveProfileDisplayName: options.resolveProfileDisplayName }
      : {}),
    users: userStore,
    identities: identityStore,
    credentials: credentialStore,
    externalPeers: personExternalPeerStore,
    invitations: invitationService,
    audit: auditStore,
    management: userManagementService,
    linkedBrains: linkedBrains,
    ...(options.getChannelDescriptor
      ? { getChannelDescriptor: options.getChannelDescriptor }
      : {}),
    startPasskeyRegistration: (
      userId,
      context,
      delivery,
    ): Promise<UserPasskeyRegistration> =>
      options
        .getPasskeySetupCoordinator()
        .startRegistration(userId, context, delivery),
  });
  return {
    userStore,
    identityStore,
    linkedBrains,
    identityReconciliationService,
    passkeySetupCoordinator,
    principalService,
    administrationService,
    accountService,
    invitationService,
    invitationDeliverySupervisor,
    interfacePrincipalStore,
    auditStore,
  };
}

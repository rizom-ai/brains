import type {
  AuthIdentityProposalInput,
  AuthIdentityReconciliationResponse,
  AuthIdentitySummary,
  AuthInvitationChannelSummary,
  AuthMutationContext,
  AuthPrincipal,
  AuthSetupDeliveryInput,
  UserPasskeyRegistration,
} from "@brains/contracts";
import type { ChannelDescriptor } from "@brains/plugins";
import type { AuthAdminOperations } from "./admin-endpoints";
import type { AuthAdministrationService } from "./administration-service";
import { identitySummary } from "./identity-summary";
import type { AuthUserStore } from "./user-store";

/** What the admin endpoints ask of the auth service. */
export interface AdministeredAuth extends Pick<
  AuthAdministrationService,
  | "listUsers"
  | "getBrainAnchor"
  | "listAuditEvents"
  | "listAdminUsers"
  | "listPersonExternalPeers"
  | "listUserIdentities"
  | "listUserPasskeys"
  | "cancelInvitation"
  | "confirmManualInvitationDelivery"
  | "createInvitation"
  | "createUser"
  | "inviteExternalPeerPerson"
  | "resendInvitation"
  | "linkExternalPeer"
  | "unlinkExternalPeer"
  | "updateUserRole"
  | "updateUserStatus"
  | "deleteSuspendedUser"
  | "attachIdentity"
  | "detachIdentity"
  | "revokePasskey"
> {
  resolveSession(request: Request): Promise<AuthPrincipal | undefined>;
  listInvitationChannels(): Promise<AuthInvitationChannelSummary[]>;
  reconcileIdentityProposals(
    claims: AuthIdentityProposalInput[],
  ): Promise<AuthIdentityReconciliationResponse>;
  startPasskeyRegistrationForUser(
    userId: string,
    context: AuthMutationContext,
    delivery?: AuthSetupDeliveryInput,
  ): Promise<UserPasskeyRegistration>;
  revokeUserSessionsAndRefreshTokens(
    userId: string,
    context: AuthMutationContext,
  ): Promise<{ sessions: number; refreshTokens: number }>;
}

export interface AdminOperationsOptions {
  getUserStore: () => AuthUserStore;
  getChannelDescriptor:
    ((channelType: string) => ChannelDescriptor | undefined) | undefined;
}

/** The admin endpoints' operations, each audited as the person who asked. */
export function adminOperations(
  auth: AdministeredAuth,
  options: AdminOperationsOptions,
): AuthAdminOperations {
  return {
    resolveSession: (adminRequest) => auth.resolveSession(adminRequest),
    listUsers: () => auth.listUsers(),
    getBrainAnchor: () => auth.getBrainAnchor(),
    listAuditEvents: () => auth.listAuditEvents(),
    listInvitationChannels: () => auth.listInvitationChannels(),
    listAdminUsers: () => auth.listAdminUsers(),
    reconcileIdentityProposals: (claims) =>
      auth.reconcileIdentityProposals(claims),
    listPersonExternalPeers: (personId) =>
      auth.listPersonExternalPeers(personId),
    listUserIdentities: (userId) => auth.listUserIdentities(userId),
    listUserPasskeys: (userId) => auth.listUserPasskeys(userId),
    cancelInvitation: (invitationId, actorUserId) =>
      auth.cancelInvitation(invitationId, { actorUserId }),
    confirmManualInvitationDelivery: (
      invitationId,
      deliveryAttemptId,
      actorUserId,
    ) =>
      auth.confirmManualInvitationDelivery(invitationId, deliveryAttemptId, {
        actorUserId,
      }),
    createInvitation: (input, actorUserId) =>
      auth.createInvitation(input, { actorUserId }),
    createUser: (input, actorUserId) => auth.createUser(input, { actorUserId }),
    inviteExternalPeerPerson: (input, actorUserId) =>
      auth.inviteExternalPeerPerson(input, { actorUserId }),
    resendInvitation: (invitationId, actorUserId) =>
      auth.resendInvitation(invitationId, { actorUserId }),
    linkExternalPeer: (input, actorUserId) =>
      auth.linkExternalPeer(input, { actorUserId }),
    unlinkExternalPeer: (input, actorUserId) =>
      auth.unlinkExternalPeer(input, { actorUserId }),
    updateUserRole: (userId, role, actorUserId) =>
      auth.updateUserRole(userId, role, { actorUserId }),
    updateUserStatus: (userId, status, actorUserId) =>
      auth.updateUserStatus(userId, status, { actorUserId }),
    deleteUser: (userId, actorUserId) =>
      auth.deleteSuspendedUser(userId, { actorUserId }),
    attachIdentity: async (input, actorUserId) =>
      identitySummary(
        await auth.attachIdentity(input, { actorUserId }),
        input.userId,
        {
          genericChannelLabel: "omit",
          getChannelDescriptor: options.getChannelDescriptor,
        },
      ),
    detachIdentity: async (
      identityId,
      actorUserId,
    ): Promise<AuthIdentitySummary> => {
      const identity = await auth.detachIdentity(identityId, { actorUserId });
      const user = await options
        .getUserStore()
        .getUserByPersonId(identity.personId);
      if (!user) throw new Error("Identity person has no auth user");
      return identitySummary(identity, user.id, {
        genericChannelLabel: "omit",
        getChannelDescriptor: options.getChannelDescriptor,
      });
    },
    revokePasskey: (credentialId, actorUserId) =>
      auth.revokePasskey(credentialId, { actorUserId }),
    startPasskeyRegistration: (userId, actorUserId, delivery) =>
      auth.startPasskeyRegistrationForUser(userId, { actorUserId }, delivery),
    revokeUserSessionsAndRefreshTokens: (userId, actorUserId) =>
      auth.revokeUserSessionsAndRefreshTokens(userId, { actorUserId }),
  };
}

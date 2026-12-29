import { sha256Base64Url } from "@brains/utils/hash";
import { capitalize } from "@brains/utils/string-utils";
import type {
  PublicKeyCredentialCreationOptionsJSON,
  RegistrationResponseJSON,
} from "@simplewebauthn/server";
import type {
  AuthAccountAppPassword,
  AuthAccountAppPasswordSecret,
  AuthAccountConnectedChannel,
  AuthAccountLinkedBrain,
  AuthAccountSnapshot,
  AuthAccountSessionSummary,
  AuthAppPasswordAccess,
} from "@brains/contracts";
import type {
  AppPasswordPersistence,
  AppPasswordRecord,
} from "./app-password-store";
import type { AuthorizationCodePersistence } from "./auth-code-store";
import { AuthAuditStore } from "./audit-store";
import type { AuthCredentialStore } from "./credential-store";
import {
  identityClaimState,
  type AuthIdentityRecord,
  type AuthIdentityStore,
} from "./identity-store";
import type { PasskeyService, WebAuthnRequestContext } from "./passkey-service";
import { appPasswordUsername } from "./app-password-store";
import { passkeySummary } from "./passkey-summary";
import type { RuntimeRefreshTokenStore } from "./refresh-token-store";
import type {
  AuthSessionRecord,
  RuntimeAuthSessionStore,
} from "./session-store";
import type { AuthUser } from "./runtime-schema";
import type { AuthUserStore } from "./user-store";
import { nowSeconds } from "@brains/utils/date";
import type { SignInApprovalStore } from "./sign-in-approval-store";
import type { LinkedBrainRemoval, LinkedBrains } from "./linked-brains";

export interface AuthAccountContext {
  userId: string;
  sessionId: string;
}

export interface AuthAccountServiceOptions {
  users: AuthUserStore;
  identities: AuthIdentityStore;
  credentials: AuthCredentialStore;
  sessions: RuntimeAuthSessionStore;
  refreshTokens: RuntimeRefreshTokenStore;
  authCodes: Pick<AuthorizationCodePersistence, "revokeCodesForSubject">;
  /** Ends what they started with another brain and have not finished. */
  endPendingBrainSignIns(userId: string): void;
  appPasswords: AppPasswordPersistence;
  passkeys: PasskeyService;
  audit: AuthAuditStore;
  signInApprovals: Pick<SignInApprovalStore, "list" | "forget">;
  linkedBrains: Pick<LinkedBrains, "remove">;
  isChannelTypeRegistered?: (channelType: string) => boolean;
}

export class AuthAccountService {
  private readonly users: AuthUserStore;
  private readonly identities: AuthIdentityStore;
  private readonly credentials: AuthCredentialStore;
  private readonly sessions: RuntimeAuthSessionStore;
  private readonly refreshTokens: RuntimeRefreshTokenStore;
  private readonly authCodes: Pick<
    AuthorizationCodePersistence,
    "revokeCodesForSubject"
  >;
  private readonly endPendingBrainSignIns: (userId: string) => void;
  private readonly appPasswords: AppPasswordPersistence;
  private readonly passkeys: PasskeyService;
  private readonly audit: AuthAuditStore;
  private readonly signInApprovals: Pick<
    SignInApprovalStore,
    "list" | "forget"
  >;
  private readonly linkedBrains: Pick<LinkedBrains, "remove">;
  private readonly isChannelTypeRegistered:
    ((channelType: string) => boolean) | undefined;

  constructor(options: AuthAccountServiceOptions) {
    this.users = options.users;
    this.identities = options.identities;
    this.credentials = options.credentials;
    this.sessions = options.sessions;
    this.refreshTokens = options.refreshTokens;
    this.authCodes = options.authCodes;
    this.endPendingBrainSignIns = options.endPendingBrainSignIns;
    this.appPasswords = options.appPasswords;
    this.passkeys = options.passkeys;
    this.audit = options.audit;
    this.signInApprovals = options.signInApprovals;
    this.linkedBrains = options.linkedBrains;
    this.isChannelTypeRegistered = options.isChannelTypeRegistered;
  }

  async getSnapshot(context: AuthAccountContext): Promise<AuthAccountSnapshot> {
    const user = await this.requireActiveUser(context.userId);
    const [
      identities,
      passkeys,
      sessions,
      profileEntityId,
      appPasswords,
      signInApprovals,
    ] = await Promise.all([
      this.identities.listIdentities(user.id),
      this.credentials.listPasskeys(user.id),
      this.sessions.listAccountSessionsForSubject(user.id),
      this.anchorProfileEntityId(user.personId),
      this.appPasswords.list(user.id),
      this.signInApprovals.list(user.id),
    ]);
    return {
      displayName: user.displayName,
      role: user.role,
      ...(profileEntityId ? { profileEntityId } : {}),
      passkeys: passkeys.map(passkeySummary),
      appPasswords: appPasswords.map(appPasswordSummary),
      connectedChannels: identities.flatMap((identity) =>
        connectedChannelSummary(identity, this.isChannelTypeRegistered),
      ),
      linkedBrains: identities.flatMap(linkedBrainSummary),
      signInApprovals: signInApprovals.map((approval) => ({
        clientId: approval.clientId,
        host: hostOf(approval.clientId),
        approvedAt: approval.approvedAt,
      })),
      pluginSettings: [],
      sessions: sessions.map((session) =>
        sessionSummary(session, context.sessionId),
      ),
    };
  }

  /**
   * The Studio profile entity owning this person's display name, when they are
   * the configured personal Anchor. A profile-owned name is not self-editable.
   */
  private async anchorProfileEntityId(
    personId: string,
  ): Promise<string | undefined> {
    const anchor = await this.users.getBrainAnchor();
    return anchor?.kind === "person" &&
      anchor.subjectId === personId &&
      anchor.profileEntityId
      ? anchor.profileEntityId
      : undefined;
  }

  async updateDisplayName(
    context: AuthAccountContext,
    displayName: string,
  ): Promise<AuthAccountSnapshot> {
    const user = await this.requireActiveUser(context.userId);
    if (await this.anchorProfileEntityId(user.personId)) {
      throw new Error(
        "The Anchor display name is managed by the Anchor profile; edit it in the Studio",
      );
    }
    await this.users.updateDisplayName(context.userId, displayName);
    await this.audit.append({
      actorUserId: context.userId,
      action: "auth.account.display_name_updated",
      targetType: "user",
      targetId: context.userId,
    });
    return this.getSnapshot(context);
  }

  async renamePasskey(
    context: AuthAccountContext,
    credentialId: string,
    name: string,
  ): Promise<AuthAccountSnapshot> {
    await this.requireActiveUser(context.userId);
    await this.credentials.renameOwnedPasskey(
      credentialId,
      context.userId,
      name,
    );
    await this.audit.append({
      actorUserId: context.userId,
      action: "auth.account.passkey_renamed",
      targetType: "passkey",
      targetId: credentialId,
    });
    return this.getSnapshot(context);
  }

  async revokePasskey(
    context: AuthAccountContext,
    credentialId: string,
  ): Promise<AuthAccountSnapshot> {
    await this.requireActiveUser(context.userId);
    await this.credentials.revokeOwnedPasskeyIfWayInRemains(
      credentialId,
      context.userId,
      async (tx) => {
        await this.identities.detachIdentityBySubject(
          { userId: context.userId, type: "passkey", subject: credentialId },
          tx,
        );
        await new AuthAuditStore(tx).append({
          actorUserId: context.userId,
          action: "auth.account.passkey_revoked",
          targetType: "passkey",
          targetId: credentialId,
        });
      },
    );
    return this.getSnapshot(context);
  }

  /**
   * A username and password for a client that cannot sign in with a passkey.
   * The password is returned here and nowhere else. A public-level account
   * has nothing such a client may reach, so it cannot create one.
   */
  async createAppPassword(
    context: AuthAccountContext,
    input: { label: string; access: AuthAppPasswordAccess },
  ): Promise<{
    account: AuthAccountSnapshot;
    appPassword: AuthAccountAppPasswordSecret;
  }> {
    const user = await this.requireActiveUser(context.userId);
    if (user.role === "public") {
      throw new Error("This account cannot create app passwords");
    }
    const issued = await this.appPasswords.create({
      userId: user.id,
      label: input.label,
      access: input.access,
      sessionId: context.sessionId,
    });
    await this.audit.append({
      actorUserId: user.id,
      action: "auth.account.app_password_created",
      targetType: "app_password",
      targetId: issued.record.id,
      metadata: { access: issued.record.access },
    });
    return {
      account: await this.getSnapshot(context),
      appPassword: { username: issued.username, password: issued.password },
    };
  }

  async revokeAppPassword(
    context: AuthAccountContext,
    appPasswordId: string,
  ): Promise<AuthAccountSnapshot> {
    await this.requireActiveUser(context.userId);
    if (!(await this.appPasswords.revoke(context.userId, appPasswordId))) {
      throw new Error("App password not found");
    }
    await this.audit.append({
      actorUserId: context.userId,
      action: "auth.account.app_password_revoked",
      targetType: "app_password",
      targetId: appPasswordId,
    });
    return this.getSnapshot(context);
  }

  async forgetSignInApproval(
    context: AuthAccountContext,
    clientId: string,
  ): Promise<AuthAccountSnapshot> {
    await this.requireActiveUser(context.userId);
    if (!(await this.signInApprovals.forget(context.userId, clientId))) {
      throw new Error("Sign-in approval not found");
    }
    await this.audit.append({
      actorUserId: context.userId,
      action: "auth.account.sign_in_approval_forgotten",
      targetType: "oauth_client",
      targetId: clientId,
    });
    return this.getSnapshot(context);
  }

  /**
   * Removes a brain the person signs in through. It ends all their access,
   * this session included: the brain may be what started it.
   */
  async removeLinkedBrain(
    context: AuthAccountContext,
    linkedBrainId: string,
  ): Promise<LinkedBrainRemoval> {
    await this.requireActiveUser(context.userId);
    const removal = await this.linkedBrains.remove({
      userId: context.userId,
      linkId: linkedBrainId,
    });
    if (!removal) throw new Error("Linked brain not found");
    await this.audit.append({
      actorUserId: context.userId,
      action: "auth.account.linked_brain_removed",
      targetType: "identity",
      targetId: linkedBrainId,
      metadata: { ...removal },
    });
    return removal;
  }

  async revokeSession(
    context: AuthAccountContext,
    sessionId: string,
  ): Promise<AuthAccountSnapshot> {
    await this.requireActiveUser(context.userId);
    const sessions = await this.sessions.listAccountSessionsForSubject(
      context.userId,
    );
    const session = sessions.find(
      (candidate) => accountSessionId(candidate.id) === sessionId,
    );
    if (!session) throw new Error("Session not found");
    if (session.id === context.sessionId) {
      throw new Error("Use revoke all sessions to sign out this session");
    }
    if (
      !(await this.sessions.revokeAccountSessionForSubject(
        context.userId,
        session.id,
      ))
    ) {
      throw new Error("Session not found");
    }
    await this.audit.append({
      actorUserId: context.userId,
      action: "auth.account.session_revoked",
      targetType: "user",
      targetId: context.userId,
    });
    return this.getSnapshot(context);
  }

  async revokeOtherSessions(
    context: AuthAccountContext,
  ): Promise<{ account: AuthAccountSnapshot; sessions: number }> {
    await this.requireActiveUser(context.userId);
    const sessions = await this.sessions.revokeOtherActiveSessionsForSubject(
      context.userId,
      context.sessionId,
    );
    await this.audit.append({
      actorUserId: context.userId,
      action: "auth.account.other_sessions_revoked",
      targetType: "user",
      targetId: context.userId,
    });
    return { account: await this.getSnapshot(context), sessions };
  }

  async revokeAllSessions(
    context: AuthAccountContext,
  ): Promise<{ sessions: number; refreshTokens: number }> {
    await this.requireActiveUser(context.userId);
    this.endPendingBrainSignIns(context.userId);
    const sessions = await this.sessions.revokeActiveSessionsForSubject(
      context.userId,
    );
    // Codes before tokens: a code still there could give a token after.
    await this.authCodes.revokeCodesForSubject(context.userId);
    const refreshTokens = await this.refreshTokens.revokeTokensForSubject(
      context.userId,
    );
    await this.audit.append({
      actorUserId: context.userId,
      action: "auth.account.all_sessions_revoked",
      targetType: "user",
      targetId: context.userId,
    });
    return { sessions, refreshTokens };
  }

  async generatePasskeyRegistrationOptions(
    context: AuthAccountContext,
    requestContext: WebAuthnRequestContext,
  ): Promise<PublicKeyCredentialCreationOptionsJSON> {
    const user = await this.requireActiveUser(context.userId);
    return this.passkeys.generateRegistrationOptions(requestContext, {
      subject: user.id,
      userName: user.displayName,
      userDisplayName: user.displayName,
    });
  }

  async verifyPasskeyRegistration(
    context: AuthAccountContext,
    response: RegistrationResponseJSON,
    requestContext: WebAuthnRequestContext,
  ): Promise<boolean> {
    await this.requireActiveUser(context.userId);
    let result;
    try {
      result = await this.passkeys.verifyRegistrationResponse(
        response,
        requestContext,
        context.userId,
      );
      if (result.verified && result.subject === context.userId) {
        await this.passkeys.addPasskey(result.passkey);
      }
    } catch {
      // Verified or not, no passkey was stored: the person hears it failed
      // and can try again, and the audit trail keeps that it did.
      await this.recordPasskeyRegistrationFailure(context.userId);
      return false;
    }
    if (!result.verified || result.subject !== context.userId) {
      await this.recordPasskeyRegistrationFailure(context.userId);
      return false;
    }
    await this.audit.append({
      actorUserId: context.userId,
      action: "auth.account.passkey_registered",
      targetType: "user",
      targetId: context.userId,
    });
    return true;
  }

  private async recordPasskeyRegistrationFailure(
    userId: string,
  ): Promise<void> {
    await this.audit.append({
      actorUserId: userId,
      action: "auth.account.passkey_registration_failed",
      targetType: "user",
      targetId: userId,
    });
  }

  private async requireActiveUser(userId: string): Promise<AuthUser> {
    const user = await this.users.getUser(userId);
    if (user?.status !== "active") {
      throw new Error("Active auth account not found");
    }
    return user;
  }
}

function appPasswordSummary(record: AppPasswordRecord): AuthAccountAppPassword {
  return {
    id: record.id,
    username: appPasswordUsername(record.id),
    label: record.label,
    access: record.access,
    createdAt: record.createdAt,
    expiresAt: record.expiresAt,
    ...(record.lastUsedAt !== undefined
      ? { lastUsedAt: record.lastUsedAt }
      : {}),
  };
}

export function accountSessionId(internalSessionId: string): string {
  return sha256Base64Url(internalSessionId);
}

/** A verified brain the person linked, as their Account page lists it. */
function linkedBrainSummary(
  identity: AuthIdentityRecord,
): AuthAccountLinkedBrain[] {
  if (
    identity.type !== "oauth" ||
    !identity.issuer ||
    identity.verifiedAt === null ||
    identityClaimState(identity) !== "verified"
  ) {
    return [];
  }
  const host = hostOf(identity.issuer);
  return [
    {
      id: identity.id,
      issuer: identity.issuer,
      host,
      label: identity.label?.trim() ? identity.label.trim() : host,
      linkedAt: identity.verifiedAt,
    },
  ];
}

function hostOf(url: string): string {
  return URL.canParse(url) ? new URL(url).host : url;
}

function connectedChannelSummary(
  identity: AuthIdentityRecord,
  isChannelTypeRegistered?: (channelType: string) => boolean,
): AuthAccountConnectedChannel[] {
  if (
    // A linked brain is listed with the linked brains.
    identity.type === "oauth" ||
    identity.verifiedAt === null ||
    identityClaimState(identity) !== "verified" ||
    (isChannelTypeRegistered
      ? !isChannelTypeRegistered(identity.type)
      : !identity.deliverySubject && !identity.label)
  ) {
    return [];
  }
  return [
    {
      type: identity.type,
      label: connectedChannelLabel(identity),
      verifiedAt: identity.verifiedAt,
    },
  ];
}

function connectedChannelLabel(identity: AuthIdentityRecord): string {
  const value = identity.label ?? identity.deliverySubject;
  if (value?.trim()) return value.trim();
  return `${capitalize(identity.type)} account`;
}

function sessionSummary(
  session: AuthSessionRecord,
  currentSessionId: string,
): AuthAccountSessionSummary {
  return {
    id: accountSessionId(session.id),
    current: session.id === currentSessionId,
    createdAt: session.createdAt,
    expiresAt: session.expiresAt,
    ...(session.expiresAt <= nowSeconds() ? { notificationsOnly: true } : {}),
    ...(session.device ? { device: session.device } : {}),
  };
}

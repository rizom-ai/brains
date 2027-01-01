import type { AuthIdentityLinkedPayload } from "@brains/contracts";
import type { Logger } from "@brains/utils/logger";
import type { AuthAuditStore } from "./audit-store";
import {
  BrainSignIn,
  type BrainSignInNetwork,
  type LinkedBrainAccount,
  type MatrixIgnoredReason,
} from "./brain-sign-in";
import type { FailedSignIns } from "./failed-sign-ins";
import type { AuthIdentityStore } from "./identity-store";
import { isLinkedThrough, type LinkedBrains } from "./linked-brains";
import type { PasskeySetupCoordinator } from "./passkey-setup-coordinator";
import type { AuthRuntimeDatabase } from "./runtime-db";
import type { AuthUser } from "./runtime-schema";
import { isSecureRequest } from "./secure-request";
import type {
  AuthSessionRecord,
  RuntimeAuthSessionStore,
} from "./session-store";
import type { SetupFlow } from "./setup-flow";
import {
  targetedSetupFailureDescription,
  type SetupIdentity,
} from "./targeted-setup-service";

export interface BrainSignInAccountsOptions {
  network?: BrainSignInNetwork;
  runtimeDatabase: Pick<AuthRuntimeDatabase, "db">;
  sessionStore: RuntimeAuthSessionStore;
  setupFlow: SetupFlow;
  ensureStarted: () => Promise<void>;
  resolveActiveSession: (
    request: Request,
  ) => Promise<{ session: AuthSessionRecord; user: AuthUser } | undefined>;
  /** These throw until the runtime has started. */
  getIdentityStore: () => AuthIdentityStore;
  getAuditStore: () => AuthAuditStore;
  failedSignIns: Pick<FailedSignIns, "record">;
  getPasskeySetupCoordinator: () => PasskeySetupCoordinator;
  getLinkedBrains: () => LinkedBrains | undefined;
  isChannelTypeRegistered: ((channelType: string) => boolean) | undefined;
  onIdentityLinked: ((linked: AuthIdentityLinkedPayload) => void) | undefined;
  logger: Logger | undefined;
}

/** What signing in through another brain reads and writes on this one. */
export class BrainSignInAccounts {
  private readonly options: BrainSignInAccountsOptions;

  constructor(options: BrainSignInAccountsOptions) {
    this.options = options;
  }

  createSignIn(): BrainSignIn {
    return new BrainSignIn({
      ...(this.options.network ? { network: this.options.network } : {}),
      resolveSessionUserId: async (request): Promise<string | undefined> =>
        (await this.options.resolveActiveSession(request))?.user.id,
      hasLinkedIssuer: async (issuer): Promise<boolean> => {
        await this.options.ensureStarted();
        return this.options.getIdentityStore().hasLinkedIssuer(issuer);
      },
      link: async (userId, account): Promise<void> => {
        await this.options.ensureStarted();
        await this.options.getIdentityStore().attachIdentity({
          ...linkedBrainIdentity(account),
          userId,
        });
        await this.recordLinked(userId, account.issuer);
      },
      resolveLinked: async (
        issuer,
        subject,
      ): Promise<{ userId: string } | { refused: "unlinked" | "inactive" }> => {
        await this.options.ensureStarted();
        const access = await this.options
          .getIdentityStore()
          .resolveIdentityAccess({ type: "oauth", issuer, subject });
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
        const session = await this.options.sessionStore.createSessionWhile(
          userId,
          isLinkedThrough(this.options.runtimeDatabase.db, {
            userId,
            ...account,
          }),
          {
            browserRequest: request,
            secure: isSecureRequest(request),
            userAgent: request.headers.get("user-agent"),
          },
        );
        if (!session) return undefined;
        await this.options.getAuditStore().append({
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
          await this.options.ensureStarted();
          const setup = await this.options.setupFlow.resolveToken(token);
          if (!setup?.targetUserId)
            return { refused: "This invitation is no longer active" };
          if (
            await this.options.setupFlow.hasConflictingAccountSession(
              request,
              setup,
            )
          )
            return {
              refused: "Sign out before using someone else's invitation",
            };
          const { targetUserId: userId } = setup;
          try {
            await this.options
              .getPasskeySetupCoordinator()
              .validateTargetedRegistration({ ...setup, targetUserId: userId });
          } catch (error) {
            return { refused: targetedSetupFailureDescription(error) };
          }
          return { userId };
        },
        accept: async (token, userId, account): Promise<void> => {
          const setup = await this.options.setupFlow.resolveToken(token);
          if (setup?.targetUserId !== userId)
            throw new Error("The invitation is no longer active");
          await this.options
            .getPasskeySetupCoordinator()
            .completeTargetedRegistration(
              { ...setup, targetUserId: userId },
              { identity: linkedBrainIdentity(account) },
            );
          // They are in; what is written about it cannot undo that.
          await this.recordLinked(userId, account.issuer).catch(
            (error: unknown) =>
              this.options.logger?.warn("Could not audit a linked brain", {
                error,
                userId,
              }),
          );
        },
        homePath: (): string => this.options.setupFlow.homePath(),
      },
      recordFailure: async (reason, issuer, visitorAddress): Promise<void> => {
        await this.options.ensureStarted();
        await this.options.failedSignIns.record(
          {
            action: "auth.brain_sign_in.failed",
            metadata: { reason, ...(issuer ? { issuer } : {}) },
          },
          visitorAddress,
        );
      },
    });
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
    const linkedBrains = this.options.getLinkedBrains();
    if (!linkedBrains || !this.options.isChannelTypeRegistered?.("matrix"))
      return;
    try {
      const outcome = await linkedBrains.attachMatrixAccount({
        userId,
        issuer: account.issuer,
        subject: account.subject,
        matrixUserId,
      });
      if (outcome.status === "taken") {
        await this.recordMatrixIgnored("taken", userId, account.issuer);
      }
      if (outcome.status !== "attached") return;
      await this.options.getAuditStore().append({
        actorUserId: userId,
        action: "auth.brain_sign_in.matrix_linked",
        targetType: "identity",
        targetId: outcome.identityId,
        metadata: { issuer: account.issuer },
      });
      this.options.onIdentityLinked?.({
        userId,
        identityId: outcome.identityId,
        type: "matrix",
      });
    } catch (error) {
      this.options.logger?.warn(
        "Could not link the Matrix account of a linked brain",
        {
          error,
          userId,
        },
      );
    }
  }

  private async recordLinked(userId: string, issuer: string): Promise<void> {
    await this.options.getAuditStore().append({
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
      await this.options.getAuditStore().append({
        actorUserId: userId,
        action: "auth.brain_sign_in.matrix_ignored",
        targetType: "user",
        targetId: userId,
        metadata: { reason, issuer },
      });
    } catch (error) {
      this.options.logger?.warn("Could not audit an ignored Matrix account", {
        error,
        userId,
        reason,
      });
    }
  }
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

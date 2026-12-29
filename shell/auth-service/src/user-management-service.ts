import type { AuthMutationContext } from "@brains/contracts";
import type { AuthorizationCodePersistence } from "./auth-code-store";
import { eq } from "drizzle-orm";
import type { AppPasswordPersistence } from "./app-password-store";
import { AuthAuditStore } from "./audit-store";
import { auditActor } from "./mutation-context";
import type { RefreshTokenPersistence } from "./refresh-token-store";
import type { AuthRuntimeWriter } from "./runtime-db";
import { setupTokens, type AuthUser } from "./runtime-schema";
import type { AuthSessionPersistence } from "./session-store";
import { consumeSetupTokens } from "./setup-token";
import type {
  AuthUserRole,
  AuthUserStatus,
  AuthUserStore,
  CreateAuthUserInput,
} from "./user-store";

export interface AuthUserManagementServiceOptions {
  users: AuthUserStore;
  audit: AuthAuditStore;
  sessions: Pick<AuthSessionPersistence, "revokeSessionsForSubject">;
  refreshTokens: Pick<RefreshTokenPersistence, "revokeTokensForSubject">;
  authCodes: Pick<AuthorizationCodePersistence, "revokeCodesForSubject">;
  appPasswords: Pick<AppPasswordPersistence, "revokeAll">;
  /** Ends what they started with another brain and have not finished. */
  endPendingBrainSignIns(userId: string): void;
  onUserDeleted?(userId: string): void;
}

export class AuthUserManagementService {
  private readonly users: AuthUserStore;
  private readonly audit: AuthAuditStore;
  private readonly sessions: Pick<
    AuthSessionPersistence,
    "revokeSessionsForSubject"
  >;
  private readonly refreshTokens: Pick<
    RefreshTokenPersistence,
    "revokeTokensForSubject"
  >;
  private readonly authCodes: Pick<
    AuthorizationCodePersistence,
    "revokeCodesForSubject"
  >;
  private readonly appPasswords: Pick<AppPasswordPersistence, "revokeAll">;
  private readonly endPendingBrainSignIns: (userId: string) => void;
  private readonly onUserDeleted: ((userId: string) => void) | undefined;

  constructor(options: AuthUserManagementServiceOptions) {
    this.users = options.users;
    this.audit = options.audit;
    this.sessions = options.sessions;
    this.refreshTokens = options.refreshTokens;
    this.authCodes = options.authCodes;
    this.appPasswords = options.appPasswords;
    this.endPendingBrainSignIns = options.endPendingBrainSignIns;
    this.onUserDeleted = options.onUserDeleted;
  }

  async createUser(
    input: CreateAuthUserInput,
    context: AuthMutationContext = {},
  ): Promise<AuthUser> {
    return this.users.createUser(input, async (tx, user) => {
      await new AuthAuditStore(tx).append({
        ...auditActor(context),
        action: "auth.user.created",
        targetType: "user",
        targetId: user.id,
        metadata: { role: user.role, status: user.status },
      });
    });
  }

  async updateRole(
    userId: string,
    role: AuthUserRole,
    context: AuthMutationContext = {},
  ): Promise<AuthUser> {
    return this.users.updateUserRole(
      userId,
      role,
      async (tx, before, after) => {
        if (before.role === after.role) return;
        await this.endAccess(userId, tx);
        await new AuthAuditStore(tx).append({
          ...auditActor(context),
          action: "auth.user.role_updated",
          targetType: "user",
          targetId: userId,
          metadata: { from: before.role, to: after.role },
        });
      },
    );
  }

  /**
   * Someone who was suspended signs in anew, and makes new app passwords:
   * the ones they had end for good, also those from before suspending ended
   * them.
   */
  async updateStatus(
    userId: string,
    status: AuthUserStatus,
    context: AuthMutationContext = {},
  ): Promise<AuthUser> {
    return this.users.updateUserStatus(
      userId,
      status,
      async (tx, before, after) => {
        const consumedSetupTokens =
          after.status === "suspended"
            ? await consumeSetupTokens(
                tx,
                eq(setupTokens.targetUserId, userId),
                Math.floor(Date.now() / 1000),
              )
            : [];
        await this.endAccess(userId, tx);
        const revokedAppPasswords =
          before.status === "suspended" || after.status === "suspended"
            ? await this.appPasswords.revokeAll(userId, tx)
            : 0;
        await new AuthAuditStore(tx).append({
          ...auditActor(context),
          action: "auth.user.status_updated",
          targetType: "user",
          targetId: userId,
          metadata: {
            from: before.status,
            to: after.status,
            ...(consumedSetupTokens.length > 0
              ? { consumedSetupTokens: consumedSetupTokens.length }
              : {}),
            ...(revokedAppPasswords > 0 ? { revokedAppPasswords } : {}),
          },
        });
      },
    );
  }

  async deleteSuspendedUser(
    userId: string,
    context: AuthMutationContext = {},
  ): Promise<AuthUser> {
    const deleted = await this.users.deleteSuspendedUser(
      userId,
      async (tx, { role, status }) => {
        await new AuthAuditStore(tx).append({
          ...auditActor(context),
          action: "auth.user.deleted",
          targetType: "user",
          targetId: userId,
          metadata: { role, status },
        });
      },
    );
    this.onUserDeleted?.(userId);
    return deleted;
  }

  /**
   * Ends a person's sessions and connections. Pass a transaction to end them
   * with the change they depend on.
   */
  async endAccess(
    userId: string,
    writer?: AuthRuntimeWriter,
  ): Promise<{ sessions: number; refreshTokens: number }> {
    this.endPendingBrainSignIns(userId);
    const sessions = await this.sessions.revokeSessionsForSubject(
      userId,
      writer,
    );
    // Codes before tokens: a code still there could give a token after.
    await this.authCodes.revokeCodesForSubject(userId, writer);
    const refreshTokens = await this.refreshTokens.revokeTokensForSubject(
      userId,
      writer,
    );
    return { sessions, refreshTokens };
  }

  async revokeGrants(
    userId: string,
    context: AuthMutationContext = {},
  ): Promise<{ sessions: number; refreshTokens: number }> {
    const { sessions, refreshTokens } = await this.endAccess(userId);
    if (context.actorUserId) {
      await this.audit.append({
        ...auditActor(context),
        action: "auth.user.grants_revoked",
        targetType: "user",
        targetId: userId,
        metadata: { sessions, refreshTokens },
      });
    }
    return { sessions, refreshTokens };
  }
}

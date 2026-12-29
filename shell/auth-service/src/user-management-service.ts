import type { AuthMutationContext } from "@brains/contracts";
import type { AuthorizationCodePersistence } from "./auth-code-store";
import type { AuthAuditStore } from "./audit-store";
import { auditActor } from "./mutation-context";
import type { RefreshTokenPersistence } from "./refresh-token-store";
import type { AuthRuntimeWriter } from "./runtime-db";
import type { AuthUser } from "./runtime-schema";
import type { AuthSessionPersistence } from "./session-store";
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
  /** Ends what they started with another brain and have not finished. */
  endPendingBrainSignIns(userId: string): void;
  consumeTargetedSetupTokensForUser(userId: string): Promise<number>;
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
  private readonly endPendingBrainSignIns: (userId: string) => void;
  private readonly consumeTargetedSetupTokensForUser: (
    userId: string,
  ) => Promise<number>;
  private readonly onUserDeleted: ((userId: string) => void) | undefined;

  constructor(options: AuthUserManagementServiceOptions) {
    this.users = options.users;
    this.audit = options.audit;
    this.sessions = options.sessions;
    this.refreshTokens = options.refreshTokens;
    this.authCodes = options.authCodes;
    this.endPendingBrainSignIns = options.endPendingBrainSignIns;
    this.consumeTargetedSetupTokensForUser =
      options.consumeTargetedSetupTokensForUser;
    this.onUserDeleted = options.onUserDeleted;
  }

  async createUser(
    input: CreateAuthUserInput,
    context: AuthMutationContext = {},
  ): Promise<AuthUser> {
    const user = await this.users.createUser(input);
    await this.audit.append({
      ...auditActor(context),
      action: "auth.user.created",
      targetType: "user",
      targetId: user.id,
      metadata: { role: user.role, status: user.status },
    });
    return user;
  }

  async updateRole(
    userId: string,
    role: AuthUserRole,
    context: AuthMutationContext = {},
  ): Promise<AuthUser> {
    const current = await this.users.getUser(userId);
    const updated = await this.users.updateUserRole(userId, role);
    if (current && current.role !== updated.role) {
      await this.revokeGrants(userId);
      await this.audit.append({
        ...auditActor(context),
        action: "auth.user.role_updated",
        targetType: "user",
        targetId: userId,
        metadata: { from: current.role, to: updated.role },
      });
    }
    return updated;
  }

  async updateStatus(
    userId: string,
    status: AuthUserStatus,
    context: AuthMutationContext = {},
  ): Promise<AuthUser> {
    const current = await this.users.getUser(userId);
    const updated = await this.users.updateUserStatus(userId, status);
    if (current && current.status !== updated.status) {
      const consumedSetupTokens =
        updated.status === "suspended"
          ? await this.consumeTargetedSetupTokensForUser(userId)
          : 0;
      await this.revokeGrants(userId);
      await this.audit.append({
        ...auditActor(context),
        action: "auth.user.status_updated",
        targetType: "user",
        targetId: userId,
        metadata: {
          from: current.status,
          to: updated.status,
          ...(consumedSetupTokens > 0 ? { consumedSetupTokens } : {}),
        },
      });
    }
    return updated;
  }

  async deleteSuspendedUser(
    userId: string,
    context: AuthMutationContext = {},
  ): Promise<AuthUser> {
    const deleted = await this.users.deleteSuspendedUser(userId);
    this.onUserDeleted?.(userId);
    await this.audit.append({
      ...auditActor(context),
      action: "auth.user.deleted",
      targetType: "user",
      targetId: userId,
      metadata: { role: deleted.role, status: deleted.status },
    });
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

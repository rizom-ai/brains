import { and, desc, eq } from "drizzle-orm";
import type { AuthRuntimeDatabase } from "./runtime-db";
import { oauthSignInApprovals } from "./runtime-schema";

export interface SignInApproval {
  clientId: string;
  approvedAt: number;
}

/**
 * The sign-ins a person approved for another brain, remembered per person
 * and client so the next sign-in through this brain passes without asking.
 */
export class SignInApprovalStore {
  private readonly database: AuthRuntimeDatabase;

  constructor(database: AuthRuntimeDatabase) {
    this.database = database;
  }

  async remember(userId: string, clientId: string): Promise<void> {
    await this.database.db
      .insert(oauthSignInApprovals)
      .values({ userId, clientId, approvedAt: Date.now() })
      .onConflictDoNothing();
  }

  async isRemembered(userId: string, clientId: string): Promise<boolean> {
    const [row] = await this.database.db
      .select({ clientId: oauthSignInApprovals.clientId })
      .from(oauthSignInApprovals)
      .where(
        and(
          eq(oauthSignInApprovals.userId, userId),
          eq(oauthSignInApprovals.clientId, clientId),
        ),
      )
      .limit(1);
    return Boolean(row);
  }

  async list(userId: string): Promise<SignInApproval[]> {
    return this.database.db
      .select({
        clientId: oauthSignInApprovals.clientId,
        approvedAt: oauthSignInApprovals.approvedAt,
      })
      .from(oauthSignInApprovals)
      .where(eq(oauthSignInApprovals.userId, userId))
      .orderBy(desc(oauthSignInApprovals.approvedAt));
  }

  /** Whether there was an approval to forget. */
  async forget(userId: string, clientId: string): Promise<boolean> {
    const deleted = await this.database.db
      .delete(oauthSignInApprovals)
      .where(
        and(
          eq(oauthSignInApprovals.userId, userId),
          eq(oauthSignInApprovals.clientId, clientId),
        ),
      )
      .returning({ clientId: oauthSignInApprovals.clientId });
    return deleted.length > 0;
  }
}

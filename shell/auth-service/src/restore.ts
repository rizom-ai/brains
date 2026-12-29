import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { createSqliteClient } from "@brains/db";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import {
  authInvitationDeliveryAttempts,
  authInvitations,
} from "./invitation-schema";
import { drizzle } from "drizzle-orm/libsql";
import { generateOAuthPrivateJwk } from "./key-store";
import {
  authAppPasswords,
  authSessions,
  oauthAuthCodes,
  oauthRefreshTokens,
  oauthSigningKeys,
  setupTokens,
  webauthnChallenges,
} from "./runtime-schema";

/** Only for a verified, offline restore in private staging. Open the local
 * copy directly: no migrations, replica sync, deliveries or setup flows. */
export async function invalidateRestoredAccess(
  storageDir: string,
  nowMs: number = Date.now(),
): Promise<void> {
  const key = await generateOAuthPrivateJwk();
  const seconds = Math.floor(nowMs / 1000);
  const url = pathToFileURL(join(storageDir, "auth.db")).href;
  const client = createSqliteClient({ url });
  try {
    await drizzle(client).transaction(async (tx) => {
      await tx.update(authSessions).set({
        revokedAt: sql`coalesce(${authSessions.revokedAt}, ${seconds})`,
        notificationDevice: null,
        notificationUntil: null,
      });
      await tx.delete(webauthnChallenges);
      await tx
        .update(setupTokens)
        .set({ consumedAt: seconds })
        .where(isNull(setupTokens.consumedAt));
      // The interruption supervisor can mint a fresh setup link even after
      // the old one is consumed. Only an Admin may resend a restored invite.
      const failureCode = "delivery_unconfirmed_after_restore";
      await tx
        .update(authInvitationDeliveryAttempts)
        .set({ state: "failed", failureCode, completedAt: nowMs })
        .where(
          inArray(authInvitationDeliveryAttempts.state, ["queued", "sending"]),
        );
      await tx
        .update(authInvitations)
        .set({ state: "failed", failureCode, updatedAt: nowMs })
        .where(inArray(authInvitations.state, ["pending", "sending"]));
      await tx
        .update(authAppPasswords)
        .set({ revokedAt: seconds })
        .where(isNull(authAppPasswords.revokedAt));
      await tx.delete(oauthAuthCodes);
      await tx
        .update(oauthRefreshTokens)
        .set({ revokedAt: seconds })
        .where(isNull(oauthRefreshTokens.revokedAt));

      // Access tokens are stateless. Retire only OAuth, not the A2A identity
      // pinned by peers. Install the successor before either role can boot.
      await tx
        .update(oauthSigningKeys)
        .set({ status: "retired", retiredAt: nowMs })
        .where(
          and(
            eq(oauthSigningKeys.purpose, "oauth"),
            eq(oauthSigningKeys.status, "active"),
          ),
        );
      await tx.insert(oauthSigningKeys).values({
        kid: key.kid,
        purpose: "oauth",
        privateJwk: JSON.stringify(key),
        status: "active",
        createdAt: nowMs,
      });
    });
  } catch {
    // A failed SQL statement can include the private signing key in its parameters.
    throw new Error(
      "Could not invalidate access in the restored auth database.",
    );
  } finally {
    client.close();
  }
}

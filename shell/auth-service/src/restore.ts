import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { createSqliteClient } from "@brains/db";
import { and, eq, inArray, sql } from "drizzle-orm";
import { revokeAppPasswords } from "./app-password-store";
import {
  deliveryAttemptMachine,
  invitationMachine,
} from "./invitation-machine";
import {
  authInvitationDeliveryAttempts,
  authInvitations,
} from "./invitation-schema";
import { drizzle } from "drizzle-orm/libsql";
import { generateOAuthPrivateJwk } from "./key-store";
import { revokeRefreshTokens } from "./refresh-token-store";
import {
  oauthAuthCodes,
  oauthSigningKeys,
  webauthnChallenges,
} from "./runtime-schema";
import { revokeSessions } from "./session-store";
import { consumeSetupTokens } from "./setup-token";

/** Whatever a restored database still lets in, whoever it was for. */
const EVERY_ONE = sql`1`;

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
      await revokeSessions(tx, EVERY_ONE, seconds);
      await tx.delete(webauthnChallenges);
      await consumeSetupTokens(tx, EVERY_ONE, seconds);
      // The interruption supervisor can mint a fresh setup link even after
      // the old one is consumed. Only an Admin may resend a restored invite.
      const failureCode = "delivery_unconfirmed_after_restore";
      const { end } = deliveryAttemptMachine.steps;
      const { restore } = invitationMachine.steps;
      await tx
        .update(authInvitationDeliveryAttempts)
        .set({ state: end.to, failureCode, completedAt: nowMs })
        .where(inArray(authInvitationDeliveryAttempts.state, end.from));
      await tx
        .update(authInvitations)
        .set({ state: restore.to, failureCode, updatedAt: nowMs })
        .where(inArray(authInvitations.state, restore.from));
      await revokeAppPasswords(tx, EVERY_ONE, seconds);
      await tx.delete(oauthAuthCodes);
      await revokeRefreshTokens(tx, EVERY_ONE, seconds);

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

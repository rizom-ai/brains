import { eq, isNull } from "drizzle-orm";
import { rememberApprovedClients } from "./client-store";
import { revokeIdentityClaims } from "./identity-store";
import { detachIdentitiesFromLinks } from "./linked-brains";
import { AuthRuntimeDatabase } from "./runtime-db";
import {
  authIdentities,
  authSessions,
  oauthAuthCodes,
  oauthRefreshTokens,
  passkeyCredentials,
  setupTokens,
  webauthnChallenges,
} from "./runtime-schema";
import { consumeSetupTokens } from "./setup-token";

export interface AuthPasskeyResetResult {
  passkeys: number;
  passkeyClaims: number;
  linkedBrains: number;
  challenges: number;
  sessions: number;
  authorizationCodes: number;
  refreshTokens: number;
  setupTokens: number;
}

/** Atomically clear credential and active OAuth state while preserving users and clients. */
export async function resetAuthPasskeysStorage(
  storageDir: string,
): Promise<AuthPasskeyResetResult> {
  const database = new AuthRuntimeDatabase({ storageDir });
  await database.start();
  try {
    return await database.db.transaction(async (tx) => {
      const passkeys = await tx
        .delete(passkeyCredentials)
        .returning({ id: passkeyCredentials.id });
      const passkeyClaims = await tx
        .delete(authIdentities)
        .where(eq(authIdentities.type, "passkey"))
        .returning({ id: authIdentities.id });
      // A linked brain signs people in as a passkey does, and while one is
      // left the brain counts as set up and offers no new setup link.
      const linkedBrains = await revokeIdentityClaims(
        tx,
        eq(authIdentities.type, "oauth"),
      );
      await detachIdentitiesFromLinks(
        tx,
        linkedBrains.map(({ id }) => id),
      );
      const challenges = await tx
        .delete(webauthnChallenges)
        .returning({ challengeHash: webauthnChallenges.challengeHash });
      const sessions = await tx
        .delete(authSessions)
        .returning({ tokenHash: authSessions.tokenHash });
      await rememberApprovedClients(tx);
      const authorizationCodes = await tx
        .delete(oauthAuthCodes)
        .returning({ codeHash: oauthAuthCodes.codeHash });
      const refreshTokens = await tx
        .delete(oauthRefreshTokens)
        .returning({ tokenHash: oauthRefreshTokens.tokenHash });
      const consumedSetupTokens = await consumeSetupTokens(
        tx,
        isNull(setupTokens.targetUserId),
        Math.floor(Date.now() / 1000),
      );
      return {
        passkeys: passkeys.length,
        passkeyClaims: passkeyClaims.length,
        linkedBrains: linkedBrains.length,
        challenges: challenges.length,
        sessions: sessions.length,
        authorizationCodes: authorizationCodes.length,
        refreshTokens: refreshTokens.length,
        setupTokens: consumedSetupTokens.length,
      };
    });
  } finally {
    await database.stop();
  }
}

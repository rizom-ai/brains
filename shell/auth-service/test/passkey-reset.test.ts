import { afterEach, describe, expect, it } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getErrorMessage } from "@brains/utils/error";
import { eq } from "drizzle-orm";
import { RuntimeAuthorizationCodeStore } from "../src/auth-code-store";
import { RuntimeOAuthClientStore } from "../src/client-store";
import { AuthCredentialStore } from "../src/credential-store";
import { resetAuthPasskeysStorage } from "../src/passkey-reset";
import { RuntimeRefreshTokenStore } from "../src/refresh-token-store";
import { AuthRuntimeDatabase } from "../src/runtime-db";
import { oauthClients } from "../src/runtime-schema";
import { RuntimeAuthSessionStore } from "../src/session-store";
import { AuthUserStore } from "../src/user-store";

const tempDirs: string[] = [];

afterEach(async () => {
  await Promise.all(
    tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })),
  );
});

describe("resetAuthPasskeysStorage", () => {
  it("keeps the clients someone approved, and nothing they were given", async () => {
    const storageDir = await mkdtemp(join(tmpdir(), "brains-passkey-reset-"));
    tempDirs.push(storageDir);
    const database = new AuthRuntimeDatabase({ storageDir });
    await database.start();
    const user = await new AuthUserStore(database.db).ensureFirstAdminUser();
    const sessions = new RuntimeAuthSessionStore(database);
    await sessions.createSession(user.id);
    const now = Math.floor(Date.now() / 1000);
    const register = async (name: string): Promise<string> => {
      const { client_id } = await new RuntimeOAuthClientStore(
        database,
      ).registerClient({ redirect_uris: [`https://${name}.example/callback`] });
      await database.db
        .update(oauthClients)
        .set({ createdAt: now - 8 * 24 * 60 * 60 })
        .where(eq(oauthClients.clientId, client_id));
      return client_id;
    };
    const connected = await register("connected");
    // Registered by an earlier release, which kept no word on how.
    await database.client.execute(
      "UPDATE oauth_clients SET metadata_json = json_remove(metadata_json, '$._brains_registration')",
    );
    const approved = await register("approved");
    const stranger = await register("stranger");
    const { token } = await new RuntimeRefreshTokenStore(database).issueToken({
      clientId: connected,
      subject: user.id,
    });
    const redirectUri = "https://approved.example/callback";
    const { code } = await new RuntimeAuthorizationCodeStore(
      database,
    ).createCode({
      clientId: approved,
      redirectUri,
      codeChallenge: "challenge",
      subject: user.id,
    });
    await database.stop();

    expect(await resetAuthPasskeysStorage(storageDir)).toMatchObject({
      sessions: 1,
      authorizationCodes: 1,
      refreshTokens: 1,
    });

    const reopened = new AuthRuntimeDatabase({ storageDir });
    await reopened.start();
    try {
      const clients = new RuntimeOAuthClientStore(reopened);
      const weekAgo = now - 7 * 24 * 60 * 60;
      expect(await clients.pruneStaleUnconsentedClients(weekAgo)).toBe(1);
      expect(await clients.getClient(stranger)).toBeUndefined();
      expect(await clients.getClient(connected)).toMatchObject({
        client_id: connected,
        redirect_uris: ["https://connected.example/callback"],
      });
      expect(await clients.getClient(approved)).toBeDefined();
      expect(await clients.isProvisioned(connected)).toBe(false);

      // The connection ended all the same: it has to be approved again.
      expect(
        await new RuntimeRefreshTokenStore(reopened)
          .rotateToken(token, connected)
          .catch(getErrorMessage),
      ).toBe("Refresh token not found");
      expect(
        await new RuntimeAuthorizationCodeStore(reopened)
          .consumeCode({
            code,
            clientId: approved,
            redirectUri,
            codeVerifier: "verifier",
          })
          .catch(getErrorMessage),
      ).toContain("Authorization code");
      const left = await reopened.client.execute(
        "SELECT (SELECT COUNT(*) FROM auth_sessions) + (SELECT COUNT(*) FROM oauth_auth_codes) + (SELECT COUNT(*) FROM oauth_refresh_tokens) AS count",
      );
      expect(Number(left.rows[0]?.["count"])).toBe(0);
    } finally {
      await reopened.stop();
    }
  });

  it("rolls back every reset deletion when one table cannot be cleared", async () => {
    const storageDir = await mkdtemp(join(tmpdir(), "brains-passkey-reset-"));
    tempDirs.push(storageDir);
    const database = new AuthRuntimeDatabase({ storageDir });
    await database.start();
    const user = await new AuthUserStore(database.db).createUser({
      displayName: "Recovery Admin",
      role: "admin",
    });
    await new AuthCredentialStore(database.db).addPasskey({
      id: "credential-1",
      userId: user.id,
      publicKey: "public-key",
      counter: 0,
      credentialBackedUp: false,
    });
    await new RuntimeAuthSessionStore(database).createSession(user.id);
    await database.client.execute(`
      CREATE TRIGGER reject_auth_session_reset
      BEFORE DELETE ON auth_sessions
      BEGIN
        SELECT RAISE(ABORT, 'session reset rejected');
      END
    `);
    await database.stop();

    let resetError: unknown;
    try {
      await resetAuthPasskeysStorage(storageDir);
    } catch (error) {
      resetError = error;
    }
    expect(resetError).toBeInstanceOf(Error);

    const reopened = new AuthRuntimeDatabase({ storageDir });
    await reopened.start();
    try {
      const passkeys = await reopened.client.execute(
        "SELECT COUNT(*) AS count FROM passkey_credentials",
      );
      const sessions = await reopened.client.execute(
        "SELECT COUNT(*) AS count FROM auth_sessions",
      );
      expect(Number(passkeys.rows[0]?.["count"])).toBe(1);
      expect(Number(sessions.rows[0]?.["count"])).toBe(1);
    } finally {
      await reopened.client.execute("DROP TRIGGER reject_auth_session_reset");
      await reopened.stop();
    }
  });
});

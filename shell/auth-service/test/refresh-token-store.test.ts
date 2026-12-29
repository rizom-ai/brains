import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { RuntimeOAuthClientStore } from "../src/client-store";
import { RuntimeRefreshTokenStore } from "../src/refresh-token-store";
import { AuthRuntimeDatabase } from "../src/runtime-db";
import { hashToken } from "../src/token-hash";
import { AuthUserStore } from "../src/user-store";

let storageDir: string;
let database: AuthRuntimeDatabase;
let tokens: RuntimeRefreshTokenStore;
let clientId: string;
let subject: string;

beforeEach(async () => {
  storageDir = await mkdtemp(join(tmpdir(), "brains-refresh-tokens-"));
  database = new AuthRuntimeDatabase({ storageDir });
  await database.start();
  tokens = new RuntimeRefreshTokenStore(database);
  const client = await new RuntimeOAuthClientStore(
    database,
    "https://brain.example.com",
  ).registerClient({
    client_name: "Claude",
    redirect_uris: ["https://client.example.org/callback"],
  });
  clientId = client.client_id;
  subject = (await new AuthUserStore(database.db).ensureFirstAdminUser()).id;
});

afterEach(async () => {
  await database.stop();
  await rm(storageDir, { recursive: true, force: true });
});

describe("revoking a refresh token", () => {
  it("ends the connection when the token was rotated since", async () => {
    const first = await tokens.issueToken({ clientId, subject });
    const second = await tokens.rotateToken(first.token, clientId);
    const third = await tokens.rotateToken(second.replacement.token, clientId);

    expect(await tokens.revokeToken(first.token, clientId)).toBe(true);

    expect(await tokens.isConnectionLive(hashToken(first.token))).toBe(false);
    await expect(
      tokens.rotateToken(third.replacement.token, clientId),
    ).rejects.toThrow("Refresh token revoked");
  });

  it("leaves another connection of the same client alone", async () => {
    const first = await tokens.issueToken({ clientId, subject });
    await tokens.rotateToken(first.token, clientId);
    const other = await tokens.issueToken({ clientId, subject });

    await tokens.revokeToken(first.token, clientId);

    expect(await tokens.isConnectionLive(hashToken(other.token))).toBe(true);
  });

  it("does nothing for another client, or once it is revoked", async () => {
    const first = await tokens.issueToken({ clientId, subject });
    const { replacement } = await tokens.rotateToken(first.token, clientId);

    expect(await tokens.revokeToken(first.token, "another-client")).toBe(false);
    expect(await tokens.isConnectionLive(hashToken(first.token))).toBe(true);

    expect(await tokens.revokeToken(replacement.token, clientId)).toBe(true);
    expect(await tokens.revokeToken(replacement.token, clientId)).toBe(false);
  });
});

import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { RuntimeAppPasswordStore } from "../src/app-password-store";
import { RuntimeAuthorizationCodeStore } from "../src/auth-code-store";
import { AuthService } from "../src/auth-service";
import { AuthCredentialStore } from "../src/credential-store";
import { invalidateRestoredAccess } from "../src/restore";
import { AuthRuntimeDatabase } from "../src/runtime-db";
import { setupTokens } from "../src/runtime-schema";
import { RuntimeAuthSessionStore } from "../src/session-store";

let dir: string;
let database: AuthRuntimeDatabase;
let userId: string;
let clientId: string;
const redirectUri = "https://client.example.org/callback";

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "restore-auth-"));
  const original = new AuthService({
    storageDir: dir,
    issuer: "https://example.org",
  });
  const user = await original.createUser({
    displayName: "Owner",
    role: "admin",
  });
  userId = user.userId;
  const client = await original.registerClient({
    client_name: "Client",
    redirect_uris: [redirectUri],
  });
  clientId = client.client_id;
  await original.getJwks();
  await original.close();
  database = new AuthRuntimeDatabase({ storageDir: dir });
  await database.start();
});

afterEach(async () => {
  await database.stop();
  await rm(dir, { recursive: true, force: true });
});

test("restored setup links, challenges, unused OAuth codes and drive credentials no longer grant access", async () => {
  const password = await new RuntimeAppPasswordStore(database).create({
    userId,
    label: "Drive",
    access: "write",
  });
  await new RuntimeAuthorizationCodeStore(database).createCode({
    clientId,
    redirectUri,
    subject: userId,
    codeChallenge: "challenge",
  });
  await new AuthCredentialStore(database.db).saveChallenge({
    challenge: "pending",
    kind: "registration",
    userId,
    expiresAt: Date.now() + 60000,
  });
  const now = Math.floor(Date.now() / 1000);
  for (const recipient of [null, userId]) {
    await database.db.insert(setupTokens).values({
      tokenHash: recipient ?? "initial",
      purpose: "passkey_setup",
      targetUserId: recipient,
      createdAt: now,
      expiresAt: now + 600,
    });
  }
  await database.stop();
  await invalidateRestoredAccess(dir);
  await database.start();
  expect(
    await new RuntimeAppPasswordStore(database).resolve(
      password.username,
      password.password,
    ),
  ).toBeUndefined();
  for (const sql of [
    "SELECT 1 FROM setup_tokens WHERE consumed_at IS NULL",
    "SELECT 1 FROM oauth_auth_codes",
    "SELECT 1 FROM webauthn_challenges",
  ])
    expect((await database.client.execute(sql)).rows).toHaveLength(0);
  expect(
    (
      await database.client.execute(
        "SELECT 1 FROM oauth_signing_keys WHERE purpose='oauth' AND status='retired'",
      )
    ).rows,
  ).toHaveLength(1);
});

test("a failed key replacement rolls back revocation in the staged database", async () => {
  const session = await new RuntimeAuthSessionStore(database).createSession(
    userId,
  );
  await database.client
    .execute(`CREATE TRIGGER reject_replacement BEFORE INSERT ON oauth_signing_keys
    BEGIN SELECT RAISE(ABORT, 'replacement failed'); END`);
  await database.stop();
  const failure = await invalidateRestoredAccess(dir).catch(
    (error: unknown) => error,
  );
  expect(failure).toMatchObject({
    message: "Could not invalidate access in the restored auth database.",
  });
  await database.start();
  const request = new Request("https://example.org", {
    headers: { cookie: session.cookie },
  });
  expect(
    await new RuntimeAuthSessionStore(database).getSessionFromRequest(request),
  ).toMatchObject({ subject: userId });
  expect(
    (
      await database.client.execute(
        "SELECT 1 FROM oauth_signing_keys WHERE purpose='oauth' AND status='active'",
      )
    ).rows,
  ).toHaveLength(1);
});

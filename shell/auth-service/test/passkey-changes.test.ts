import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ChannelDescriptor } from "@brains/plugins";
import { z } from "@brains/utils/zod";
import { AuthCredentialStore, AuthService } from "../src";
import { accountSessionId } from "../src/account-service";
import { AuthRuntimeDatabase } from "../src/runtime-db";
import { createPasskey } from "./fixtures/virtual-authenticator";

const ORIGIN = "https://brain.example.com";
const DELIVERY = { type: "email", subject: "mira@example.com" };
const optionsSchema = z.looseObject({ challenge: z.string() });

let storageDir: string;
let service: AuthService;
let adminId: string;

beforeEach(async () => {
  storageDir = await mkdtemp(join(tmpdir(), "brains-passkey-changes-"));
  service = new AuthService({
    storageDir,
    issuer: ORIGIN,
    getChannelDescriptor: (type): ChannelDescriptor => ({
      type,
      displayName: "Email",
      subjectLabel: "Email address",
    }),
  });
  await service.initialize();
  const admin = await service.createUser({
    displayName: "Admin",
    role: "admin",
  });
  adminId = admin.userId;
});

afterEach(async () => {
  await service.close();
  await rm(storageDir, { recursive: true, force: true });
});

async function inDatabase<T>(
  run: (database: AuthRuntimeDatabase) => Promise<T>,
): Promise<T> {
  const database = new AuthRuntimeDatabase({ storageDir });
  await database.start();
  try {
    return await run(database);
  } finally {
    await database.stop();
  }
}

async function addPasskey(userId: string, id: string): Promise<void> {
  await inDatabase((database) =>
    new AuthCredentialStore(database.db).addPasskey({
      id,
      userId,
      publicKey: `public-key:${id}`,
      counter: 0,
      credentialBackedUp: false,
    }),
  );
  await service.attachIdentity({ userId, type: "passkey", subject: id });
}

/** Makes every write of a table's column fail, until dropped. */
async function failWrites(table: string, column: string): Promise<void> {
  await inDatabase((database) =>
    database.client.execute(
      `CREATE TRIGGER refuse_write BEFORE UPDATE OF ${column} ON ${table}
       BEGIN SELECT RAISE(ABORT, 'write refused'); END`,
    ),
  );
}

async function allowWrites(): Promise<void> {
  await inDatabase((database) =>
    database.client.execute("DROP TRIGGER refuse_write"),
  );
}

async function invitedPerson(): Promise<string> {
  const person = await service.createUser({
    displayName: "Mira Reyes",
    role: "trusted",
    status: "invited",
  });
  return person.userId;
}

function register(
  step: "options" | "verify",
  token: string,
  body?: unknown,
): Promise<Response> {
  return service.handleRequest(
    new Request(
      `${ORIGIN}/webauthn/register/${step}?setup_token=${encodeURIComponent(token)}`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body ?? {}),
      },
    ),
  );
}

/** Opens a setup link and has a new passkey answer it. */
async function registerPasskey(token: string): Promise<Response> {
  const options = optionsSchema.parse(
    await (await register("options", token)).json(),
  );
  return register("verify", token, await createPasskey(options, ORIGIN));
}

function tokenOf(setupUrl: string | undefined): string {
  const token = setupUrl && new URL(setupUrl).searchParams.get("token");
  if (!token) throw new Error("expected a setup link");
  return token;
}

async function setupLinkFor(userId: string): Promise<string> {
  const { setupUrl } = await service.startPasskeyRegistrationForUser(
    userId,
    { actorUserId: adminId },
    DELIVERY,
  );
  return tokenOf(setupUrl);
}

describe("an admin revoking a passkey", () => {
  it("revokes nothing when part of it fails, and all of it when tried again", async () => {
    const userId = await invitedPerson();
    await service.updateUserStatus(userId, "active");
    await addPasskey(userId, "lost-phone");
    const { cookie } = await service.createAuthSession(userId);
    const signedIn = (): Promise<unknown> =>
      service.resolveSession(new Request(ORIGIN, { headers: { cookie } }));
    await failWrites("auth_sessions", "revoked_at");

    await expect(
      service.revokePasskey("lost-phone", { actorUserId: adminId }),
    ).rejects.toThrow();
    expect(await service.listUserPasskeys(userId)).toHaveLength(1);
    await allowWrites();

    await service.revokePasskey("lost-phone", { actorUserId: adminId });

    expect(await service.listUserPasskeys(userId)).toEqual([]);
    expect(await signedIn()).toBeUndefined();
    expect(
      (await service.listUserIdentities(userId)).map(({ revokedAt }) =>
        Boolean(revokedAt),
      ),
    ).toEqual([true]);
    expect(
      (await service.listAuditEvents()).filter(
        ({ action }) => action === "auth.passkey.revoked",
      ),
    ).toHaveLength(1);
  });
});

describe("a person revoking their own passkey", () => {
  it("revokes nothing when part of it fails", async () => {
    await addPasskey(adminId, "old-laptop");
    await addPasskey(adminId, "new-laptop");
    await failWrites("person_identity_claims", "revoked_at");
    const accounts = service["runtime"].getAccountService();

    await expect(
      accounts.revokePasskey(
        { userId: adminId, sessionId: accountSessionId("session") },
        "old-laptop",
      ),
    ).rejects.toThrow();

    expect(await service.listUserPasskeys(adminId)).toHaveLength(2);
  });
});

describe("registering a passkey through a setup link", () => {
  it("lets the invited person in", async () => {
    const userId = await invitedPerson();
    const token = await setupLinkFor(userId);

    const response = await registerPasskey(token);

    expect(response.status).toBe(200);
    expect(await service.listUserPasskeys(userId)).toHaveLength(1);
    expect(
      await service.resolveActorPrincipal({ kind: "user", userId }),
    ).toMatchObject({ status: "active" });
    expect(
      (await registerPasskey(token).catch(() => undefined))?.status,
    ).not.toBe(200);
  });

  it("keeps no passkey when the setup cannot be completed", async () => {
    const userId = await invitedPerson();
    const token = await setupLinkFor(userId);
    const passkeys = service["runtime"].passkeyService;
    const verify = passkeys.verifyRegistrationResponse.bind(passkeys);
    spyOn(passkeys, "verifyRegistrationResponse").mockImplementationOnce(
      async (...input) => {
        const result = await verify(...input);
        await service.suspendUser(userId, { actorUserId: adminId });
        return result;
      },
    );

    const response = await registerPasskey(token);

    expect(response.status).toBe(400);
    expect(await service.listUserPasskeys(userId)).toEqual([]);
  });

  it("uses up the first setup link together with storing the first passkey", async () => {
    const token = tokenOf((await service.getPasskeySetupRequired())?.setupUrl);
    await failWrites("setup_tokens", "consumed_at");

    await registerPasskey(token).catch(() => undefined);
    expect(await service.hasPasskeyCredentials()).toBe(false);
    await allowWrites();

    expect((await registerPasskey(token)).status).toBe(200);
    expect(await service.hasPasskeyCredentials()).toBe(true);
  });
});

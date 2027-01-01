import { afterEach, describe, expect, it } from "bun:test";
import type { Sealer } from "@brains/plugins";
import { createSealing } from "@brains/plugins/internal/sealing";

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  AccountSettingsRegistry,
  defineAccountSettings,
} from "@brains/plugins";
import { z } from "@brains/utils/zod";
import { AuthCredentialStore, AuthRuntimeDatabase, AuthService } from "../src";
import { installedRoutes } from "./installed-routes";
import { registeredTestChannels } from "./fixtures/registered-channels";

function sealerWith(key: string): Sealer {
  const sealer = createSealing(key).forPurpose("account-settings");
  if (!sealer) throw new Error("expected a sealer");
  return sealer;
}

const ISSUER = "https://brain.example.com";
const tempDirs: string[] = [];

/** The passkey registration options this test reads off the wire. */
const passkeyOptionsSchema = z.looseObject({
  challenge: z.string(),
});

/** The account snapshot fields these tests read off the wire. */
const accountSnapshotSchema = z.looseObject({
  account: z.looseObject({
    displayName: z.string(),
    profileEntityId: z.string().optional(),
  }),
});

async function createService(): Promise<{
  service: AuthService;
  storageDir: string;
}> {
  const storageDir = await mkdtemp(join(tmpdir(), "brains-auth-account-"));
  tempDirs.push(storageDir);
  const service = new AuthService({
    ...registeredTestChannels,
    storageDir,
    issuer: ISSUER,
  });
  await service.initialize();
  return { service, storageDir };
}

async function addPasskey(
  storageDir: string,
  userId: string,
  id: string,
): Promise<void> {
  const database = new AuthRuntimeDatabase({ storageDir });
  await database.start();
  await new AuthCredentialStore(database.db).addPasskey({
    id,
    userId,
    publicKey: Buffer.from(`public-key:${id}`).toString("base64url"),
    counter: 0,
    credentialDeviceType: "multiDevice",
    credentialBackedUp: true,
  });
  await database.stop();
}

function cookieHeader(cookie: string): string {
  return cookie.split(";", 1)[0] ?? cookie;
}

function accountRequest(
  path: string,
  cookie?: string,
  body?: Record<string, unknown>,
  origin: string = ISSUER,
): Request {
  return new Request(`${ISSUER}${path}`, {
    method: body ? "POST" : "GET",
    headers: {
      ...(cookie ? { cookie: cookieHeader(cookie) } : {}),
      ...(body ? { "content-type": "application/json", origin } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}

afterEach(async () => {
  await Promise.all(
    tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })),
  );
});

describe("auth account API", () => {
  it("registers only account APIs and leaves browser presentation to Studio", async () => {
    const routes = await installedRoutes();
    expect(routes.some((route) => route.path === "/account")).toBe(false);
    expect(routes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: "/auth/account", method: "GET" }),
        expect.objectContaining({
          path: "/auth/account/mutations",
          method: "POST",
        }),
        expect.objectContaining({
          path: "/auth/account/plugin-settings",
          method: "POST",
        }),
        expect.objectContaining({
          path: "/auth/account/passkeys/options",
          method: "POST",
        }),
        expect.objectContaining({
          path: "/auth/account/passkeys/verify",
          method: "POST",
        }),
      ]),
    );
  });

  it("returns only the active session account", async () => {
    const { service } = await createService();
    const user = await service.createUser({
      displayName: "Mira",
      role: "trusted",
    });
    const session = await service.createAuthSession(user.userId);

    const response = await service.handleRequest(
      accountRequest("/auth/account", session.cookie),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toMatchObject({
      account: {
        displayName: "Mira",
        role: "trusted",
        passkeys: [],
        connectedChannels: [],
        sessions: [expect.objectContaining({ current: true })],
      },
    });
    await service.close();
  });

  it("names each session by its browser and system when known", async () => {
    const { service } = await createService();
    const user = await service.createUser({
      displayName: "Mira",
      role: "trusted",
    });
    const session = await service.createAuthSession(user.userId, {
      userAgent:
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:133.0) Gecko/20100101 Firefox/133.0",
    });
    await service.createAuthSession(user.userId);

    const response = await service.handleRequest(
      accountRequest("/auth/account", session.cookie),
    );
    expect(await response.json()).toMatchObject({
      account: {
        sessions: [
          { current: true, device: "Firefox on macOS" },
          expect.not.objectContaining({ device: expect.anything() }),
        ],
      },
    });
    await service.close();
  });

  it("stores schema-validated plugin settings and never returns secret values", async () => {
    const storageDir = await mkdtemp(join(tmpdir(), "brains-auth-account-"));
    tempDirs.push(storageDir);
    const registry = new AccountSettingsRegistry();
    const service = new AuthService({
      storageDir,
      issuer: ISSUER,
      accountSettingsSealer: sealerWith(
        "test-account-settings-encryption-key-0001",
      ),
      accountSettingsRegistry: registry,
    });
    await service.initialize();
    const backend = service.getAccountSettingsBackend();
    if (!backend) throw new Error("Account settings backend missing");
    registry.bindBackend(backend);
    const registration = registry.register({
      ownerPluginId: "mailbox",
      packageName: "@fixture/mailbox",
      definitionId: "mailbox",
      definition: defineAccountSettings({
        title: "Inbound mailbox",
        schema: z.object({
          host: z.string().min(1),
          password: z.string().min(1),
        }),
        fields: {
          host: { label: "IMAP host" },
          password: { label: "Password", secret: true },
        },
      }),
    });
    const user = await service.createUser({ displayName: "Mira" });
    const session = await service.createAuthSession(user.userId);

    const response = await service.handleRequest(
      accountRequest("/auth/account/plugin-settings", session.cookie, {
        action: "save",
        definitionId: registration.id,
        values: { host: "imap.example.com", password: "mailbox-secret" },
      }),
    );
    expect(response.status).toBe(200);
    const bodyText = await response.text();
    expect(bodyText).not.toContain("mailbox-secret");
    expect(JSON.parse(bodyText)).toMatchObject({
      account: {
        pluginSettings: [
          {
            id: registration.id,
            configured: true,
            fields: [
              expect.objectContaining({
                name: "host",
                value: "imap.example.com",
              }),
              expect.objectContaining({ name: "password", set: true }),
            ],
          },
        ],
      },
    });
    expect(await registry.getForActor(registration, user.userId)).toEqual({
      host: "imap.example.com",
      password: "mailbox-secret",
    });
    await service.close();
  });

  it("authenticates the API without admitting inactive accounts", async () => {
    const { service } = await createService();
    const publicUser = await service.createUser({
      displayName: "Reader",
      role: "public",
    });
    const invited = await service.createUser({
      displayName: "Invitee",
      role: "trusted",
      status: "invited",
    });
    const suspended = await service.createUser({
      displayName: "Paused",
      role: "trusted",
      status: "suspended",
    });
    const publicSession = await service.createAuthSession(publicUser.userId);
    const invitedSession = await service.createAuthSession(invited.userId);
    const suspendedSession = await service.createAuthSession(suspended.userId);

    expect(
      (await service.handleRequest(accountRequest("/account"))).status,
    ).toBe(404);
    expect(
      (await service.handleRequest(accountRequest("/auth/account"))).status,
    ).toBe(401);
    expect(
      (
        await service.handleRequest(
          accountRequest("/auth/account", invitedSession.cookie),
        )
      ).status,
    ).toBe(401);
    expect(
      (
        await service.handleRequest(
          accountRequest("/auth/account", suspendedSession.cookie),
        )
      ).status,
    ).toBe(401);

    const publicAccount = await service.handleRequest(
      accountRequest("/auth/account", publicSession.cookie),
    );
    expect(publicAccount.status).toBe(200);
    expect(await publicAccount.json()).toMatchObject({
      account: { displayName: "Reader", role: "public" },
    });
    await service.close();
  });

  it("updates only the session account and returns its verified contact details", async () => {
    const { service } = await createService();
    const admin = await service.createUser({
      displayName: "Anchor",
      role: "admin",
    });
    const member = await service.createUser({
      displayName: "Mira",
      role: "trusted",
    });
    await service.attachIdentity(
      {
        userId: member.userId,
        type: "email",
        subject: "member@example.com",
        deliverySubject: "member@example.com",
        label: "member@example.com",
        verifiedAt: 1_735_689_600_000,
        source: { kind: "provider", id: "email" },
      },
      { actorUserId: admin.userId },
    );
    await service.attachIdentity(
      {
        userId: member.userId,
        type: "discord",
        subject: "discord-subject-123",
        label: "Mira on Discord",
        verifiedAt: 1_735_689_600_000,
        source: { kind: "provider", id: "discord" },
      },
      { actorUserId: admin.userId },
    );
    const session = await service.createAuthSession(member.userId);

    const forged = await service.handleRequest(
      accountRequest("/auth/account/mutations", session.cookie, {
        action: "updateDisplayName",
        confirmation: "updateDisplayName",
        displayName: "Stolen",
        userId: admin.userId,
      }),
    );
    expect(forged.status).toBe(400);

    const updated = await service.handleRequest(
      accountRequest("/auth/account/mutations", session.cookie, {
        action: "updateDisplayName",
        confirmation: "updateDisplayName",
        displayName: "  Mira Updated  ",
      }),
    );
    expect(updated.status).toBe(200);
    const updatedText = await updated.text();
    expect(updatedText).toContain("member@example.com");
    expect(updatedText).not.toContain("discord-subject-123");
    expect(updatedText).not.toContain('"userId"');
    const updatedBody = JSON.parse(updatedText);
    expect(updatedBody).toMatchObject({
      account: {
        displayName: "Mira Updated",
        role: "trusted",
        connectedChannels: [
          { type: "email", label: "member@example.com" },
          { type: "discord", label: "Mira on Discord" },
        ],
      },
    });
    expect(
      (await service.listUsers()).find((user) => user.userId === admin.userId),
    ).toMatchObject({ displayName: "Anchor", role: "admin" });
    expect(await service.listAuditEvents()).toContainEqual(
      expect.objectContaining({
        actorUserId: member.userId,
        action: "auth.account.display_name_updated",
        targetId: member.userId,
      }),
    );
    await service.close();
  });

  it("keeps a name a page has room for, and refuses a longer one", async () => {
    const { service } = await createService();
    const reader = await service.createUser({
      displayName: "Mira",
      role: "public",
    });
    const session = await service.createAuthSession(reader.userId);
    const rename = (displayName: string): Promise<Response> =>
      service.handleRequest(
        accountRequest("/auth/account/mutations", session.cookie, {
          action: "updateDisplayName",
          confirmation: "updateDisplayName",
          displayName,
        }),
      );

    expect((await rename("M".repeat(161))).status).toBe(400);
    expect((await service.listUsers())[0]?.displayName).toBe("Mira");
    expect((await rename("M".repeat(160))).status).toBe(200);
    await service.close();
  });

  it("revokes only owned non-last passkeys", async () => {
    const { service, storageDir } = await createService();
    const admin = await service.createUser({
      displayName: "Anchor",
      role: "admin",
    });
    const member = await service.createUser({
      displayName: "Mira",
      role: "trusted",
    });
    await addPasskey(storageDir, admin.userId, "admin-passkey");
    await addPasskey(storageDir, member.userId, "member-passkey-1");
    await addPasskey(storageDir, member.userId, "member-passkey-2");
    const session = await service.createAuthSession(member.userId);

    const forged = await service.handleRequest(
      accountRequest("/auth/account/mutations", session.cookie, {
        action: "revokePasskey",
        confirmation: "revokePasskey",
        credentialId: "admin-passkey",
      }),
    );
    expect(forged.status).toBe(400);
    expect(await forged.json()).toEqual({ error: "Passkey not found" });

    const revoked = await service.handleRequest(
      accountRequest("/auth/account/mutations", session.cookie, {
        action: "revokePasskey",
        confirmation: "revokePasskey",
        credentialId: "member-passkey-1",
      }),
    );
    expect(revoked.status).toBe(200);
    expect((await revoked.json()).account.passkeys).toEqual([
      expect.objectContaining({ id: "member-passkey-2" }),
    ]);

    const last = await service.handleRequest(
      accountRequest("/auth/account/mutations", session.cookie, {
        action: "revokePasskey",
        confirmation: "revokePasskey",
        credentialId: "member-passkey-2",
      }),
    );
    expect(last.status).toBe(400);
    expect(await last.json()).toEqual({
      error:
        "This is the only way to sign in to this account. Add a passkey or link another brain first.",
    });
    expect(await service.listUserPasskeys(admin.userId)).toEqual([
      expect.objectContaining({ id: "admin-passkey" }),
    ]);
    expect(await service.listAuditEvents()).toContainEqual(
      expect.objectContaining({
        actorUserId: member.userId,
        action: "auth.account.passkey_revoked",
        targetId: "member-passkey-1",
      }),
    );
    await service.close();
  });

  it("renames only the caller's own passkey, to a name of 1 to 60 characters", async () => {
    const { service, storageDir } = await createService();
    const admin = await service.createUser({
      displayName: "Anchor",
      role: "admin",
    });
    const member = await service.createUser({
      displayName: "Mira",
      role: "trusted",
    });
    await addPasskey(storageDir, admin.userId, "admin-passkey");
    await addPasskey(storageDir, member.userId, "member-passkey");
    const session = await service.createAuthSession(member.userId);
    const rename = (
      credentialId: string,
      name: string,
      origin?: string,
    ): Promise<Response> =>
      service.handleRequest(
        accountRequest(
          "/auth/account/mutations",
          session.cookie,
          {
            action: "renamePasskey",
            confirmation: "renamePasskey",
            credentialId,
            name,
          },
          origin,
        ),
      );

    const forged = await rename("admin-passkey", "Mine now");
    expect(forged.status).toBe(400);
    expect(await forged.json()).toEqual({ error: "Passkey not found" });

    const crossOrigin = await rename(
      "member-passkey",
      "MacBook",
      "https://evil.example.com",
    );
    expect(crossOrigin.status).toBe(403);

    for (const name of ["", "   ", "x".repeat(61)]) {
      const invalid = await rename("member-passkey", name);
      expect(invalid.status).toBe(400);
      expect(await invalid.json()).toEqual({
        error: "Invalid or unconfirmed account mutation",
      });
    }

    const renamed = await rename("member-passkey", "  MacBook passkey  ");
    expect(renamed.status).toBe(200);
    expect((await renamed.json()).account.passkeys).toEqual([
      expect.objectContaining({
        id: "member-passkey",
        name: "MacBook passkey",
      }),
    ]);
    const longest = await rename("member-passkey", "x".repeat(60));
    expect(longest.status).toBe(200);

    expect(await service.listUserPasskeys(admin.userId)).toEqual([
      expect.not.objectContaining({ name: expect.anything() }),
    ]);
    expect(await service.listAuditEvents()).toContainEqual(
      expect.objectContaining({
        actorUserId: member.userId,
        action: "auth.account.passkey_renamed",
        targetId: "member-passkey",
      }),
    );
    await service.close();
  });

  it("revokes only the caller's selected, other, or all sessions", async () => {
    const { service } = await createService();
    const admin = await service.createUser({
      displayName: "Anchor",
      role: "admin",
    });
    const member = await service.createUser({
      displayName: "Mira",
      role: "trusted",
    });
    const adminSession = await service.createAuthSession(admin.userId);
    const current = await service.createAuthSession(member.userId);
    const other = await service.createAuthSession(member.userId);

    const memberAccount = await (
      await service.handleRequest(
        accountRequest("/auth/account", current.cookie),
      )
    ).json();
    const otherSessionId = memberAccount.account.sessions.find(
      (session: { current: boolean }) => !session.current,
    ).id;
    const currentSessionId = memberAccount.account.sessions.find(
      (session: { current: boolean }) => session.current,
    ).id;
    const adminAccount = await (
      await service.handleRequest(
        accountRequest("/auth/account", adminSession.cookie),
      )
    ).json();

    const forged = await service.handleRequest(
      accountRequest("/auth/account/mutations", current.cookie, {
        action: "revokeSession",
        confirmation: "revokeSession",
        sessionId: adminAccount.account.sessions[0].id,
      }),
    );
    expect(forged.status).toBe(400);
    expect(
      (
        await service.handleRequest(
          accountRequest("/auth/account", adminSession.cookie),
        )
      ).status,
    ).toBe(200);

    const revoked = await service.handleRequest(
      accountRequest("/auth/account/mutations", current.cookie, {
        action: "revokeSession",
        confirmation: "revokeSession",
        sessionId: otherSessionId,
      }),
    );
    expect(revoked.status).toBe(200);
    expect(
      (
        await service.handleRequest(
          accountRequest("/auth/account", other.cookie),
        )
      ).status,
    ).toBe(401);

    const currentRefused = await service.handleRequest(
      accountRequest("/auth/account/mutations", current.cookie, {
        action: "revokeSession",
        confirmation: "revokeSession",
        sessionId: currentSessionId,
      }),
    );
    expect(currentRefused.status).toBe(400);

    const third = await service.createAuthSession(member.userId);
    const others = await service.handleRequest(
      accountRequest("/auth/account/mutations", current.cookie, {
        action: "revokeOtherSessions",
        confirmation: "revokeOtherSessions",
      }),
    );
    expect(others.status).toBe(200);
    expect((await others.json()).revoked).toEqual({ sessions: 1 });
    expect(
      (
        await service.handleRequest(
          accountRequest("/auth/account", third.cookie),
        )
      ).status,
    ).toBe(401);

    const all = await service.handleRequest(
      accountRequest("/auth/account/mutations", current.cookie, {
        action: "revokeAllSessions",
        confirmation: "revokeAllSessions",
      }),
    );
    expect(all.status).toBe(200);
    expect(all.headers.getSetCookie()).toEqual([
      "__Host-brains_auth_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0; Secure",
    ]);
    expect(await all.json()).toMatchObject({ signedOut: true });
    expect(
      (
        await service.handleRequest(
          accountRequest("/auth/account", current.cookie),
        )
      ).status,
    ).toBe(401);
    expect(
      (
        await service.handleRequest(
          accountRequest("/auth/account", adminSession.cookie),
        )
      ).status,
    ).toBe(200);
    await service.close();
  });

  it("starts passkey registration only for the same-origin session account", async () => {
    const { service } = await createService();
    const member = await service.createUser({
      displayName: "Mira",
      role: "trusted",
    });
    const other = await service.createUser({
      displayName: "Other",
      role: "trusted",
    });
    const session = await service.createAuthSession(member.userId);

    const missingOrigin = await service.handleRequest(
      new Request(`${ISSUER}/auth/account/passkeys/options`, {
        method: "POST",
        headers: {
          cookie: cookieHeader(session.cookie),
          "content-type": "application/json",
        },
        body: "{}",
      }),
    );
    expect(missingOrigin.status).toBe(403);
    const crossOrigin = await service.handleRequest(
      accountRequest(
        "/auth/account/passkeys/options",
        session.cookie,
        {},
        "https://attacker.example.com",
      ),
    );
    expect(crossOrigin.status).toBe(403);
    const forged = await service.handleRequest(
      accountRequest("/auth/account/passkeys/options", session.cookie, {
        userId: other.userId,
      }),
    );
    expect(forged.status).toBe(400);

    const options = await service.handleRequest(
      accountRequest("/auth/account/passkeys/options", session.cookie, {}),
    );
    expect(options.status).toBe(200);
    const passkeyOptions = passkeyOptionsSchema.parse(await options.json());
    // `challenge` is asserted on its own rather than inside the toMatchObject
    // below: bun replaces a field matched by an asymmetric matcher with the
    // matcher itself, and the verification request further down sends this
    // challenge back. Matching it here would send the matcher instead, so the
    // request would be rejected for the wrong reason.
    expect(passkeyOptions.challenge).not.toBe("");
    expect(passkeyOptions).toMatchObject({
      user: { name: "Mira", displayName: "Mira" },
      authenticatorSelection: {
        residentKey: "required",
        userVerification: "required",
      },
    });

    const forgedVerification = await service.handleRequest(
      accountRequest("/auth/account/passkeys/verify", session.cookie, {
        id: "invalid-credential",
        rawId: "invalid-credential",
        type: "public-key",
        clientExtensionResults: {},
        userId: other.userId,
        response: {
          clientDataJSON: "invalid",
          attestationObject: "invalid",
        },
      }),
    );
    expect(forgedVerification.status).toBe(400);
    expect(await forgedVerification.json()).toEqual({
      error: "Passkey registration failed",
    });

    const invalidVerification = await service.handleRequest(
      accountRequest("/auth/account/passkeys/verify", session.cookie, {
        id: "invalid-credential",
        rawId: "invalid-credential",
        type: "public-key",
        clientExtensionResults: {},
        response: {
          clientDataJSON: Buffer.from(
            JSON.stringify({
              type: "webauthn.create",
              challenge: passkeyOptions.challenge,
              origin: ISSUER,
            }),
          ).toString("base64url"),
          attestationObject: "invalid",
          transports: [],
        },
      }),
    );
    expect(invalidVerification.status).toBe(400);
    expect(await service.listAuditEvents()).toContainEqual(
      expect.objectContaining({
        actorUserId: member.userId,
        action: "auth.account.passkey_registration_failed",
        targetId: member.userId,
      }),
    );
    await service.close();
  });

  it("checks the passkey response shape before verifying it", async () => {
    const { service } = await createService();
    const member = await service.createUser({
      displayName: "Mira",
      role: "trusted",
    });
    const session = await service.createAuthSession(member.userId);
    const verify = async (body: unknown): Promise<unknown> => {
      const response = await service.handleRequest(
        new Request(`${ISSUER}/auth/account/passkeys/verify`, {
          method: "POST",
          headers: {
            cookie: cookieHeader(session.cookie),
            "content-type": "application/json",
            origin: ISSUER,
          },
          body: JSON.stringify(body),
        }),
      );
      expect(response.status).toBe(400);
      return response.json();
    };
    const attestation = {
      clientDataJSON: "client-data",
      attestationObject: "attestation",
    };
    const valid = {
      id: "credential",
      rawId: "credential",
      type: "public-key",
      clientExtensionResults: {},
      response: attestation,
    };

    // A well-formed body reaches verification, which fails on its contents.
    const verificationFailed = { error: "Passkey registration failed" };
    expect(await verify(valid)).toEqual(verificationFailed);
    expect(
      await verify({
        ...valid,
        authenticatorAttachment: "cross-platform",
        response: {
          ...attestation,
          authenticatorData: "authenticator-data",
          transports: ["usb", "hybrid"],
          publicKeyAlgorithm: -7,
          publicKey: "public-key",
        },
      }),
    ).toEqual(verificationFailed);
    // Unknown fields are dropped, not forwarded: the session account is
    // still the only one a registration can target.
    expect(
      await verify({
        ...valid,
        userId: "someone-else",
        response: { ...attestation, extra: true },
      }),
    ).toEqual(verificationFailed);

    const malformed: unknown[] = [
      null,
      "credential",
      [],
      { ...valid, id: undefined },
      { ...valid, rawId: 1 },
      { ...valid, type: "password" },
      { ...valid, clientExtensionResults: undefined },
      { ...valid, clientExtensionResults: null },
      { ...valid, authenticatorAttachment: "roaming" },
      { ...valid, response: undefined },
      { ...valid, response: null },
      { ...valid, response: { ...attestation, clientDataJSON: undefined } },
      { ...valid, response: { ...attestation, attestationObject: 1 } },
      { ...valid, response: { ...attestation, transports: "usb" } },
      { ...valid, response: { ...attestation, transports: ["bluetooth"] } },
      { ...valid, response: { ...attestation, authenticatorData: 1 } },
      { ...valid, response: { ...attestation, publicKey: 1 } },
      { ...valid, response: { ...attestation, publicKeyAlgorithm: "-7" } },
    ];
    expect(await Promise.all(malformed.map(verify))).toEqual(
      malformed.map(() => ({ error: "Invalid passkey response" })),
    );
    await service.close();
  });

  it("syncs the Anchor display name from the profile and locks self-edits", async () => {
    // First boot without a profile resolver: the admin keeps a local name
    // and becomes the personal Anchor.
    const storageDir = await mkdtemp(join(tmpdir(), "brains-auth-account-"));
    tempDirs.push(storageDir);
    const first = new AuthService({ storageDir, issuer: ISSUER });
    await first.initialize();
    const admin = await first.createUser({
      displayName: "Local Name",
      role: "admin",
      status: "active",
    });
    const member = await first.createUser({
      displayName: "Member",
      role: "trusted",
      status: "active",
    });
    await first.close();

    // Restart with the Studio profile name available: the profile is
    // authoritative for the Anchor person and projects onto their account.
    const service = new AuthService({
      storageDir,
      issuer: ISSUER,
      resolveProfileDisplayName: async (): Promise<string | undefined> =>
        "Ada Lovelace",
    });
    await service.initialize();

    const session = await service.createAuthSession(admin.userId);
    const snapshotResponse = await service.handleRequest(
      accountRequest("/auth/account", session.cookie),
    );
    expect(snapshotResponse.status).toBe(200);
    const snapshot = accountSnapshotSchema.parse(await snapshotResponse.json());
    expect(snapshot.account.displayName).toBe("Ada Lovelace");
    expect(snapshot.account.profileEntityId).toBe(
      "anchor-profile/anchor-profile",
    );

    // The profile-managed name refuses self-service edits...
    const denied = await service.handleRequest(
      accountRequest("/auth/account/mutations", session.cookie, {
        action: "updateDisplayName",
        confirmation: "updateDisplayName",
        displayName: "Renamed",
      }),
    );
    expect(denied.status).toBe(400);
    expect(
      (await service.listUsers()).find((u) => u.userId === admin.userId)
        ?.displayName,
    ).toBe("Ada Lovelace");

    // ...while a non-Anchor member still renames themselves freely.
    const memberSession = await service.createAuthSession(member.userId);
    const memberSnapshot = accountSnapshotSchema.parse(
      await (
        await service.handleRequest(
          accountRequest("/auth/account", memberSession.cookie),
        )
      ).json(),
    );
    expect(memberSnapshot.account.profileEntityId).toBeUndefined();
    const renamed = await service.handleRequest(
      accountRequest("/auth/account/mutations", memberSession.cookie, {
        action: "updateDisplayName",
        confirmation: "updateDisplayName",
        displayName: "Member Renamed",
      }),
    );
    expect(renamed.status).toBe(200);
    await service.close();
  });
});

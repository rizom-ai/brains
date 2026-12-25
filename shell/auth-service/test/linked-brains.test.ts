import { afterEach, describe, expect, it } from "bun:test";
import { z } from "@brains/utils/zod";
import { resetAuthPasskeysStorage } from "../src";
import { AuthRuntimeDatabase } from "../src/runtime-db";
import {
  A,
  account,
  addPasskey,
  B,
  Browser,
  claimOnA,
  closeBrains,
  linkA,
  mutate,
  roundTrip,
  startAnswerSchema,
  twoBrains,
  type BrainOptions,
  type Brains,
} from "./fixtures/two-brains";

afterEach(closeBrains);

const errorSchema = z.looseObject({ error: z.string() });
const appPasswordSchema = z.looseObject({
  appPassword: z.object({ username: z.string(), password: z.string() }),
});

/** The person's linked brain on B, by its id. */
async function linkedBrainId(brains: Brains): Promise<string> {
  const id = (await account(brains.browser, B)).linkedBrains[0]?.id;
  if (!id) throw new Error("expected a linked brain");
  return id;
}

async function removeA(brains: Brains): Promise<Response> {
  return mutate(brains.browser, B, {
    action: "removeLinkedBrain",
    linkedBrainId: await linkedBrainId(brains),
  });
}

/** Signs in to B through A in a browser that has only a session on A. */
async function signInThroughA(
  brains: Brains,
): Promise<{ browser: Browser; callback: Response | undefined }> {
  const browser = new Browser(brains.network);
  browser.setCookie(
    A,
    (await brains.a.createAuthSession(brains.personOnA)).cookie,
  );
  const { callback } = await roundTrip(browser, {
    mode: "sign-in",
    domain: "a.example",
  });
  return { browser, callback };
}

const REDIRECT = "https://claude.example/callback";
const VERIFIER = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";

/** A Claude connection to B: its client, and a code not yet redeemed. */
async function claudeCode(
  brains: Brains,
): Promise<{ redeem: () => Promise<Response>; clientId: string }> {
  const client = await brains.b.registerClient({
    redirect_uris: [REDIRECT],
    client_name: "Claude",
  });
  const params = new URLSearchParams({
    response_type: "code",
    client_id: client.client_id,
    redirect_uri: REDIRECT,
    code_challenge: "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM",
    code_challenge_method: "S256",
    scope: "mcp",
  });
  const page = await brains.browser.request(`${B}/authorize?${params}`);
  const approval = /name="approval_token" value="([^"]+)"/.exec(
    await page.text(),
  )?.[1];
  if (!approval) throw new Error("expected Claude's consent page");
  params.set("approval_token", approval);
  const approved = await brains.browser.request(`${B}/authorize`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: params.toString(),
  });
  const code = new URL(approved.headers.get("location") ?? "").searchParams.get(
    "code",
  );
  if (!code) throw new Error("expected a code");
  return {
    clientId: client.client_id,
    redeem: () =>
      brains.b.handleRequest(
        new Request(`${B}/token`, {
          method: "POST",
          headers: { "content-type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            grant_type: "authorization_code",
            client_id: client.client_id,
            client_secret: client.client_secret ?? "",
            code,
            redirect_uri: REDIRECT,
            code_verifier: VERIFIER,
          }).toString(),
        }),
      ),
  };
}

/** Exchanges the code, and answers how to use the refresh token it gave. */
async function refreshWith(
  brains: Brains,
  connection: { redeem: () => Promise<Response>; clientId: string },
): Promise<() => Promise<Response>> {
  const tokens = z
    .looseObject({ refresh_token: z.string() })
    .parse(await (await connection.redeem()).json());
  return () =>
    brains.b.handleRequest(
      new Request(`${B}/token`, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "refresh_token",
          client_id: connection.clientId,
          refresh_token: tokens.refresh_token,
        }).toString(),
      }),
    );
}

/** A request to B's drive with an app password the person just made. */
async function appPasswordRequest(brains: Brains): Promise<Request> {
  const { appPassword } = appPasswordSchema.parse(
    await (
      await mutate(brains.browser, B, {
        action: "createAppPassword",
        label: "Laptop",
      })
    ).json(),
  );
  return new Request(`${B}/dav/`, {
    headers: {
      authorization: `Basic ${btoa(`${appPassword.username}:${appPassword.password}`)}`,
    },
  });
}

/** Changes a brain's database behind its back; a trigger runs at an exact moment. */
async function changeDatabase(
  brains: Brains,
  issuer: string,
  statement: string,
): Promise<void> {
  const database = new AuthRuntimeDatabase({
    storageDir: brains.network.storageDirs.get(issuer) ?? "",
  });
  await database.start();
  try {
    await database.client.execute(statement);
  } finally {
    await database.stop();
  }
}

/** What a removal does to B's sign-in state, for use inside a trigger. */
const REMOVAL = `
  UPDATE person_identity_claims SET revoked_at = 1 WHERE type = 'oauth';
  UPDATE auth_sessions SET revoked_at = 1;
  DELETE FROM oauth_auth_codes;`;

describe("removing a linked brain", () => {
  it("signs the person out here and refuses the next sign-in through that brain", async () => {
    const brains = await twoBrains();
    await addPasskey(brains.network, B, brains.personOnB, "own");
    await linkA(brains);
    const elsewhere = await signInThroughA(brains);
    expect(elsewhere.callback?.status).toBe(302);

    const removed = await removeA(brains);

    expect(removed.status).toBe(200);
    expect(await removed.json()).toMatchObject({ signedOut: true });
    for (const browser of [brains.browser, elsewhere.browser]) {
      expect((await browser.request(`${B}/auth/account`)).status).toBe(401);
    }
    const fresh = new Browser(brains.network);
    const { start } = await roundTrip(fresh, {
      mode: "sign-in",
      domain: "a.example",
    });
    expect(start.status).toBe(400);
  });

  it("ends app passwords, Claude's connections and a code not redeemed yet", async () => {
    const brains = await twoBrains();
    await addPasskey(brains.network, B, brains.personOnB, "own");
    await linkA(brains);
    const basic = await appPasswordRequest(brains);
    expect(await brains.b.resolveAppPassword(basic.clone())).toBeDefined();
    const connected = await claudeCode(brains);
    const refresh = await refreshWith(brains, connected);
    const waiting = await claudeCode(brains);

    expect((await removeA(brains)).status).toBe(200);

    expect(await brains.b.resolveAppPassword(basic)).toBeUndefined();
    expect((await waiting.redeem()).status).toBe(400);
    expect((await refresh()).ok).toBe(false);
  });

  it("ends the access token a connection already holds", async () => {
    const brains = await twoBrains();
    await addPasskey(brains.network, B, brains.personOnB, "own");
    await linkA(brains);
    const connected = await claudeCode(brains);
    const { access_token: token } = z
      .looseObject({ access_token: z.string() })
      .parse(await (await connected.redeem()).json());
    const request = (): Request =>
      new Request(`${B}/mcp`, {
        headers: { authorization: `Bearer ${token}` },
      });
    expect(await brains.b.resolveBearerGrant(request())).toBeDefined();

    expect((await removeA(brains)).status).toBe(200);

    expect(await brains.b.resolveBearerGrant(request())).toBeUndefined();
  });

  for (const [what, event] of [
    ["sessions", "UPDATE OF revoked_at ON auth_sessions"],
    ["Claude's connections", "UPDATE OF revoked_at ON oauth_refresh_tokens"],
    ["app passwords", "UPDATE OF revoked_at ON auth_app_passwords"],
    ["unredeemed codes", "DELETE ON oauth_auth_codes"],
  ] as const) {
    it(`changes nothing when ending ${what} fails, and ends everything on a retry`, async () => {
      const brains = await twoBrains();
      await addPasskey(brains.network, B, brains.personOnB, "own");
      await linkA(brains);
      const basic = await appPasswordRequest(brains);
      const connected = await claudeCode(brains);
      const refresh = await refreshWith(brains, connected);
      const waiting = await claudeCode(brains);
      await changeDatabase(
        brains,
        B,
        `CREATE TRIGGER refuse BEFORE ${event}
         BEGIN SELECT RAISE(ABORT, 'refused'); END`,
      );

      expect((await removeA(brains)).ok).toBe(false);

      expect((await account(brains.browser, B)).linkedBrains).toHaveLength(1);
      expect(await brains.b.resolveAppPassword(basic.clone())).toBeDefined();
      await changeDatabase(brains, B, "DROP TRIGGER refuse");
      const retried = await removeA(brains);
      expect(retried.status).toBe(200);
      expect(await retried.json()).toMatchObject({
        revoked: { sessions: 1, refreshTokens: 1, appPasswords: 1 },
      });
      expect((await brains.browser.request(`${B}/auth/account`)).status).toBe(
        401,
      );
      expect(await brains.b.resolveAppPassword(basic)).toBeUndefined();
      expect((await waiting.redeem()).status).toBe(400);
      expect((await refresh()).ok).toBe(false);
    });
  }

  it("refuses to remove the only way in, and changes nothing", async () => {
    const brains = await twoBrains();
    await linkA(brains);

    const refused = await removeA(brains);

    expect(refused.status).toBe(400);
    expect(errorSchema.parse(await refused.json()).error).toContain(
      "only way to sign in",
    );
    expect((await account(brains.browser, B)).linkedBrains).toHaveLength(1);
    expect((await signInThroughA(brains)).callback?.status).toBe(302);
  });

  it("lets the last passkey go while a linked brain remains, then keeps the brain", async () => {
    const brains = await twoBrains();
    await addPasskey(brains.network, B, brains.personOnB, "own");
    const passkey = { action: "revokePasskey", credentialId: "own" };
    expect((await mutate(brains.browser, B, passkey)).status).toBe(400);
    await linkA(brains);

    expect((await mutate(brains.browser, B, passkey)).status).toBe(200);
    expect((await removeA(brains)).status).toBe(400);
  });

  it("keeps one way in when both are removed at once", async () => {
    const brains = await twoBrains();
    await addPasskey(brains.network, B, brains.personOnB, "own");
    await linkA(brains);

    await Promise.all([
      removeA(brains),
      mutate(brains.browser, B, {
        action: "revokePasskey",
        credentialId: "own",
      }),
    ]);

    const passkeys = await brains.b.listUserPasskeys(brains.personOnB);
    const links = (await brains.b.listUserIdentities(brains.personOnB)).filter(
      (identity) => identity.type === "oauth" && !identity.revokedAt,
    );
    expect(passkeys.length + links.length).toBeGreaterThanOrEqual(1);
  });

  it("is not open to another person", async () => {
    const brains = await twoBrains();
    await addPasskey(brains.network, B, brains.personOnB, "own");
    await linkA(brains);
    const id = await linkedBrainId(brains);
    const other = await brains.b.createUser({ displayName: "Other person" });
    await addPasskey(brains.network, B, other.userId, "other");
    const otherBrowser = new Browser(brains.network);
    otherBrowser.setCookie(
      B,
      (await brains.b.createAuthSession(other.userId)).cookie,
    );

    const refused = await mutate(otherBrowser, B, {
      action: "removeLinkedBrain",
      linkedBrainId: id,
    });

    expect(refused.status).toBe(400);
    expect((await account(brains.browser, B)).linkedBrains).toHaveLength(1);
  });

  it("does the same when an admin removes it, under the same rule", async () => {
    const brains = await twoBrains();
    await linkA(brains);
    const id = await linkedBrainId(brains);
    const refusal = await brains.b.detachIdentity(id).then(
      () => "removed",
      (error: unknown) => String(error),
    );
    expect(refusal).toContain("only way to sign in");
    await addPasskey(brains.network, B, brains.personOnB, "own");

    await brains.b.detachIdentity(id, { actorUserId: brains.personOnB });

    expect((await brains.browser.request(`${B}/auth/account`)).status).toBe(
      401,
    );
    expect((await signInThroughA(brains)).callback).toBeUndefined();
  });

  it("cannot be done as if it were a channel the person linked", async () => {
    const brains = await twoBrains();
    await linkA(brains);

    const refusal = await brains.b
      .detachOwnIdentity({
        userId: brains.personOnB,
        identityId: await linkedBrainId(brains),
      })
      .then(
        () => "removed",
        (error: unknown) => String(error),
      );

    expect(refusal).toContain("Account");
    expect((await account(brains.browser, B)).linkedBrains).toHaveLength(1);
  });
});

describe("access that finishes while the linked brain is removed", () => {
  it("leaves no session from a sign-in that had already found the person", async () => {
    const brains = await matrixBrains();
    await addPasskey(brains.network, B, brains.personOnB, "own");
    await linkA(brains);
    await claimOnA(brains.network, { matrix_user_id: "@ada:other.example" });
    // B audits the ignored account after it found whom the sign-in is for.
    await changeDatabase(
      brains,
      B,
      `CREATE TRIGGER remove_link AFTER INSERT ON auth_audit_events
       WHEN NEW.action = 'auth.brain_sign_in.matrix_ignored'
       BEGIN ${REMOVAL} END`,
    );

    const { browser, callback } = await signInThroughA(brains);

    expect(callback?.status).toBe(400);
    expect(callback?.headers.get("set-cookie")).not.toContain(
      "brains_auth_session=sess_",
    );
    expect((await browser.request(`${B}/auth/account`)).status).toBe(401);
  });

  it("gives no authorization code for a session that has ended", async () => {
    const brains = await twoBrains();
    // B asks A for a sign-in; A remembers the approval just before the code.
    const start = await brains.browser.request(
      `${B}/auth/brain-sign-in/start`,
      {
        method: "POST",
        headers: { origin: B, "content-type": "application/json" },
        body: JSON.stringify({ mode: "link", domain: "a.example" }),
      },
    );
    const { location } = startAnswerSchema.parse(await start.json());
    const page = await (await brains.browser.request(location)).text();
    const approval = /name="approval_token" value="([^"]+)"/.exec(page)?.[1];
    const form = new URL(location).searchParams;
    form.set("approval_token", approval ?? "");
    await changeDatabase(
      brains,
      A,
      `CREATE TRIGGER sign_out AFTER INSERT ON oauth_sign_in_approvals
       BEGIN ${REMOVAL} END`,
    );

    const approved = await brains.browser.request(`${A}/authorize`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: form.toString(),
    });

    expect(approved.status).toBe(401);
    expect(approved.headers.get("location")).toBeNull();
  });

  it("gives no refresh token for a code redeemed just before", async () => {
    const brains = await twoBrains();
    await addPasskey(brains.network, B, brains.personOnB, "own");
    await linkA(brains);
    const claude = await claudeCode(brains);
    await changeDatabase(
      brains,
      B,
      `CREATE TRIGGER remove_link AFTER UPDATE OF consumed_at ON oauth_auth_codes
       BEGIN ${REMOVAL} END`,
    );

    const response = await claude.redeem();

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: "invalid_grant" });
  });

  it("makes no app password for a session that has ended", async () => {
    const brains = await twoBrains();
    const accounts = brains.b["runtime"].getAccountService();
    const refusal = await accounts
      .createAppPassword(
        { userId: brains.personOnB, sessionId: "ended" },
        { label: "Laptop", access: "write" },
      )
      .then(
        () => "created",
        (error: unknown) => String(error),
      );

    expect(refusal).toContain("no longer signed in");
  });
});

describe("a brain whose people sign in only through another", () => {
  it("counts as set up, until the operator resets sign-in", async () => {
    const brains = await twoBrains();
    await addPasskey(brains.network, B, brains.personOnB, "own");
    await linkA(brains);
    await mutate(brains.browser, B, {
      action: "revokePasskey",
      credentialId: "own",
    });

    expect(await brains.b.hasPasskeyCredentials()).toBe(true);
    expect(await brains.b.getPasskeySetupRequired()).toBeUndefined();

    const storageDir = brains.network.storageDirs.get(B) ?? "";
    await brains.b.close();
    const reset = await resetAuthPasskeysStorage(storageDir);

    expect(reset.linkedBrains).toBe(1);
    expect(await brains.b.hasPasskeyCredentials()).toBe(false);
  });
});

const HOMESERVER = "matrix-homeserver";
const matrixChannel: BrainOptions = {
  isChannelTypeRegistered: (type) => type === "matrix",
};

/** Two brains that talk Matrix, A with its own homeserver. */
async function matrixBrains(): Promise<
  Brains & { announced: { userId: string; type: string }[] }
> {
  const announced: { userId: string; type: string }[] = [];
  const brains = await twoBrains({
    a: matrixChannel,
    b: {
      ...matrixChannel,
      onIdentityLinked: ({ userId, type }): void => {
        announced.push({ userId, type });
      },
    },
  });
  await brains.a.provisionOAuthClient({
    clientId: HOMESERVER,
    clientSecret: "homeserver-secret-of-enough-length",
    clientName: "Matrix homeserver",
    redirectUris: [`${A}/_matrix/callback`],
    identityClaim: {
      type: "matrix",
      subjectPrefix: "@",
      subjectSuffix: ":a.example",
    },
  });
  return { ...brains, announced };
}

/** The homeserver on A signed the person in, which proved their account. */
async function hasMatrixOnA(brains: Brains, id: string): Promise<void> {
  await brains.a.attachIdentity({
    userId: brains.personOnA,
    type: "matrix",
    subject: id,
    label: id,
    verifiedAt: Date.now(),
    source: { kind: "provider", id: HOMESERVER },
  });
}

/** The Matrix accounts B knows as the person's. */
async function matrixOnB(brains: Brains, userId?: string): Promise<string[]> {
  return (await brains.b.listUserIdentities(userId ?? brains.personOnB))
    .filter((identity) => identity.type === "matrix" && !identity.revokedAt)
    .map((identity) => identity.label ?? "");
}

async function auditReasons(brains: Brains): Promise<unknown[]> {
  return (await brains.b.listAuditEvents())
    .filter((event) => event.action === "auth.brain_sign_in.matrix_ignored")
    .map((event) => event.metadata?.["reason"]);
}

describe("the Matrix account that comes with a linked brain", () => {
  it("is linked with the brain, and announced", async () => {
    const brains = await matrixBrains();
    await hasMatrixOnA(brains, "@ada:a.example");

    expect((await linkA(brains))?.status).toBe(302);

    expect(await matrixOnB(brains)).toEqual(["@ada:a.example"]);
    expect(
      await brains.b.resolveIdentityAccess({
        type: "matrix",
        subject: "@ada:a.example",
      }),
    ).toMatchObject({ state: "resolved" });
    expect(brains.announced).toEqual([
      { userId: brains.personOnB, type: "matrix" },
    ]);
  });

  it("is picked up by a later sign-in when it came after the link, once", async () => {
    const brains = await matrixBrains();
    await linkA(brains);
    // A has a homeserver but never saw this person on it: no guess is made.
    expect(await matrixOnB(brains)).toEqual([]);
    await hasMatrixOnA(brains, "@ada:a.example");

    await signInThroughA(brains);
    await signInThroughA(brains);

    expect(await matrixOnB(brains)).toEqual(["@ada:a.example"]);
    expect(brains.announced).toHaveLength(1);
  });

  it("is not one A only heard of, from another server", async () => {
    const brains = await matrixBrains();
    await brains.a.attachIdentity({
      userId: brains.personOnA,
      type: "matrix",
      subject: "@ada:elsewhere.example",
      label: "@ada:elsewhere.example",
      verifiedAt: Date.now(),
      source: { kind: "provider", id: "matrix-link" },
    });

    await linkA(brains);

    expect(await matrixOnB(brains)).toEqual([]);
    expect(await auditReasons(brains)).toEqual([]);
  });

  for (const [what, claim] of [
    ["an account on a server A does not run", "@victim:c.example"],
    ["a server name that only ends like A's", "@victim:evil-a.example"],
    ["this brain's own server", "@victim:b.example"],
    ["the account of A's bot", "@_brain:a.example"],
    ["something that is no Matrix id", 42],
  ] as const) {
    it(`ignores ${what}, records it, and links the brain`, async () => {
      const brains = await matrixBrains();
      await claimOnA(brains.network, { matrix_user_id: claim });

      expect((await linkA(brains))?.status).toBe(302);

      expect((await account(brains.browser, B)).linkedBrains).toHaveLength(1);
      expect(await matrixOnB(brains)).toEqual([]);
      expect(await auditReasons(brains)).toHaveLength(1);
    });
  }

  it("does not fail the sign-in when ignoring it cannot be audited", async () => {
    const brains = await matrixBrains();
    await claimOnA(brains.network, { matrix_user_id: "@ada:other.example" });
    await changeDatabase(
      brains,
      B,
      `
        CREATE TRIGGER reject_ignored_audit
        BEFORE INSERT ON auth_audit_events
        WHEN NEW.action = 'auth.brain_sign_in.matrix_ignored'
        BEGIN SELECT RAISE(ABORT, 'audit rejected'); END
      `,
    );

    expect((await linkA(brains))?.headers.get("location")).toBe("/studio");
    expect(await matrixOnB(brains)).toEqual([]);
  });

  it("stays with another person here who holds it", async () => {
    const brains = await matrixBrains();
    await hasMatrixOnA(brains, "@ada:a.example");
    const other = await brains.b.createUser({ displayName: "Other person" });
    await brains.b.attachIdentity({
      userId: other.userId,
      type: "matrix",
      subject: "@ada:a.example",
      label: "@ada:a.example",
      verifiedAt: Date.now(),
      source: { kind: "provider", id: "matrix-link" },
    });

    expect((await linkA(brains))?.status).toBe(302);

    expect((await account(brains.browser, B)).linkedBrains).toHaveLength(1);
    expect(await matrixOnB(brains)).toEqual([]);
    expect(await matrixOnB(brains, other.userId)).toEqual(["@ada:a.example"]);
    expect(await auditReasons(brains)).toEqual(["taken"]);
  });

  it("goes when the brain is removed", async () => {
    const brains = await matrixBrains();
    await addPasskey(brains.network, B, brains.personOnB, "own");
    await hasMatrixOnA(brains, "@ada:a.example");
    await linkA(brains);

    expect((await removeA(brains)).status).toBe(200);

    expect(await matrixOnB(brains)).toEqual([]);
  });

  it("keeps its own source, and stays, when the person had linked it by hand", async () => {
    const brains = await matrixBrains();
    await addPasskey(brains.network, B, brains.personOnB, "own");
    await hasMatrixOnA(brains, "@ada:a.example");
    await brains.b.attachIdentity({
      userId: brains.personOnB,
      type: "matrix",
      subject: "@ada:a.example",
      label: "@ada:a.example",
      verifiedAt: Date.now(),
      source: { kind: "provider", id: "matrix-link" },
    });

    await linkA(brains);

    const [identity] = (
      await brains.b.listUserIdentities(brains.personOnB)
    ).filter((candidate) => candidate.type === "matrix");
    expect(identity?.evidence.map((item) => item.sourceId)).toEqual([
      "matrix-link",
    ]);
    expect(brains.announced).toEqual([]);
    expect((await removeA(brains)).status).toBe(200);
    expect(await matrixOnB(brains)).toEqual(["@ada:a.example"]);
  });

  it("stays when it is linked by hand after it came with the brain", async () => {
    const brains = await matrixBrains();
    await addPasskey(brains.network, B, brains.personOnB, "own");
    await hasMatrixOnA(brains, "@ada:a.example");
    await linkA(brains);
    await brains.b.attachIdentity({
      userId: brains.personOnB,
      type: "matrix",
      subject: "@ada:a.example",
      label: "@ada:a.example",
      verifiedAt: Date.now(),
      source: { kind: "provider", id: "matrix-link" },
    });

    expect((await removeA(brains)).status).toBe(200);

    expect(await matrixOnB(brains)).toEqual(["@ada:a.example"]);
  });

  it("is left out on a brain that does not talk Matrix", async () => {
    const brains = await twoBrains({ a: matrixChannel });
    await claimOnA(brains.network, { matrix_user_id: "@ada:a.example" });

    expect((await linkA(brains))?.status).toBe(302);

    expect(await matrixOnB(brains)).toEqual([]);
  });
});

describe("a link started and not finished", () => {
  /** Starts a second link to A; answers where A sends the browser back. */
  async function startedLink(brains: Brains): Promise<string> {
    // A remembers the approval, so it answers without asking again.
    await addPasskey(brains.network, B, brains.personOnB, "own");
    await linkA(brains);
    expect((await removeA(brains)).status).toBe(200);
    await signInAgain(brains);
    const start = await brains.browser.request(
      `${B}/auth/brain-sign-in/start`,
      {
        method: "POST",
        headers: { origin: B, "content-type": "application/json" },
        body: JSON.stringify({ mode: "link", domain: "a.example" }),
      },
    );
    const { location } = startAnswerSchema.parse(await start.json());
    const answer = await brains.browser.request(location);
    return answer.headers.get("location") ?? "";
  }

  async function signInAgain(brains: Brains): Promise<void> {
    brains.browser.setCookie(
      B,
      (await brains.b.createAuthSession(brains.personOnB)).cookie,
    );
  }

  it("finishes for the person who started it", async () => {
    const brains = await twoBrains();
    await brains.browser.request(await startedLink(brains));

    expect((await account(brains.browser, B)).linkedBrains).toHaveLength(1);
  });

  it("ends when they revoke all their sessions", async () => {
    const brains = await twoBrains();
    const callback = await startedLink(brains);
    expect(
      (await mutate(brains.browser, B, { action: "revokeAllSessions" })).status,
    ).toBe(200);
    await signInAgain(brains);

    await brains.browser.request(callback);

    expect((await account(brains.browser, B)).linkedBrains).toEqual([]);
  });

  it("ends when an admin revokes their sessions", async () => {
    const brains = await twoBrains();
    const callback = await startedLink(brains);
    await brains.b.revokeUserSessionsAndRefreshTokens(brains.personOnB);
    await signInAgain(brains);

    await brains.browser.request(callback);

    expect((await account(brains.browser, B)).linkedBrains).toEqual([]);
  });
});

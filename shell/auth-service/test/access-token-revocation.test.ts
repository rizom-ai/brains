import { afterEach, describe, expect, it, setSystemTime } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { eq } from "drizzle-orm";
import { z } from "@brains/utils/zod";
import { AuthService, reinitializeAuthAccessStorage } from "../src";
import { signJwt } from "../src/jwt";
import { AuthKeyStore } from "../src/key-store";
import { RuntimeRefreshTokenStore } from "../src/refresh-token-store";
import { AuthRuntimeDatabase } from "../src/runtime-db";
import { oauthClients } from "../src/runtime-schema";

const ORIGIN = "https://brain.example.com";
const REDIRECT = "http://127.0.0.1:6274/oauth/callback";
const VERIFIER = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
const CHALLENGE = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM";

const cleanups: (() => Promise<void>)[] = [];

afterEach(async () => {
  await Promise.all(cleanups.splice(0).map((cleanup) => cleanup()));
});

const tokensSchema = z.object({
  access_token: z.string(),
  refresh_token: z.string(),
  id_token: z.string().optional(),
});
type Tokens = z.output<typeof tokensSchema>;

interface Connection extends Tokens {
  clientId: string;
}

interface Brain {
  service: AuthService;
  storageDir: string;
}

async function makeBrain(): Promise<Brain> {
  const storageDir = await mkdtemp(join(tmpdir(), "brains-token-revocation-"));
  const service = new AuthService({ storageDir, issuer: ORIGIN });
  cleanups.push(async () => {
    await service.close();
    await rm(storageDir, { recursive: true, force: true });
  });
  return { service, storageDir };
}

function form(path: string, fields: Record<string, string>): Request {
  return new Request(`${ORIGIN}${path}`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(fields).toString(),
  });
}

/** An MCP client the person approved, with a code it has not used yet. */
async function approve(
  service: AuthService,
  cookie: string,
): Promise<{ clientId: string; code: string }> {
  const { client_id: clientId } = await service.registerClient({
    redirect_uris: [REDIRECT],
    client_name: "Claude",
  });
  const params = {
    response_type: "code",
    client_id: clientId,
    redirect_uri: REDIRECT,
    code_challenge: CHALLENGE,
    code_challenge_method: "S256",
    scope: "openid mcp",
  };
  const page = await service.handleRequest(
    new Request(`${ORIGIN}/authorize?${new URLSearchParams(params)}`, {
      headers: { cookie },
    }),
  );
  const approval = /name="approval_token" value="([^"]+)"/.exec(
    await page.text(),
  )?.[1];
  if (!approval) throw new Error("expected the consent page");
  const consent = form("/authorize", { ...params, approval_token: approval });
  consent.headers.set("cookie", cookie);
  const approved = await service.handleRequest(consent);
  const code = new URL(approved.headers.get("location") ?? "").searchParams.get(
    "code",
  );
  if (!code) throw new Error("expected a code");
  return { clientId, code };
}

function redeem(
  service: AuthService,
  { clientId, code }: { clientId: string; code: string },
): Promise<Response> {
  return service.handleRequest(
    form("/token", {
      grant_type: "authorization_code",
      client_id: clientId,
      redirect_uri: REDIRECT,
      code,
      code_verifier: VERIFIER,
    }),
  );
}

/** An MCP client the person approved, with the tokens it holds. */
async function connect(
  service: AuthService,
  cookie: string,
): Promise<Connection> {
  const approved = await approve(service, cookie);
  const tokens = await redeem(service, approved);
  return {
    clientId: approved.clientId,
    ...tokensSchema.parse(await tokens.json()),
  };
}

async function refresh(
  service: AuthService,
  connection: Connection,
): Promise<Connection> {
  const response = await service.handleRequest(
    form("/token", {
      grant_type: "refresh_token",
      client_id: connection.clientId,
      refresh_token: connection.refresh_token,
    }),
  );
  return { ...connection, ...tokensSchema.parse(await response.json()) };
}

function bearer(path: string, token: string): Request {
  return new Request(`${ORIGIN}${path}`, {
    headers: { authorization: `Bearer ${token}` },
  });
}

/** Where a bearer token is taken: the MCP endpoint and the profile. */
async function accepted(
  service: AuthService,
  token: string,
): Promise<{ mcp: boolean; userinfo: number }> {
  return {
    mcp:
      (await service.resolveBearerGrant(bearer("/mcp", token))) !== undefined,
    userinfo: (await service.handleRequest(bearer("/userinfo", token))).status,
  };
}

const WORKS = { mcp: true, userinfo: 200 };
const REFUSED = { mcp: false, userinfo: 401 };

function revokeAllSessions(
  service: AuthService,
  cookie: string,
): Promise<Response> {
  return service.handleRequest(
    new Request(`${ORIGIN}/auth/account/mutations`, {
      method: "POST",
      headers: { cookie, origin: ORIGIN, "content-type": "application/json" },
      body: JSON.stringify({
        action: "revokeAllSessions",
        confirmation: "revokeAllSessions",
      }),
    }),
  );
}

describe("an access token already issued", () => {
  it("ends when the person revokes all their sessions", async () => {
    const { service } = await makeBrain();
    const { cookie } = await service.createAuthSession();
    const connection = await connect(service, cookie);
    expect(await accepted(service, connection.access_token)).toEqual(WORKS);

    expect((await revokeAllSessions(service, cookie)).status).toBe(200);

    expect(await accepted(service, connection.access_token)).toEqual(REFUSED);
  });

  it("outlives its refresh token's rotation, and ends with the connection", async () => {
    const { service } = await makeBrain();
    const { cookie } = await service.createAuthSession();
    const first = await connect(service, cookie);
    const second = await refresh(service, first);
    const third = await refresh(service, second);
    const all = [first, second, third].map((tokens) => tokens.access_token);
    for (const token of all) {
      expect(await accepted(service, token)).toEqual(WORKS);
    }

    await service.handleRequest(
      form("/revoke", {
        client_id: third.clientId,
        token: third.refresh_token,
      }),
    );

    for (const token of all) {
      expect(await accepted(service, token)).toEqual(REFUSED);
    }
  });

  it("ends alone when one connection of several is revoked", async () => {
    const { service } = await makeBrain();
    const { cookie } = await service.createAuthSession();
    const kept = await connect(service, cookie);
    const ended = await connect(service, cookie);

    await service.handleRequest(
      form("/revoke", {
        client_id: ended.clientId,
        token: ended.refresh_token,
      }),
    );

    expect(await accepted(service, ended.access_token)).toEqual(REFUSED);
    expect(await accepted(service, kept.access_token)).toEqual(WORKS);
  });

  it("ends when its client is removed", async () => {
    const { service, storageDir } = await makeBrain();
    const { cookie } = await service.createAuthSession();
    const connection = await connect(service, cookie);
    const database = new AuthRuntimeDatabase({ storageDir });
    await database.start();
    await database.db
      .delete(oauthClients)
      .where(eq(oauthClients.clientId, connection.clientId));
    await database.stop();

    expect(await accepted(service, connection.access_token)).toEqual(REFUSED);
  });

  it("stays ended when a suspended person is made active again", async () => {
    const { service } = await makeBrain();
    const person = await service.createUser({
      displayName: "Collaborator",
      role: "trusted",
    });
    const { cookie } = await service.createAuthSession(person.userId);
    const connection = await connect(service, cookie);

    await service.updateUserStatus(person.userId, "suspended");
    expect((await accepted(service, connection.access_token)).mcp).toBe(false);
    await service.updateUserStatus(person.userId, "active");

    expect(await accepted(service, connection.access_token)).toEqual(REFUSED);
  });

  it("is refused when it names no connection", async () => {
    const { service, storageDir } = await makeBrain();
    const { subject, cookie } = await service.createAuthSession();
    const { clientId, id_token: idToken = "" } = await connect(service, cookie);
    const database = new AuthRuntimeDatabase({ storageDir });
    await database.start();
    const now = Math.floor(Date.now() / 1000);
    const unnamed = await signJwt(
      await new AuthKeyStore(database).getPrivateJwk(),
      {
        iss: ORIGIN,
        sub: subject,
        aud: clientId,
        iat: now,
        exp: now + 900,
        scope: "openid mcp",
      },
    );
    await database.stop();

    expect(await accepted(service, unnamed)).toEqual(REFUSED);
    // An ID token says who someone is; it opens nothing.
    expect(await accepted(service, idToken)).toEqual(REFUSED);
  });
});

describe("an approval not yet used", () => {
  async function refusal(response: Response): Promise<unknown> {
    return { status: response.status, body: await response.json() };
  }
  const INVALID_GRANT = {
    status: 400,
    body: expect.objectContaining({ error: "invalid_grant" }),
  };

  async function collaborator(
    service: AuthService,
  ): Promise<{ userId: string; cookie: string }> {
    const { userId } = await service.createUser({
      displayName: "Collaborator",
      role: "trusted",
    });
    return { userId, cookie: (await service.createAuthSession(userId)).cookie };
  }

  it("ends when the person revokes all their sessions", async () => {
    const { service } = await makeBrain();
    const { cookie } = await service.createAuthSession();
    const approved = await approve(service, cookie);

    expect((await revokeAllSessions(service, cookie)).status).toBe(200);

    expect(await refusal(await redeem(service, approved))).toEqual(
      INVALID_GRANT,
    );
  });

  it("ends when an admin revokes the person's sessions", async () => {
    const { service } = await makeBrain();
    const { userId, cookie } = await collaborator(service);
    const approved = await approve(service, cookie);

    await service.revokeUserSessionsAndRefreshTokens(userId);

    expect(await refusal(await redeem(service, approved))).toEqual(
      INVALID_GRANT,
    );
  });

  it("ends with a suspension, and stays ended once they are active again", async () => {
    const { service } = await makeBrain();
    const { userId, cookie } = await collaborator(service);
    const approved = await approve(service, cookie);

    await service.updateUserStatus(userId, "suspended");
    await service.updateUserStatus(userId, "active");

    expect(await refusal(await redeem(service, approved))).toEqual(
      INVALID_GRANT,
    );
  });

  it("ends when access is reinitialized", async () => {
    const { service, storageDir } = await makeBrain();
    const { cookie } = await service.createAuthSession();
    const approved = await approve(service, cookie);

    await reinitializeAuthAccessStorage(storageDir, {
      admins: [],
      trusted: [],
      anchors: [],
    });

    expect(await refusal(await redeem(service, approved))).toEqual(
      INVALID_GRANT,
    );
  });

  // The code itself is left in place here: the exchange reads the person and
  // the session, whatever became of the cleanup.
  it("is refused at the exchange for a person who is not active", async () => {
    const { service } = await makeBrain();
    const { userId, cookie } = await collaborator(service);
    const approved = await approve(service, cookie);

    await service["runtime"]
      .getUserStore()
      .updateUserStatus(userId, "suspended");

    expect(await refusal(await redeem(service, approved))).toEqual(
      INVALID_GRANT,
    );
  });

  it("is refused at the exchange once its session was revoked", async () => {
    const { service } = await makeBrain();
    const { userId, cookie } = await collaborator(service);
    const approved = await approve(service, cookie);

    await service["runtime"].sessionStore.revokeSessionsForSubject(userId);

    expect(await refusal(await redeem(service, approved))).toEqual(
      INVALID_GRANT,
    );
  });

  it("gives no tokens when the revocation falls within the exchange", async () => {
    const { service, storageDir } = await makeBrain();
    const { authCodeStore, sessionStore } = service["runtime"];
    const { userId, cookie } = await collaborator(service);
    const { clientId, code } = await approve(service, cookie);
    await authCodeStore.consumeCode({
      code,
      clientId,
      redirectUri: REDIRECT,
      codeVerifier: VERIFIER,
    });

    await sessionStore.revokeSessionsForSubject(userId);

    const database = new AuthRuntimeDatabase({ storageDir });
    await database.start();
    cleanups.push(() => database.stop());
    const issued = new RuntimeRefreshTokenStore(database).issueToken({
      clientId,
      subject: userId,
      redeemedCode: code,
    });
    await expect(issued).rejects.toThrow("no longer valid");
  });
});

describe("a refresh token or code used again", () => {
  afterEach(() => {
    setSystemTime();
  });

  function wait(seconds: number): void {
    setSystemTime(Date.now() + seconds * 1000);
  }

  function tryRefresh(
    service: AuthService,
    { clientId, refresh_token }: Connection,
  ): Promise<Response> {
    return service.handleRequest(
      form("/token", {
        grant_type: "refresh_token",
        client_id: clientId,
        refresh_token,
      }),
    );
  }

  it("ends the whole connection, and no other, when somebody else used the refresh token", async () => {
    const { service } = await makeBrain();
    const { cookie } = await service.createAuthSession();
    const kept = await connect(service, cookie);
    const copied = await connect(service, cookie);
    const thief = await refresh(service, copied);
    wait(61);

    const answer = await tryRefresh(service, copied);

    expect(answer.status).toBe(400);
    expect(await answer.json()).toMatchObject({ error: "invalid_grant" });
    for (const { access_token } of [copied, thief]) {
      expect(await accepted(service, access_token)).toEqual(REFUSED);
    }
    expect((await tryRefresh(service, thief)).status).toBe(400);
    expect(await accepted(service, kept.access_token)).toEqual(WORKS);
    expect((await tryRefresh(service, kept)).status).toBe(200);
  });

  it("gives a client that lost the answer the same one again for a minute", async () => {
    const { service } = await makeBrain();
    const { cookie } = await service.createAuthSession();
    const first = await connect(service, cookie);
    const lost = await refresh(service, first);
    wait(60);

    const again = await refresh(service, first);

    expect(again.refresh_token).toBe(lost.refresh_token);
    expect(await accepted(service, again.access_token)).toEqual(WORKS);
    wait(15 * 60);
    const next = await refresh(service, again);
    expect(next.refresh_token).not.toBe(again.refresh_token);
    expect(await accepted(service, next.access_token)).toEqual(WORKS);
  });

  it("gives the same answer again after the brain restarted", async () => {
    const { service, storageDir } = await makeBrain();
    const { cookie } = await service.createAuthSession();
    const first = await connect(service, cookie);
    const lost = await refresh(service, first);
    await service.close();
    const restarted = new AuthService({ storageDir, issuer: ORIGIN });
    cleanups.unshift(() => restarted.close());

    const again = await refresh(restarted, first);

    expect(again.refresh_token).toBe(lost.refresh_token);
    expect(await accepted(restarted, again.access_token)).toEqual(WORKS);
  });

  it("keeps a client that refreshed several times at once", async () => {
    const { service } = await makeBrain();
    const { cookie } = await service.createAuthSession();
    const first = await connect(service, cookie);

    const answers = await Promise.all(
      Array.from({ length: 4 }, () => refresh(service, first)),
    );

    expect(new Set(answers.map((each) => each.refresh_token)).size).toBe(1);
    const [any] = answers;
    if (!any) throw new Error("expected an answer");
    wait(15 * 60);
    const next = await refresh(service, any);
    expect(await accepted(service, next.access_token)).toEqual(WORKS);
  });

  it("ends the connection at once when the answer was used, so not lost", async () => {
    const { service } = await makeBrain();
    const { cookie } = await service.createAuthSession();
    const copied = await connect(service, cookie);
    const thief = await refresh(service, await refresh(service, copied));

    expect((await tryRefresh(service, copied)).status).toBe(400);

    expect(await accepted(service, thief.access_token)).toEqual(REFUSED);
    expect((await tryRefresh(service, thief)).status).toBe(400);
  });

  it("finds a thief within the minute at the next refresh", async () => {
    const { service } = await makeBrain();
    const { cookie } = await service.createAuthSession();
    const copied = await connect(service, cookie);
    const thief = await refresh(service, copied);
    const client = await refresh(service, copied);
    wait(15 * 60);
    const thiefsNext = await refresh(service, thief);
    wait(61);

    expect((await tryRefresh(service, client)).status).toBe(400);

    expect(await accepted(service, thiefsNext.access_token)).toEqual(REFUSED);
    expect((await tryRefresh(service, thiefsNext)).status).toBe(400);
  });

  it("ends the connection a code gave when the code comes again", async () => {
    const { service } = await makeBrain();
    const { cookie } = await service.createAuthSession();
    const approved = await approve(service, cookie);
    const first: Connection = {
      clientId: approved.clientId,
      ...tokensSchema.parse(await (await redeem(service, approved)).json()),
    };
    const second = await refresh(service, first);
    wait(61);

    const answer = await redeem(service, approved);

    expect(answer.status).toBe(400);
    expect(await answer.json()).toMatchObject({ error: "invalid_grant" });
    for (const { access_token } of [first, second]) {
      expect(await accepted(service, access_token)).toEqual(REFUSED);
    }
    expect((await tryRefresh(service, second)).status).toBe(400);
  });

  it("gives a client that lost the answer to its code the same connection", async () => {
    const { service } = await makeBrain();
    const { cookie } = await service.createAuthSession();
    const approved = await approve(service, cookie);
    const lost = tokensSchema.parse(
      await (await redeem(service, approved)).json(),
    );
    wait(60);
    const again = tokensSchema.parse(
      await (await redeem(service, approved)).json(),
    );

    expect(again.refresh_token).toBe(lost.refresh_token);
    expect(await accepted(service, again.access_token)).toEqual(WORKS);

    // Once the client has gone on, the answer was not lost.
    const next = await refresh(service, {
      clientId: approved.clientId,
      ...again,
    });
    expect((await redeem(service, approved)).status).toBe(400);
    expect(await accepted(service, next.access_token)).toEqual(REFUSED);
  });

  it("ends nothing for somebody who has the code alone", async () => {
    const { service } = await makeBrain();
    const { cookie } = await service.createAuthSession();
    const approved = await approve(service, cookie);
    const { access_token } = tokensSchema.parse(
      await (await redeem(service, approved)).json(),
    );
    wait(61);

    const answer = await service.handleRequest(
      form("/token", {
        grant_type: "authorization_code",
        client_id: approved.clientId,
        redirect_uri: REDIRECT,
        code: approved.code,
        code_verifier: `${VERIFIER.slice(0, -1)}x`,
      }),
    );

    expect(answer.status).toBe(400);
    expect(await accepted(service, access_token)).toEqual(WORKS);
  });
});

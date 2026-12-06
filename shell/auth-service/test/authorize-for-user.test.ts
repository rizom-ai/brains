import { afterEach, describe, expect, it } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { AuthService } from "../src";

/**
 * A plugin signs one of the brain's people in to a client it provisioned,
 * such as the brain's own homeserver, without the person at a browser.
 */

const ISSUER = "https://brain.example.com";
const CALLBACK =
  "https://brain.example.com/_matrix/client/unstable/login/sso/callback/matrix-homeserver";
const CLIENT = {
  clientId: "matrix-homeserver",
  clientSecret: "provisioned-secret-0123456789abcdef",
  clientName: "Matrix homeserver",
  redirectUris: [CALLBACK],
  identityClaim: {
    type: "matrix",
    subjectPrefix: "@",
    subjectSuffix: ":brain.example.com",
  },
};

const tempDirs: string[] = [];

async function makeService(): Promise<AuthService> {
  const dir = await mkdtemp(join(tmpdir(), "brains-authorize-for-user-"));
  tempDirs.push(dir);
  return new AuthService({
    storageDir: dir,
    issuer: ISSUER,
    isChannelTypeRegistered: (type): boolean => type === "matrix",
  });
}

afterEach(async () => {
  await Promise.all(
    tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })),
  );
});

async function pkce(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(verifier),
  );
  return Buffer.from(digest).toString("base64url");
}

/** The authorize URL a client sends a person to, as the homeserver builds it. */
async function authorizeUrl(
  overrides: Record<string, string> = {},
): Promise<{ url: string; verifier: string }> {
  const verifier = `verifier-${crypto.randomUUID()}`;
  const params = new URLSearchParams({
    response_type: "code",
    client_id: CLIENT.clientId,
    redirect_uri: CALLBACK,
    code_challenge: await pkce(verifier),
    code_challenge_method: "S256",
    scope: "openid profile",
    state: "state-1",
    nonce: "nonce-1",
    ...overrides,
  });
  return { url: `${ISSUER}/authorize?${params}`, verifier };
}

function redeem(code: string, verifier: string): Request {
  return new Request(`${ISSUER}/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      client_id: CLIENT.clientId,
      client_secret: CLIENT.clientSecret,
      code,
      redirect_uri: CALLBACK,
      code_verifier: verifier,
    }).toString(),
  });
}

/** The message a promise rejects with; fails the test if it resolves. */
async function rejection(promise: Promise<unknown>): Promise<string> {
  const outcome = await promise.then(
    () => "resolved",
    (error: unknown) =>
      error instanceof Error ? error.message : String(error),
  );
  expect(outcome).not.toBe("resolved");
  return outcome;
}

describe("authorizeForUser", () => {
  it("returns the client's callback with a code for the person, which the client redeems", async () => {
    const service = await makeService();
    await service.provisionOAuthClient(CLIENT);
    const user = await service.createUser({ displayName: "Ada Lovelace" });
    const { url, verifier } = await authorizeUrl();

    const redirect = new URL(
      await service.authorizeForUser({
        authorizeUrl: url,
        userId: user.userId,
      }),
    );

    expect(`${redirect.origin}${redirect.pathname}`).toBe(CALLBACK);
    expect(redirect.searchParams.get("state")).toBe("state-1");
    const token = await service.handleRequest(
      redeem(redirect.searchParams.get("code") ?? "", verifier),
    );
    expect(token.status).toBe(200);
    // The sign-in proves the person's Matrix id like one at a browser does.
    const matrix = (await service.listUserIdentities(user.userId)).filter(
      (identity) => identity.type === "matrix",
    );
    expect(matrix.map((identity) => identity.label)).toEqual([
      "@ada-lovelace:brain.example.com",
    ]);
  });

  it("refuses a client a plugin did not provision", async () => {
    const service = await makeService();
    const client = await service.registerClient({
      redirect_uris: [CALLBACK],
      client_name: "Visitor",
    });
    const user = await service.createUser({ displayName: "Ada Lovelace" });
    const { url } = await authorizeUrl({ client_id: client.client_id });

    expect(
      await rejection(
        service.authorizeForUser({ authorizeUrl: url, userId: user.userId }),
      ),
    ).toContain("not provisioned");
  });

  it("refuses a redirect the client did not register", async () => {
    const service = await makeService();
    await service.provisionOAuthClient(CLIENT);
    const user = await service.createUser({ displayName: "Ada Lovelace" });
    const { url } = await authorizeUrl({
      redirect_uri: "https://elsewhere.example.com/callback",
    });

    expect(
      await rejection(
        service.authorizeForUser({ authorizeUrl: url, userId: user.userId }),
      ),
    ).toContain("Unregistered redirect_uri");
  });

  it("refuses someone who is not an active person of the brain", async () => {
    const service = await makeService();
    await service.provisionOAuthClient(CLIENT);
    const { url } = await authorizeUrl();

    expect(
      await rejection(
        service.authorizeForUser({ authorizeUrl: url, userId: "usr_unknown" }),
      ),
    ).toContain("not an active person");
  });
});

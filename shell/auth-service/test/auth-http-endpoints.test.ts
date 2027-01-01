import { afterEach, describe, expect, it } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { AuthService } from "../src";
import {
  ClientMetadataDocumentResolver,
  type ResolvedAddress,
} from "../src/client-metadata-document";
import { seedRuntimePasskeyCredential } from "./runtime-passkey-fixture";
import type { RegisteredOAuthClient } from "../src";
import { z } from "@brains/utils/zod";

/**
 * Characterization tests for AuthService HTTP routing and error envelopes
 * (shell-cleanup plan, phase 2). These pin current behavior ahead of
 * decomposing auth-service.ts; the extraction step must not modify them.
 */

const ISSUER = "https://brain.example.com";
const REDIRECT_URI = "http://127.0.0.1:6274/oauth/callback";

const tempDirs: string[] = [];

async function tempStorageDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "brains-auth-endpoints-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  await Promise.all(
    tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })),
  );
});

async function makeService(): Promise<AuthService> {
  return new AuthService({
    storageDir: await tempStorageDir(),
    issuer: ISSUER,
  });
}

async function registerTestClient(
  service: AuthService,
): Promise<RegisteredOAuthClient> {
  return service.registerClient({
    redirect_uris: [REDIRECT_URI],
    client_name: "Test Client",
  });
}

async function pkceChallenge(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(verifier),
  );
  return Buffer.from(digest).toString("base64url");
}

async function seedPasskeyCredential(storageDir: string): Promise<void> {
  await seedRuntimePasskeyCredential(storageDir);
}

function tokenRequest(body: Record<string, string>): Request {
  return new Request(`${ISSUER}/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(body).toString(),
  });
}

// Only the client id is read, so the parameter asks for that much: the
// registration response can then be parsed rather than asserted whole.
function authorizeParams(
  client: Pick<RegisteredOAuthClient, "client_id">,
  challenge: string,
  overrides: Record<string, string> = {},
): URLSearchParams {
  const params = new URLSearchParams({
    response_type: "code",
    client_id: client.client_id,
    redirect_uri: REDIRECT_URI,
    code_challenge: challenge,
    code_challenge_method: "S256",
    ...overrides,
  });
  for (const [key, value] of Object.entries(overrides)) {
    if (value === "") params.delete(key);
  }
  return params;
}

describe("AuthService routing", () => {
  it("returns 404 for unknown paths and unrouted methods", async () => {
    const service = await makeService();

    const unknownPath = await service.handleRequest(
      new Request(`${ISSUER}/nope`),
    );
    expect(unknownPath.status).toBe(404);
    expect(await unknownPath.text()).toBe("Not Found");

    const wrongMethod = await service.handleRequest(
      new Request(`${ISSUER}/token`, { method: "GET" }),
    );
    expect(wrongMethod.status).toBe(404);
  });

  it("returns the passkey login challenge response", async () => {
    const service = await makeService();

    const response = service.createAuthLoginResponse(
      new Request(`${ISSUER}/dashboard?tab=jobs`),
    );

    expect(response.status).toBe(401);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const html = await response.text();
    expect(html).toContain("Passkey login required");
    expect(html).toContain(JSON.stringify("/dashboard?tab=jobs"));
  });

  it("verifyBearerToken returns undefined without an Authorization header", async () => {
    const service = await makeService();

    const verified = await service.verifyBearerToken(
      new Request(`${ISSUER}/mcp`),
    );

    expect(verified).toBeUndefined();
  });
});

describe("login page", () => {
  it("authorizes only the markup's own script and style with a fresh nonce per response", async () => {
    const service = await makeService();
    await service.initialize();
    const setupUrl = service.getSetupUrl();
    if (!setupUrl) throw new Error("Expected an active setup URL");
    const nonces = new Set<string>();
    const login = new Request(`${ISSUER}/login`);
    for (const response of [
      await service.handleRequest(login),
      await service.handleRequest(login),
      service.createAuthLoginResponse(new Request(`${ISSUER}/studio`)),
      await service.handleRequest(new Request(setupUrl)),
    ]) {
      expect(response.headers.get("x-frame-options")).toBe("DENY");
      const policy = response.headers.get("content-security-policy");
      expect(policy).toContain("default-src 'none'");
      expect(policy).toContain("frame-ancestors 'none'");
      expect(policy).toContain("form-action 'self';");
      expect(policy).toContain("connect-src 'self'");
      expect(policy).not.toContain("'unsafe-inline'");
      const html = await response.text();
      const nonce = /<script nonce="([\w+/=-]{22,})">/.exec(html)?.[1];
      if (!nonce)
        throw new Error("Expected the passkey script to carry a nonce");
      expect(policy).toContain(`script-src 'nonce-${nonce}';`);
      expect(html).toContain(`<style nonce="${nonce}">`);
      expect(policy).toContain(`style-src 'nonce-${nonce}'`);
      nonces.add(nonce);
    }
    expect(nonces.size).toBe(4);
  });

  it("explains passkey-only login and account recovery", async () => {
    const service = await makeService();

    const response = await service.handleRequest(
      new Request(`${ISSUER}/login?return_to=/dashboard`),
    );

    expect(response.status).toBe(200);
    const html = await response.text();
    expect(html).toContain("Passkey login");
    expect(html).toContain("uses passkeys, not passwords");
    expect(html).toContain("Choose passkey");
    expect(html).toContain("replacement setup link");
    expect(html).toContain(JSON.stringify("/dashboard"));
  });

  it("sanitizes absolute and protocol-relative return_to values", async () => {
    const service = await makeService();

    for (const returnTo of ["https://evil.example", "//evil.example"]) {
      const response = await service.handleRequest(
        new Request(
          `${ISSUER}/login?return_to=${encodeURIComponent(returnTo)}`,
        ),
      );
      const html = await response.text();
      expect(html).not.toContain("evil.example");
      expect(html).toContain(JSON.stringify("/"));
    }
  });

  it("renders only its own script elements for a return_to containing markup", async () => {
    const service = await makeService();
    const returnTo = "/</script><script>alert(1)</script>";

    const [baseline, response] = await Promise.all(
      ["/dashboard", returnTo].map((value) =>
        service.handleRequest(
          new Request(`${ISSUER}/login?return_to=${encodeURIComponent(value)}`),
        ),
      ),
    );
    const baselineHtml = (await baseline?.text()) ?? "";
    const html = (await response?.text()) ?? "";

    expect(baselineHtml.match(/<script/gi)).toHaveLength(2);
    expect(html.match(/<script/gi)).toHaveLength(2);
    expect(html.match(/<\/script/gi)).toHaveLength(2);
    expect(html).not.toContain("</script><script>");
    expect(response?.headers.get("x-content-type-options")).toBe("nosniff");
  });

  it("falls back to the root for return_to values browsers read as another host", async () => {
    const service = await makeService();

    for (const returnTo of [
      "/\\evil.example",
      "/%5Cevil.example",
      "/%09/evil.example",
    ]) {
      const response = await service.handleRequest(
        new Request(`${ISSUER}/login?return_to=${returnTo}`),
      );
      const html = await response.text();
      expect(html).not.toContain("evil.example");
      expect(html).toContain('location.href = "/";');
    }
  });
});

describe("logout redirect", () => {
  it("only revokes sessions on same-origin POST, never on navigation or a foreign form", async () => {
    const service = await makeService();
    const { cookie } = await service.createAuthSession();
    const get = new Request(`${ISSUER}/logout`, { headers: { cookie } });
    expect(await service.getAuthSession(get)).toBeDefined();
    const navigation = await service.handleRequest(get);
    expect(navigation.status).toBe(404);
    expect(navigation.headers.has("set-cookie")).toBe(false);
    for (const origin of ["https://other.example", ""]) {
      const denied = await service.handleRequest(
        new Request(get.url, {
          method: "POST",
          headers: { cookie, ...(origin ? { origin } : {}) },
        }),
      );
      expect(denied.status).toBe(403);
      expect(denied.headers.has("set-cookie")).toBe(false);
    }
    expect(await service.getAuthSession(get)).toBeDefined();
    const signedOut = await service.handleRequest(
      new Request(get.url, {
        method: "POST",
        headers: { cookie, origin: ISSUER },
      }),
    );
    expect(signedOut.status).toBe(302);
    expect(await service.getAuthSession(get)).toBeUndefined();
  });

  it("keeps an ordinary return_to", async () => {
    const service = await makeService();

    const response = await service.handleRequest(
      new Request(
        `${ISSUER}/logout?return_to=${encodeURIComponent("/studio?x=1#y")}`,
        { method: "POST", headers: { origin: ISSUER } },
      ),
    );

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/studio?x=1#y");
  });

  it("redirects to the root for return_to values browsers read as another host", async () => {
    const service = await makeService();

    for (const returnTo of [
      "/\\evil.example",
      "/%5Cevil.example",
      "/%09/evil.example",
      "/%0D%0A/evil.example",
    ]) {
      const response = await service.handleRequest(
        new Request(`${ISSUER}/logout?return_to=${returnTo}`, {
          method: "POST",
          headers: { origin: ISSUER },
        }),
      );

      expect(response.status).toBe(302);
      expect(response.headers.get("location")).toBe("/");
    }
  });
});

describe("authorize request validation", () => {
  it("denies surviving sessions for suspended users on both authorize methods", async () => {
    const service = await makeService();
    const client = await registerTestClient(service);
    const suspended = await service.createUser({
      displayName: "Suspended user",
      role: "trusted",
      status: "suspended",
    });
    const session = await service.createAuthSession(suspended.userId);
    const params = authorizeParams(client, await pkceChallenge("verifier"));

    const [page, approval] = await Promise.all([
      service.handleRequest(
        new Request(`${ISSUER}/authorize?${params}`, {
          headers: { cookie: session.cookie },
        }),
      ),
      service.handleRequest(
        new Request(`${ISSUER}/authorize`, {
          method: "POST",
          headers: {
            cookie: session.cookie,
            "content-type": "application/x-www-form-urlencoded",
          },
          body: params.toString(),
        }),
      ),
    ]);

    expect(page.status).toBe(401);
    expect(approval.status).toBe(401);
  });

  async function authorizePageResponse(
    service: AuthService,
    params: URLSearchParams,
  ): Promise<Response> {
    const session = await service.createAuthSession();
    return service.handleRequest(
      new Request(`${ISSUER}/authorize?${params}`, {
        headers: { cookie: session.cookie },
      }),
    );
  }

  it("serves the consent page unframeable, with only its own nonced style", async () => {
    const service = await makeService();
    const client = await registerTestClient(service);
    const params = authorizeParams(client, await pkceChallenge("v"));

    const response = await authorizePageResponse(service, params);

    expect(response.status).toBe(200);
    expect(response.headers.get("x-frame-options")).toBe("DENY");
    const policy = response.headers.get("content-security-policy");
    expect(policy).toContain("default-src 'none'");
    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).not.toContain("'unsafe-inline'");
    const html = await response.text();
    const nonce = /<style nonce="([\w+/=-]{22,})">/.exec(html)?.[1];
    if (!nonce) throw new Error("Expected the consent style to carry a nonce");
    expect(policy).toContain(`style-src 'nonce-${nonce}'`);
  });

  // Chrome checks form-action on the redirect that follows a form post, so
  // the approval form must be allowed to land on the client's redirect URI.
  it("lets the approval form follow its redirect to the client and nowhere else", async () => {
    const service = await makeService();
    const challenge = await pkceChallenge("v");
    const cases: Array<[string, string]> = [
      [REDIRECT_URI, "form-action 'self' http://127.0.0.1:6274;"],
      [
        "cursor://anysphere.cursor-mcp/oauth/callback",
        "form-action 'self' cursor:;",
      ],
      ["https://a;frame-ancestors.example/cb", "form-action 'self';"],
    ];

    for (const [redirectUri, directive] of cases) {
      const client = await service.registerClient({
        redirect_uris: [redirectUri],
        client_name: "Redirect client",
      });
      const response = await authorizePageResponse(
        service,
        authorizeParams(client, challenge, { redirect_uri: redirectUri }),
      );
      expect(response.status).toBe(200);
      expect(response.headers.get("content-security-policy")).toContain(
        directive,
      );
    }
  });

  it("rejects unsupported response_type", async () => {
    const service = await makeService();
    const client = await registerTestClient(service);
    const params = authorizeParams(client, await pkceChallenge("v"), {
      response_type: "token",
    });

    const response = await authorizePageResponse(service, params);

    expect(response.status).toBe(400);
    expect(await response.text()).toBe("Unsupported response_type");
  });

  it("rejects missing required parameters", async () => {
    const service = await makeService();
    const client = await registerTestClient(service);
    const challenge = await pkceChallenge("v");
    const cases: Array<[string, string]> = [
      ["client_id", "Missing client_id"],
      ["redirect_uri", "Missing redirect_uri"],
      ["code_challenge", "Missing code_challenge"],
    ];

    for (const [missing, error] of cases) {
      const params = authorizeParams(client, challenge);
      params.delete(missing);
      const response = await authorizePageResponse(service, params);
      expect(response.status).toBe(400);
      expect(await response.text()).toBe(error);
    }
  });

  it("rejects non-S256 code challenge methods", async () => {
    const service = await makeService();
    const client = await registerTestClient(service);
    const params = authorizeParams(client, await pkceChallenge("v"), {
      code_challenge_method: "plain",
    });

    const response = await authorizePageResponse(service, params);

    expect(response.status).toBe(400);
    expect(await response.text()).toBe("Unsupported code_challenge_method");
  });

  it("rejects unknown clients and unregistered redirect URIs", async () => {
    const service = await makeService();
    const client = await registerTestClient(service);
    const challenge = await pkceChallenge("v");

    const unknownClient = authorizeParams(client, challenge, {
      client_id: "oc_unknown",
    });
    const unknownResponse = await authorizePageResponse(service, unknownClient);
    expect(unknownResponse.status).toBe(400);
    expect(await unknownResponse.text()).toBe("Unknown client_id");

    const badRedirect = authorizeParams(client, challenge, {
      redirect_uri: "https://evil.example/callback",
    });
    const redirectResponse = await authorizePageResponse(service, badRedirect);
    expect(redirectResponse.status).toBe(400);
    expect(await redirectResponse.text()).toBe("Unregistered redirect_uri");
  });

  it("rejects approval when form parameters differ from the issued token", async () => {
    const service = await makeService();
    const client = await registerTestClient(service);
    const session = await service.createAuthSession();
    const params = authorizeParams(client, await pkceChallenge("v"), {
      scope: "mcp",
    });

    const pageResponse = await service.handleRequest(
      new Request(`${ISSUER}/authorize?${params}`, {
        headers: { cookie: session.cookie },
      }),
    );
    const approvalToken = (await pageResponse.text()).match(
      /name="approval_token" value="([^"]+)"/,
    )?.[1];
    expect(approvalToken).toStartWith("oat_");

    const tampered = new URLSearchParams(params);
    tampered.set("scope", "mcp offline_access");
    tampered.set("approval_token", approvalToken ?? "");
    const response = await service.handleRequest(
      new Request(`${ISSUER}/authorize`, {
        method: "POST",
        headers: {
          "content-type": "application/x-www-form-urlencoded",
          cookie: session.cookie,
        },
        body: tampered.toString(),
      }),
    );

    // Nothing is approved: what is asked now is put to them first.
    expect(response.status).toBe(303);
    const again = new URL(response.headers.get("location") ?? "", ISSUER);
    expect(again.pathname).toBe("/authorize");
    expect(again.searchParams.get("scope")).toBe("mcp offline_access");
    expect(again.searchParams.has("approval_token")).toBe(false);
    expect(again.searchParams.has("code")).toBe(false);
  });

  it("asks again when an approval is sent twice, and takes the new one", async () => {
    const service = await makeService();
    const client = await registerTestClient(service);
    const { cookie } = await service.createAuthSession();
    const params = authorizeParams(client, await pkceChallenge("v"), {
      scope: "mcp",
    });
    const page = async (path: string): Promise<string> => {
      const response = await service.handleRequest(
        new Request(new URL(path, ISSUER), { headers: { cookie } }),
      );
      expect(response.status).toBe(200);
      return (
        (await response.text()).match(
          /name="approval_token" value="([^"]+)"/,
        )?.[1] ?? ""
      );
    };
    const approve = (token: string): Promise<Response> => {
      const body = new URLSearchParams(params);
      body.set("approval_token", token);
      return service.handleRequest(
        new Request(`${ISSUER}/authorize`, {
          method: "POST",
          headers: {
            "content-type": "application/x-www-form-urlencoded",
            cookie,
          },
          body: body.toString(),
        }),
      );
    };
    const first = await page(`/authorize?${params}`);
    expect((await approve(first)).status).toBe(302);
    const second = await approve(first);
    expect(second.status).toBe(303);
    const next = await page(second.headers.get("location") ?? "");
    expect(next).not.toBe(first);
    const answer = await approve(next);
    expect(answer.status).toBe(302);
    expect(answer.headers.get("location")).toContain("code=");
  });

  it("carries an OIDC nonce through the page's own approval form", async () => {
    const service = await makeService();
    const client = await registerTestClient(service);
    const session = await service.createAuthSession();
    const verifier = "nonce-verifier";
    const params = authorizeParams(client, await pkceChallenge(verifier), {
      scope: "openid profile",
      state: "state-1",
      nonce: "nonce-1",
    });

    const page = await (
      await service.handleRequest(
        new Request(`${ISSUER}/authorize?${params}`, {
          headers: { cookie: session.cookie },
        }),
      )
    ).text();
    // A browser submits exactly the form's hidden fields.
    const form = new URLSearchParams(
      Array.from(
        page.matchAll(/<input type="hidden" name="([^"]+)" value="([^"]*)"/g),
        (match): [string, string] => [match[1] ?? "", match[2] ?? ""],
      ),
    );
    const approval = await service.handleRequest(
      new Request(`${ISSUER}/authorize`, {
        method: "POST",
        headers: {
          "content-type": "application/x-www-form-urlencoded",
          cookie: session.cookie,
        },
        body: form.toString(),
      }),
    );
    expect(approval.status).toBe(302);
    const redirect = new URL(approval.headers.get("location") ?? "");

    const token = z.object({ id_token: z.string() }).parse(
      await (
        await service.handleRequest(
          tokenRequest({
            grant_type: "authorization_code",
            client_id: client.client_id,
            redirect_uri: REDIRECT_URI,
            code: redirect.searchParams.get("code") ?? "",
            code_verifier: verifier,
          }),
        )
      ).json(),
    );
    const claims = z
      .object({ nonce: z.string() })
      .parse(
        JSON.parse(
          Buffer.from(
            token.id_token.split(".")[1] ?? "",
            "base64url",
          ).toString(),
        ),
      );
    expect(claims.nonce).toBe("nonce-1");
  });
});

describe("token endpoint", () => {
  it("requires a client_id", async () => {
    const service = await makeService();

    const response = await service.handleRequest(
      tokenRequest({ grant_type: "authorization_code" }),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      error: "invalid_request",
      error_description: "client_id is required",
    });
  });

  it("rejects unknown clients", async () => {
    const service = await makeService();

    const response = await service.handleRequest(
      tokenRequest({
        grant_type: "authorization_code",
        client_id: "oc_unknown",
      }),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      error: "invalid_client",
      error_description: "Unknown client_id",
    });
  });

  it("rejects unsupported grant types", async () => {
    const service = await makeService();
    const client = await registerTestClient(service);

    const response = await service.handleRequest(
      tokenRequest({
        grant_type: "client_credentials",
        client_id: client.client_id,
      }),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      error: "unsupported_grant_type",
    });
  });

  it("requires code, redirect_uri, and code_verifier for the code grant", async () => {
    const service = await makeService();
    const client = await registerTestClient(service);

    const response = await service.handleRequest(
      tokenRequest({
        grant_type: "authorization_code",
        client_id: client.client_id,
        code: "ocd_something",
      }),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      error: "invalid_request",
      error_description: "code, redirect_uri, and code_verifier are required",
    });
  });

  it("requires a refresh_token for the refresh grant", async () => {
    const service = await makeService();
    const client = await registerTestClient(service);

    const response = await service.handleRequest(
      tokenRequest({
        grant_type: "refresh_token",
        client_id: client.client_id,
      }),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      error: "invalid_request",
      error_description: "refresh_token is required",
    });
  });

  it("rejects unknown refresh tokens", async () => {
    const service = await makeService();
    const client = await registerTestClient(service);

    const response = await service.handleRequest(
      tokenRequest({
        grant_type: "refresh_token",
        client_id: client.client_id,
        refresh_token: "ort_unknown",
      }),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: "invalid_grant" });
  });

  it("accepts JSON token request bodies", async () => {
    const service = await makeService();
    const client = await registerTestClient(service);

    const response = await service.handleRequest(
      new Request(`${ISSUER}/token`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          grant_type: "refresh_token",
          client_id: client.client_id,
          refresh_token: "ort_unknown",
        }),
      }),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: "invalid_grant" });
  });

  it("rejects non-Basic client authentication headers", async () => {
    const service = await makeService();

    const response = await service.handleRequest(
      new Request(`${ISSUER}/token`, {
        method: "POST",
        headers: {
          "content-type": "application/x-www-form-urlencoded",
          authorization: "Bearer some-token",
        },
        body: new URLSearchParams({ grant_type: "refresh_token" }).toString(),
      }),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      error: "invalid_client",
      error_description: "Unsupported client authentication method",
    });
  });

  it("rejects Basic auth that conflicts with the body client_id", async () => {
    const service = await makeService();
    const client = await registerTestClient(service);

    const response = await service.handleRequest(
      new Request(`${ISSUER}/token`, {
        method: "POST",
        headers: {
          "content-type": "application/x-www-form-urlencoded",
          authorization: `Basic ${Buffer.from("other-client:secret").toString("base64")}`,
        },
        body: new URLSearchParams({
          grant_type: "refresh_token",
          client_id: client.client_id,
          refresh_token: "ort_unknown",
        }).toString(),
      }),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      error: "invalid_client",
      error_description: "Conflicting client_id values",
    });
  });

  it("rejects malformed Basic auth credentials", async () => {
    const service = await makeService();

    const response = await service.handleRequest(
      new Request(`${ISSUER}/token`, {
        method: "POST",
        headers: {
          "content-type": "application/x-www-form-urlencoded",
          authorization: `Basic ${Buffer.from("no-separator").toString("base64")}`,
        },
        body: new URLSearchParams({ grant_type: "refresh_token" }).toString(),
      }),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      error: "invalid_client",
      error_description: "Invalid Basic client authentication",
    });
  });
});

describe("revoke endpoint", () => {
  it("requires a client_id", async () => {
    const service = await makeService();

    const response = await service.handleRequest(
      new Request(`${ISSUER}/revoke`, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ token: "ort_unknown" }).toString(),
      }),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      error: "invalid_request",
      error_description: "client_id is required",
    });
  });

  it("requires confidential clients to authenticate", async () => {
    const service = await makeService();
    const client = await service.registerClient({
      redirect_uris: [REDIRECT_URI],
      token_endpoint_auth_method: "client_secret_post",
    });

    const response = await service.handleRequest(
      new Request(`${ISSUER}/revoke`, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: client.client_id,
          token: "ort_unknown",
        }).toString(),
      }),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      error: "invalid_client",
      error_description: "Invalid client secret",
    });
  });

  it("requires a token", async () => {
    const service = await makeService();
    const client = await registerTestClient(service);

    const response = await service.handleRequest(
      new Request(`${ISSUER}/revoke`, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ client_id: client.client_id }).toString(),
      }),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      error: "invalid_request",
      error_description: "token is required",
    });
  });

  it("returns 200 for unknown tokens per RFC 7009", async () => {
    const service = await makeService();
    const client = await registerTestClient(service);

    const response = await service.handleRequest(
      new Request(`${ISSUER}/revoke`, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: client.client_id,
          token: "ort_unknown",
        }).toString(),
      }),
    );

    expect(response.status).toBe(200);
  });

  it("rejects unknown clients when a client_id is supplied", async () => {
    const service = await makeService();

    const response = await service.handleRequest(
      new Request(`${ISSUER}/revoke`, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: "oc_unknown",
          token: "ort_unknown",
        }).toString(),
      }),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      error: "invalid_client",
      error_description: "Unknown client_id",
    });
  });
});

describe("client ID metadata documents", () => {
  it("authorizes a URL client ID with a dynamic loopback port and persists it for token exchange", async () => {
    let fetchCount = 0;
    const clientId = "https://client.example/oauth/metadata.json";
    const metadataRedirectUri = "http://127.0.0.1/oauth/callback";
    const verifier = "metadata-document-verifier";
    const service = new AuthService({
      storageDir: await tempStorageDir(),
      issuer: ISSUER,
      clientMetadataDocumentResolver: new ClientMetadataDocumentResolver({
        fetch: (): Promise<Response> => {
          fetchCount += 1;
          return Promise.resolve(
            Response.json(
              {
                client_id: clientId,
                client_name: "Metadata Client",
                redirect_uris: [metadataRedirectUri],
                application_type: "native",
                token_endpoint_auth_method: "none",
              },
              { headers: { "cache-control": "max-age=60" } },
            ),
          );
        },
        resolveAddresses: (): Promise<ResolvedAddress[]> =>
          Promise.resolve([{ address: "93.184.216.34", family: 4 }]),
      }),
    });
    const session = await service.createAuthSession();
    const params = authorizeParams(
      { client_id: clientId },
      await pkceChallenge(verifier),
    );

    const page = await service.handleRequest(
      new Request(`${ISSUER}/authorize?${params}`, {
        headers: { cookie: session.cookie },
      }),
    );
    const pageHtml = await page.text();
    expect(page.status).toBe(200);
    expect(pageHtml).toContain("Metadata Client");
    const approvalToken = pageHtml.match(
      /name="approval_token" value="([^"]+)"/,
    )?.[1];

    params.set("approval_token", approvalToken ?? "");
    const approval = await service.handleRequest(
      new Request(`${ISSUER}/authorize`, {
        method: "POST",
        headers: {
          cookie: session.cookie,
          "content-type": "application/x-www-form-urlencoded",
        },
        body: params.toString(),
      }),
    );
    expect(approval.status).toBe(302);
    const code = new URL(
      approval.headers.get("location") ?? "",
    ).searchParams.get("code");

    const token = await service.handleRequest(
      tokenRequest({
        grant_type: "authorization_code",
        client_id: clientId,
        code: code ?? "",
        redirect_uri: REDIRECT_URI,
        code_verifier: verifier,
      }),
    );
    expect(token.status).toBe(200);
    expect(await token.json()).toMatchObject({ token_type: "Bearer" });
    expect(fetchCount).toBe(1);
  });

  it("requires exact redirect URI matching for URL client IDs", async () => {
    const clientId = "https://client.example/oauth/metadata.json";
    const service = new AuthService({
      storageDir: await tempStorageDir(),
      issuer: ISSUER,
      clientMetadataDocumentResolver: new ClientMetadataDocumentResolver({
        fetch: (): Promise<Response> =>
          Promise.resolve(
            Response.json({
              client_id: clientId,
              client_name: "Metadata Client",
              redirect_uris: ["http://localhost:6274/oauth/callback"],
            }),
          ),
        resolveAddresses: (): Promise<ResolvedAddress[]> =>
          Promise.resolve([{ address: "93.184.216.34", family: 4 }]),
      }),
    });
    const params = authorizeParams(
      { client_id: clientId },
      await pkceChallenge("v"),
    );
    const session = await service.createAuthSession();

    const response = await service.handleRequest(
      new Request(`${ISSUER}/authorize?${params}`, {
        headers: { cookie: session.cookie },
      }),
    );

    expect(response.status).toBe(400);
    expect(await response.text()).toBe("Unregistered redirect_uri");
  });
});

describe("dynamic client registration", () => {
  it("accepts and enforces an explicit application_type", async () => {
    const service = await makeService();
    const register = (applicationType: "native" | "web"): Promise<Response> =>
      service.handleRequest(
        new Request(`${ISSUER}/register`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            redirect_uris: [REDIRECT_URI],
            application_type: applicationType,
          }),
        }),
      );

    const native = await register("native");
    expect(native.status).toBe(201);
    expect(await native.json()).toMatchObject({ application_type: "native" });

    const web = await register("web");
    expect(web.status).toBe(400);
    expect(await web.json()).toMatchObject({
      error: "invalid_client_metadata",
    });
  });

  it("binds newly registered credentials to their authorization server issuer", async () => {
    const previewIssuer = "https://preview.brain.example.com";
    const service = new AuthService({
      storageDir: await tempStorageDir(),
      issuer: ISSUER,
      trustedIssuers: [previewIssuer],
    });
    const registration = await service.handleRequest(
      new Request(`${ISSUER}/register`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          redirect_uris: [REDIRECT_URI],
          client_name: "Issuer-bound Client",
        }),
      }),
    );
    expect(registration.status).toBe(201);
    const client = z
      .looseObject({ client_id: z.string() })
      .parse(await registration.json());
    const session = await service.createAuthSession();
    const params = authorizeParams(client, await pkceChallenge("v"));

    const response = await service.handleRequest(
      new Request(`${previewIssuer}/authorize?${params}`, {
        headers: {
          cookie: session.cookie,
          host: "preview.brain.example.com",
          "x-forwarded-proto": "https",
        },
      }),
    );

    expect(response.status).toBe(400);
    expect(await response.text()).toBe("Unknown client_id");
  });

  it("rate-limits each caller without exhausting another caller's budget", async () => {
    const service = await makeService();
    const registrationRequest = (index: number, forged: string): Request =>
      new Request(`${ISSUER}/register`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          // The host resolves the visitor; a header never picks the bucket.
          "x-forwarded-for": forged,
          "cf-connecting-ip": forged,
        },
        body: JSON.stringify({
          redirect_uris: [`https://client-${index}.example/callback`],
        }),
      });

    for (let index = 0; index < 30; index += 1) {
      const response = await service.handleRequest(
        registrationRequest(index, `192.0.2.${index}`),
        "198.51.100.10",
      );
      expect(response.status).toBe(201);
    }

    const limited = await service.handleRequest(
      registrationRequest(31, "192.0.2.200"),
      "198.51.100.10",
    );
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).toBe("60");
    expect(await limited.json()).toMatchObject({
      error: "temporarily_unavailable",
    });

    const otherCaller = await service.handleRequest(
      registrationRequest(32, "192.0.2.201"),
      "203.0.113.20",
    );
    expect(otherCaller.status).toBe(201);
  });
});

describe("webauthn endpoints", () => {
  it("rejects registration verify without a setup token", async () => {
    const service = await makeService();
    await service.initialize();

    const response = await service.handleRequest(
      new Request(`${ISSUER}/webauthn/register/verify`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: "x", response: {} }),
      }),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      error: "access_denied",
      error_description: "Invalid setup token",
    });
  });

  it("rejects registration verify when no challenge was issued", async () => {
    const service = await makeService();
    await service.initialize();
    const setupToken =
      new URL(service.getSetupUrl() ?? "").searchParams.get("token") ?? "";

    const response = await service.handleRequest(
      new Request(
        `${ISSUER}/webauthn/register/verify?setup_token=${encodeURIComponent(setupToken)}`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ id: "x", response: {} }),
        },
      ),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      error: "access_denied",
      error_description: "Passkey registration failed",
    });
  });

  it("rejects registration endpoints after a passkey exists", async () => {
    const storageDir = await tempStorageDir();
    await seedPasskeyCredential(storageDir);
    const service = new AuthService({ storageDir, issuer: ISSUER });

    for (const path of [
      "/webauthn/register/options",
      "/webauthn/register/verify",
    ]) {
      const response = await service.handleRequest(
        new Request(`${ISSUER}${path}`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ id: "x", response: {} }),
        }),
      );
      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({
        error: "access_denied",
        error_description: "Passkey setup already completed",
      });
    }
  });

  it("serves authentication options for a registered passkey", async () => {
    const storageDir = await tempStorageDir();
    await seedPasskeyCredential(storageDir);
    const service = new AuthService({ storageDir, issuer: ISSUER });

    const response = await service.handleRequest(
      new Request(`${ISSUER}/webauthn/auth/options`, { method: "POST" }),
    );

    expect(response.status).toBe(200);
    const options = await response.json();
    expect(typeof options.challenge).toBe("string");
    expect(options.userVerification).toBe("required");
    expect(options.allowCredentials).toBeUndefined();
  });

  it("rejects authentication verify when no challenge was issued", async () => {
    const storageDir = await tempStorageDir();
    await seedPasskeyCredential(storageDir);
    const service = new AuthService({ storageDir, issuer: ISSUER });

    const response = await service.handleRequest(
      new Request(`${ISSUER}/webauthn/auth/verify`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: "credential-id", response: {} }),
      }),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      error: "access_denied",
      error_description: "Passkey authentication failed",
    });
    const failureEvent = (await service.listAuditEvents()).find(
      (event) => event.action === "auth.passkey.authentication_failed",
    );
    expect(failureEvent).toMatchObject({
      action: "auth.passkey.authentication_failed",
    });
    expect(failureEvent?.actorUserId).toBeUndefined();
    expect(failureEvent?.metadata).toBeUndefined();
  });
});

describe("setup page", () => {
  it("explains sign-in and recovery when a setup link is no longer active", async () => {
    const storageDir = await tempStorageDir();
    await seedPasskeyCredential(storageDir);
    const service = new AuthService({ storageDir, issuer: ISSUER });

    const response = await service.handleRequest(
      new Request(`${ISSUER}/setup?token=setup_anything`),
    );

    expect(response.status).toBe(404);
    expect(response.headers.get("content-type")).toBe(
      "text/html; charset=utf-8",
    );
    expect(response.headers.get("x-frame-options")).toBe("DENY");
    expect(response.headers.get("content-security-policy")).toContain(
      "frame-ancestors 'none'",
    );
    const html = await response.text();
    expect(html).toContain("This setup link is no longer active");
    expect(html).toContain(
      "use the newest: each new link ends the one before it",
    );
    expect(html).toContain("uses passkeys, not passwords");
    expect(html).toContain("replacement setup link");
    expect(html).toContain('href="/login"');
  });
});

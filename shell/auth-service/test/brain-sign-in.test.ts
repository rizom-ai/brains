import { afterEach, describe, expect, it } from "bun:test";
import { decodeJwt, exportJWK, generateKeyPair, SignJWT } from "jose";
import { z } from "@brains/utils/zod";
import {
  A,
  account,
  B,
  Browser,
  closeBrains,
  linkA,
  makeBrain,
  Network,
  PUBLIC_ADDRESS,
  roundTrip,
  startAnswerSchema,
  twoBrains,
  type Brains,
} from "./fixtures/two-brains";

afterEach(closeBrains);

describe("linking a brain", () => {
  it("records the person's account on A as a verified oauth claim", async () => {
    const brains = await twoBrains();

    const callback = await linkA(brains);

    expect(callback?.status).toBe(302);
    expect(callback?.headers.get("location")).toBe("/studio");
    const identities = await brains.b.listUserIdentities(brains.personOnB);
    const linked = identities.filter((identity) => identity.type === "oauth");
    expect(linked).toHaveLength(1);
    expect(linked[0]?.issuer).toBe(A);
    expect(linked[0]?.verifiedAt).toBeGreaterThan(0);
    expect(linked[0]?.evidence[0]).toMatchObject({
      sourceKind: "provider",
      assurance: "verified",
    });
    const onB = await account(brains.browser, B);
    expect(onB.linkedBrains).toEqual([
      expect.objectContaining({ issuer: A, host: "a.example" }),
    ]);
  });

  it("asks on A to sign in to B's host as the person, by the host and never the declared name", async () => {
    const brains = await twoBrains();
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

    expect(page).toContain("Sign in to b.example as");
    expect(page).not.toContain("is requesting access to this brain");
  });

  it("revokes the tokens A issued once the exchange is done", async () => {
    const brains = await twoBrains();
    const refreshTokens: string[] = [];
    const revoked: string[] = [];
    brains.network.intercept = async (request, answer): Promise<Response> => {
      const path = new URL(request.url).pathname;
      if (path === "/revoke") {
        const body = new URLSearchParams(await request.clone().text());
        revoked.push(body.get("token") ?? "");
      }
      const response = await answer();
      if (path === "/token") {
        const tokens = z
          .object({ refresh_token: z.string() })
          .parse(await response.clone().json());
        refreshTokens.push(tokens.refresh_token);
      }
      return response;
    };

    await linkA(brains);

    expect(refreshTokens).toHaveLength(1);
    expect(revoked).toContain(refreshTokens[0] ?? "");
    const refresh = await brains.a.handleRequest(
      new Request(`${A}/token`, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "refresh_token",
          client_id: `${B}/auth/brain-sign-in/client.json`,
          refresh_token: refreshTokens[0] ?? "",
        }).toString(),
      }),
    );
    expect(refresh.status).toBe(400);
  });

  it("sends every request to the address its host was checked at, never a later answer", async () => {
    const brains = await twoBrains();
    // DNS rebinding: each name answers public to the check, private to a
    // lookup made again to connect.
    brains.network.connectAnswer = "10.0.0.5";

    const callback = await linkA(brains);

    expect(brains.network.reachedPrivate).toEqual([]);
    expect(callback?.status).toBe(302);
    expect(brains.network.sentTo.length).toBeGreaterThan(0);
    for (const url of brains.network.sentTo) {
      expect(new URL(url).hostname).toBe(PUBLIC_ADDRESS);
    }
  });

  it("never fetches a brain at a private address", async () => {
    const brains = await twoBrains();

    const { start } = await roundTrip(brains.browser, {
      mode: "link",
      domain: "internal.example",
    });

    expect(start.status).toBe(400);
    expect(
      brains.network.fetched.some((url) => url.includes("internal.example")),
    ).toBe(false);
  });

  it("answers that a brain whose name does not resolve could not be reached", async () => {
    const brains = await twoBrains();

    const { start } = await roundTrip(brains.browser, {
      mode: "link",
      domain: "gone.example",
    });

    expect(start.status).toBe(400);
    expect(await start.json()).toMatchObject({ error: "unreachable" });
    expect(brains.network.sentTo).toEqual([]);
  });

  it("refuses an A account already linked to another person on B, and records it", async () => {
    const brains = await twoBrains();
    await linkA(brains);
    // Another person on B, in a browser still signed in to the same A account.
    const other = await brains.b.createUser({ displayName: "Other person" });
    const otherBrowser = new Browser(brains.network);
    otherBrowser.setCookie(
      B,
      (await brains.b.createAuthSession(other.userId)).cookie,
    );
    otherBrowser.setCookie(
      A,
      (await brains.a.createAuthSession(brains.personOnA)).cookie,
    );

    const { callback } = await roundTrip(otherBrowser, {
      mode: "link",
      domain: "a.example",
      returnTo: "/studio",
    });

    expect(callback?.status).toBe(400);
    expect(await callback?.text()).toContain(
      "already linked to another account here",
    );
    const linked = (await brains.b.listUserIdentities(other.userId)).filter(
      (identity) => identity.type === "oauth",
    );
    expect(linked).toEqual([]);
    const audit = await brains.b.listAuditEvents();
    expect(
      audit.some(
        (event) =>
          event.action === "auth.brain_sign_in.failed" &&
          event.metadata?.["reason"] === "already_linked",
      ),
    ).toBe(true);
  });

  it("sends a PKCE challenge that is base64url(SHA-256(verifier)), RFC 7636", async () => {
    const brains = await twoBrains();
    const verifiers: string[] = [];
    brains.network.intercept = async (request, answer): Promise<Response> => {
      if (new URL(request.url).pathname === "/token") {
        const body = new URLSearchParams(await request.clone().text());
        verifiers.push(body.get("code_verifier") ?? "");
      }
      return answer();
    };

    const { location, callback } = await roundTrip(brains.browser, {
      mode: "link",
      domain: "a.example",
    });

    expect(callback?.status).toBe(302);
    const params = new URL(location ?? "").searchParams;
    expect(params.get("code_challenge_method")).toBe("S256");
    expect(verifiers).toHaveLength(1);
    const verifier = verifiers[0] ?? "";
    expect(verifier).toMatch(/^[A-Za-z0-9_-]{43,128}$/);
    const expected = Buffer.from(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)),
    ).toString("base64url");
    expect(params.get("code_challenge")).toBe(expected);
  });

  it("needs a session on B", async () => {
    const network = new Network();
    await makeBrain(A, network);
    await makeBrain(B, network);
    const stranger = new Browser(network);

    const { start } = await roundTrip(stranger, {
      mode: "link",
      domain: "a.example",
    });

    expect(start.status).toBe(401);
    expect(network.fetched).toEqual([]);
  });
});

describe("an answer from another brain than the one asked", () => {
  it("is refused before its code goes anywhere", async () => {
    const brains = await twoBrains();
    await linkA(brains);
    const asked: string[] = [];
    brains.network.intercept = async (request, answer): Promise<Response> => {
      asked.push(new URL(request.url).pathname);
      return answer();
    };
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
    const back = new URL(answer.headers.get("location") ?? "");
    expect(back.searchParams.get("iss")).toBe(A);

    // As if the person had started with another, hostile brain.
    back.searchParams.set("iss", "https://hostile.example");
    const callback = await brains.browser.request(back.toString());

    expect(callback.status).toBe(400);
    expect(asked).not.toContain("/token");
  });
});

describe("signing in through a brain", () => {
  it("gives a signed-out visitor B's session for the person who linked A", async () => {
    const brains = await twoBrains();
    await linkA(brains);
    // A new browser on B, still signed in to A.
    const fresh = new Browser(brains.network);
    const onA = await brains.a.createAuthSession(brains.personOnA);
    fresh.setCookie(A, onA.cookie);

    const { start, callback } = await roundTrip(fresh, {
      mode: "sign-in",
      domain: "a.example",
      returnTo: "/studio",
    });

    // Both cookies are this host's alone: no sibling host can plant them.
    expect(start.headers.getSetCookie()).toEqual([
      expect.stringMatching(
        /^__Host-brains_brain_sign_in=[^;]+; Path=\/; HttpOnly; SameSite=Lax; Max-Age=600; Secure$/,
      ),
    ]);
    expect(callback?.headers.getSetCookie()).toEqual([
      "__Host-brains_brain_sign_in=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0; Secure",
      expect.stringMatching(
        /^__Host-brains_auth_session=sess_[^;]+; Path=\/; HttpOnly; SameSite=Lax; Max-Age=\d+; Secure$/,
      ),
    ]);
    expect(callback?.status).toBe(302);
    expect(callback?.headers.get("location")).toBe("/studio");
    const onB = await account(fresh, B);
    const owner = await account(brains.browser, B);
    expect(onB.displayName).toBe(owner.displayName);
  });

  it("lets a Claude connection to B continue from that session", async () => {
    const brains = await twoBrains();
    await linkA(brains);
    const fresh = new Browser(brains.network);
    fresh.setCookie(A, (await brains.a.createAuthSession()).cookie);
    await roundTrip(fresh, { mode: "sign-in", domain: "a.example" });
    const client = await brains.b.registerClient({
      redirect_uris: ["https://claude.example/callback"],
      client_name: "Claude",
    });

    const authorize = await fresh.request(
      `${B}/authorize?${new URLSearchParams({
        response_type: "code",
        client_id: client.client_id,
        redirect_uri: "https://claude.example/callback",
        code_challenge: "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM",
        code_challenge_method: "S256",
        scope: "mcp",
      })}`,
    );

    expect(authorize.status).toBe(200);
    expect(await authorize.text()).toContain('name="approval_token"');
  });

  it("refuses an issuer nobody on B linked, before fetching anything", async () => {
    const brains = await twoBrains();
    const fresh = new Browser(brains.network);

    const { start } = await roundTrip(fresh, {
      mode: "sign-in",
      domain: "a.example",
    });

    expect(start.status).toBe(400);
    expect(await start.text()).toContain("passkey");
    expect(brains.network.fetched).toEqual([]);
  });

  it("refuses a callback whose state does not match", async () => {
    const brains = await twoBrains();
    await linkA(brains);
    const fresh = new Browser(brains.network);
    fresh.setCookie(A, (await brains.a.createAuthSession()).cookie);
    const start = await fresh.request(`${B}/auth/brain-sign-in/start`, {
      method: "POST",
      headers: { origin: B, "content-type": "application/json" },
      body: JSON.stringify({ mode: "sign-in", domain: "a.example" }),
    });
    const { location } = startAnswerSchema.parse(await start.json());
    // A remembers the approval the link gave, and answers at once.
    const authorize = await fresh.request(location);
    expect(authorize.status).toBe(302);
    const callback = new URL(authorize.headers.get("location") ?? "");
    callback.searchParams.set("state", "forged");

    const response = await fresh.request(callback.toString());

    expect(response.status).toBe(400);
    expect(await response.text()).toContain("/login");
    expect(response.headers.getSetCookie()).toEqual([
      "__Host-brains_brain_sign_in=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0; Secure",
    ]);
  });

  it("stops reading the other brain's answer when it does not end", async () => {
    const brains = await twoBrains();
    await linkA(brains);
    let sent = 0;
    brains.network.intercept = async (request, answer): Promise<Response> => {
      if (new URL(request.url).pathname !== "/token") return answer();
      return new Response(
        new ReadableStream<Uint8Array>({
          pull(controller): void {
            // Far past any limit: a reader without one stops here.
            if (sent > 8 * 1024 * 1024) return controller.close();
            sent += 32 * 1024;
            controller.enqueue(new Uint8Array(32 * 1024).fill(32));
          },
        }),
      );
    };
    const fresh = new Browser(brains.network);
    fresh.setCookie(A, (await brains.a.createAuthSession()).cookie);

    const { callback } = await roundTrip(fresh, {
      mode: "sign-in",
      domain: "a.example",
    });

    expect(callback?.status).toBe(400);
    expect(sent).toBeGreaterThan(0);
    expect(sent).toBeLessThan(1024 * 1024);
  });

  describe("refuses an ID token", () => {
    /**
     * Signs in through an A whose ID token is replaced: signed with a key A
     * publishes (or one it does not), with claims changed.
     */
    async function withForgedIdToken(forge: {
      claims?: Record<string, unknown>;
      /** Claims the forged token leaves out. */
      omit?: string[];
      publishKey?: boolean;
    }): Promise<{ response: Response | undefined; brains: Brains }> {
      const brains = await twoBrains();
      await linkA(brains);
      const { privateKey, publicKey } = await generateKeyPair("ES256");
      const jwk = {
        ...(await exportJWK(publicKey)),
        kid: "forged",
        alg: "ES256",
      };
      brains.network.intercept = async (request, answer): Promise<Response> => {
        const path = new URL(request.url).pathname;
        const response = await answer();
        if (path === "/.well-known/jwks.json" && forge.publishKey !== false) {
          const jwks = z
            .object({ keys: z.array(z.record(z.string(), z.unknown())) })
            .parse(await response.json());
          return Response.json({ keys: [...jwks.keys, jwk] });
        }
        if (path !== "/token") return response;
        const tokens = z
          .looseObject({ id_token: z.string() })
          .parse(await response.json());
        const original = decodeJwt(tokens.id_token);
        const claims: Record<string, unknown> = {
          ...original,
          ...forge.claims,
        };
        for (const name of forge.omit ?? []) delete claims[name];
        const idToken = await new SignJWT(claims)
          .setProtectedHeader({ alg: "ES256", kid: "forged" })
          .sign(privateKey);
        return Response.json({ ...tokens, id_token: idToken });
      };
      const fresh = new Browser(brains.network);
      fresh.setCookie(A, (await brains.a.createAuthSession()).cookie);
      const { callback } = await roundTrip(fresh, {
        mode: "sign-in",
        domain: "a.example",
      });
      return { response: callback, brains };
    }

    it("for another audience", async () => {
      const { response } = await withForgedIdToken({
        claims: { aud: "https://elsewhere.example/client.json" },
      });
      expect(response?.status).toBe(400);
    });

    it("from another issuer", async () => {
      const { response } = await withForgedIdToken({
        claims: { iss: "https://elsewhere.example" },
      });
      expect(response?.status).toBe(400);
    });

    it("with another nonce", async () => {
      const { response } = await withForgedIdToken({
        claims: { nonce: "replayed" },
      });
      expect(response?.status).toBe(400);
    });

    it("that has expired", async () => {
      const { response } = await withForgedIdToken({
        claims: { exp: Math.floor(Date.now() / 1000) - 60 },
      });
      expect(response?.status).toBe(400);
    });

    it("without an expiry", async () => {
      const { response } = await withForgedIdToken({ omit: ["exp"] });
      expect(response?.status).toBe(400);
    });

    it("without a nonce", async () => {
      const { response } = await withForgedIdToken({ omit: ["nonce"] });
      expect(response?.status).toBe(400);
    });

    it("signed with a key A does not publish", async () => {
      const { response } = await withForgedIdToken({ publishKey: false });
      expect(response?.status).toBe(400);
    });

    it("and offers the passkey and records the failure", async () => {
      const { response, brains } = await withForgedIdToken({
        claims: { nonce: "replayed" },
      });
      expect(await response?.text()).toContain("/login");
      const audit = await brains.b.listAuditEvents();
      expect(
        audit.some((event) => event.action === "auth.brain_sign_in.failed"),
      ).toBe(true);
    });
  });
});

describe("approvals A remembers", () => {
  it("lets a later sign-in through A pass without asking, until the person removes the approval", async () => {
    const brains = await twoBrains();
    await linkA(brains);
    const fresh = new Browser(brains.network);
    fresh.setCookie(A, (await brains.a.createAuthSession()).cookie);
    // The link asked on A; that approval is remembered.
    const remembered = await roundTrip(fresh, {
      mode: "sign-in",
      domain: "a.example",
    });
    expect(remembered.askedOnA).toBe(false);
    expect(remembered.callback?.status).toBe(302);

    const onA = await account(brains.browser, A);
    expect(onA.signInApprovals).toEqual([
      expect.objectContaining({ host: "b.example" }),
    ]);
    const forget = await brains.browser.request(`${A}/auth/account/mutations`, {
      method: "POST",
      headers: { origin: A, "content-type": "application/json" },
      body: JSON.stringify({
        action: "forgetSignInApproval",
        confirmation: "forgetSignInApproval",
        clientId: onA.signInApprovals[0]?.clientId,
      }),
    });
    expect(forget.status).toBe(200);

    const again = await roundTrip(fresh, {
      mode: "sign-in",
      domain: "a.example",
    });
    expect(again.askedOnA).toBe(true);
  });
});

import { afterEach, describe, expect, it } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { isIP } from "node:net";
import { decodeJwt, exportJWK, generateKeyPair, SignJWT } from "jose";
import { z } from "@brains/utils/zod";
import { AuthService } from "../src";
import { ClientMetadataDocumentResolver } from "../src/client-metadata-document";

const A = "https://a.example";
const B = "https://b.example";
const PUBLIC_ADDRESS = "93.184.216.34";

const tempDirs: string[] = [];
const services: AuthService[] = [];

afterEach(async () => {
  await Promise.all(services.splice(0).map((service) => service.close()));
  await Promise.all(
    tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })),
  );
});

/** Rewrites one of A's answers on its way to B, to stand in for a bad A. */
type Intercept = (
  request: Request,
  answer: () => Promise<Response>,
) => Promise<Response>;

/**
 * The network between brains: every request B or A sends to another brain.
 * A request sent to an address goes to the brain its Host header names. One
 * sent to a name is looked up again to connect, as fetch would, and that
 * lookup answers `connectAnswer`.
 */
class Network {
  /** Each request, by the URL its Host header names. */
  readonly fetched: string[] = [];
  /** Each request, by the URL it was sent to. */
  readonly sentTo: string[] = [];
  /** The private addresses a request was connected to. */
  readonly reachedPrivate: string[] = [];
  readonly brains = new Map<string, AuthService>();
  intercept: Intercept | undefined;
  connectAnswer = PUBLIC_ADDRESS;

  readonly fetch = async (
    input: string | URL | Request,
    init?: RequestInit,
  ): Promise<Response> => {
    const sent = new Request(input, init);
    this.sentTo.push(sent.url);
    const named = new URL(sent.url);
    const host = sent.headers.get("host");
    if (isIP(named.hostname.replace(/^\[(.*)\]$/, "$1"))) {
      if (host) named.host = host;
    } else if (this.connectAnswer !== PUBLIC_ADDRESS) {
      this.reachedPrivate.push(this.connectAnswer);
      return new Response("Internal service", { status: 200 });
    }
    this.fetched.push(named.toString());
    const request = new Request(named, sent);
    const brain = this.brains.get(named.host);
    if (!brain) return new Response("Unknown host", { status: 502 });
    const answer = (): Promise<Response> =>
      brain.handleRequest(request.clone());
    return this.intercept ? this.intercept(request, answer) : answer();
  };

  readonly resolveAddresses = async (
    hostname: string,
  ): Promise<{ address: string; family: number }[]> => {
    if (hostname === "gone.example") {
      throw new Error(`getaddrinfo ENOTFOUND ${hostname}`);
    }
    return [
      {
        address: hostname === "internal.example" ? "10.0.0.5" : PUBLIC_ADDRESS,
        family: 4,
      },
    ];
  };
}

async function makeBrain(
  issuer: string,
  network: Network,
): Promise<AuthService> {
  const dir = await mkdtemp(join(tmpdir(), "brains-auth-brain-sign-in-"));
  tempDirs.push(dir);
  const service = new AuthService({
    storageDir: dir,
    issuer,
    clientMetadataDocumentResolver: new ClientMetadataDocumentResolver({
      fetch: network.fetch,
      resolveAddresses: network.resolveAddresses,
    }),
    brainSignInNetwork: {
      fetch: network.fetch,
      resolveAddresses: network.resolveAddresses,
    },
  });
  services.push(service);
  network.brains.set(new URL(issuer).host, service);
  return service;
}

/** A browser: the person's cookies, per brain, across redirects. */
class Browser {
  private readonly cookies = new Map<string, Map<string, string>>();
  private readonly network: Network;

  constructor(network: Network) {
    this.network = network;
  }

  setCookie(origin: string, header: string): void {
    const [pair = ""] = header.split(";");
    const index = pair.indexOf("=");
    const name = pair.slice(0, index).trim();
    const value = pair.slice(index + 1).trim();
    const host = new URL(origin).host;
    const jar = this.cookies.get(host) ?? new Map<string, string>();
    if (value === "" || /max-age=0\b/i.test(header)) jar.delete(name);
    else jar.set(name, value);
    this.cookies.set(host, jar);
  }

  async request(url: string, init: RequestInit = {}): Promise<Response> {
    const host = new URL(url).host;
    const brain = this.network.brains.get(host);
    if (!brain) throw new Error(`No brain at ${host}`);
    const headers = new Headers(init.headers);
    const jar = this.cookies.get(host);
    if (jar && jar.size > 0) {
      headers.set(
        "cookie",
        [...jar].map(([name, value]) => `${name}=${value}`).join("; "),
      );
    }
    const response = await brain.handleRequest(
      new Request(url, { ...init, headers }),
    );
    for (const header of response.headers.getSetCookie()) {
      this.setCookie(url, header);
    }
    return response;
  }
}

const startAnswerSchema = z.object({ location: z.url() });

/**
 * The round trip from B to A and back, as a browser makes it: B's start,
 * A's authorize page and its approval unless A remembers one, B's callback.
 */
async function roundTrip(
  browser: Browser,
  input: { mode: "link" | "sign-in"; domain: string; returnTo?: string },
): Promise<{
  start: Response;
  location?: string;
  callback?: Response;
  askedOnA: boolean;
}> {
  const start = await browser.request(`${B}/auth/brain-sign-in/start`, {
    method: "POST",
    headers: { origin: B, "content-type": "application/json" },
    body: JSON.stringify(input),
  });
  if (start.status !== 200) return { start, askedOnA: false };
  const { location } = startAnswerSchema.parse(await start.clone().json());

  const authorize = await browser.request(location);
  let callbackUrl: string;
  let askedOnA = false;
  if (authorize.status === 302) {
    callbackUrl = authorize.headers.get("location") ?? "";
  } else {
    expect(authorize.status).toBe(200);
    askedOnA = true;
    const page = await authorize.text();
    const form = new URLSearchParams(
      [...page.matchAll(/name="([^"]+)" value="([^"]*)"/g)].map(
        ([, name = "", value = ""]) => [
          name,
          value.replaceAll("&amp;", "&").replaceAll("&quot;", '"'),
        ],
      ),
    );
    const approval = await browser.request(`${A}/authorize`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: form.toString(),
    });
    expect(approval.status).toBe(302);
    callbackUrl = approval.headers.get("location") ?? "";
  }
  expect(callbackUrl.startsWith(`${B}/auth/brain-sign-in/callback`)).toBe(true);
  const callback = await browser.request(callbackUrl);
  return { start, location, callback, askedOnA };
}

interface Brains {
  network: Network;
  a: AuthService;
  b: AuthService;
  /** The person on A, and the same person on B. */
  personOnA: string;
  personOnB: string;
  /** Their browser, signed in to A and to B. */
  browser: Browser;
}

async function twoBrains(): Promise<Brains> {
  const network = new Network();
  const a = await makeBrain(A, network);
  const b = await makeBrain(B, network);
  const onA = await a.createAuthSession();
  const onB = await b.createAuthSession();
  const browser = new Browser(network);
  browser.setCookie(A, onA.cookie);
  browser.setCookie(B, onB.cookie);
  return {
    network,
    a,
    b,
    personOnA: onA.subject,
    personOnB: onB.subject,
    browser,
  };
}

/** Links A to the person's B account through the Account page's round trip. */
async function linkA(brains: Brains): Promise<Response | undefined> {
  const { callback } = await roundTrip(brains.browser, {
    mode: "link",
    domain: "a.example",
    returnTo: "/studio",
  });
  return callback;
}

const accountSchema = z.object({
  account: z.looseObject({
    displayName: z.string(),
    linkedBrains: z.array(
      z.object({
        issuer: z.string(),
        host: z.string(),
        label: z.string(),
        linkedAt: z.number(),
      }),
    ),
    signInApprovals: z.array(
      z.object({
        clientId: z.string(),
        host: z.string(),
        approvedAt: z.number(),
      }),
    ),
  }),
});

async function account(
  browser: Browser,
  origin: string,
): Promise<z.output<typeof accountSchema>["account"]> {
  const response = await browser.request(`${origin}/auth/account`);
  expect(response.status).toBe(200);
  return accountSchema.parse(await response.json()).account;
}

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

import { expect } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { isIP } from "node:net";
import { z } from "@brains/utils/zod";
import { decodeJwt, exportJWK, generateKeyPair, SignJWT } from "jose";
import {
  AuthCredentialStore,
  AuthRuntimeDatabase,
  AuthService,
} from "../../src";
import type { AuthServiceOptions } from "../../src/auth-service-options";
import { ClientMetadataDocumentResolver } from "../../src/client-metadata-document";

export const A = "https://a.example";
export const B = "https://b.example";
export const PUBLIC_ADDRESS = "93.184.216.34";

const tempDirs: string[] = [];
const services: AuthService[] = [];

/** Closes every brain a test made and removes its files. */
export async function closeBrains(): Promise<void> {
  await Promise.all(services.splice(0).map((service) => service.close()));
  await Promise.all(
    tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })),
  );
}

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
export class Network {
  /** Each request, by the URL its Host header names. */
  readonly fetched: string[] = [];
  /** Each request, by the URL it was sent to. */
  readonly sentTo: string[] = [];
  /** The private addresses a request was connected to. */
  readonly reachedPrivate: string[] = [];
  readonly brains: Map<string, AuthService> = new Map();
  /** Where each brain keeps its auth database, by issuer. */
  readonly storageDirs: Map<string, string> = new Map();
  intercept: Intercept | undefined;
  connectAnswer: string = PUBLIC_ADDRESS;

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

/** What a test sets on a brain besides its issuer and network. */
export type BrainOptions = Partial<
  Omit<AuthServiceOptions, "storageDir" | "issuer">
>;

export async function makeBrain(
  issuer: string,
  network: Network,
  options: BrainOptions = {},
): Promise<AuthService> {
  const dir = await mkdtemp(join(tmpdir(), "brains-auth-brain-sign-in-"));
  tempDirs.push(dir);
  const service = new AuthService({
    ...options,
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
  network.storageDirs.set(issuer, dir);
  network.brains.set(new URL(issuer).host, service);
  return service;
}

/** A browser: the person's cookies, per brain, across redirects. */
export class Browser {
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

export const startAnswerSchema: z.ZodObject<{ location: z.ZodURL }> = z.object({
  location: z.url(),
});

/**
 * The round trip from B to A and back, as a browser makes it: B's start,
 * A's authorize page and its approval unless A remembers one, B's callback.
 */
export async function roundTrip(
  browser: Browser,
  input:
    | { mode: "link" | "sign-in"; domain: string; returnTo?: string }
    | { mode: "join"; domain: string; setupToken: string },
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

export interface Brains {
  network: Network;
  a: AuthService;
  b: AuthService;
  /** The person on A, and the same person on B. */
  personOnA: string;
  personOnB: string;
  /** Their browser, signed in to A and to B. */
  browser: Browser;
}

export async function twoBrains(
  options: { a?: BrainOptions; b?: BrainOptions } = {},
): Promise<Brains> {
  const network = new Network();
  const a = await makeBrain(A, network, options.a);
  const b = await makeBrain(B, network, options.b);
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
export async function linkA(brains: Brains): Promise<Response | undefined> {
  const { callback } = await roundTrip(brains.browser, {
    mode: "link",
    domain: "a.example",
    returnTo: "/studio",
  });
  return callback;
}

/** What these tests read of the account a brain answers with. */
export interface AccountOnBrain {
  displayName: string;
  linkedBrains: {
    id: string;
    issuer: string;
    host: string;
    label: string;
    linkedAt: number;
  }[];
  signInApprovals: { clientId: string; host: string; approvedAt: number }[];
}

const accountSchema = z.object({
  account: z.looseObject({
    displayName: z.string(),
    linkedBrains: z.array(
      z.object({
        id: z.string(),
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

export async function account(
  browser: Browser,
  origin: string,
): Promise<AccountOnBrain> {
  const response = await browser.request(`${origin}/auth/account`);
  expect(response.status).toBe(200);
  return accountSchema.parse(await response.json()).account;
}

/** Registers a passkey for a person, as their browser would. */
export async function addPasskey(
  network: Network,
  issuer: string,
  userId: string,
  id: string,
): Promise<void> {
  const storageDir = network.storageDirs.get(issuer);
  if (!storageDir) throw new Error(`No brain at ${issuer}`);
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

/** An A that says something else about the person, signed as A signs. */
export async function claimOnA(
  network: Network,
  claims: Record<string, unknown>,
): Promise<void> {
  const { privateKey, publicKey } = await generateKeyPair("ES256");
  const jwk = { ...(await exportJWK(publicKey)), kid: "own", alg: "ES256" };
  network.intercept = async (request, answer): Promise<Response> => {
    const path = new URL(request.url).pathname;
    const response = await answer();
    if (path === "/.well-known/jwks.json")
      return Response.json({ keys: [jwk] });
    if (path !== "/token") return response;
    const tokens = z
      .looseObject({ id_token: z.string() })
      .parse(await response.json());
    const idToken = await new SignJWT({
      ...decodeJwt(tokens.id_token),
      ...claims,
    })
      .setProtectedHeader({ alg: "ES256", kid: "own" })
      .sign(privateKey);
    return Response.json({ ...tokens, id_token: idToken });
  };
}

/** Changes the person's own account through the Account page's request. */
export function mutate(
  browser: Browser,
  origin: string,
  body: { action: string } & Record<string, unknown>,
): Promise<Response> {
  return browser.request(`${origin}/auth/account/mutations`, {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify({ ...body, confirmation: body.action }),
  });
}

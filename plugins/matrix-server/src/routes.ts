import type { WebRouteDefinition } from "@brains/sdk/internal/interface-runtime";
import { z } from "@brains/utils/zod";
import { createHash, timingSafeEqual } from "node:crypto";
import type { MatrixFetch } from "./bot-account";

/**
 * The homeserver's paths that people's apps and other servers use, and the
 * only ones forwarded to it. Tuwunel answers more under `/_tuwunel` that is
 * for whoever runs it, such as how many accounts there are.
 */
export const HOMESERVER_PATH_PREFIXES: readonly string[] = [
  "/_matrix",
  // Its OAuth server, which newer apps sign in and manage sessions through.
  "/_tuwunel/oidc",
  // The script and stylesheet of its sign-in pages.
  "/_tuwunel/sso",
];

/**
 * The homeserver holds uploads to its own limit, so this only has to stay
 * above it. A forwarded body is streamed through, not held here; a sign-in,
 * which is read, has a limit of its own.
 */
const FORWARDED_MAX_BODY_BYTES = 128 * 1024 * 1024;

const FORWARDED_METHODS = [
  "GET",
  "HEAD",
  "POST",
  "PUT",
  "DELETE",
  "OPTIONS",
] as const;

/** Headers that describe one hop, not the request, so they are not passed on. */
const HOP_HEADERS = new Set([
  "connection",
  "host",
  "keep-alive",
  "proxy-connection",
  "transfer-encoding",
  "upgrade",
  "content-length",
]);

/** The client API's sign-in, under every version the homeserver answers. */
const LOGIN_PATH = /^\/_matrix\/client\/[^/]+\/login\/?$/;

/** Far more than a sign-in takes. */
const LOGIN_MAX_BYTES = 64 * 1024;

const loginSchema = z.looseObject({
  type: z.string(),
  password: z.unknown().optional(),
});

/** What the homeserver says apps can sign in with. */
const loginFlowsSchema = z.looseObject({
  flows: z.array(z.looseObject({ type: z.string() })),
});

export interface ForwardOptions {
  homeserverUrl: string;
  /** The brain's own bot, the only account with a password. */
  botPassword: () => Promise<string | undefined>;
  fetch?: MatrixFetch;
  /** Told why a request could not reach the homeserver. */
  onUnreachable?: (error: unknown, path: string) => void;
}

/** An answer in Matrix's error shape. */
function matrixError(status: number, errcode: string, error: string): Response {
  return Response.json({ errcode, error }, { status });
}

/**
 * The body of a sign-in from outside, or the answer that refuses it. People
 * have no Matrix password, so one that is not the bot's is a wrong one. The
 * homeserver counts wrong passwords per account and address, and to it all
 * forwarded requests come from the brain's address: a few of them would lock
 * the brain's own bot out.
 */
async function readLogin(
  request: Request,
  botPassword: ForwardOptions["botPassword"],
): Promise<string | Response> {
  const tooLarge = (): Response =>
    matrixError(413, "M_TOO_LARGE", "The sign-in is too large");
  if (Number(request.headers.get("content-length") ?? 0) > LOGIN_MAX_BYTES) {
    return tooLarge();
  }
  const text = await readTextUpTo(request, LOGIN_MAX_BYTES);
  if (text === undefined) return tooLarge();
  const login = loginSchema.safeParse(parseJson(text));
  if (!login.success) {
    return matrixError(400, "M_BAD_JSON", "The sign-in is not valid");
  }
  const { type, password } = login.data;
  if (
    type === "m.login.password" &&
    !(typeof password === "string" && isSame(password, await botPassword()))
  ) {
    return matrixError(
      403,
      "M_FORBIDDEN",
      "There are no Matrix passwords here. Sign in with your brain.",
    );
  }
  // As it was read, so the homeserver cannot read anything else in it.
  return JSON.stringify(login.data);
}

/**
 * The ways to sign in, without the password: only the brain's bot has one,
 * and it does not ask. An app told of it shows people a password field.
 */
async function withoutPasswordFlow(answer: Response): Promise<Response> {
  const text = await answer.text();
  const offered = loginFlowsSchema.safeParse(parseJson(text));
  const body = offered.success
    ? JSON.stringify({
        ...offered.data,
        flows: offered.data.flows.filter(
          ({ type }) => type !== "m.login.password",
        ),
      })
    : text;
  // The body was decoded as it was read.
  const headers = new Headers(answer.headers);
  headers.delete("content-encoding");
  return new Response(body, {
    status: answer.status,
    statusText: answer.statusText,
    headers,
  });
}

/** A request's text, or nothing once it is larger than `maxBytes`: a body
 * need not name its length, and anyone can send a sign-in. */
async function readTextUpTo(
  request: Request,
  maxBytes: number,
): Promise<string | undefined> {
  if (!request.body) return "";
  const chunks: Uint8Array[] = [];
  let read = 0;
  for await (const chunk of request.body) {
    read += chunk.byteLength;
    if (read > maxBytes) return undefined;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    // Not JSON matches no schema it is read with.
    return undefined;
  }
}

function isSame(given: string, kept: string | undefined): boolean {
  const digest = (value: string): Buffer =>
    createHash("sha256").update(value).digest();
  return kept !== undefined && timingSafeEqual(digest(given), digest(kept));
}

/**
 * Pass a request to the homeserver and its answer back, streamed both ways:
 * `/sync` holds a request open and media can be large. Redirects go back to
 * the client unfollowed, since the sign-in flow is a chain of them.
 */
export async function forwardToHomeserver(
  request: Request,
  options: ForwardOptions,
): Promise<Response> {
  const incoming = new URL(request.url);
  const target = `${options.homeserverUrl.replace(/\/+$/, "")}${incoming.pathname}${incoming.search}`;
  const headers = new Headers(
    [...request.headers].filter(([name]) => !HOP_HEADERS.has(name)),
  );
  headers.set("x-forwarded-host", incoming.host);
  headers.set("x-forwarded-proto", incoming.protocol.replace(/:$/, ""));
  const hasBody = request.method !== "GET" && request.method !== "HEAD";
  const isLogin = LOGIN_PATH.test(incoming.pathname);
  const login =
    request.method === "POST" && isLogin
      ? await readLogin(request, options.botPassword)
      : undefined;
  if (login instanceof Response) return login;

  try {
    const response = await (options.fetch ?? fetch)(
      new Request(target, {
        method: request.method,
        headers,
        redirect: "manual",
        ...(hasBody ? { body: login ?? request.body, duplex: "half" } : {}),
      }),
    );
    const answer = new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: new Headers(
        [...response.headers].filter(([name]) => !HOP_HEADERS.has(name)),
      ),
    });
    return request.method === "GET" && isLogin
      ? await withoutPasswordFlow(answer)
      : answer;
  } catch (error) {
    options.onUnreachable?.(error, incoming.pathname);
    // An unreachable homeserver is a gateway failure, in Matrix's error shape.
    return matrixError(502, "M_UNKNOWN", "The homeserver is not reachable");
  }
}

/** The forwarding routes: every method under each homeserver prefix. */
export function forwardingRoutes(
  options: ForwardOptions,
): WebRouteDefinition[] {
  return HOMESERVER_PATH_PREFIXES.flatMap((path) =>
    FORWARDED_METHODS.map((method): WebRouteDefinition => ({
      path,
      method,
      match: "prefix",
      public: true,
      maxBodyBytes: FORWARDED_MAX_BODY_BYTES,
      handler: (request: Request): Promise<Response> =>
        forwardToHomeserver(request, options),
    })),
  );
}

export interface DiscoveryOptions {
  serverName: string;
  publicBaseUrl: string;
}

/**
 * The well-known documents that send federation and clients to the brain's
 * own origin, where the forwarding routes take over. Clients fetch them from
 * other origins, so they are served to any.
 */
export function wellKnownRoutes(
  options: DiscoveryOptions,
): WebRouteDefinition[] {
  const json = (body: unknown): Response =>
    Response.json(body, { headers: { "access-control-allow-origin": "*" } });
  return [
    {
      path: "/.well-known/matrix/server",
      method: "GET",
      public: true,
      handler: (): Response =>
        json({ "m.server": `${options.serverName}:443` }),
    },
    {
      path: "/.well-known/matrix/client",
      method: "GET",
      public: true,
      handler: (): Response =>
        json({
          "m.homeserver": {
            base_url: options.publicBaseUrl.replace(/\/+$/, ""),
          },
        }),
    },
  ];
}

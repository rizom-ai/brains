import { z } from "@brains/utils/zod";
import type { RegisteredOAuthClient } from "./types";

const jsonRequestBodySchema = z.record(z.string(), z.unknown());

export function jsonResponse(
  body: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      ...extraHeaders,
    },
  });
}

export function privateJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

export async function readJsonRequest(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return undefined;
  }
}

export interface HtmlPageOptions {
  /** Sources a form post may land on besides this origin, redirects included. */
  formActionSources?: readonly string[];
}

/**
 * Every auth page refuses framing, so no other site can overlay a click on
 * it. Only the page's own script and stylesheet receive the nonce, and its
 * fonts come embedded in that stylesheet: it asks no other site for anything.
 */
export function htmlResponse(
  render: (nonce: string) => string,
  status = 200,
  options: HtmlPageOptions = {},
): Response {
  const nonce = crypto.randomUUID();
  return new Response(render(nonce), {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Content-Security-Policy": [
        "default-src 'none'",
        "base-uri 'none'",
        "frame-ancestors 'none'",
        ["form-action 'self'", ...(options.formActionSources ?? [])].join(" "),
        "connect-src 'self'",
        `script-src 'nonce-${nonce}'`,
        `style-src 'nonce-${nonce}'`,
        "font-src data:",
        "img-src data:",
      ].join("; "),
    },
  });
}

const HOST_SOURCE = /^https?:\/\/(?:[a-z0-9.-]+|\[[0-9a-f:.]+\])(?::\d+)?$/;
const SCHEME_SOURCE = /^[a-z][a-z0-9+.-]*:$/;
// Browsers never follow a redirect into these, so no flow needs them allowed.
const UNREDIRECTABLE_SCHEMES = new Set(["javascript:", "data:", "blob:"]);

/**
 * The CSP source matching a redirect URI: its origin for HTTP(S), its scheme
 * for an app's custom scheme. Undefined when the value would not read as a
 * single source, so a crafted host can never add a directive.
 */
export function redirectTargetSource(redirectUri: string): string | undefined {
  const url = URL.canParse(redirectUri) ? new URL(redirectUri) : undefined;
  if (!url || UNREDIRECTABLE_SCHEMES.has(url.protocol)) return undefined;
  const source =
    url.protocol === "http:" || url.protocol === "https:"
      ? url.origin
      : url.protocol;
  return HOST_SOURCE.test(source) || SCHEME_SOURCE.test(source)
    ? source
    : undefined;
}

const CORS_MACHINE_ENDPOINTS = new Set([
  "/.well-known/oauth-authorization-server",
  "/.well-known/jwks.json",
  "/.well-known/oauth-protected-resource",
  "/register",
  "/token",
  "/revoke",
]);

const CORS_HEADERS: Readonly<Record<string, string>> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, MCP-Protocol-Version, MCP-Session-Id, Last-Event-ID",
  "Access-Control-Allow-Private-Network": "true",
  "X-Content-Type-Options": "nosniff",
};

export function isCorsMachineEndpoint(path: string): boolean {
  return CORS_MACHINE_ENDPOINTS.has(path);
}

export function withCors(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(CORS_HEADERS)) {
    headers.set(key, value);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export function corsPreflightResponse(): Response {
  return withCors(new Response(null, { status: 204 }));
}

export function oauthErrorResponse(
  error: string,
  description: string,
): Response {
  return jsonResponse(
    {
      error,
      error_description: description,
    },
    400,
  );
}

export async function parseRequestBody(
  request: Request,
): Promise<URLSearchParams> {
  const contentType = request.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    const body = jsonRequestBodySchema.parse(await request.json());
    return new URLSearchParams(
      Object.entries(body).flatMap(([key, value]) =>
        typeof value === "string" ? [[key, value]] : [],
      ),
    );
  }

  if (contentType.includes("form")) {
    return new URLSearchParams(stringEntries(await request.formData()));
  }

  return new URLSearchParams(await request.text());
}

export function stringEntries(form: FormData): [string, string][] {
  return Array.from(form.entries()).flatMap(([key, value]) =>
    typeof value === "string" ? [[key, value]] : [],
  );
}

export function validateClientForTokenRequest(
  client: RegisteredOAuthClient | undefined,
  clientAuth: { clientSecret?: string },
): string | undefined {
  if (!client) return "Unknown client_id";
  if (
    client.client_secret &&
    client.client_secret !== clientAuth.clientSecret
  ) {
    return "Invalid client secret";
  }
  return undefined;
}

export function parseClientAuth(
  request: Request,
  body: URLSearchParams,
): { clientId?: string; clientSecret?: string; error?: string } {
  const authHeader = request.headers.get("authorization");
  if (!authHeader) {
    const clientId = body.get("client_id") ?? undefined;
    const clientSecret = body.get("client_secret") ?? undefined;
    return {
      ...(clientId ? { clientId } : {}),
      ...(clientSecret ? { clientSecret } : {}),
    };
  }

  if (!authHeader.startsWith("Basic ")) {
    return { error: "Unsupported client authentication method" };
  }

  try {
    const decoded = Buffer.from(
      authHeader.slice("Basic ".length),
      "base64",
    ).toString("utf8");
    const separator = decoded.indexOf(":");
    if (separator < 0) {
      return { error: "Invalid Basic client authentication" };
    }

    const clientId = decodeURIComponent(decoded.slice(0, separator));
    const clientSecret = decodeURIComponent(decoded.slice(separator + 1));
    const bodyClientId = body.get("client_id");
    if (bodyClientId && bodyClientId !== clientId) {
      return { error: "Conflicting client_id values" };
    }
    return { clientId, clientSecret };
  } catch {
    // decodeURIComponent raises on a malformed credential. Treating any
    // unparseable header as invalid is the safe direction for auth.
    return { error: "Invalid Basic client authentication" };
  }
}

const RETURN_TO_BASE = "https://brains.invalid";
// Browsers read a backslash as a slash and drop tabs and newlines, so either
// can turn a path into another host.
const RETURN_TO_FORBIDDEN = /[\\\p{Cc}]/u;

/**
 * Reduce a return target to a path on this origin: the normalized
 * path, query and hash, or "/" when the value could lead anywhere else.
 */
export function safeRelativeReturnTo(value: string | null): string {
  if (
    !value ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    RETURN_TO_FORBIDDEN.test(value)
  ) {
    return "/";
  }

  const url = URL.canParse(value, RETURN_TO_BASE)
    ? new URL(value, RETURN_TO_BASE)
    : undefined;
  if (url?.origin !== RETURN_TO_BASE || url.pathname.startsWith("//")) {
    return "/";
  }
  return `${url.pathname}${url.search}${url.hash}`;
}

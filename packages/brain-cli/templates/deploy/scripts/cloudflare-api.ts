/**
 * The one way deployment code talks to the Cloudflare API. Every request
 * names its own failure, refuses redirects, gives up after a timeout and
 * accepts only Cloudflare's `success: true` envelope. Errors carry the
 * messages Cloudflare reports, never the raw body. Copied verbatim into
 * generated projects, so dependency-free: callers validate the result.
 */
import type { FetchJson } from "./hetzner-api";

export const CLOUDFLARE_API = "https://api.cloudflare.com/client/v4";

export interface CloudflareConnection {
  /** Omitted only for public endpoints, such as the published address ranges. */
  token?: string;
  fetch?: FetchJson;
}

export interface CloudflareCall {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  /** Sent as JSON. */
  body?: unknown;
  /** What failed, as the operator should read it: "Cloudflare DNS lookup failed". */
  failure: string;
  /** Defaults to 10 seconds. */
  timeoutMs?: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Cloudflare's own explanations, which hold no request data. */
function reported(payload: Record<string, unknown>): string[] {
  return ["errors", "messages"].flatMap((key) => {
    const entries = payload[key];
    return Array.isArray(entries)
      ? entries.flatMap((entry: unknown) =>
          isRecord(entry) &&
          typeof entry["message"] === "string" &&
          entry["message"]
            ? [entry["message"]]
            : [],
        )
      : [];
  });
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    // Reported as an invalid response by the caller; the body is never echoed.
    return undefined;
  }
}

/** The `result` of a successful request, unvalidated. */
export async function cloudflareRequest(
  connection: CloudflareConnection,
  path: string,
  call: CloudflareCall,
): Promise<unknown> {
  if (/^[a-z][a-z0-9+.-]*:/i.test(path) || path.startsWith("//"))
    throw new Error("Cloudflare requests take an API path, not a URL");
  const request = connection.fetch ?? fetch;
  const headers: Record<string, string> = {
    ...(connection.token === undefined
      ? {}
      : { Authorization: `Bearer ${connection.token}` }),
    ...(call.body === undefined ? {} : { "Content-Type": "application/json" }),
  };
  const response = await request(
    `${CLOUDFLARE_API}/${path.replace(/^\/+/, "")}`,
    {
      method: call.method ?? "GET",
      // A public request carries no headers at all, so nothing can leak.
      ...(Object.keys(headers).length ? { headers } : {}),
      redirect: "error",
      signal: AbortSignal.timeout(call.timeoutMs ?? 10_000),
      ...(call.body === undefined ? {} : { body: JSON.stringify(call.body) }),
    },
  ).catch((error: unknown) => {
    throw new Error(`${call.failure}: no response`, { cause: error });
  });
  const text = await response.text();
  if (!text)
    throw new Error(`${call.failure} (${response.status}): empty response`);
  const payload = parseJson(text);
  if (!isRecord(payload))
    throw new Error(
      `${call.failure} (${response.status}): invalid JSON response`,
    );
  if (!response.ok || payload["success"] !== true) {
    const messages = reported(payload);
    throw new Error(
      `${call.failure} (${response.status})${messages.length ? `: ${messages.join("; ")}` : ""}`,
    );
  }
  return payload["result"];
}

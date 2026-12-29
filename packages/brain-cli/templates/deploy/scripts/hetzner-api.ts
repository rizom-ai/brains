/**
 * The one way deployment code talks to the Hetzner Cloud API. Every request
 * names its own failure, refuses redirects, gives up after a timeout and
 * checks the status before anything reads the payload. Copied verbatim into
 * generated projects, so dependency-free: callers validate the payload.
 */

export const HETZNER_API = "https://api.hetzner.cloud/v1";

/** The part of `fetch` deployment code uses. */
export type FetchJson = (url: string, init?: RequestInit) => Promise<Response>;

export interface HetznerConnection {
  token: string;
  fetch?: FetchJson;
}

export interface HetznerCall {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  /** Sent as JSON. */
  body?: unknown;
  /** What failed, as the operator should read it: "Hetzner server lookup failed". */
  failure: string;
  /** Advice appended to a failed status, such as what to check before retrying. */
  hint?: string;
  /** Defaults to 10 seconds. */
  timeoutMs?: number;
  /** An empty successful body reads as undefined instead of failing. */
  allowEmpty?: boolean;
  /** A 404 whose error code is `not_found` reads as undefined instead of failing. */
  allowNotFound?: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parse(text: string, failure: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    // Never echo the body: an error page can carry request details.
    throw new Error(`${failure}: invalid JSON response`);
  }
}

/** The payload of a successful request, unvalidated. */
export async function hetznerRequest(
  connection: HetznerConnection,
  path: string,
  call: HetznerCall,
): Promise<unknown> {
  if (/^[a-z][a-z0-9+.-]*:/i.test(path) || path.startsWith("//"))
    throw new Error("Hetzner requests take an API path, not a URL");
  const request = connection.fetch ?? fetch;
  const response = await request(`${HETZNER_API}/${path.replace(/^\/+/, "")}`, {
    method: call.method ?? "GET",
    headers: {
      Authorization: `Bearer ${connection.token}`,
      ...(call.body === undefined
        ? {}
        : { "Content-Type": "application/json" }),
    },
    redirect: "error",
    signal: AbortSignal.timeout(call.timeoutMs ?? 10_000),
    ...(call.body === undefined ? {} : { body: JSON.stringify(call.body) }),
  }).catch((error: unknown) => {
    throw new Error(`${call.failure}: no response`, { cause: error });
  });
  const text = await response.text();
  if (response.status === 404 && call.allowNotFound) {
    const payload = text ? parse(text, call.failure) : undefined;
    const error = isRecord(payload) ? payload["error"] : undefined;
    if (isRecord(error) && error["code"] === "not_found") return undefined;
  }
  if (!response.ok)
    throw new Error(
      `${call.failure} (${response.status})${call.hint ? `. ${call.hint}` : ""}`,
    );
  if (!text) {
    if (call.allowEmpty) return undefined;
    throw new Error(`${call.failure}: empty response`);
  }
  return parse(text, call.failure);
}

export interface HetznerWait<T> {
  /** Reads the resource's current state again. */
  next: () => Promise<T>;
  /** Whether the state is final. Throws if it can never become ready. */
  ready: (state: T) => boolean;
  /** Epoch milliseconds after which no state is accepted. */
  until: number;
  /** What the operator reads when the deadline passes. */
  expired: (state: T) => string;
  intervalMs: number;
  onWait?: (state: T) => void;
}

/**
 * Waits for a Hetzner resource (a server, an action) to settle. The deadline
 * is checked before each state is judged, so nothing past it is accepted.
 */
export async function waitForHetzner<T>(
  state: T,
  wait: HetznerWait<T>,
): Promise<T> {
  if (Date.now() >= wait.until) throw new Error(wait.expired(state));
  if (wait.ready(state)) return state;
  wait.onWait?.(state);
  await new Promise((resolve) => setTimeout(resolve, wait.intervalMs));
  return waitForHetzner(await wait.next(), wait);
}

import { promises as dns } from "node:dns";
import { isIP } from "node:net";
import type { FetchLike } from "./fetch-like";

export type ResolveHostname = (hostname: string) => Promise<string[]>;

export class UnsafePublicResourceError extends Error {}

/**
 * A fetch to an untrusted URL. It takes a URL, never a `Request`: what is
 * sent is the URL and `init`, so a Request's method, headers, body and
 * signal would be dropped. Pass its URL and an init instead.
 */
export type GuardedFetch = (
  input: string | URL,
  init?: RequestInit,
) => Promise<Response>;

/** A guarded fetch was given something other than a URL string or URL. */
function guardedInput(input: unknown): string | URL {
  if (typeof input === "string" || input instanceof URL) return input;
  throw new TypeError(
    "A guarded public fetch takes a URL string or URL, not a Request: pass the request's URL and an init",
  );
}

/** The response was, or declared it would be, over `maxResponseBytes`. */
export class PublicResponseTooLargeError extends UnsafePublicResourceError {}

export interface SafePublicFetchOptions {
  fetchFn?: FetchLike | undefined;
  resolveHostname?: ResolveHostname | undefined;
  timeoutMs: number;
  maxResponseBytes: number;
  maxRedirects: number;
}

const redirectStatuses = new Set([301, 302, 303, 307, 308]);
const credentialHeaders = ["authorization", "cookie", "proxy-authorization"];

const defaultResolveHostname: ResolveHostname = async (hostname) => {
  // Looked up on the module when asked, so a process that answers some hosts
  // itself, as an eval answers its peers, can answer their names too.
  const results = await dns.lookup(hostname, { all: true, verbatim: true });
  return results.map((result) => result.address);
};

function isPublicIpv4(address: string): boolean {
  const parts = address.split(".").map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part))) {
    return false;
  }
  const [a = -1, b = -1, c = -1] = parts;
  if (a <= 0 || a >= 224) return false;
  if (a === 10 || a === 127) return false;
  if (a === 100 && b >= 64 && b <= 127) return false;
  if (a === 169 && b === 254) return false;
  if (a === 172 && b >= 16 && b <= 31) return false;
  if (a === 192 && b === 168) return false;
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return false;
  if (a === 198 && (b === 18 || b === 19)) return false;
  if (a === 198 && b === 51 && c === 100) return false;
  if (a === 203 && b === 0 && c === 113) return false;
  return true;
}

function parseIpv6Groups(address: string): number[] | undefined {
  const normalized = address.toLowerCase().split("%")[0] ?? "";
  const compression = normalized.split("::");
  if (compression.length > 2) return undefined;

  const parseSide = (side: string): number[] | undefined => {
    if (side.length === 0) return [];
    const raw = side.split(":");
    const groups: number[] = [];
    for (const segment of raw) {
      if (segment.includes(".")) {
        const parts = segment.split(".").map(Number);
        if (
          parts.length !== 4 ||
          parts.some(
            (part) => !Number.isInteger(part) || part < 0 || part > 255,
          )
        ) {
          return undefined;
        }
        groups.push((parts[0] ?? 0) * 256 + (parts[1] ?? 0));
        groups.push((parts[2] ?? 0) * 256 + (parts[3] ?? 0));
        continue;
      }
      if (!/^[0-9a-f]{1,4}$/.test(segment)) return undefined;
      groups.push(Number.parseInt(segment, 16));
    }
    return groups;
  };

  const left = parseSide(compression[0] ?? "");
  const right = parseSide(compression[1] ?? "");
  if (!left || !right) return undefined;
  if (compression.length === 1) {
    return left.length === 8 ? left : undefined;
  }
  const omitted = 8 - left.length - right.length;
  if (omitted < 1) return undefined;
  return [...left, ...Array.from({ length: omitted }, () => 0), ...right];
}

function ipv6Value(address: string): bigint | undefined {
  const groups = parseIpv6Groups(address);
  if (!groups) return undefined;
  return groups.reduce((value, group) => (value << 16n) + BigInt(group), 0n);
}

function isPublicIpv6(address: string): boolean {
  const value = ipv6Value(address);
  if (value === undefined || value <= 1n) return false;

  // IPv4-mapped IPv6 addresses inherit the embedded IPv4 classification.
  if (value >> 32n === 0xffffn) {
    const ipv4 = Number(value & 0xffff_ffffn);
    return isPublicIpv4(
      [
        (ipv4 >>> 24) & 255,
        (ipv4 >>> 16) & 255,
        (ipv4 >>> 8) & 255,
        ipv4 & 255,
      ].join("."),
    );
  }

  // Public global unicast is 2000::/3. Reject special-purpose ranges inside
  // it that can tunnel or encode non-public destinations.
  if (value >> 125n !== 1n) return false;
  const top16 = value >> 112n;
  const top28 = value >> 100n;
  const top32 = value >> 96n;
  const top48 = value >> 80n;
  if (top16 === 0x2002n) return false; // 6to4
  if (top32 === 0x2001_0000n) return false; // Teredo
  if (top32 === 0x2001_0db8n) return false; // documentation
  if (top48 === 0x2001_0000_0002n) return false; // benchmarking
  if (top28 === 0x200_1001n || top28 === 0x200_1002n) return false; // ORCHID
  return true;
}

export function isPublicIpAddress(address: string): boolean {
  const version = isIP(address);
  if (version === 4) return isPublicIpv4(address);
  if (version === 6) return isPublicIpv6(address);
  return false;
}

export async function assertSafePublicHttpsUrl(
  input: string | URL,
  resolveHostname: ResolveHostname = defaultResolveHostname,
): Promise<URL> {
  return (await checkPublicHttpsUrl(input, resolveHostname)).url;
}

/** The URL, its bare hostname, and the public addresses it names right now. */
export interface CheckedPublicUrl {
  readonly url: URL;
  readonly hostname: string;
  readonly addresses: readonly [string, ...string[]];
}

/**
 * Check an untrusted URL as it is about to be fetched: HTTPS, no credentials,
 * not a local name, and every address its host names right now public. A
 * host with no address, or with any address that is not public, is refused,
 * since a later lookup or a client's fallback could pick any of them.
 */
export async function checkPublicHttpsUrl(
  input: string | URL,
  resolveHostname: ResolveHostname = defaultResolveHostname,
): Promise<CheckedPublicUrl> {
  const url = input instanceof URL ? new URL(input) : new URL(input);
  if (url.protocol !== "https:") {
    throw new UnsafePublicResourceError(
      `Discovery endpoint must use HTTPS: ${url.toString()}`,
    );
  }
  if (url.username || url.password) {
    throw new UnsafePublicResourceError(
      "Discovery endpoint must not contain credentials",
    );
  }

  // A URL writes an IPv6 literal in brackets; the address is what is inside.
  const hostname = url.hostname.toLowerCase().replace(/^\[(.*)\]$/, "$1");
  if (hostname === "localhost" || hostname.endsWith(".localhost")) {
    throw new UnsafePublicResourceError(
      `Discovery endpoint is non-public: ${hostname}`,
    );
  }

  const addresses = isIP(hostname)
    ? [hostname]
    : await resolveHostname(hostname);
  const [first, ...rest] = addresses;
  if (first === undefined) {
    throw new UnsafePublicResourceError(
      `Discovery endpoint hostname did not resolve: ${hostname}`,
    );
  }
  const unsafe = addresses.find((address) => !isPublicIpAddress(address));
  if (unsafe) {
    throw new UnsafePublicResourceError(
      `Discovery endpoint resolved to a non-public address: ${unsafe}`,
    );
  }
  return { url, hostname, addresses: [first, ...rest] };
}

export interface PinnedPublicFetchOptions {
  fetchFn?: FetchLike | undefined;
  resolveHostname?: ResolveHostname | undefined;
}

/**
 * A request to an untrusted HTTPS URL that connects only to an address it has
 * just checked public. Checking a host and then letting fetch look it up again
 * would reach whatever a second answer names, so a host whose DNS answer
 * changes in between (DNS rebinding) could point the request inside. This
 * looks the host up once per request, checks every address it names, and
 * connects to the first by address, keeping the name for the Host header and
 * for the TLS server name the certificate is verified against.
 *
 * The response comes back as it arrives, its body unread, so a stream stays a
 * stream; the caller bounds it. A redirect is handed back, never followed.
 */
export function createPinnedPublicFetch(
  options: PinnedPublicFetchOptions = {},
): GuardedFetch {
  const fetchFn = options.fetchFn ?? fetch;
  const resolveHostname = options.resolveHostname ?? defaultResolveHostname;

  return async (input, init = {}) => {
    const checked = await checkPublicHttpsUrl(
      guardedInput(input),
      resolveHostname,
    );
    return connectToChecked(
      checked,
      { ...init, redirect: unfollowed(init) },
      fetchFn,
    );
  };
}

/**
 * Send a request to the address a URL was just checked at, never to a fresh
 * lookup of its name. The first address is the one connected to: every one
 * was checked public, and the resolver's order (the system's, with
 * `verbatim`) is its preference among them. The name stays in the Host
 * header and is the TLS server name, so the certificate is verified against
 * the name, not the address. A URL that names an address is sent as it is.
 * Nothing is followed here: `init.redirect` is the caller's.
 */
export function connectToChecked(
  checked: CheckedPublicUrl,
  init: RequestInit = {},
  fetchFn: FetchLike = fetch,
): Promise<Response> {
  if (isIP(checked.hostname)) return fetchFn(checked.url, init);
  const [address] = checked.addresses;
  const pinned = new URL(checked.url);
  pinned.hostname = isIP(address) === 6 ? `[${address}]` : address;
  const headers = new Headers(init.headers);
  headers.set("host", checked.url.host);
  const pinnedInit: BunFetchRequestInit = {
    ...init,
    headers,
    tls: { serverName: checked.hostname },
  };
  return fetchFn(pinned, pinnedInit);
}

/**
 * The URL a request is for, by name. One `connectToChecked` sent to an
 * address names its host in the Host header; for whatever answers such a
 * request in process, such as the eval network or a test's fake server.
 */
export function requestedUrl(
  input: string | URL | Request,
  init?: RequestInit,
): URL {
  const url = new URL(input instanceof Request ? input.url : input);
  const headers = new Headers(
    init?.headers ?? (input instanceof Request ? input.headers : undefined),
  );
  const host = headers.get("host");
  if (host && isIP(url.hostname.replace(/^\[(.*)\]$/, "$1"))) url.host = host;
  return url;
}

/** A redirect from a checked address could point anywhere: hand it back or refuse it. */
function unfollowed(init: RequestInit): RequestRedirect {
  return init.redirect === "error" ? "error" : "manual";
}

async function readBoundedBody(
  response: Response,
  maxResponseBytes: number,
): Promise<ArrayBuffer> {
  const contentLength = Number(response.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > maxResponseBytes) {
    await response.body?.cancel();
    throw new PublicResponseTooLargeError(
      `Discovery response exceeds ${String(maxResponseBytes)} bytes`,
    );
  }
  if (!response.body) return new ArrayBuffer(0);

  const chunks: Uint8Array[] = [];
  let total = 0;
  for await (const chunk of response.body) {
    total += chunk.byteLength;
    if (total > maxResponseBytes) {
      throw new PublicResponseTooLargeError(
        `Discovery response exceeds ${String(maxResponseBytes)} bytes`,
      );
    }
    chunks.push(chunk);
  }

  const buffer = new ArrayBuffer(total);
  const body = new Uint8Array(buffer);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return buffer;
}

/**
 * Another server's answer as JSON, read up to `maxBytes`: nothing when it is
 * longer, stops halfway or is no JSON.
 */
export async function readBoundedJson(
  response: Response,
  maxBytes: number,
): Promise<unknown> {
  try {
    const body = await readBoundedBody(response, maxBytes);
    return JSON.parse(new TextDecoder().decode(body));
  } catch {
    return undefined;
  }
}

/**
 * Candidate-controlled, credential-free fetch with redirect and body caps.
 * Every hop is checked as it is fetched and sent to the address it was
 * checked at (`connectToChecked`), so a host whose DNS answer changes
 * between the check and the connection never reaches a private address.
 */
export function createSafePublicFetch(
  options: SafePublicFetchOptions,
): GuardedFetch {
  const fetchFn = options.fetchFn ?? fetch;
  const resolveHostname = options.resolveHostname ?? defaultResolveHostname;

  /** One hop per step; every destination is re-checked before it is fetched. */
  const followFrom = async (
    current: CheckedPublicUrl,
    headers: Headers,
    init: RequestInit,
    redirects: number,
  ): Promise<Response> => {
    const timeoutSignal = AbortSignal.timeout(options.timeoutMs);
    const signal = init.signal
      ? AbortSignal.any([init.signal, timeoutSignal])
      : timeoutSignal;
    const response = await connectToChecked(
      current,
      { ...init, credentials: "omit", headers, redirect: "manual", signal },
      fetchFn,
    );

    if (redirectStatuses.has(response.status)) {
      if (redirects >= options.maxRedirects) {
        throw new UnsafePublicResourceError(
          "Discovery response exceeded redirect limit",
        );
      }
      const location = response.headers.get("location");
      await response.body?.cancel();
      if (!location) {
        throw new UnsafePublicResourceError(
          "Discovery redirect has no location",
        );
      }
      // Relative to the name the hop was sent to, not the address.
      const next = await checkPublicHttpsUrl(
        new URL(location, current.url),
        resolveHostname,
      );
      return followFrom(next, headers, init, redirects + 1);
    }

    const body = await readBoundedBody(response, options.maxResponseBytes);
    return new Response(body, {
      status: response.status,
      statusText: response.statusText,
      headers: response.headers,
    });
  };

  return async (input, init = {}) => {
    const current = await checkPublicHttpsUrl(
      guardedInput(input),
      resolveHostname,
    );
    const headers = new Headers(init.headers);
    for (const name of credentialHeaders) headers.delete(name);
    return followFrom(current, headers, init, 0);
  };
}

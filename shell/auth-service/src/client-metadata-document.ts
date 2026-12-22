import { lookup } from "node:dns/promises";
import { z } from "@brains/utils/zod";
import { applicationTypeRedirectRefusal } from "./redirect-uri";
import type { RegisteredOAuthClient } from "./types";
import {
  checkPublicHttpsUrl,
  connectToChecked,
  UnsafePublicResourceError,
  type CheckedPublicUrl,
} from "@brains/utils/safe-public-fetch";
import { isLocalHostname, type ResolvedAddress } from "./public-destination";

const MAX_DOCUMENT_BYTES = 5 * 1024;
const MAX_REDIRECTS = 3;
const REQUEST_TIMEOUT_MS = 5_000;

export type { ResolvedAddress } from "./public-destination";

export type ClientMetadataFetch = (
  input: string | URL | Request,
  init?: RequestInit,
) => Promise<Response>;

export interface ClientMetadataDocumentResolverOptions {
  fetch?: ClientMetadataFetch;
  resolveAddresses?: (hostname: string) => Promise<ResolvedAddress[]>;
  now?: () => number;
}

interface CachedClientMetadata {
  client: RegisteredOAuthClient;
  expiresAt: number;
}

const clientMetadataDocumentSchema = z
  .looseObject({
    client_id: z.string(),
    client_name: z.string().min(1),
    redirect_uris: z.array(z.url()).min(1),
    application_type: z.enum(["native", "web"]).optional(),
    // The singular field is the client's preference; the plural field, when
    // present, lists every method it can use. This server's token endpoint
    // takes none for these clients, so a client is accepted when it can use
    // none (see authenticatesWithNone) and is registered as a public client.
    token_endpoint_auth_method: z.string().optional(),
    token_endpoint_auth_methods_supported: z.array(z.string()).optional(),
    // RFC 7591: grant_types states what the client may use, not what this
    // server must support. Claude's own metadata document lists
    // "urn:ietf:params:oauth:grant-type:jwt-bearer" alongside the two grants it
    // actually uses here. Rejecting the whole document over an entry that is
    // never exercised locks out the client, so unsupported grants are dropped
    // and authorization_code is required to survive the filter.
    grant_types: z
      .array(z.string())
      .default(["authorization_code", "refresh_token"])
      .transform((grantTypes) =>
        grantTypes.filter(
          (grantType): grantType is "authorization_code" | "refresh_token" =>
            grantType === "authorization_code" || grantType === "refresh_token",
        ),
      )
      .refine((grantTypes) => grantTypes.includes("authorization_code"), {
        message: "grant_types must include authorization_code",
      }),
    response_types: z.array(z.literal("code")).default(["code"]),
    scope: z.string().optional(),
    client_uri: z.url().optional(),
    logo_uri: z.url().optional(),
    contacts: z.array(z.string()).optional(),
    client_secret: z.never().optional(),
    client_secret_expires_at: z.never().optional(),
  })
  .transform((metadata): RegisteredOAuthClient => ({
    client_id: metadata.client_id,
    client_id_issued_at: Math.floor(Date.now() / 1000),
    client_name: metadata.client_name,
    redirect_uris: metadata.redirect_uris,
    token_endpoint_auth_method: "none",
    grant_types: metadata.grant_types,
    response_types: metadata.response_types,
    ...(metadata.application_type
      ? { application_type: metadata.application_type }
      : {}),
    ...(metadata.scope ? { scope: metadata.scope } : {}),
    ...(metadata.client_uri ? { client_uri: metadata.client_uri } : {}),
    ...(metadata.logo_uri ? { logo_uri: metadata.logo_uri } : {}),
    ...(metadata.contacts ? { contacts: metadata.contacts } : {}),
  }));

export class ClientMetadataDocumentResolver {
  private readonly fetchDocument: ClientMetadataFetch;
  private readonly resolveAddresses: (
    hostname: string,
  ) => Promise<ResolvedAddress[]>;
  private readonly now: () => number;
  private readonly cache = new Map<string, CachedClientMetadata>();

  constructor(options: ClientMetadataDocumentResolverOptions = {}) {
    this.fetchDocument =
      options.fetch ??
      ((input, init): Promise<Response> => globalThis.fetch(input, init));
    this.resolveAddresses =
      options.resolveAddresses ??
      (async (hostname): Promise<ResolvedAddress[]> =>
        lookup(hostname, { all: true, verbatim: true }));
    this.now = options.now ?? Date.now;
  }

  async resolve(clientId: string): Promise<RegisteredOAuthClient> {
    const cached = this.cache.get(clientId);
    if (cached && cached.expiresAt > this.now()) return cached.client;
    this.cache.delete(clientId);

    let url = parseClientIdUrl(clientId);
    let response: Response | undefined;
    const signal = AbortSignal.timeout(REQUEST_TIMEOUT_MS);

    try {
      for (
        let redirectCount = 0;
        redirectCount <= MAX_REDIRECTS;
        redirectCount += 1
      ) {
        // Sent to the address the check found, never to a fresh lookup.
        response = await connectToChecked(
          await this.checkPublicDestination(url),
          {
            method: "GET",
            headers: { accept: "application/json, application/*+json" },
            redirect: "manual",
            signal,
          },
          this.fetchDocument,
        );

        if (!isRedirect(response.status)) break;
        if (redirectCount === MAX_REDIRECTS) {
          throw new ClientMetadataDocumentError(
            "Client metadata document redirected too many times",
          );
        }
        const location = response.headers.get("location");
        if (!location) {
          throw new ClientMetadataDocumentError(
            "Client metadata document redirect is missing Location",
          );
        }
        url = parseClientIdUrl(new URL(location, url).toString());
      }
    } catch (error) {
      if (error instanceof ClientMetadataDocumentError) throw error;
      throw new ClientMetadataDocumentError(
        error instanceof Error && error.name === "AbortError"
          ? "Client metadata document request timed out"
          : "Failed to fetch client metadata document",
      );
    }

    if (!response?.ok) {
      throw new ClientMetadataDocumentError(
        `Client metadata document returned HTTP ${response?.status ?? 0}`,
      );
    }
    assertJsonContentType(response.headers.get("content-type"));

    let documentText: string;
    try {
      documentText = await readLimitedBody(response, MAX_DOCUMENT_BYTES);
    } catch (error) {
      if (error instanceof ClientMetadataDocumentError) throw error;
      throw new ClientMetadataDocumentError(
        error instanceof Error && error.name === "AbortError"
          ? "Client metadata document request timed out"
          : "Failed to read client metadata document",
      );
    }

    let document: unknown;
    try {
      document = JSON.parse(documentText);
    } catch {
      throw new ClientMetadataDocumentError(
        "Client metadata document must contain valid JSON",
      );
    }

    if (!authenticatesWithNone(document)) {
      throw new ClientMetadataDocumentError(
        "Client metadata documents currently support public clients using token_endpoint_auth_method none",
      );
    }
    const parsed = clientMetadataDocumentSchema.safeParse(document);
    if (!parsed.success) {
      throw new ClientMetadataDocumentError(
        `Invalid client metadata document: ${parsed.error.message}`,
      );
    }
    if (parsed.data.client_id !== clientId) {
      throw new ClientMetadataDocumentError(
        "Client metadata document client_id must exactly match its URL",
      );
    }
    const redirectRefusal = applicationTypeRedirectRefusal(parsed.data);
    if (redirectRefusal) throw new ClientMetadataDocumentError(redirectRefusal);

    const cacheLifetime = getCacheLifetimeMs(response.headers, this.now());
    if (cacheLifetime > 0) {
      this.cache.set(clientId, {
        client: parsed.data,
        expiresAt: this.now() + cacheLifetime,
      });
    }
    return parsed.data;
  }

  private async checkPublicDestination(url: URL): Promise<CheckedPublicUrl> {
    try {
      return await checkPublicHttpsUrl(url, async (hostname) =>
        (await this.resolveAddresses(hostname)).map(({ address }) => address),
      );
    } catch (error) {
      if (!(error instanceof UnsafePublicResourceError)) throw error;
      throw new ClientMetadataDocumentError(
        isLocalHostname(url.hostname)
          ? "Client metadata document URL must use a public host"
          : "Client metadata document resolved to a non-public network address",
      );
    }
  }
}

export function isClientMetadataDocumentId(clientId: string): boolean {
  try {
    return new URL(clientId).protocol === "https:";
  } catch {
    return false;
  }
}

function parseClientIdUrl(clientId: string): URL {
  let url: URL;
  try {
    url = new URL(clientId);
  } catch {
    throw new ClientMetadataDocumentError(
      "Client metadata document client_id must be a valid HTTPS URL",
    );
  }

  const rawPath = rawUrlPath(clientId);
  if (
    url.protocol !== "https:" ||
    rawPath === "" ||
    rawPath === "/" ||
    url.username !== "" ||
    url.password !== "" ||
    url.hash !== "" ||
    hasDotPathSegment(rawPath)
  ) {
    throw new ClientMetadataDocumentError(
      "Client metadata document client_id must be an HTTPS URL with a non-root path, no credentials, dot segments, or fragment",
    );
  }
  return url;
}

function rawUrlPath(value: string): string {
  const authorityStart = value.indexOf("//");
  const pathStart = value.indexOf("/", authorityStart + 2);
  if (pathStart === -1) return "";
  return value.slice(pathStart).split(/[?#]/u, 1)[0] ?? "";
}

function hasDotPathSegment(path: string): boolean {
  return path.split("/").some((segment) => {
    try {
      const decoded = decodeURIComponent(segment);
      return decoded === "." || decoded === "..";
    } catch {
      return true;
    }
  });
}

function isRedirect(status: number): boolean {
  return [301, 302, 303, 307, 308].includes(status);
}

function assertJsonContentType(contentType: string | null): void {
  const mediaType = contentType?.split(";", 1)[0]?.trim().toLowerCase();
  if (
    mediaType !== "application/json" &&
    !/^application\/[a-z0-9!#$&^_.+-]+\+json$/u.test(mediaType ?? "")
  ) {
    throw new ClientMetadataDocumentError(
      "Client metadata document must use a JSON content type",
    );
  }
}

async function readLimitedBody(
  response: Response,
  maximumBytes: number,
): Promise<string> {
  const contentLength = Number(response.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > maximumBytes) {
    throw new ClientMetadataDocumentError(
      `Client metadata document exceeds ${maximumBytes} bytes`,
    );
  }

  const body = response.body;
  if (body === null) return "";
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  let readResult = await reader.read();
  while (!readResult.done) {
    size += readResult.value.byteLength;
    if (size > maximumBytes) {
      await reader.cancel();
      throw new ClientMetadataDocumentError(
        `Client metadata document exceeds ${maximumBytes} bytes`,
      );
    }
    chunks.push(readResult.value);
    readResult = await reader.read();
  }
  return Buffer.concat(chunks).toString("utf8");
}

function getCacheLifetimeMs(headers: Headers, now: number): number {
  const cacheControl = headers.get("cache-control")?.toLowerCase() ?? "";
  if (/\b(?:no-cache|no-store)\b/u.test(cacheControl)) return 0;
  const maxAge = cacheControl.match(/(?:^|,)\s*max-age=(\d+)/u)?.[1];
  const ageSeconds = Number(headers.get("age") ?? 0);
  if (maxAge) {
    return Math.max(
      0,
      (Number(maxAge) - (Number.isFinite(ageSeconds) ? ageSeconds : 0)) * 1_000,
    );
  }

  const expires = headers.get("expires");
  if (!expires) return 0;
  const expiresAt = Date.parse(expires);
  return Number.isFinite(expiresAt) ? Math.max(0, expiresAt - now) : 0;
}

function authenticatesWithNone(document: unknown): boolean {
  if (!document || typeof document !== "object") return true;
  const supported = Reflect.get(
    document,
    "token_endpoint_auth_methods_supported",
  );
  if (Array.isArray(supported)) return supported.includes("none");
  const preferred = Reflect.get(document, "token_endpoint_auth_method");
  return typeof preferred !== "string" || preferred === "none";
}

export class ClientMetadataDocumentError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ClientMetadataDocumentError";
  }
}

import {
  createPrivateKey,
  createPublicKey,
  createHash,
  sign as nodeSign,
  verify as nodeVerify,
  type JsonWebKey,
  type KeyObject,
} from "node:crypto";
import { getErrorMessage } from "@brains/utils/error";
import type { FetchLike } from "@brains/utils/fetch-like";
import {
  createSafePublicFetch,
  type ResolveHostname,
  type GuardedFetch,
} from "@brains/utils/safe-public-fetch";

const SIGNATURE_LABEL = "sig1";
const COVERED_COMPONENTS = [
  "@method",
  "@target-uri",
  "host",
  "date",
  "content-digest",
] as const;
const DEFAULT_FRESHNESS_WINDOW_MS = 60_000;
const DEFAULT_JWKS_TTL_MS = 60 * 60 * 1000;
const DEFAULT_JWKS_TIMEOUT_MS = 5_000;
/** Short, so a key a signer just published is found soon after. */
const JWKS_REFETCH_INTERVAL_MS = 10_000;
/** A key set is a few hundred bytes per key; this leaves room for rotation. */
const DEFAULT_JWKS_MAX_BYTES = 64 * 1024;
const DEFAULT_JWKS_MAX_ENTRIES = 256;
/** Signatures remembered at once; each is a few hundred bytes. */
const DEFAULT_REPLAY_MAX_ENTRIES = 10_000;
const JWKS_MAX_REDIRECTS = 3;

export type HeaderBag = Headers | Record<string, string>;
export type BodyBytes = string | Uint8Array | ArrayBuffer | null | undefined;
export type SigningKey = KeyObject | JsonWebKey;

export interface HttpSignatureRequest {
  method: string;
  url: string | URL;
  headers: HeaderBag;
  body?: BodyBytes;
}

export interface SignRequestOptions {
  now?: Date;
}

export interface VerifyRequestOptions {
  now?: Date;
  freshnessWindowMs?: number;
  /** Refuses a signature this verifier has already accepted. */
  replayGuard?: SignatureReplayGuard;
}

export interface VerifiedSignature {
  keyId: string;
  domain: string;
  keyFingerprint: string;
}

/**
 * A key id names a URL its sender chose, so the key set is only ever fetched
 * from a public address: each hop is checked before it is requested, and the
 * wait and the answer's size are both capped.
 */
export interface JwksResolverOptions {
  /** The transport under those checks; the global fetch when unset. */
  fetch?: FetchLike | undefined;
  /** How a host name becomes addresses; DNS when unset. */
  resolveHostname?: ResolveHostname | undefined;
  ttlMs?: number | undefined;
  timeoutMs?: number | undefined;
  maxResponseBytes?: number | undefined;
  /** How many key sets are kept; the oldest is dropped past it. */
  maxEntries?: number | undefined;
  /** The clock; the system's when unset. */
  now?: (() => number) | undefined;
}

interface JwksDocument {
  keys?: JsonWebKey[];
}

/**
 * Every JsonWebKey member is optional, so any non-array object satisfies the
 * type — this check is what makes the narrowing honest rather than asserted.
 * Whether the key is *usable* is decided later by createPublicKey.
 */
function isJsonWebKey(value: unknown): value is JsonWebKey {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseJwksDocument(value: unknown, jwksUrl: string): JwksDocument {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new HttpSignatureVerificationError(
      `JWKS at ${jwksUrl} is not a JSON object`,
    );
  }
  if (!("keys" in value) || value.keys === undefined) return {};

  const keys: unknown = value.keys;
  if (!Array.isArray(keys) || !keys.every(isJsonWebKey)) {
    throw new HttpSignatureVerificationError(
      `JWKS at ${jwksUrl} has a malformed "keys" array`,
    );
  }
  return { keys };
}

interface CachedJwks {
  jwks: JwksDocument;
  expiresAt: number;
}

/** The last time a key set was asked for, and what came of it. */
interface JwksAttempt {
  startedAt: number;
  answer: Promise<JwksDocument>;
}

interface ParsedSignatureInput {
  params: string;
  components: string[];
  created: number;
  keyId: string;
  alg: string;
}

export class HttpSignatureVerificationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "HttpSignatureVerificationError";
  }
}

export class JwksResolver {
  private readonly fetchFn: GuardedFetch;
  private readonly ttlMs: number;
  private readonly maxEntries: number;
  private readonly now: () => number;
  private readonly cache = new Map<string, CachedJwks>();
  private readonly attempts = new Map<string, JwksAttempt>();

  constructor(options: JwksResolverOptions = {}) {
    this.fetchFn = createSafePublicFetch({
      fetchFn: options.fetch,
      resolveHostname: options.resolveHostname,
      timeoutMs: options.timeoutMs ?? DEFAULT_JWKS_TIMEOUT_MS,
      maxResponseBytes: options.maxResponseBytes ?? DEFAULT_JWKS_MAX_BYTES,
      maxRedirects: JWKS_MAX_REDIRECTS,
    });
    this.ttlMs = options.ttlMs ?? DEFAULT_JWKS_TTL_MS;
    this.maxEntries = options.maxEntries ?? DEFAULT_JWKS_MAX_ENTRIES;
    this.now = options.now ?? Date.now;
  }

  /** How many key sets are held now. */
  get cachedKeySets(): number {
    return this.cache.size;
  }

  async resolveKey(keyId: string): Promise<JsonWebKey> {
    const { jwksUrl, kid } = parseKeyId(keyId);
    const cached = await this.getJwks(jwksUrl, false);
    const cachedKey = findJwk(cached, kid);
    if (cachedKey) return cachedKey;

    const refreshed = await this.getJwks(jwksUrl, true);
    const refreshedKey = findJwk(refreshed, kid);
    if (refreshedKey) return refreshedKey;

    throw new HttpSignatureVerificationError(`No JWKS key found for ${keyId}`);
  }

  /**
   * The key set at a URL. However many requests name it, and whatever became
   * of the last attempt, it is asked for once in a while: a sender chooses
   * the key id, so a burst of bad signatures must not become one of fetches.
   */
  private getJwks(
    jwksUrl: string,
    forceRefresh: boolean,
  ): Promise<JwksDocument> {
    const now = this.now();
    const cached = this.cache.get(jwksUrl);
    if (!forceRefresh && cached && cached.expiresAt > now) {
      return Promise.resolve(cached.jwks);
    }
    const last = this.attempts.get(jwksUrl);
    if (last && last.startedAt + JWKS_REFETCH_INTERVAL_MS > now) {
      return last.answer;
    }
    const answer = this.fetchJwks(jwksUrl, now);
    this.remember(this.attempts, jwksUrl, { startedAt: now, answer });
    return answer;
  }

  private async fetchJwks(jwksUrl: string, now: number): Promise<JwksDocument> {
    const response = await this.fetchFn(jwksUrl).catch((error: unknown) => {
      throw new HttpSignatureVerificationError(
        `Could not fetch JWKS from ${jwksUrl}: ${getErrorMessage(error, "request failed")}`,
      );
    });
    if (!response.ok) {
      throw new HttpSignatureVerificationError(
        `Could not fetch JWKS from ${jwksUrl}: HTTP ${response.status}`,
      );
    }

    const jwks = parseJwksDocument(await response.json(), jwksUrl);
    const ttlMs =
      cacheTtlMs(response.headers.get("cache-control")) ?? this.ttlMs;
    this.remember(this.cache, jwksUrl, { jwks, expiresAt: now + ttlMs });
    return jwks;
  }

  /** Newest last, so the first key is always the oldest one to drop. */
  private remember<T>(
    entries: Map<string, T>,
    jwksUrl: string,
    entry: T,
  ): void {
    entries.delete(jwksUrl);
    entries.set(jwksUrl, entry);
    const oldest = entries.keys().next();
    if (entries.size > this.maxEntries && !oldest.done) {
      entries.delete(oldest.value);
    }
  }
}

/**
 * The signatures a verifier has accepted, each kept until the freshness window
 * would refuse it anyway, so the same signed bytes are answered once. Ed25519
 * signs deterministically and the signed base carries the time and the body's
 * digest, so a repeated signature is a repeated request. Bounded: past its
 * size the expired go first, then the oldest.
 */
export class SignatureReplayGuard {
  private readonly maxEntries: number;
  /** Signature to the moment it stops verifying; oldest first. */
  private readonly seen = new Map<string, number>();

  constructor(options: { maxEntries?: number | undefined } = {}) {
    this.maxEntries = options.maxEntries ?? DEFAULT_REPLAY_MAX_ENTRIES;
  }

  /** How many signatures are held now. */
  get size(): number {
    return this.seen.size;
  }

  /**
   * Record a signature valid until `expiresAt`; false when it was already
   * recorded and has not expired.
   */
  claim(signature: string, expiresAt: number, now: number): boolean {
    const known = this.seen.get(signature);
    if (known !== undefined && known > now) return false;
    this.seen.delete(signature);
    if (this.seen.size >= this.maxEntries) this.prune(now);
    this.seen.set(signature, expiresAt);
    return true;
  }

  private prune(now: number): void {
    this.seen.forEach((expiresAt, signature) => {
      if (expiresAt <= now) this.seen.delete(signature);
    });
    const oldest = this.seen.keys().next();
    if (this.seen.size >= this.maxEntries && !oldest.done) {
      this.seen.delete(oldest.value);
    }
  }
}

export async function signRequest(
  request: HttpSignatureRequest,
  privateKey: SigningKey,
  keyId: string,
  options: SignRequestOptions = {},
): Promise<void> {
  const created = Math.floor((options.now?.getTime() ?? Date.now()) / 1000);
  const date = options.now ?? new Date(created * 1000);
  const contentDigest = await contentDigestHeader(request.body);

  setHeader(request.headers, "date", date.toUTCString());
  setHeader(request.headers, "content-digest", contentDigest);

  const signatureParams = signatureParamsValue(created, keyId);
  const base = signatureBase(request, signatureParams);
  const signature = nodeSign(null, Buffer.from(base), toPrivateKey(privateKey));

  setHeader(
    request.headers,
    "signature-input",
    `${SIGNATURE_LABEL}=${signatureParams}`,
  );
  setHeader(
    request.headers,
    "signature",
    `${SIGNATURE_LABEL}=:${signature.toString("base64")}:`,
  );
}

export async function verifyRequest(
  request: HttpSignatureRequest,
  resolver: JwksResolver,
  options: VerifyRequestOptions = {},
): Promise<VerifiedSignature | null> {
  const signatureInputHeader = getHeader(request.headers, "signature-input");
  const signatureHeader = getHeader(request.headers, "signature");
  if (!signatureInputHeader && !signatureHeader) return null;
  if (!signatureInputHeader || !signatureHeader) {
    throw new HttpSignatureVerificationError(
      "Incomplete HTTP signature headers",
    );
  }

  const parsed = parseSignatureInput(signatureInputHeader);
  if (parsed.alg.toLowerCase() !== "ed25519") {
    throw new HttpSignatureVerificationError(
      `Unsupported signature alg: ${parsed.alg}`,
    );
  }
  if (!sameComponents(parsed.components, COVERED_COMPONENTS)) {
    throw new HttpSignatureVerificationError(
      "Unsupported HTTP signature components",
    );
  }

  const windowMs = options.freshnessWindowMs ?? DEFAULT_FRESHNESS_WINDOW_MS;
  const nowMs = options.now?.getTime() ?? Date.now();
  if (Math.abs(nowMs - parsed.created * 1000) > windowMs) {
    throw new HttpSignatureVerificationError(
      "HTTP signature is outside freshness window",
    );
  }

  const expectedDigest = await contentDigestHeader(request.body);
  const actualDigest = getRequiredHeader(request.headers, "content-digest");
  if (actualDigest !== expectedDigest) {
    throw new HttpSignatureVerificationError("Content-Digest mismatch");
  }

  const signature = parseSignature(signatureHeader);
  const base = signatureBase(request, parsed.params);
  const jwk = await resolver.resolveKey(parsed.keyId);
  const ok = nodeVerify(null, Buffer.from(base), toPublicKey(jwk), signature);
  if (!ok) {
    throw new HttpSignatureVerificationError(
      "HTTP signature verification failed",
    );
  }
  if (
    options.replayGuard &&
    !options.replayGuard.claim(
      signatureHeader,
      parsed.created * 1000 + windowMs,
      nowMs,
    )
  ) {
    throw new HttpSignatureVerificationError("HTTP signature already used");
  }

  return {
    keyId: parsed.keyId,
    domain: new URL(parsed.keyId).hostname.toLowerCase(),
    keyFingerprint: keyFingerprint(jwk),
  };
}

/**
 * Sign a statement with a brain's key: a detached signature, for what a
 * brain attests outside an HTTP exchange. Returned as base64.
 */
export function signStatement(
  statement: string,
  privateKey: SigningKey,
): string {
  return nodeSign(
    null,
    Buffer.from(statement),
    toPrivateKey(privateKey),
  ).toString("base64");
}

/**
 * Verify a statement's detached signature against the key its key id
 * names, as the signer publishes it. Throws when it does not verify.
 */
export async function verifyStatement(
  statement: string,
  signature: string,
  keyId: string,
  resolver: JwksResolver,
): Promise<VerifiedSignature> {
  const jwk = await resolver.resolveKey(keyId);
  let ok: boolean;
  try {
    ok = nodeVerify(
      null,
      Buffer.from(statement),
      toPublicKey(jwk),
      Buffer.from(signature, "base64"),
    );
  } catch {
    // A key or signature the verifier cannot even read is a signature
    // that does not verify: the caller gets the one error for both.
    ok = false;
  }
  if (!ok) {
    throw new HttpSignatureVerificationError(
      "Statement signature verification failed",
    );
  }
  return {
    keyId,
    domain: new URL(keyId).hostname.toLowerCase(),
    keyFingerprint: keyFingerprint(jwk),
  };
}

export function keyFingerprint(jwk: JsonWebKey): string {
  const canonical = JSON.stringify({ crv: jwk.crv, kty: jwk.kty, x: jwk.x });
  return createHash("sha256").update(canonical).digest("base64url");
}

async function contentDigestHeader(body: BodyBytes): Promise<string> {
  const bytes = bodyBytes(body);
  const digest = createHash("sha256").update(bytes).digest("base64");
  return `sha-256=:${digest}:`;
}

function bodyBytes(body: BodyBytes): Buffer {
  if (body === undefined || body === null) return Buffer.alloc(0);
  if (typeof body === "string") return Buffer.from(body);
  if (body instanceof Uint8Array) return Buffer.from(body);
  return Buffer.from(body);
}

function signatureBase(
  request: HttpSignatureRequest,
  signatureParams: string,
): string {
  const url = new URL(request.url);
  const lines = [
    `"@method": ${request.method.toUpperCase()}`,
    `"@target-uri": ${url.toString()}`,
    `"host": ${getHeader(request.headers, "host") ?? url.host}`,
    `"date": ${getRequiredHeader(request.headers, "date")}`,
    `"content-digest": ${getRequiredHeader(request.headers, "content-digest")}`,
    `"@signature-params": ${signatureParams}`,
  ];
  return lines.join("\n");
}

function signatureParamsValue(created: number, keyId: string): string {
  const components = COVERED_COMPONENTS.map(
    (component) => `"${component}"`,
  ).join(" ");
  return `(${components});created=${created};keyid="${escapeParam(keyId)}";alg="ed25519"`;
}

function parseSignatureInput(header: string): ParsedSignatureInput {
  const prefix = `${SIGNATURE_LABEL}=`;
  if (!header.startsWith(prefix)) {
    throw new HttpSignatureVerificationError(
      "Unsupported HTTP signature label",
    );
  }

  const params = header.slice(prefix.length);
  const componentsMatch = params.match(/^\(([^)]*)\)/);
  if (!componentsMatch?.[1]) {
    throw new HttpSignatureVerificationError(
      "Invalid Signature-Input components",
    );
  }

  const components = [
    ...componentsMatch[1].matchAll(/"([^"\\]*(?:\\.[^"\\]*)*)"/g),
  ].map((match) => unescapeParam(match[1] ?? ""));
  const created = Number(params.match(/(?:^|;)created=(\d+)(?:;|$)/)?.[1]);
  const keyId = unescapeParam(
    params.match(/(?:^|;)keyid="([^"\\]*(?:\\.[^"\\]*)*)"(?:;|$)/)?.[1] ?? "",
  );
  const alg = unescapeParam(
    params.match(/(?:^|;)alg="([^"\\]*(?:\\.[^"\\]*)*)"(?:;|$)/)?.[1] ?? "",
  );

  if (!Number.isFinite(created) || !keyId || !alg) {
    throw new HttpSignatureVerificationError(
      "Invalid Signature-Input parameters",
    );
  }

  return { params, components, created, keyId, alg };
}

function parseSignature(header: string): Buffer {
  const match = header.match(/^sig1=:([^:]+):$/);
  if (!match?.[1]) {
    throw new HttpSignatureVerificationError("Invalid Signature header");
  }
  return Buffer.from(match[1], "base64");
}

function parseKeyId(keyId: string): { jwksUrl: string; kid: string } {
  const url = new URL(keyId);
  if (url.protocol !== "https:") {
    throw new HttpSignatureVerificationError("JWKS keyid must be https");
  }
  if (url.pathname !== "/.well-known/jwks.json") {
    throw new HttpSignatureVerificationError(
      "JWKS keyid must point at /.well-known/jwks.json",
    );
  }
  const kid = url.hash.slice(1);
  if (!kid) {
    throw new HttpSignatureVerificationError(
      "JWKS keyid must include a kid fragment",
    );
  }
  url.hash = "";
  return { jwksUrl: url.toString(), kid };
}

function findJwk(jwks: JwksDocument, kid: string): JsonWebKey | undefined {
  return jwks.keys?.find((key) => key["kid"] === kid);
}

function cacheTtlMs(cacheControl: string | null): number | undefined {
  const maxAge = cacheControl?.match(/(?:^|,)\s*max-age=(\d+)\s*(?:,|$)/)?.[1];
  return maxAge ? Number(maxAge) * 1000 : undefined;
}

function getHeader(headers: HeaderBag, name: string): string | undefined {
  if (headers instanceof Headers) return headers.get(name) ?? undefined;
  const key = Object.keys(headers).find(
    (candidate) => candidate.toLowerCase() === name,
  );
  return key ? headers[key] : undefined;
}

function getRequiredHeader(headers: HeaderBag, name: string): string {
  const value = getHeader(headers, name);
  if (!value) {
    throw new HttpSignatureVerificationError(
      `Missing required header: ${name}`,
    );
  }
  return value;
}

function setHeader(headers: HeaderBag, name: string, value: string): void {
  if (headers instanceof Headers) {
    headers.set(name, value);
    return;
  }
  headers[name] = value;
}

function sameComponents(
  actual: string[],
  expected: readonly (typeof COVERED_COMPONENTS)[number][],
): boolean {
  return (
    actual.length === expected.length &&
    actual.every((value, index) => value === expected[index])
  );
}

function toPrivateKey(key: SigningKey): KeyObject {
  return isKeyObject(key) ? key : createPrivateKey({ key, format: "jwk" });
}

function toPublicKey(key: JsonWebKey): KeyObject {
  return createPublicKey({ key, format: "jwk" });
}

function isKeyObject(key: SigningKey): key is KeyObject {
  return "export" in key && typeof key.export === "function";
}

function escapeParam(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function unescapeParam(value: string): string {
  return value.replace(/\\([\\"])/g, "$1");
}

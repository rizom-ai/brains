import { createSign, generateKeyPairSync } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseJsonResponse } from "@brains/utils/http-response";
import type { FetchLike } from "@brains/utils/fetch-like";
import { z } from "@brains/utils/zod";

export interface OriginKeyPair {
  privateKeyPem: string;
  publicKeyDer: Buffer;
}

export interface OriginCertificateRequest {
  csrPem: string;
  certificationRequestInfoDer: Buffer;
  signature: Buffer;
}

export interface CloudflareOriginCaResult {
  certificatePem: string;
  expiresOn?: string;
}

const CN_OID = "2.5.4.3";
const SHA256_WITH_RSA_ENCRYPTION_OID = "1.2.840.113549.1.1.11";

const CF_API_BASE = "https://api.cloudflare.com/client/v4";
const CF_REQUEST_TYPE_ORIGIN_RSA = "origin-rsa";
const CF_ORIGIN_CA_VALIDITY_DAYS = 5475;
const CF_API_TIMEOUT_MS = 15_000;

function cfHeaders(token: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  };
}

const cloudflareErrorEntrySchema = z.looseObject({
  message: z.string().optional(),
});

const cloudflareResponseMetaSchema = z.looseObject({
  errors: z.array(cloudflareErrorEntrySchema).optional(),
  messages: z.array(cloudflareErrorEntrySchema).optional(),
});

const cloudflareOriginCaResultSchema = z.looseObject({
  certificate: z.string().min(1),
  expires_on: z.string().optional(),
});

const cloudflareOriginCaResponseSchema = z.looseObject({
  success: z.literal(true),
  result: cloudflareOriginCaResultSchema,
});

const cloudflareSuccessResponseSchema = z.looseObject({
  success: z.literal(true),
});

export function generateOriginKeyPair(): OriginKeyPair {
  const { privateKey, publicKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    privateKeyEncoding: {
      type: "pkcs8",
      format: "pem",
    },
    publicKeyEncoding: {
      type: "spki",
      format: "der",
    },
  });

  return {
    privateKeyPem: privateKey,
    publicKeyDer: Buffer.from(publicKey),
  };
}

export function createOriginCertificateRequest(
  domain: string,
  keyPair: OriginKeyPair,
): OriginCertificateRequest {
  const subject = encodeSequence(
    encodeSet(encodeSequence(encodeOid(CN_OID), encodeUtf8String(domain))),
  );

  const certificationRequestInfoDer = encodeSequence(
    encodeInteger(0),
    subject,
    Buffer.from(keyPair.publicKeyDer),
    encodeContextSpecific(0, Buffer.alloc(0)),
  );

  const signature = createSign("sha256")
    .update(certificationRequestInfoDer)
    .sign(keyPair.privateKeyPem);

  const csrDer = encodeSequence(
    certificationRequestInfoDer,
    encodeSequence(encodeOid(SHA256_WITH_RSA_ENCRYPTION_OID), encodeNull()),
    encodeBitString(signature),
  );

  return {
    csrPem: wrapPem("CERTIFICATE REQUEST", csrDer),
    certificationRequestInfoDer,
    signature,
  };
}

export async function issueCloudflareOriginCertificate(
  fetchImpl: FetchLike,
  token: string,
  csrPem: string,
  hostnames: readonly string[],
): Promise<CloudflareOriginCaResult> {
  const response = await fetchImpl(`${CF_API_BASE}/certificates`, {
    method: "POST",
    redirect: "error",
    headers: cfHeaders(token),
    body: JSON.stringify({
      hostnames,
      requested_validity: CF_ORIGIN_CA_VALIDITY_DAYS,
      request_type: CF_REQUEST_TYPE_ORIGIN_RSA,
      csr: csrPem,
    }),
    signal: AbortSignal.timeout(CF_API_TIMEOUT_MS),
  });

  const parsed = await parseJsonResponse(
    response,
    cloudflareOriginCaResponseSchema,
    {
      label: "Cloudflare Origin CA request failed",
      formatError: formatResponseError,
    },
  );

  const certificatePem = parsed.result.certificate.trim();
  const result: CloudflareOriginCaResult = {
    certificatePem: `${certificatePem}\n`,
  };

  if (parsed.result.expires_on) {
    result.expiresOn = parsed.result.expires_on;
  }

  return result;
}

export async function setCloudflareZoneSslStrict(
  fetchImpl: FetchLike,
  token: string,
  zoneId: string,
): Promise<void> {
  const response = await fetchImpl(
    `${CF_API_BASE}/zones/${zoneId}/settings/ssl`,
    {
      method: "PATCH",
      headers: cfHeaders(token),
      body: JSON.stringify({ value: "strict" }),
      signal: AbortSignal.timeout(CF_API_TIMEOUT_MS),
    },
  );

  await parseJsonResponse(response, cloudflareSuccessResponseSchema, {
    label: "Cloudflare zone SSL update failed",
    formatError: formatResponseError,
  });
}

export function wrapPem(label: string, der: Buffer): string {
  const base64 = der.toString("base64");
  const lines = base64.match(/.{1,64}/g) ?? [];
  return [
    `-----BEGIN ${label}-----`,
    ...lines,
    `-----END ${label}-----`,
    "",
  ].join("\n");
}

// Only used to encode the CSR version field, which PKCS#10 fixes at 0.
function encodeInteger(value: number): Buffer {
  if (value !== 0) {
    throw new Error("Only zero-valued INTEGER encoding is currently supported");
  }

  return Buffer.from([0x02, 0x01, 0x00]);
}

function encodeOid(oid: string): Buffer {
  const parts = oid.split(".").map((part) => Number(part));
  if (parts.length < 2 || parts.some((part) => Number.isNaN(part))) {
    throw new Error(`Invalid OID: ${oid}`);
  }

  const first = parts[0];
  const second = parts[1];
  if (first === undefined || second === undefined) {
    throw new Error(`Invalid OID: ${oid}`);
  }

  const firstByte = first * 40 + second;
  const encoded: number[] = [firstByte];

  for (const part of parts.slice(2)) {
    const base128 = encodeBase128(part);
    encoded.push(...base128);
  }

  return encodeTag(0x06, Buffer.from(encoded));
}

function encodeUtf8String(value: string): Buffer {
  return encodeTag(0x0c, Buffer.from(value, "utf8"));
}

function encodeBitString(value: Buffer): Buffer {
  return encodeTag(0x03, Buffer.concat([Buffer.from([0x00]), value]));
}

function encodeNull(): Buffer {
  return Buffer.from([0x05, 0x00]);
}

function encodeSequence(...parts: Buffer[]): Buffer {
  return encodeTag(0x30, Buffer.concat(parts));
}

function encodeSet(...parts: Buffer[]): Buffer {
  return encodeTag(0x31, Buffer.concat(parts));
}

function encodeContextSpecific(tagNumber: number, content: Buffer): Buffer {
  return encodeTag(0xa0 + tagNumber, content);
}

function encodeTag(tag: number, content: Buffer): Buffer {
  return Buffer.concat([
    Buffer.from([tag]),
    encodeLength(content.length),
    content,
  ]);
}

function encodeLength(length: number): Buffer {
  if (length < 0x80) {
    return Buffer.from([length]);
  }

  const bytes: number[] = [];
  let remaining = length;
  while (remaining > 0) {
    bytes.unshift(remaining & 0xff);
    remaining >>= 8;
  }

  return Buffer.from([0x80 | bytes.length, ...bytes]);
}

function encodeBase128(value: number): number[] {
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`Invalid OID component: ${value}`);
  }

  if (value === 0) {
    return [0x00];
  }

  const bytes: number[] = [];
  let remaining = value;
  while (remaining > 0) {
    bytes.unshift(remaining & 0x7f);
    remaining >>= 7;
  }

  for (let index = 0; index < bytes.length - 1; index += 1) {
    bytes[index] = (bytes[index] ?? 0) | 0x80;
  }

  return bytes;
}

function formatResponseError(response: Response, payload: unknown): string {
  const messages = collectCloudflareMessages(payload);
  const suffix = messages.length > 0 ? `: ${messages.join("; ")}` : "";
  return ` (${response.status} ${response.statusText}${suffix})`;
}

function collectCloudflareMessages(payload: unknown): string[] {
  const parsed = cloudflareResponseMetaSchema.safeParse(payload);
  if (!parsed.success) {
    return [];
  }

  return [...(parsed.data.errors ?? []), ...(parsed.data.messages ?? [])]
    .map((entry) => entry.message)
    .filter(
      (message): message is string =>
        typeof message === "string" && message.length > 0,
    );
}

export interface IssuedOriginCertificate {
  certificatePem: string;
  privateKeyPem: string;
  expiresOn?: string;
}

/** A fresh key pair and the Origin CA certificate Cloudflare issues for it. */
export async function issueOriginCertificate(
  fetchImpl: FetchLike,
  cfApiToken: string,
  domain: string,
  aliases: readonly string[] = [`*.${domain}`],
): Promise<IssuedOriginCertificate> {
  const keyPair = generateOriginKeyPair();
  const { csrPem } = createOriginCertificateRequest(domain, keyPair);
  const issued = await issueCloudflareOriginCertificate(
    fetchImpl,
    cfApiToken,
    csrPem,
    [domain, ...aliases],
  );
  return {
    certificatePem: issued.certificatePem,
    privateKeyPem: keyPair.privateKeyPem,
    ...(issued.expiresOn !== undefined && { expiresOn: issued.expiresOn }),
  };
}

/** Writes origin.pem and origin.key into a directory, creating it as needed. */
export async function writeOriginCertificateFiles(
  directory: string,
  certificate: Pick<
    IssuedOriginCertificate,
    "certificatePem" | "privateKeyPem"
  >,
): Promise<{ certificatePath: string; privateKeyPath: string }> {
  const certificatePath = join(directory, "origin.pem");
  const privateKeyPath = join(directory, "origin.key");
  await mkdir(directory, { recursive: true });
  await Promise.all([
    writeFile(certificatePath, certificate.certificatePem, "utf-8"),
    // Set mode at creation so the private key is never briefly world-readable
    // between write and chmod.
    writeFile(privateKeyPath, certificate.privateKeyPem, {
      encoding: "utf-8",
      mode: 0o600,
    }),
  ]);
  return { certificatePath, privateKeyPath };
}

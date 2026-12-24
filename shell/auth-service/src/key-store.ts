import type { A2APrivateJwk, A2APublicJwk } from "@brains/contracts";
import { generateKeyPairSync } from "node:crypto";
import { sha256Base64Url } from "@brains/utils/hash";
import { z } from "@brains/utils/zod";
import { and, eq } from "drizzle-orm";
import type { AuthRuntimeDatabase } from "./runtime-db";
import { oauthSigningKeys } from "./runtime-schema";
import type { OAuthPrivateJwk, OAuthPublicJwk } from "./types";

const oauthPrivateJwkSchema = z.object({
  kty: z.literal("EC"),
  crv: z.literal("P-256"),
  x: z.string(),
  y: z.string(),
  d: z.string(),
  kid: z.string().optional(),
});

const a2aPrivateJwkSchema = z.object({
  kty: z.literal("OKP"),
  crv: z.literal("Ed25519"),
  x: z.string(),
  d: z.string(),
  kid: z.string().optional(),
});

function ecThumbprint(
  publicJwk: Pick<OAuthPublicJwk, "crv" | "kty" | "x" | "y">,
): string {
  const canonical = JSON.stringify({
    crv: publicJwk.crv,
    kty: publicJwk.kty,
    x: publicJwk.x,
    y: publicJwk.y,
  });
  return sha256Base64Url(canonical);
}

function okpThumbprint(
  publicJwk: Pick<A2APublicJwk, "crv" | "kty" | "x">,
): string {
  const canonical = JSON.stringify({
    crv: publicJwk.crv,
    kty: publicJwk.kty,
    x: publicJwk.x,
  });
  return sha256Base64Url(canonical);
}

function publicFromOAuthPrivate(privateJwk: OAuthPrivateJwk): OAuthPublicJwk {
  return {
    kty: "EC",
    crv: "P-256",
    x: privateJwk.x,
    y: privateJwk.y,
    kid: privateJwk.kid,
    use: "sig",
    alg: "ES256",
  };
}

function publicFromA2APrivate(privateJwk: A2APrivateJwk): A2APublicJwk {
  return {
    kty: "OKP",
    crv: "Ed25519",
    x: privateJwk.x,
    kid: privateJwk.kid,
    use: "sig",
    alg: "EdDSA",
  };
}

export async function generateOAuthPrivateJwk(): Promise<OAuthPrivateJwk> {
  const keyPair = await crypto.subtle.generateKey(
    {
      name: "ECDSA",
      namedCurve: "P-256",
    },
    true,
    ["sign", "verify"],
  );

  const parsed = oauthPrivateJwkSchema.safeParse(
    await crypto.subtle.exportKey("jwk", keyPair.privateKey),
  );
  if (!parsed.success) {
    throw new Error("Generated OAuth signing key is not a P-256 private JWK");
  }

  return normalizeOAuthPrivateJwk(parsed.data);
}

function generateA2APrivateJwk(): A2APrivateJwk {
  const { privateKey } = generateKeyPairSync("ed25519");
  const parsed = a2aPrivateJwkSchema.safeParse(
    privateKey.export({ format: "jwk" }),
  );
  if (!parsed.success) {
    throw new Error("Generated A2A signing key is not an Ed25519 private JWK");
  }

  return normalizeA2APrivateJwk(parsed.data);
}

function normalizeOAuthPrivateJwk(
  jwk: z.infer<typeof oauthPrivateJwkSchema>,
): OAuthPrivateJwk {
  return {
    kty: "EC",
    crv: "P-256",
    x: jwk.x,
    y: jwk.y,
    d: jwk.d,
    kid: jwk.kid ?? ecThumbprint(jwk),
    use: "sig",
    alg: "ES256",
  };
}

function normalizeA2APrivateJwk(
  jwk: z.infer<typeof a2aPrivateJwkSchema>,
): A2APrivateJwk {
  return {
    kty: "OKP",
    crv: "Ed25519",
    x: jwk.x,
    d: jwk.d,
    kid: jwk.kid ?? okpThumbprint(jwk),
    use: "sig",
    alg: "EdDSA",
  };
}

function parseStoredJson(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch {
    // JSON syntax errors can quote the input.
    throw new Error("Invalid signing key in auth database.");
  }
}

interface StoredSigningKey {
  kid: string;
  privateJwk: string;
}

async function loadOrCreateSigningKey(
  database: AuthRuntimeDatabase,
  purpose: "oauth" | "a2a",
): Promise<StoredSigningKey> {
  await database.start();
  const readActive = async (): Promise<StoredSigningKey | undefined> => {
    const [active] = await database.db
      .select()
      .from(oauthSigningKeys)
      .where(
        and(
          eq(oauthSigningKeys.purpose, purpose),
          eq(oauthSigningKeys.status, "active"),
        ),
      )
      .limit(1);
    return active;
  };
  const active = await readActive();
  if (active) return active;

  const key =
    purpose === "oauth"
      ? await generateOAuthPrivateJwk()
      : generateA2APrivateJwk();
  try {
    // Web and worker can both see an empty store. The unique active-purpose
    // index chooses the winner; neither process may cache an unpersisted key.
    await database.db
      .insert(oauthSigningKeys)
      .values({
        kid: key.kid,
        purpose,
        privateJwk: JSON.stringify(key),
        status: "active",
        createdAt: Date.now(),
      })
      .onConflictDoNothing();
  } catch {
    // Drizzle includes the private JWK in the failed statement's parameters.
    throw new Error(`Could not persist the ${purpose} signing key.`);
  }
  const stored = await readActive();
  if (!stored)
    throw new Error(`No active ${purpose} signing key after insert.`);
  return stored;
}

export class AuthKeyStore {
  private readonly runtimeDatabase: AuthRuntimeDatabase;
  private cachedKey: OAuthPrivateJwk | undefined;
  private loadPromise: Promise<OAuthPrivateJwk> | undefined;

  constructor(runtimeDatabase: AuthRuntimeDatabase) {
    this.runtimeDatabase = runtimeDatabase;
  }

  async getPrivateJwk(): Promise<OAuthPrivateJwk> {
    if (this.cachedKey) return this.cachedKey;

    this.loadPromise ??= this.loadOrCreateKey();
    try {
      this.cachedKey = await this.loadPromise;
      return this.cachedKey;
    } catch (error) {
      this.loadPromise = undefined;
      throw error;
    }
  }

  private async loadOrCreateKey(): Promise<OAuthPrivateJwk> {
    const active = await loadOrCreateSigningKey(this.runtimeDatabase, "oauth");
    return this.parseStoredKey(active.privateJwk, active.kid);
  }

  async getPublicJwk(): Promise<OAuthPublicJwk> {
    return publicFromOAuthPrivate(await this.getPrivateJwk());
  }

  private parseStoredKey(value: string, expectedKid: string): OAuthPrivateJwk {
    const parsed = oauthPrivateJwkSchema.safeParse(parseStoredJson(value));
    if (!parsed.success) {
      throw new Error(
        "OAuth signing key in auth database is not a private P-256 JWK",
      );
    }

    const normalized = normalizeOAuthPrivateJwk(parsed.data);
    if (normalized.kid !== expectedKid) {
      throw new Error("OAuth signing key in auth database has mismatched kid");
    }
    return normalized;
  }
}

export class A2AKeyStore {
  private readonly runtimeDatabase: AuthRuntimeDatabase;
  private cachedKey: A2APrivateJwk | undefined;
  private loadPromise: Promise<A2APrivateJwk> | undefined;

  constructor(runtimeDatabase: AuthRuntimeDatabase) {
    this.runtimeDatabase = runtimeDatabase;
  }

  async getPrivateJwk(): Promise<A2APrivateJwk> {
    if (this.cachedKey) return this.cachedKey;

    this.loadPromise ??= this.loadOrCreateKey();
    try {
      this.cachedKey = await this.loadPromise;
      return this.cachedKey;
    } catch (error) {
      this.loadPromise = undefined;
      throw error;
    }
  }

  private async loadOrCreateKey(): Promise<A2APrivateJwk> {
    const active = await loadOrCreateSigningKey(this.runtimeDatabase, "a2a");
    return this.parseStoredKey(active.privateJwk, active.kid);
  }

  async getPublicJwk(): Promise<A2APublicJwk> {
    return publicFromA2APrivate(await this.getPrivateJwk());
  }

  private parseStoredKey(value: string, expectedKid: string): A2APrivateJwk {
    const parsed = a2aPrivateJwkSchema.safeParse(parseStoredJson(value));
    if (!parsed.success) {
      throw new Error(
        "A2A signing key in auth database is not a private Ed25519 JWK",
      );
    }

    const normalized = normalizeA2APrivateJwk(parsed.data);
    if (normalized.kid !== expectedKid) {
      throw new Error("A2A signing key in auth database has mismatched kid");
    }
    return normalized;
  }
}

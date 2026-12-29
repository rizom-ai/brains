import type { VerifiedAccessToken } from "@brains/contracts";
import { createLocalJWKSet, jwtVerify } from "jose";
import type { RefreshTokenPersistence } from "./refresh-token-store";
import type { JwksResponse } from "./types";

/**
 * The connection an access token was issued under, by the hash of the
 * refresh token issued with it. The hash opens nothing.
 */
export const CONNECTION_CLAIM = "connection";

export interface VerifyAccessTokenOptions {
  issuer: string;
  audience?: string;
}

export async function verifyAccessToken(
  token: string,
  jwks: JwksResponse,
  options: VerifyAccessTokenOptions,
): Promise<VerifiedAccessToken> {
  const keySet = createLocalJWKSet(jwks);
  const { payload } = await jwtVerify(token, keySet, {
    issuer: options.issuer,
    ...(options.audience ? { audience: options.audience } : {}),
    algorithms: ["ES256"],
  });

  if (!payload.sub) {
    throw new Error("Access token missing sub claim");
  }

  return {
    subject: payload.sub,
    issuer: payload.iss ?? options.issuer,
    audience: payload.aud,
    scope: parseScope(payload["scope"]),
    claims: payload,
  };
}

/**
 * An access token whose connection still stands. Its signature alone holds
 * for as long as the token lives, so a revoked one is answered with undefined.
 */
export async function verifyLiveAccessToken(
  token: string,
  jwks: JwksResponse,
  connections: Pick<RefreshTokenPersistence, "isConnectionLive">,
  options: VerifyAccessTokenOptions,
): Promise<VerifiedAccessToken | undefined> {
  const verified = await verifyAccessToken(token, jwks, options);
  const connection = verified.claims[CONNECTION_CLAIM];
  return typeof connection === "string" &&
    (await connections.isConnectionLive(connection))
    ? verified
    : undefined;
}

export function getBearerToken(request: Request): string | undefined {
  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) {
    return undefined;
  }
  return authorization.slice("Bearer ".length).trim() || undefined;
}

function parseScope(scope: unknown): string[] {
  return typeof scope === "string"
    ? scope.split(/\s+/).filter((entry) => entry.length > 0)
    : [];
}

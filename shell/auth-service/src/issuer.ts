import { issuerFromRequest, normalizeIssuer } from "@brains/plugins";
import type { WebAuthnRequestContext } from "./passkey-service";

/** The WebAuthn origin and relying party ID for the issuer a request reached. */
export function webAuthnRequestContext(
  request: Request,
): WebAuthnRequestContext {
  const issuer = new URL(issuerFromRequest(request));
  return { origin: issuer.origin, rpID: issuer.hostname };
}

export function absoluteUrl(issuer: string, path: string): string {
  return `${normalizeIssuer(issuer)}${path.startsWith("/") ? path : `/${path}`}`;
}

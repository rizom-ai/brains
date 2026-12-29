import { MATRIX_USER_ID_CLAIM } from "./openid-claims";
import { normalizeIssuer } from "@brains/plugins";
import { absoluteUrl } from "./issuer";
import type {
  AuthorizationServerMetadata,
  ProtectedResourceMetadata,
} from "./types";

/** The OAuth authorization server metadata served for an issuer. */
export function authorizationServerMetadata(
  issuer: string,
): AuthorizationServerMetadata {
  const normalized = normalizeIssuer(issuer);
  return {
    issuer: normalized,
    authorization_endpoint: absoluteUrl(normalized, "/authorize"),
    token_endpoint: absoluteUrl(normalized, "/token"),
    userinfo_endpoint: absoluteUrl(normalized, "/userinfo"),
    registration_endpoint: absoluteUrl(normalized, "/register"),
    revocation_endpoint: absoluteUrl(normalized, "/revoke"),
    jwks_uri: absoluteUrl(normalized, "/.well-known/jwks.json"),
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: [
      "none",
      "client_secret_basic",
      "client_secret_post",
    ],
    client_id_metadata_document_supported: true,
    authorization_response_iss_parameter_supported: true,
    scopes_supported: ["openid", "profile", "email", "offline_access", "mcp"],
    subject_types_supported: ["public"],
    id_token_signing_alg_values_supported: ["ES256"],
    claims_supported: [
      "iss",
      "sub",
      "aud",
      "exp",
      "iat",
      "nonce",
      "name",
      "preferred_username",
      MATRIX_USER_ID_CLAIM,
    ],
  };
}

/** The protected resource metadata served for a resource and its issuer. */
export function protectedResourceMetadata(
  resource: string,
  issuer: string,
): ProtectedResourceMetadata {
  return {
    resource,
    authorization_servers: [normalizeIssuer(issuer)],
    bearer_methods_supported: ["header"],
    resource_signing_alg_values_supported: ["ES256"],
    scopes_supported: ["mcp"],
  };
}

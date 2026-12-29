import {
  CONSENT_STATE_LIFETIME,
  SingleUseStore,
} from "@brains/utils/single-use-store";
import { z } from "@brains/utils/zod";
/** The fetch LinkedIn calls go through, injectable for tests. */
export type LinkedInFetch = (
  input: string | URL | Request,
  init?: RequestInit,
) => Promise<Response>;

const AUTHORIZATION_URL = "https://www.linkedin.com/oauth/v2/authorization";
const ACCESS_TOKEN_URL = "https://www.linkedin.com/oauth/v2/accessToken";
/** The profile import: LinkedIn's Member Data Portability API (EEA). */
export const PORTABILITY_SCOPES: readonly string[] = [
  "r_dma_portability_3rd_party",
];
/** Publishing as the member: Share on LinkedIn, with OpenID Connect for who they are. */
export const PUBLISHING_SCOPES: readonly string[] = [
  "openid",
  "profile",
  "w_member_social",
];
/** Publishing as an organization: LinkedIn's Community Management API. */
export const ORGANIZATION_PUBLISHING_SCOPES: readonly string[] = [
  "w_organization_social",
];
const MAX_ERROR_LENGTH = 500;

export interface LinkedInOAuthConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  /** The scopes consent asks for; a token missing any of them is refused. */
  scopes: readonly string[];
}

export interface LinkedInToken {
  accessToken: string;
  expiresAt: string;
}

const tokenResponseSchema = z.looseObject({
  access_token: z.string().min(1),
  expires_in: z.number().int().positive(),
  scope: z.string().optional(),
});

const errorResponseSchema = z.looseObject({
  error: z.string().optional(),
  error_description: z.string().optional(),
});

async function json(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    // LinkedIn answered without JSON; the status alone explains the failure.
    return null;
  }
}

/** LinkedIn's server-side authorization-code flow for one set of scopes. */
export class LinkedInOAuthClient {
  private readonly config: LinkedInOAuthConfig;
  private readonly fetchFn: LinkedInFetch;

  constructor(
    config: LinkedInOAuthConfig,
    fetchFn: LinkedInFetch = globalThis.fetch,
  ) {
    this.config = config;
    this.fetchFn = fetchFn;
  }

  /** Whether these are the app and scopes this client gets tokens for. */
  isFor(app: Pick<LinkedInOAuthConfig, "clientId" | "scopes">): boolean {
    return (
      this.config.clientId === app.clientId &&
      this.config.scopes.length === app.scopes.length &&
      this.config.scopes.every((scope) => app.scopes.includes(scope))
    );
  }

  authorizationUrl(state: string): URL {
    const url = new URL(AUTHORIZATION_URL);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("client_id", this.config.clientId);
    url.searchParams.set("redirect_uri", this.config.redirectUri);
    url.searchParams.set("state", state);
    url.searchParams.set("scope", this.config.scopes.join(" "));
    return url;
  }

  /** Exchanges an authorization code; `now` dates the token's expiry. */
  async exchange(code: string, now: number): Promise<LinkedInToken> {
    const response = await this.fetchFn(ACCESS_TOKEN_URL, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        client_id: this.config.clientId,
        client_secret: this.config.clientSecret,
        redirect_uri: this.config.redirectUri,
      }).toString(),
    });
    const payload = await json(response);
    if (!response.ok) {
      const refusal = errorResponseSchema.safeParse(payload);
      const detail = refusal.success
        ? [refusal.data.error, refusal.data.error_description]
            .filter(Boolean)
            .join(": ")
        : "";
      throw new Error(
        `LinkedIn refused the code (${response.status})${detail ? `: ${detail.slice(0, MAX_ERROR_LENGTH)}` : ""}`,
      );
    }
    const token = tokenResponseSchema.parse(payload);
    if (token.scope !== undefined) {
      // LinkedIn separates granted scopes with commas; accept spaces too.
      const granted = new Set(token.scope.split(/[\s,]+/));
      const missing = this.config.scopes.filter((scope) => !granted.has(scope));
      if (missing.length > 0) {
        throw new Error(
          `LinkedIn granted a token without ${missing.join(", ")}`,
        );
      }
    }
    return {
      accessToken: token.access_token,
      expiresAt: new Date(now + token.expires_in * 1000).toISOString(),
    };
  }
}

/**
 * Single-use OAuth state, each bound to the account that started the
 * connection and valid for ten minutes.
 */
export function createOAuthStates(now?: () => number): SingleUseStore<string> {
  return new SingleUseStore<string>({ ...CONSENT_STATE_LIFETIME, now });
}

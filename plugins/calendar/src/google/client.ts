import { z } from "@brains/utils/zod";
import {
  googleEventSchema,
  type GoogleEvent,
  type GoogleEventBody,
} from "./events";

/** The fetch Google calls go through, injectable for tests. */
export type GoogleFetch = (
  input: string | URL | Request,
  init?: RequestInit,
) => Promise<Response>;

const AUTHORIZATION_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const EVENTS_URL =
  "https://www.googleapis.com/calendar/v3/calendars/primary/events";
/** Read and write events, and nothing else of the account. */
export const CALENDAR_SCOPE = "https://www.googleapis.com/auth/calendar.events";
const PAGE_SIZE = 2500;
const MAX_PAGES = 10;
const MAX_ERROR_LENGTH = 300;
/** Syncs run one at a time, so a call Google never answers may not hold on. */
const CALL_TIMEOUT_MS = 30_000;

export interface GoogleAppCredentials {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

/** What Google issues: a short-lived access token and the token that renews it. */
export interface GoogleToken {
  accessToken: string;
  expiresAt: string;
  refreshToken: string;
}

/** Google no longer honors the connection: the person must connect again. */
export class GoogleRevokedError extends Error {
  constructor() {
    super("Google no longer accepts this connection");
    this.name = "GoogleRevokedError";
  }
}

const tokenResponseSchema = z.looseObject({
  access_token: z.string().min(1),
  expires_in: z.number().positive(),
  refresh_token: z.string().min(1).optional(),
  scope: z.string().optional(),
});

const refusalSchema = z.looseObject({
  error: z
    .union([z.string(), z.looseObject({ message: z.string().optional() })])
    .optional(),
  error_description: z.string().optional(),
});

async function json(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    // Google answered without JSON; the status alone explains the failure.
    return null;
  }
}

/** Why Google refused, as far as it said. */
function refusalOf(payload: unknown): { code?: string; detail: string } {
  const parsed = refusalSchema.safeParse(payload);
  if (!parsed.success) return { detail: "" };
  const { error, error_description: description } = parsed.data;
  const code = typeof error === "string" ? error : undefined;
  const message = typeof error === "object" ? error.message : undefined;
  return {
    ...(code ? { code } : {}),
    detail: [code, description, message]
      .filter(Boolean)
      .join(": ")
      .slice(0, MAX_ERROR_LENGTH),
  };
}

/** Google's server-side authorization-code flow for the calendar scope. */
export class GoogleOAuthClient {
  private readonly app: GoogleAppCredentials;
  private readonly fetchFn: GoogleFetch;

  constructor(app: GoogleAppCredentials, fetchFn: GoogleFetch = fetch) {
    this.app = app;
    this.fetchFn = fetchFn;
  }

  authorizationUrl(state: string): URL {
    const url = new URL(AUTHORIZATION_URL);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("client_id", this.app.clientId);
    url.searchParams.set("redirect_uri", this.app.redirectUri);
    url.searchParams.set("state", state);
    url.searchParams.set("scope", CALENDAR_SCOPE);
    // Offline access with a forced consent page is what makes Google issue
    // the token that renews access, on a first connection and on a repeat.
    url.searchParams.set("access_type", "offline");
    url.searchParams.set("prompt", "consent");
    return url;
  }

  private async token(
    body: Record<string, string>,
    now: number,
  ): Promise<Omit<GoogleToken, "refreshToken"> & { refreshToken?: string }> {
    const response = await this.fetchFn(TOKEN_URL, {
      method: "POST",
      signal: AbortSignal.timeout(CALL_TIMEOUT_MS),
      headers: {
        Accept: "application/json",
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        ...body,
        client_id: this.app.clientId,
        client_secret: this.app.clientSecret,
      }).toString(),
    });
    const payload = await json(response);
    if (!response.ok) {
      const { code, detail } = refusalOf(payload);
      if (code === "invalid_grant") throw new GoogleRevokedError();
      throw new Error(
        `Google refused the token request (${response.status})${detail ? `: ${detail}` : ""}`,
      );
    }
    const token = tokenResponseSchema.parse(payload);
    if (
      token.scope !== undefined &&
      !token.scope.split(/\s+/).includes(CALENDAR_SCOPE)
    ) {
      throw new Error("Google granted a token without access to events");
    }
    return {
      accessToken: token.access_token,
      expiresAt: new Date(now + token.expires_in * 1000).toISOString(),
      ...(token.refresh_token ? { refreshToken: token.refresh_token } : {}),
    };
  }

  /** Exchanges an authorization code; `now` dates the token's expiry. */
  async exchange(code: string, now: number): Promise<GoogleToken> {
    const { refreshToken, ...token } = await this.token(
      {
        grant_type: "authorization_code",
        code,
        redirect_uri: this.app.redirectUri,
      },
      now,
    );
    if (!refreshToken) {
      throw new Error("Google issued no token to renew access with");
    }
    return { ...token, refreshToken };
  }

  /** A fresh access token; Google may replace the renewing token too. */
  async refresh(refreshToken: string, now: number): Promise<GoogleToken> {
    const token = await this.token(
      { grant_type: "refresh_token", refresh_token: refreshToken },
      now,
    );
    return { ...token, refreshToken: token.refreshToken ?? refreshToken };
  }
}

const pageSchema = z.looseObject({
  items: z.array(z.unknown()).optional(),
  nextPageToken: z.string().optional(),
});

/** The primary calendar of the account a token belongs to. */
export class GoogleCalendarApi {
  private readonly accessToken: string;
  private readonly fetchFn: GoogleFetch;

  constructor(accessToken: string, fetchFn: GoogleFetch = fetch) {
    this.accessToken = accessToken;
    this.fetchFn = fetchFn;
  }

  private async call(
    url: string | URL,
    init: { method?: string; body?: unknown } = {},
  ): Promise<unknown> {
    const response = await this.fetchFn(url, {
      method: init.method ?? "GET",
      signal: AbortSignal.timeout(CALL_TIMEOUT_MS),
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${this.accessToken}`,
        ...(init.body === undefined
          ? {}
          : { "Content-Type": "application/json" }),
      },
      ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
    });
    if (response.status === 204) return null;
    const payload = await json(response);
    if (response.status === 401) throw new GoogleRevokedError();
    if (!response.ok) {
      const { detail } = refusalOf(payload);
      throw new Error(
        `Google Calendar refused (${response.status})${detail ? `: ${detail}` : ""}`,
      );
    }
    return payload;
  }

  private async page(
    pageToken: string | undefined,
    remaining: number,
  ): Promise<GoogleEvent[]> {
    const url = new URL(EVENTS_URL);
    url.searchParams.set("maxResults", String(PAGE_SIZE));
    // Series stay whole: the brain expands them itself.
    url.searchParams.set("singleEvents", "false");
    if (pageToken) url.searchParams.set("pageToken", pageToken);
    const { items = [], nextPageToken } = pageSchema.parse(
      await this.call(url),
    );
    // An entry Google returns that is no event the brain can read is skipped.
    const events = items.flatMap((item) => {
      const event = googleEventSchema.safeParse(item);
      return event.success ? [event.data] : [];
    });
    return nextPageToken && remaining > 1
      ? [...events, ...(await this.page(nextPageToken, remaining - 1))]
      : events;
  }

  /** Every event of the calendar, series unexpanded. */
  list(): Promise<GoogleEvent[]> {
    return this.page(undefined, MAX_PAGES);
  }

  async insert(
    body: GoogleEventBody,
    properties: Record<string, string>,
  ): Promise<void> {
    await this.call(EVENTS_URL, {
      method: "POST",
      body: { ...body, extendedProperties: { private: properties } },
    });
  }

  async patch(
    id: string,
    body: GoogleEventBody,
    properties: Record<string, string>,
  ): Promise<void> {
    await this.call(`${EVENTS_URL}/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: { ...body, extendedProperties: { private: properties } },
    });
  }

  async remove(id: string): Promise<void> {
    await this.call(`${EVENTS_URL}/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
  }
}

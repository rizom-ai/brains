import { z } from "@brains/utils/zod";
import type { GoogleFetch } from "../src/google/client";

type Stored = Record<string, unknown> & { id: string };

export interface FakeGoogle {
  fetch: GoogleFetch;
  /** The calendar's events, as Google would return them. */
  events: Stored[];
  /** Every call made, as `METHOD url`. */
  calls: string[];
  /** The bodies posted to the token endpoint. */
  tokenRequests: URLSearchParams[];
  /** Make the token endpoint refuse, as Google does a revoked connection. */
  revoked: boolean;
  /** Make the calendar refuse every call with this status. */
  failing: number | undefined;
  /** Add an event the person planned in Google themselves. */
  plan(event: Record<string, unknown>): Stored;
}

const EVENTS =
  "https://www.googleapis.com/calendar/v3/calendars/primary/events";

/** Google's token endpoint and primary calendar, kept in memory. */
export function fakeGoogle(options: { pageSize?: number } = {}): FakeGoogle {
  const pageSize = options.pageSize ?? 2500;
  let issued = 0;
  const google: FakeGoogle = {
    events: [],
    calls: [],
    tokenRequests: [],
    revoked: false,
    failing: undefined,
    plan: (event) => {
      const stored = { id: `g${google.events.length + 1}`, ...event };
      google.events.push(stored);
      return stored;
    },
    fetch: async (input, init = {}) => {
      const url = new URL(input instanceof Request ? input.url : input);
      const method = init.method ?? "GET";
      google.calls.push(`${method} ${url.origin}${url.pathname}`);
      if (url.href === "https://oauth2.googleapis.com/token") {
        const body = new URLSearchParams(String(init.body));
        google.tokenRequests.push(body);
        if (google.revoked) {
          return Response.json({ error: "invalid_grant" }, { status: 400 });
        }
        issued += 1;
        return Response.json({
          access_token: `access-${issued}`,
          expires_in: 3600,
          scope: "https://www.googleapis.com/auth/calendar.events",
          ...(body.get("grant_type") === "authorization_code"
            ? { refresh_token: "refresh-1" }
            : {}),
        });
      }
      if (!url.href.startsWith(EVENTS))
        return new Response(null, { status: 404 });
      if (google.failing) {
        return Response.json(
          { error: { message: "Backend Error" } },
          { status: google.failing },
        );
      }
      const headers = new Headers(init.headers);
      if (!headers.get("authorization")?.startsWith("Bearer access-")) {
        return Response.json(
          { error: { message: "No token" } },
          { status: 401 },
        );
      }
      const id = decodeURIComponent(
        url.pathname.slice(new URL(EVENTS).pathname.length + 1),
      );
      const body = (): Record<string, unknown> =>
        z.record(z.string(), z.unknown()).parse(JSON.parse(String(init.body)));
      if (method === "GET") {
        const from = Number(url.searchParams.get("pageToken") ?? 0);
        const next = from + pageSize;
        return Response.json({
          items: google.events.slice(from, next),
          ...(next < google.events.length
            ? { nextPageToken: String(next) }
            : {}),
        });
      }
      if (method === "POST") return Response.json(google.plan(body()));
      const at = google.events.findIndex((event) => event.id === id);
      if (at < 0)
        return Response.json(
          { error: { message: "Not Found" } },
          { status: 404 },
        );
      if (method === "PATCH") {
        const patched = { ...google.events[at], ...body(), id };
        google.events[at] = patched;
        return Response.json(patched);
      }
      google.events.splice(at, 1);
      return new Response(null, { status: 204 });
    },
  };
  return google;
}

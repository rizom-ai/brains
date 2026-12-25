import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import {
  defineAction,
  defineRead,
  type ActionDefinition,
  type ReadDefinition,
} from "@brains/sdk/services";
import type { WebRouteDefinition } from "@brains/sdk/internal/interface-runtime";
import { z } from "@brains/utils/zod";
import { toICalendar } from "./ics-write";
import type { CalendarEntry } from "./model";
import type { Kept } from "./store";

export const FEED_PATH = "/calendar/feed";

/** Whose events an address serves: every event, or only the team's. */
const FEED_SCOPES = ["restricted", "shared"] as const;
export type FeedScope = (typeof FEED_SCOPES)[number];

const LABELS: Record<FeedScope, { label: string; description: string }> = {
  restricted: {
    label: "Every event",
    description:
      "Yours and the team's. Subscribe your own calendar to this address.",
  },
  shared: {
    label: "The team's events",
    description: "Only events shared with the team. Safe to hand to a member.",
  },
};

type FeedLinkSchema = z.ZodObject<{ token: z.ZodString }>;
/** An address's secret, as kept: whoever holds it reads the feed. */
export const feedLinkSchema: FeedLinkSchema = z.object({
  token: z.string().min(32),
});
export type FeedLinkStore = Kept<z.output<FeedLinkSchema>>;

type NoInput = z.ZodObject<Record<never, never>>;
type LinksOutputSchema = z.ZodObject<{
  links: z.ZodArray<
    z.ZodObject<{
      id: z.ZodEnum<{ restricted: "restricted"; shared: "shared" }>;
      label: z.ZodString;
      description: z.ZodString;
      url: z.ZodString;
    }>
  >;
}>;
export const linksOutput: LinksOutputSchema = z.object({
  links: z.array(
    z.object({
      id: z.enum(FEED_SCOPES),
      label: z.string(),
      description: z.string(),
      url: z.string(),
    }),
  ),
});
export type FeedLinks = z.output<LinksOutputSchema>;

export const calendarLinks: ReadDefinition<
  "links",
  NoInput,
  LinksOutputSchema
> = defineRead({
  name: "links",
  description:
    "Read the addresses another calendar (Google Calendar, Apple Calendar, Outlook) subscribes to, to show the brain's events: one for every event and one for the team's events only. Whoever holds an address reads those events, so hand one only to the person who asked.",
  permission: "admin",
  input: z.object({}),
  output: linksOutput,
});

export const calendarResetLinks: ActionDefinition<
  "reset-links",
  NoInput,
  z.ZodObject<{ reset: z.ZodBoolean }>
> = defineAction({
  name: "reset-links",
  description:
    "Replace the calendar's subscribe addresses with new ones; calendars subscribed to the old ones stop updating until they subscribe again. Takes one item, {}.",
  permission: "admin",
  confirmation: {
    kind: "static",
    message:
      "Replace the subscribe addresses? Calendars that follow the old ones stop updating.",
  },
  input: z.object({}),
  output: z.object({ reset: z.boolean() }),
});

function digest(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

export interface FeedDeps {
  readonly links: FeedLinkStore;
  /** Where the brain is reached, such as https://brain.example. */
  readonly origin: string;
  /** The brain's name, which the calendar carries. */
  name(): string;
  /** The brain's events as an address's scope sees them. */
  events(scope: FeedScope): Promise<CalendarEntry[]>;
  now(): Date;
}

/** The brain's events as a feed other calendars subscribe to. */
export interface CalendarFeed {
  /** The addresses, made the first time they are read. */
  read(): Promise<FeedLinks>;
  reset(): Promise<{ reset: boolean }>;
  /** The feed, admitted without a login: its address is the secret. */
  route(): WebRouteDefinition;
}

export function calendarFeed(deps: FeedDeps): CalendarFeed {
  /** Whose events a presented secret serves, compared in constant time. */
  const scopeOf = async (token: string): Promise<FeedScope | undefined> => {
    const presented = digest(token);
    const kept = await Promise.all(
      FEED_SCOPES.map(async (scope) => ({
        scope,
        link: await deps.links.get(scope),
      })),
    );
    return kept.find(
      ({ link }) => link && timingSafeEqual(digest(link.token), presented),
    )?.scope;
  };
  const notFound = (): Response => new Response("Not found", { status: 404 });
  return {
    read: async () => ({
      links: await Promise.all(
        FEED_SCOPES.map(async (scope) => {
          await deps.links.setIfNotExists(scope, {
            token: randomBytes(32).toString("base64url"),
          });
          const kept = await deps.links.get(scope);
          if (!kept) throw new Error(`The ${scope} calendar address was lost`);
          return {
            id: scope,
            ...LABELS[scope],
            url: new URL(
              `${FEED_PATH}/${kept.token}.ics`,
              deps.origin,
            ).toString(),
          };
        }),
      ),
    }),
    reset: async (): ReturnType<CalendarFeed["reset"]> => {
      await deps.links.clear();
      return { reset: true };
    },
    route: () => ({
      path: FEED_PATH,
      match: "prefix",
      method: "GET",
      public: true,
      handler: async (request): Promise<Response> => {
        const segment = new URL(request.url).pathname.slice(
          FEED_PATH.length + 1,
        );
        if (!/^[A-Za-z0-9_-]{32,}\.ics$/.test(segment)) return notFound();
        const scope = await scopeOf(segment.slice(0, -".ics".length));
        if (!scope) return notFound();
        const name = deps.name();
        const body = toICalendar({
          name: scope === "shared" ? `${name} (team)` : name,
          host: new URL(deps.origin).host,
          entries: await deps.events(scope),
          now: deps.now(),
        });
        return new Response(body, {
          headers: {
            "content-type": "text/calendar; charset=utf-8",
            // An address is one person's; no shared cache may keep its events.
            "cache-control": "private, max-age=300",
          },
        });
      },
    }),
  };
}

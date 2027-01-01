import { z } from "@brains/utils/zod";
import { agendaOf, type AgendaItem } from "./agenda";
import { entryOfEvent, type StoredEvent } from "./entity/entry";
import { DAY_MS, utcDay } from "./model";

/** Where anyone reads the brain's public events as a calendar. */
export const PUBLIC_FEED_PATH = "/calendar/public.ics";

/** How far ahead a repeating event's next time is looked for. */
const AHEAD_DAYS = 400;
const DEFAULT_LIMIT = 20;

type PublicEventSchema = z.ZodObject<{
  id: z.ZodString;
  title: z.ZodString;
  day: z.ZodString;
  lastDay: z.ZodNullable<z.ZodString>;
  time: z.ZodNullable<z.ZodString>;
  dateLabel: z.ZodNullable<z.ZodString>;
  location: z.ZodNullable<z.ZodString>;
  url: z.ZodNullable<z.ZodString>;
  text: z.ZodNullable<z.ZodString>;
  repeats: z.ZodBoolean;
  cancelled: z.ZodBoolean;
}>;

/** A public event as a page receives it: every field present, absent as null. */
export const publicEventSchema: PublicEventSchema = z.object({
  id: z.string(),
  title: z.string(),
  /** The day it is on, or starts on, in the calendar's zone: `2027-03-20`. */
  day: z.string(),
  /** Its last day, for one that runs past its first. */
  lastDay: z.string().nullable(),
  /** Its clock times in the calendar's zone; none when it lasts all day. */
  time: z.string().nullable(),
  /** How its date reads while it is not fixed, to show in place of the day. */
  dateLabel: z.string().nullable(),
  location: z.string().nullable(),
  url: z.string().nullable(),
  /** Its notes. */
  text: z.string().nullable(),
  repeats: z.boolean(),
  cancelled: z.boolean(),
});
export type PublicEvent = z.output<PublicEventSchema>;

type PublicEventsSchema = z.ZodObject<{
  timezone: z.ZodString;
  feed: z.ZodString;
  upcoming: z.ZodArray<PublicEventSchema>;
  previous: z.ZodArray<PublicEventSchema>;
}>;

/** What the `calendar:events` data source answers a site. */
export const publicEventsSchema: PublicEventsSchema = z.object({
  /** The zone the days and clock times are in. */
  timezone: z.string(),
  /** The path of the calendar address visitors subscribe to. */
  feed: z.string(),
  /** What is planned or under way, soonest first; a repeating event once. */
  upcoming: z.array(publicEventSchema),
  /** What has been, newest first. */
  previous: z.array(publicEventSchema),
});
export type PublicEvents = z.output<PublicEventsSchema>;

/** How many of each a page asks for. */
const querySchema = z.looseObject({
  query: z
    .looseObject({
      limit: z.number().int().positive().max(200).optional(),
      previousLimit: z.number().int().nonnegative().max(200).optional(),
    })
    .optional(),
});

/** The last day of an all-day event that runs past its first. */
function lastDayOf(item: AgendaItem): string | null {
  if (!item.allDay) return null;
  const last = utcDay(new Date(Date.parse(item.end) - DAY_MS));
  return last > item.day ? last : null;
}

/**
 * The brain's public events for a site: what is planned above what has
 * been. A repeating event is listed once, at the next time it happens, or at
 * its last when none is ahead.
 */
export function publicEvents(
  events: readonly StoredEvent[],
  query: unknown,
  now: Date,
  timezone: string,
): PublicEvents {
  const asked = querySchema.parse(query ?? {}).query ?? {};
  const labels = new Map(
    events.map((event) => [event.id, event.metadata.dateLabel ?? null]),
  );
  const source = {
    id: "brain",
    name: "public",
    kind: "brain" as const,
    entries: events.map(entryOfEvent),
  };
  const shown = (item: AgendaItem): PublicEvent => ({
    id: item.event ?? item.occurrence,
    title: item.title,
    day: item.day,
    lastDay: lastDayOf(item),
    time: item.time ?? null,
    dateLabel: (item.event ? labels.get(item.event) : null) ?? null,
    location: item.location ?? null,
    url: item.url ?? null,
    text: item.notes ?? null,
    repeats: item.repeats,
    cancelled: item.cancelled,
  });
  /** The first time each event appears in a list. */
  const once = (items: readonly AgendaItem[]): AgendaItem[] => [
    ...items
      .reduce(
        (found, item) =>
          found.has(item.event ?? item.occurrence)
            ? found
            : found.set(item.event ?? item.occurrence, item),
        new Map<string, AgendaItem>(),
      )
      .values(),
  ];
  const ahead = once(
    agendaOf([source], {
      from: now,
      to: new Date(now.getTime() + AHEAD_DAYS * DAY_MS),
      timezone,
    }).items,
  );
  const planned = new Set(ahead.map((item) => item.event));
  // What has been: everything before now that is not also still ahead,
  // read back as far as the oldest event starts.
  const oldest = Math.min(
    now.getTime() - DAY_MS,
    ...source.entries.map((entry) => entry.start.getTime()),
  );
  const behind = once(
    agendaOf([source], {
      from: new Date(oldest - DAY_MS),
      to: now,
      timezone,
    })
      .items.filter((item) => !planned.has(item.event))
      .reverse(),
  );
  return {
    timezone,
    feed: PUBLIC_FEED_PATH,
    upcoming: ahead.slice(0, asked.limit ?? DEFAULT_LIMIT).map(shown),
    previous: behind.slice(0, asked.previousLimit ?? DEFAULT_LIMIT).map(shown),
  };
}

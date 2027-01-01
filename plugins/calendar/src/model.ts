import { z } from "@brains/utils/zod";

/**
 * One event as the calendar reads it, whether the brain keeps it as a record
 * or another calendar holds it.
 */
export interface CalendarEntry {
  /** Stable within its calendar: a record's id, or the UID a feed gave it. */
  readonly uid: string;
  readonly title: string;
  /** When it starts; an all-day event starts at midnight UTC of its day. */
  readonly start: Date;
  /** When it is over, exclusive: an all-day event ends at the midnight after its last day. */
  readonly end: Date;
  readonly allDay: boolean;
  /** The IANA zone its times are kept in, which a repeating event follows. */
  readonly timezone?: string | undefined;
  readonly location?: string | undefined;
  readonly url?: string | undefined;
  readonly description?: string | undefined;
  /** An RFC 5545 recurrence rule, such as `FREQ=WEEKLY;BYDAY=MO`. */
  readonly recurrence?: string | undefined;
  /** Days (YYYY-MM-DD, in the event's zone) a repeating event skips. */
  readonly excludedDates: readonly string[];
  readonly cancelled: boolean;
  /** When it last changed, when its source says. */
  readonly updated?: Date | undefined;
}

type UnreadEntrySchema = z.ZodObject<{
  title: z.ZodString;
  problem: z.ZodString;
}>;
/** An event of another calendar that could not be read, and why. */
export const unreadEntrySchema: UnreadEntrySchema = z.object({
  title: z.string(),
  problem: z.string(),
});
export type UnreadEntry = z.output<typeof unreadEntrySchema>;

/** One time an entry happens. */
export interface Occurrence {
  readonly entry: CalendarEntry;
  readonly start: Date;
  readonly end: Date;
}

export const DAY_MS = 86_400_000;

/** The UTC day of an instant, as YYYY-MM-DD. */
export function utcDay(instant: Date): string {
  return instant.toISOString().slice(0, 10);
}

type StoredEntrySchema = z.ZodObject<{
  uid: z.ZodString;
  title: z.ZodString;
  start: z.ZodString;
  end: z.ZodString;
  allDay: z.ZodBoolean;
  timezone: z.ZodOptional<z.ZodString>;
  location: z.ZodOptional<z.ZodString>;
  url: z.ZodOptional<z.ZodString>;
  description: z.ZodOptional<z.ZodString>;
  recurrence: z.ZodOptional<z.ZodString>;
  excludedDates: z.ZodArray<z.ZodString>;
  cancelled: z.ZodBoolean;
  updated: z.ZodOptional<z.ZodString>;
}>;

/** An entry as it is kept between reads of the calendar it came from. */
export const storedEntrySchema: StoredEntrySchema = z.object({
  uid: z.string(),
  title: z.string(),
  start: z.string(),
  end: z.string(),
  allDay: z.boolean(),
  timezone: z.string().optional(),
  location: z.string().optional(),
  url: z.string().optional(),
  description: z.string().optional(),
  recurrence: z.string().optional(),
  excludedDates: z.array(z.string()),
  cancelled: z.boolean(),
  updated: z.string().optional(),
});
export type StoredEntry = z.output<typeof storedEntrySchema>;

export function toStoredEntry(entry: CalendarEntry): StoredEntry {
  return {
    uid: entry.uid,
    title: entry.title,
    start: entry.start.toISOString(),
    end: entry.end.toISOString(),
    allDay: entry.allDay,
    ...(entry.timezone ? { timezone: entry.timezone } : {}),
    ...(entry.location ? { location: entry.location } : {}),
    ...(entry.url ? { url: entry.url } : {}),
    ...(entry.description ? { description: entry.description } : {}),
    ...(entry.recurrence ? { recurrence: entry.recurrence } : {}),
    excludedDates: [...entry.excludedDates],
    cancelled: entry.cancelled,
    ...(entry.updated ? { updated: entry.updated.toISOString() } : {}),
  };
}

export function fromStoredEntry(stored: StoredEntry): CalendarEntry {
  return {
    ...stored,
    start: new Date(stored.start),
    end: new Date(stored.end),
    updated: stored.updated ? new Date(stored.updated) : undefined,
  };
}

/** How long after it ended an event of another calendar is still kept. */
const KEPT_DAYS = 60;
/** How many events of one calendar are kept. */
const KEPT_ENTRIES = 5_000;

/**
 * What is kept of another calendar's events: those that repeat or have not
 * long ended, the soonest first when there are too many.
 */
export function keptEntries(
  entries: readonly CalendarEntry[],
  now: Date,
): CalendarEntry[] {
  const since = now.getTime() - KEPT_DAYS * DAY_MS;
  return entries
    .filter(
      (entry) => Boolean(entry.recurrence) || entry.end.getTime() >= since,
    )
    .sort((a, b) => a.start.getTime() - b.start.getTime())
    .slice(0, KEPT_ENTRIES);
}

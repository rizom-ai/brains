import { z } from "@brains/utils/zod";
import { DAY_MS, utcDay, type CalendarEntry, type Occurrence } from "./model";
import { occurrencesOf } from "./occurrences";
import { instantOf, wallTimeAsUtc, wallTimeOf } from "./zone";

type CalendarKindSchema = z.ZodEnum<{
  brain: "brain";
  subscribed: "subscribed";
  google: "google";
}>;
/** Where a calendar's events are kept: in the brain, or with someone else. */
export const calendarKindSchema: CalendarKindSchema = z.enum([
  "brain",
  "subscribed",
  "google",
]);
export type CalendarKind = z.output<typeof calendarKindSchema>;

/** One calendar's events, as read now. */
export interface CalendarSource {
  readonly id: string;
  readonly name: string;
  readonly kind: CalendarKind;
  readonly entries: readonly CalendarEntry[];
  readonly incomplete?: boolean;
  /** Why its last read failed, when it did; its entries are the last good ones. */
  readonly error?: string | undefined;
  readonly checkedAt?: string | undefined;
}

type AgendaItemSchema = z.ZodObject<{
  occurrence: z.ZodString;
  calendar: z.ZodString;
  kind: CalendarKindSchema;
  event: z.ZodOptional<z.ZodString>;
  title: z.ZodString;
  start: z.ZodString;
  end: z.ZodString;
  allDay: z.ZodBoolean;
  day: z.ZodString;
  time: z.ZodOptional<z.ZodString>;
  location: z.ZodOptional<z.ZodString>;
  url: z.ZodOptional<z.ZodString>;
  notes: z.ZodOptional<z.ZodString>;
  repeats: z.ZodBoolean;
  cancelled: z.ZodBoolean;
}>;

/** One time an event happens, as the calendar's readers are told it. */
export const agendaItemSchema: AgendaItemSchema = z.object({
  occurrence: z.string().describe("Tells this one time from the others"),
  calendar: z.string().describe("The calendar it is in, by name"),
  kind: calendarKindSchema,
  event: z
    .string()
    .optional()
    .describe(
      'The id of its "event" record, for one the brain keeps: what a change names',
    ),
  title: z.string(),
  start: z.string().describe("The instant it starts, in UTC"),
  end: z.string().describe("The instant it is over, in UTC"),
  allDay: z.boolean(),
  day: z.string().describe("The day it starts on, in the calendar's zone"),
  time: z
    .string()
    .optional()
    .describe("Its clock times in the calendar's zone; none when all day"),
  location: z.string().optional(),
  url: z.string().optional(),
  notes: z.string().optional(),
  repeats: z.boolean(),
  cancelled: z.boolean(),
});
export type AgendaItem = z.output<typeof agendaItemSchema>;

const NOTES_LIMIT = 500;

function clock(instant: Date, timezone: string): string {
  const { hour, minute } = wallTimeOf(instant, timezone);
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

/** The day an instant falls on in a zone, as YYYY-MM-DD. */
export function dayIn(instant: Date, timezone: string): string {
  return utcDay(new Date(wallTimeAsUtc(wallTimeOf(instant, timezone))));
}

/** The instant a day begins in a zone. */
export function startOfDay(day: string, timezone: string): Date {
  const [year = 0, month = 1, date = 1] = day.split("-").map(Number);
  return instantOf(
    { year, month, day: date, hour: 0, minute: 0, second: 0 },
    timezone,
  );
}

function itemOf(
  source: CalendarSource,
  { entry, start, end }: Occurrence,
  timezone: string,
): AgendaItem {
  const sameClock = end.getTime() === start.getTime();
  const notes = entry.description?.slice(0, NOTES_LIMIT);
  return {
    occurrence: `${source.id}:${entry.uid}:${start.toISOString()}`,
    calendar: source.name,
    kind: source.kind,
    ...(source.kind === "brain" ? { event: entry.uid } : {}),
    title: entry.title,
    start: start.toISOString(),
    end: end.toISOString(),
    allDay: entry.allDay,
    // An all-day event is its day wherever it is read.
    day: entry.allDay ? utcDay(start) : dayIn(start, timezone),
    ...(entry.allDay
      ? {}
      : {
          time: sameClock
            ? clock(start, timezone)
            : `${clock(start, timezone)}–${clock(end, timezone)}`,
        }),
    ...(entry.location ? { location: entry.location } : {}),
    ...(entry.url ? { url: entry.url } : {}),
    ...(notes ? { notes } : {}),
    repeats: entry.recurrence !== undefined,
    cancelled: entry.cancelled,
  };
}

export interface AgendaWindow {
  readonly from: Date;
  readonly to: Date;
  readonly timezone: string;
}

/**
 * Every time an event of these calendars happens within a window, in the
 * order they happen. An all-day event is placed by its day in the
 * calendar's zone, so it is listed on that day wherever the reader is.
 */
export function agendaOf(
  sources: readonly CalendarSource[],
  window: AgendaWindow,
): AgendaItem[] {
  const { timezone } = window;
  // All-day events sit at UTC midnights: widen the search by a day each
  // way, then keep those whose days meet the window as the zone has it.
  const wide = {
    from: new Date(window.from.getTime() - DAY_MS),
    to: new Date(window.to.getTime() + DAY_MS),
  };
  const within = ({ entry, start, end }: Occurrence): boolean => {
    if (!entry.allDay) {
      return (
        start.getTime() < window.to.getTime() &&
        (end.getTime() > window.from.getTime() ||
          start.getTime() >= window.from.getTime())
      );
    }
    const begins = startOfDay(utcDay(start), timezone).getTime();
    const over = startOfDay(utcDay(end), timezone).getTime();
    return begins < window.to.getTime() && over > window.from.getTime();
  };
  /** Where an occurrence sorts: an all-day one at the start of its day. */
  const order = ({ entry, start }: Occurrence): number =>
    entry.allDay
      ? startOfDay(utcDay(start), timezone).getTime()
      : start.getTime();
  return sources
    .flatMap((source) =>
      source.entries.flatMap((entry) =>
        occurrencesOf(entry, wide)
          .filter(within)
          .map((occurrence) => ({ source, occurrence })),
      ),
    )
    .sort(
      (a, b) =>
        order(a.occurrence) - order(b.occurrence) ||
        Number(b.occurrence.entry.allDay) - Number(a.occurrence.entry.allDay) ||
        a.occurrence.entry.title.localeCompare(b.occurrence.entry.title),
    )
    .map(({ source, occurrence }) => itemOf(source, occurrence, timezone));
}

import { z } from "@brains/utils/zod";
import { truncateText } from "@brains/utils/string-utils";
import {
  DAY_MS,
  utcDay,
  type CalendarEntry,
  type Occurrence,
  type UnreadEntry,
} from "./model";
import { occurrencesOf } from "./occurrences";
import {
  calendarAllowance,
  followingProblem,
  seriesProblem,
  type StepAllowance,
} from "./recurrence";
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
  /** The events it holds that could not be read, so are not in its entries. */
  readonly unread?: readonly UnreadEntry[] | undefined;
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

type SkippedEventSchema = z.ZodObject<{
  calendar: z.ZodString;
  kind: CalendarKindSchema;
  event: z.ZodOptional<z.ZodString>;
  title: z.ZodString;
  problem: z.ZodString;
}>;
/** An event whose times could not be worked out, as a reader is told of it. */
export const skippedEventSchema: SkippedEventSchema = z.object({
  calendar: z.string().describe("The calendar it is in, by name"),
  kind: calendarKindSchema,
  event: z
    .string()
    .optional()
    .describe('The id of its "event" record, for one the brain keeps'),
  title: z.string(),
  problem: z.string().describe("What is wrong with it"),
});
export type SkippedEvent = z.output<typeof skippedEventSchema>;

const NOTES_LIMIT = 500;
const SKIPPED_TITLE_LENGTH = 120;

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

/** What the calendars hold in a window, and what could not be worked out. */
export interface Agenda {
  readonly items: AgendaItem[];
  readonly skipped: SkippedEvent[];
}

interface Window {
  readonly from: Date;
  readonly to: Date;
}

/**
 * When one event happens within a window, or why that cannot be worked out.
 * One the brain keeps is then still there on its first day, to be corrected.
 */
function timesOf(
  entry: CalendarEntry,
  own: boolean,
  window: Window,
  shared: StepAllowance,
): { occurrences: Occurrence[]; problem?: string } {
  const failed = (
    problem: string,
  ): { occurrences: Occurrence[]; problem: string } => ({
    occurrences: own
      ? occurrencesOf({ ...entry, recurrence: undefined }, window).map(
          (once) => ({ ...once, entry }),
        )
      : [],
    problem,
  });
  try {
    // A calendar kept elsewhere holds series that ended before they began: all
    // of one was deleted. In the brain that is a mistake.
    const problem = own ? seriesProblem(entry, shared) : undefined;
    return problem
      ? failed(problem)
      : { occurrences: occurrencesOf(entry, window, shared) };
  } catch (error) {
    // That a rule has no dates says more than that it was given up on.
    return failed(
      seriesProblem(entry, shared) ?? followingProblem(entry, error),
    );
  }
}

/**
 * When the events of one calendar happen within a window. One that cannot be
 * worked out is named and never keeps the others out.
 */
function calendarTimes(
  source: CalendarSource,
  window: Window,
): { occurrences: Occurrence[]; skipped: SkippedEvent[] } {
  const own = source.kind === "brain";
  const shared = calendarAllowance();
  const skip = (title: string, problem: string): SkippedEvent => ({
    calendar: source.name,
    kind: source.kind,
    title: truncateText(title, SKIPPED_TITLE_LENGTH),
    problem,
  });
  const read = source.entries.map((entry) => ({
    entry,
    ...timesOf(entry, own, window, shared),
  }));
  return {
    occurrences: read.flatMap(({ occurrences }) => occurrences),
    skipped: [
      // One that was called off does not happen, whatever its rule says.
      ...read.flatMap(({ entry, problem }) =>
        problem === undefined || entry.cancelled
          ? []
          : [
              {
                ...skip(entry.title, problem),
                ...(own ? { event: entry.uid } : {}),
              },
            ],
      ),
      ...(source.unread ?? []).map(({ title, problem }) =>
        skip(title, problem),
      ),
    ],
  };
}

/**
 * Every time an event of these calendars happens within a window, in the
 * order they happen. An all-day event is placed by its day in the
 * calendar's zone, so it is listed on that day wherever the reader is.
 */
export function agendaOf(
  sources: readonly CalendarSource[],
  window: AgendaWindow,
): Agenda {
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
  const read = sources.map((source) => ({
    source,
    ...calendarTimes(source, wide),
  }));
  const items = read
    .flatMap(({ source, occurrences }) =>
      occurrences.filter(within).map((occurrence) => ({ source, occurrence })),
    )
    .sort(
      (a, b) =>
        order(a.occurrence) - order(b.occurrence) ||
        Number(b.occurrence.entry.allDay) - Number(a.occurrence.entry.allDay) ||
        a.occurrence.entry.title.localeCompare(b.occurrence.entry.title),
    )
    .map(({ source, occurrence }) => itemOf(source, occurrence, timezone));
  return { items, skipped: read.flatMap(({ skipped }) => skipped) };
}

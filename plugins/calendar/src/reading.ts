import { defineRead, type ReadDefinition } from "@brains/sdk/services";
import { SdkError } from "@brains/contracts";
import { z } from "@brains/utils/zod";
import {
  agendaItemSchema,
  agendaOf,
  calendarKindSchema,
  dayIn,
  skippedEventSchema,
  startOfDay,
  type CalendarSource,
} from "./agenda";
import { datedEntrySchema, type DatedEntry, type Days } from "./dates";
import { DAY_MS, utcDay } from "./model";
import { openedEventSchema } from "./opened-event";

const DEFAULT_DAYS = 30;
const MAX_DAYS = 400;
const DEFAULT_LIMIT = 200;

/** A day in the calendar's zone, or an instant with its offset. */
const moment: z.ZodUnion<readonly [z.ZodISODate, z.ZodISODateTime]> = z.union([
  z.iso.date(),
  z.iso.datetime({ offset: true }),
]);

/** A month of a year: `2027-03`. */
export const monthSchema: z.ZodString = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/);

/** The month so many months away from one. */
export function monthFrom(month: string, months: number): string {
  const [year = 0, number = 1] = month.split("-").map(Number);
  return utcDay(new Date(Date.UTC(year, number - 1 + months, 1))).slice(0, 7);
}

type ShowSchema = z.ZodEnum<{ events: "events"; deadlines: "deadlines" }>;
/** One half of what the calendar holds; both when left out. */
export const showSchema: ShowSchema = z.enum(["events", "deadlines"]);

const perspective: z.ZodEnum<{ month: "month"; list: "list" }> = z.enum([
  "month",
  "list",
]);
type ListInputSchema = z.ZodObject<
  {
    view: z.ZodOptional<typeof perspective>;
    present: z.ZodOptional<z.ZodBoolean>;
    month: z.ZodOptional<
      z.ZodUnion<readonly [z.ZodString, z.ZodLiteral<"this">]>
    >;
    from: z.ZodOptional<typeof moment>;
    to: z.ZodOptional<typeof moment>;
    event: z.ZodOptional<z.ZodString>;
    show: z.ZodOptional<ShowSchema>;
    limit: z.ZodOptional<z.ZodNumber>;
  },
  z.core.$strict
>;
export const listInput: ListInputSchema = z.strictObject({
  view: perspective
    .optional()
    .describe("The Calendar grid (month) or chronological list."),
  present: z
    .boolean()
    .optional()
    .describe(
      "True when they ask to open, show, see, narrow, widen or switch the calendar, or to go to another month ('show the calendar', 'April's deadlines', 'go to March', 'only the deadlines', 'as a list', 'everything again'): Studio then shows this month on the Calendar page, or offers a link to it. Give month, view and show as the whole selection: repeat what stays, leave out what they drop. No from, to or event with it. Then answer with the facts in a sentence, not a list, and say nothing about the page or view itself. Absent for a question, such as what is planned, how many or when.",
    ),
  month: z
    .union([monthSchema, z.literal("this")])
    .optional()
    .describe(
      "A whole month in the calendar's zone, in place of from and to: 2027-03, or this for the current one.",
    ),
  from: moment
    .optional()
    .describe(
      "Where the window starts: a day (2027-03-15, from its start in the calendar's zone) or an instant with its offset. Today when left out.",
    ),
  to: moment
    .optional()
    .describe(
      "Where the window ends, exclusive: a day or an instant. Thirty days after from when left out.",
    ),
  event: z
    .string()
    .min(1)
    .optional()
    .describe(
      "After finding an occurrence, pass its event id here to read the record. Required before changing notes, title or skipped days: only open has wordsRevision and excludedDates.",
    ),
  show: showSchema
    .optional()
    .describe(
      "Only the events, or only the deadlines and other due days of cards, opportunities and the rest. Leave it out for both, as for everything.",
    ),
  limit: z.number().int().min(1).max(500).optional(),
});

type CalendarSummarySchema = z.ZodObject<{
  id: z.ZodString;
  name: z.ZodString;
  kind: typeof calendarKindSchema;
  events: z.ZodNumber;
  error: z.ZodOptional<z.ZodString>;
  checkedAt: z.ZodOptional<z.ZodString>;
}>;
export const calendarSummarySchema: CalendarSummarySchema = z.object({
  id: z.string(),
  name: z.string(),
  kind: calendarKindSchema,
  events: z
    .number()
    .describe(
      "How many events it holds in all, whenever they are, repeating ones once: not how many are in the window",
    ),
  error: z
    .string()
    .optional()
    .describe("Why it could not be read last time; its events are older"),
  checkedAt: z.string().optional(),
});

/** How many events that could not be followed are named. */
const SKIPPED_NAMED = 20;

type SkippedSchema = z.ZodObject<{
  total: z.ZodNumber;
  events: z.ZodArray<typeof skippedEventSchema>;
}>;
export const skippedSchema: SkippedSchema = z.object({
  total: z.number().int().positive(),
  events: z.array(skippedEventSchema),
});

const pageView: z.ZodObject<
  { query: z.ZodRecord<z.ZodString, z.ZodString>; total: z.ZodNumber },
  z.core.$strict
> = z.strictObject({
  query: z.record(z.string(), z.string()),
  total: z
    .number()
    .int()
    .nonnegative()
    .describe(
      "Occurrences plus dated entries in the month before preview limits. Not a count of undated records.",
    ),
});
type ListOutputSchema = z.ZodObject<{
  pageView: z.ZodOptional<typeof pageView>;
  timezone: z.ZodString;
  from: z.ZodString;
  to: z.ZodString;
  events: z.ZodArray<typeof agendaItemSchema>;
  dates: z.ZodArray<typeof datedEntrySchema>;
  more: z.ZodBoolean;
  incomplete: z.ZodOptional<z.ZodLiteral<true>>;
  skipped: z.ZodOptional<SkippedSchema>;
  calendars: z.ZodArray<CalendarSummarySchema>;
  open: z.ZodOptional<typeof openedEventSchema>;
}>;
export const listOutput: ListOutputSchema = z.object({
  pageView: pageView.optional(),
  timezone: z.string().describe("The zone days and clock times are given in"),
  from: z.string(),
  to: z.string(),
  events: z.array(agendaItemSchema),
  dates: z
    .array(datedEntrySchema)
    .describe(
      "Days other entries wait for in the window: when a card is due, an opportunity's deadline, a milestone. They take no time of day and are no events",
    ),
  more: z.boolean().describe("Whether the window holds more than was listed"),
  incomplete: z
    .literal(true)
    .optional()
    .describe(
      "Something could not be read, so every count here is a minimum: say so. calendars names one that failed, skipped the events.",
    ),
  skipped: skippedSchema
    .optional()
    .describe(
      `Events whose times could not be worked out, such as by a repeat rule no day fits, the first ${SKIPPED_NAMED} of them named. One of the brain's own is in events on its first day only, until calendar_act details gives it another recurrence; one of another calendar is in none of events and is corrected there.`,
    ),
  calendars: z.array(calendarSummarySchema),
  open: openedEventSchema.optional().describe("The event asked for, whole"),
});
export type CalendarListing = z.output<typeof listOutput>;

export const calendarList: ReadDefinition<
  "list",
  ListInputSchema,
  ListOutputSchema
> = defineRead({
  name: "list",
  description:
    "Read the calendar between two moments: each time an event happens, in order, with its day and clock times in the calendar's zone, and under dates the deadlines, due days and milestones of cards, opportunities and other entries. Repeating events are listed once per occurrence. Covers the brain's own event records and, for an Admin, the calendars the brain subscribes to. Use it for what is planned or due, what happens on a day, and when someone is free, which only events decide. To change or cancel an occurrence on a given date, look up just that day (from that date, to the next date), not system_search: a text match does not establish an occurrence. Then open the matching event by id. A skipped day is absent: to restore it, find the series through another occurrence, open it by id and verify the date in open.excludedDates.",
  permission: "trusted",
  input: listInput,
  output: listOutput,
});

function instantOfMoment(value: string, timezone: string): Date {
  return value.length === 10 ? startOfDay(value, timezone) : new Date(value);
}

/** The window a reader asked for: from today for thirty days unless they say. */
export function windowOf(
  input: z.output<ListInputSchema>,
  timezone: string,
  now: Date,
): { from: Date; to: Date } {
  if (input.month) {
    const month =
      input.month === "this" ? dayIn(now, timezone).slice(0, 7) : input.month;
    return {
      from: startOfDay(`${month}-01`, timezone),
      to: startOfDay(`${monthFrom(month, 1)}-01`, timezone),
    };
  }
  const from = input.from
    ? instantOfMoment(input.from, timezone)
    : startOfDay(dayIn(now, timezone), timezone);
  const to = input.to
    ? instantOfMoment(input.to, timezone)
    : startOfDay(
        // Thirty days later by the calendar, whatever the clocks did between.
        utcDay(
          new Date(Date.parse(dayIn(from, timezone)) + DEFAULT_DAYS * DAY_MS),
        ),
        timezone,
      );
  if (to.getTime() <= from.getTime()) {
    throw new SdkError("invalid_input", {
      publicMessage: "The window ends before it starts: pass a later to.",
    });
  }
  if (to.getTime() - from.getTime() > MAX_DAYS * DAY_MS) {
    throw new SdkError("invalid_input", {
      publicMessage: `The window is longer than ${MAX_DAYS} days: ask for a shorter one.`,
    });
  }
  return { from, to };
}

/** The dates other entries hold within some days, and whether there are more. */
export type ReadDates = (
  days: Days,
  today: string,
) => Promise<{ entries: readonly DatedEntry[]; more: boolean }>;

/** The calendars' events and the brain's dates within a window, as a reader is told them. */
export async function listingOf(
  sources: readonly CalendarSource[],
  readDates: ReadDates,
  input: z.output<ListInputSchema>,
  timezone: string,
  now: Date,
): Promise<CalendarListing> {
  if (
    input.present &&
    (input.from !== undefined ||
      input.to !== undefined ||
      input.event !== undefined)
  )
    throw new SdkError("invalid_input", {
      publicMessage:
        "The page shows a whole month: give month, without from, to or event.",
    });
  const { from, to } = windowOf(
    input.present ? { ...input, month: input.month ?? "this" } : input,
    timezone,
    now,
  );
  const asked = ({ event }: { event?: string | undefined }): boolean =>
    input.event === undefined || event === input.event;
  const agenda =
    input.show === "deadlines"
      ? { items: [], skipped: [] }
      : agendaOf(sources, { from, to, timezone });
  const events = agenda.items.filter(asked);
  const skipped = agenda.skipped.filter(asked);
  // One event read by itself is about that event alone.
  const dates =
    input.show === "events" || input.event !== undefined
      ? { entries: [], more: false }
      : await readDates(
          {
            first: dayIn(from, timezone),
            last: dayIn(new Date(to.getTime() - 1), timezone),
          },
          dayIn(now, timezone),
        );
  const limit = input.limit ?? DEFAULT_LIMIT;
  const incomplete =
    dates.more ||
    skipped.length > 0 ||
    (input.show !== "deadlines" &&
      sources.some(
        (source) => source.incomplete === true || source.error !== undefined,
      ));
  return {
    ...(input.present && {
      pageView: {
        query: {
          month: dayIn(from, timezone).slice(0, 7),
          view: input.view ?? "month",
          ...(input.show && { show: input.show }),
        },
        total: events.length + dates.entries.length,
      },
    }),
    timezone,
    from: from.toISOString(),
    to: to.toISOString(),
    events: events.slice(0, limit),
    dates: dates.entries.slice(0, limit),
    more: events.length > limit || incomplete || dates.entries.length > limit,
    ...(incomplete && { incomplete }),
    ...(skipped.length > 0 && {
      skipped: {
        total: skipped.length,
        events: skipped.slice(0, SKIPPED_NAMED),
      },
    }),
    calendars: sources.map((source) => ({
      id: source.id,
      name: source.name,
      kind: source.kind,
      events: source.entries.length,
      ...(source.error ? { error: source.error } : {}),
      ...(source.checkedAt ? { checkedAt: source.checkedAt } : {}),
    })),
  };
}

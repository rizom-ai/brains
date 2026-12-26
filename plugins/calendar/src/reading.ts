import { defineRead, type ReadDefinition } from "@brains/sdk/services";
import { SdkError } from "@brains/contracts";
import { z } from "@brains/utils/zod";
import {
  agendaItemSchema,
  agendaOf,
  calendarKindSchema,
  dayIn,
  startOfDay,
  type CalendarSource,
} from "./agenda";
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

type ListInputSchema = z.ZodObject<{
  month: z.ZodOptional<
    z.ZodUnion<readonly [z.ZodString, z.ZodLiteral<"this">]>
  >;
  from: z.ZodOptional<typeof moment>;
  to: z.ZodOptional<typeof moment>;
  event: z.ZodOptional<z.ZodString>;
  limit: z.ZodOptional<z.ZodNumber>;
}>;
export const listInput: ListInputSchema = z.object({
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

type ListOutputSchema = z.ZodObject<{
  timezone: z.ZodString;
  from: z.ZodString;
  to: z.ZodString;
  events: z.ZodArray<typeof agendaItemSchema>;
  more: z.ZodBoolean;
  calendars: z.ZodArray<CalendarSummarySchema>;
  open: z.ZodOptional<typeof openedEventSchema>;
}>;
export const listOutput: ListOutputSchema = z.object({
  timezone: z.string().describe("The zone days and clock times are given in"),
  from: z.string(),
  to: z.string(),
  events: z.array(agendaItemSchema),
  more: z.boolean().describe("Whether the window holds more than was listed"),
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
    "Read the calendar between two moments: each time an event happens, in order, with its day and clock times in the calendar's zone. Repeating events are listed once per occurrence. Covers the brain's own event records and, for an Admin, the calendars the brain subscribes to. Use it for what is planned, what happens on a day, and when someone is free.",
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

/** The calendars' events within a window, as a reader is told them. */
export function listingOf(
  sources: readonly CalendarSource[],
  input: z.output<ListInputSchema>,
  timezone: string,
  now: Date,
): CalendarListing {
  const { from, to } = windowOf(input, timezone, now);
  const events = agendaOf(sources, { from, to, timezone }).filter(
    ({ event }) => input.event === undefined || event === input.event,
  );
  const limit = input.limit ?? DEFAULT_LIMIT;
  return {
    timezone,
    from: from.toISOString(),
    to: to.toISOString(),
    events: events.slice(0, limit),
    more: events.length > limit,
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

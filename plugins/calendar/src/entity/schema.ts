import { z } from "@brains/utils/zod";
import { DAY_MS } from "../model";
import { isRecurrenceRule } from "../occurrences";
import { isTimeZone } from "../zone";

export const EVENT_ENTITY_TYPE = "event";

/** An instant with its offset: `2027-03-15T10:00:00+01:00` or `…Z`. */
const instant: z.ZodISODateTime = z.iso.datetime({ offset: true });

type EventMetadataSchema = z.ZodObject<{
  title: z.ZodString;
  start: z.ZodISODateTime;
  end: z.ZodOptional<z.ZodISODateTime>;
  allDay: z.ZodOptional<z.ZodBoolean>;
  timezone: z.ZodOptional<z.ZodString>;
  location: z.ZodOptional<z.ZodString>;
  url: z.ZodOptional<z.ZodString>;
  recurrence: z.ZodOptional<z.ZodString>;
  excludedDates: z.ZodOptional<z.ZodArray<z.ZodISODate>>;
  cancelled: z.ZodOptional<z.ZodBoolean>;
  dateLabel: z.ZodOptional<z.ZodString>;
}>;

function onWholeDay(value: string): boolean {
  return new Date(value).getTime() % DAY_MS === 0;
}

/**
 * An event's fields, which are its file's header. Times are instants with
 * their offset, so the file reads the same wherever it is opened; `timezone`
 * says which clock a repeating event follows. An all-day event is kept at
 * midnight UTC of its first and last day.
 */
export const eventMetadataSchema: EventMetadataSchema = z
  .object({
    title: z.string().min(1),
    start: instant.describe(
      "When it starts, with its offset: 2027-03-15T10:00:00+01:00. An all-day event starts at midnight UTC of its day: 2027-03-15T00:00:00Z.",
    ),
    end: instant
      .optional()
      .describe(
        "When it ends. For an all-day event, midnight UTC of its last day; leave it out for a single day.",
      ),
    allDay: z.boolean().optional(),
    timezone: z
      .string()
      .refine(isTimeZone, {
        message: "An IANA time zone, such as Europe/Amsterdam",
      })
      .optional()
      .describe(
        "The IANA time zone the event is planned in, such as Europe/Amsterdam. A repeating event keeps its clock time in this zone.",
      ),
    location: z.string().min(1).optional(),
    url: z.string().url().optional(),
    recurrence: z
      .string()
      .refine(isRecurrenceRule, {
        message:
          "An iCalendar recurrence rule, such as FREQ=WEEKLY;BYDAY=MO or FREQ=MONTHLY;COUNT=6",
      })
      .optional()
      .describe(
        "How it repeats, as an iCalendar rule: FREQ=WEEKLY;BYDAY=MO. Leave it out for an event that happens once.",
      ),
    excludedDates: z
      .array(z.iso.date())
      .optional()
      .describe("Days (YYYY-MM-DD) a repeating event skips."),
    cancelled: z.boolean().optional(),
    dateLabel: z
      .string()
      .trim()
      .min(1)
      .max(80)
      .optional()
      .describe(
        "How the date reads while it is not fixed, such as Early February 2027. A site shows it in place of the day; the calendar still places the event at its start.",
      ),
  })
  .superRefine((metadata, context) => {
    const { start, end, allDay } = metadata;
    if (end && new Date(end).getTime() < new Date(start).getTime()) {
      context.addIssue({
        code: "custom",
        path: ["end"],
        message: "An event cannot end before it starts",
      });
    }
    if (!allDay) return;
    if (!onWholeDay(start)) {
      context.addIssue({
        code: "custom",
        path: ["start"],
        message:
          "An all-day event starts at midnight UTC of its day, such as 2027-03-15T00:00:00Z",
      });
    }
    if (end && !onWholeDay(end)) {
      context.addIssue({
        code: "custom",
        path: ["end"],
        message:
          "An all-day event ends at midnight UTC of its last day, such as 2027-03-16T00:00:00Z",
      });
    }
  });

export type EventMetadata = z.output<typeof eventMetadataSchema>;

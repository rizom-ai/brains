import { z } from "@brains/utils/zod";
import { DAY_MS, utcDay, type CalendarEntry } from "../model";
import { isTimeZone, wallTimeOf } from "../zone";

/** The private property that marks a Google event as one the brain keeps. */
export const BRAIN_EVENT = "brainEvent";
/** The private property that says which version of the brain's event it holds. */
export const BRAIN_HASH = "brainHash";

type MomentSchema = z.ZodObject<
  {
    date: z.ZodOptional<z.ZodString>;
    dateTime: z.ZodOptional<z.ZodString>;
    timeZone: z.ZodOptional<z.ZodString>;
  },
  z.core.$loose
>;
const momentSchema: MomentSchema = z.looseObject({
  date: z.string().optional(),
  dateTime: z.string().optional(),
  timeZone: z.string().optional(),
});

type GoogleEventSchema = z.ZodObject<
  {
    id: z.ZodString;
    status: z.ZodOptional<z.ZodString>;
    summary: z.ZodOptional<z.ZodString>;
    description: z.ZodOptional<z.ZodString>;
    location: z.ZodOptional<z.ZodString>;
    htmlLink: z.ZodOptional<z.ZodString>;
    updated: z.ZodOptional<z.ZodString>;
    start: z.ZodOptional<MomentSchema>;
    end: z.ZodOptional<MomentSchema>;
    recurrence: z.ZodOptional<z.ZodArray<z.ZodString>>;
    recurringEventId: z.ZodOptional<z.ZodString>;
    originalStartTime: z.ZodOptional<MomentSchema>;
    extendedProperties: z.ZodOptional<
      z.ZodObject<
        { private: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodString>> },
        z.core.$loose
      >
    >;
  },
  z.core.$loose
>;
/** One event as Google's Calendar API returns it; only what the brain reads. */
export const googleEventSchema: GoogleEventSchema = z.looseObject({
  id: z.string().min(1),
  status: z.string().optional(),
  summary: z.string().optional(),
  description: z.string().optional(),
  location: z.string().optional(),
  htmlLink: z.string().optional(),
  updated: z.string().optional(),
  start: momentSchema.optional(),
  end: momentSchema.optional(),
  recurrence: z.array(z.string()).optional(),
  recurringEventId: z.string().optional(),
  originalStartTime: momentSchema.optional(),
  extendedProperties: z
    .looseObject({ private: z.record(z.string(), z.string()).optional() })
    .optional(),
});
export type GoogleEvent = z.output<GoogleEventSchema>;

/** An event as the brain writes it to Google. */
export interface GoogleEventBody {
  summary: string;
  description: string;
  location: string;
  start: { date: string } | { dateTime: string; timeZone: string };
  end: { date: string } | { dateTime: string; timeZone: string };
  recurrence: string[];
  source?: { title: string; url: string };
}

const pad = (value: number, length = 2): string =>
  String(value).padStart(length, "0");

/** A day an event skips, as the line Google expects for it. */
function exclusion(entry: CalendarEntry, day: string): string {
  const compact = day.replaceAll("-", "");
  if (entry.allDay) return `EXDATE;VALUE=DATE:${compact}`;
  const zone = entry.timezone ?? "UTC";
  const { hour, minute, second } = wallTimeOf(entry.start, zone);
  return `EXDATE;TZID=${zone}:${compact}T${pad(hour)}${pad(minute)}${pad(second)}`;
}

/** The brain's event as Google keeps it. */
export function googleBodyOf(entry: CalendarEntry): GoogleEventBody {
  const zone = entry.timezone ?? "UTC";
  return {
    summary: entry.title,
    description: entry.description ?? "",
    location: entry.location ?? "",
    ...(entry.allDay
      ? {
          start: { date: utcDay(entry.start) },
          end: { date: utcDay(entry.end) },
        }
      : {
          start: { dateTime: entry.start.toISOString(), timeZone: zone },
          end: { dateTime: entry.end.toISOString(), timeZone: zone },
        }),
    recurrence: entry.recurrence
      ? [
          `RRULE:${entry.recurrence}`,
          ...entry.excludedDates.map((day) => exclusion(entry, day)),
        ]
      : [],
    ...(entry.url?.startsWith("https://")
      ? { source: { title: entry.title, url: entry.url } }
      : {}),
  };
}

/** Which version of the brain's event a body is. */
export function hashOf(body: GoogleEventBody): string {
  return new Bun.CryptoHasher("sha256")
    .update(JSON.stringify(body))
    .digest("hex")
    .slice(0, 32);
}

/** The brain event a Google event is a copy of, if it is one. */
export function brainEventOf(event: GoogleEvent): string | undefined {
  return event.extendedProperties?.private?.[BRAIN_EVENT];
}

interface Moment {
  instant: Date;
  allDay: boolean;
  timezone?: string;
}

function momentOf(
  moment: z.output<MomentSchema> | undefined,
): Moment | undefined {
  if (moment?.date) {
    const instant = new Date(`${moment.date}T00:00:00Z`);
    return Number.isNaN(instant.getTime())
      ? undefined
      : { instant, allDay: true };
  }
  if (!moment?.dateTime) return undefined;
  const instant = new Date(moment.dateTime);
  if (Number.isNaN(instant.getTime())) return undefined;
  return {
    instant,
    allDay: false,
    ...(moment.timeZone && isTimeZone(moment.timeZone)
      ? { timezone: moment.timeZone }
      : {}),
  };
}

/** The day of an occurrence, in the zone its event is planned in. */
function dayOf(moment: Moment): string {
  if (moment.allDay || !moment.timezone) return utcDay(moment.instant);
  const { year, month, day } = wallTimeOf(moment.instant, moment.timezone);
  return `${pad(year, 4)}-${pad(month)}-${pad(day)}`;
}

/** The days a recurrence's EXDATE lines name. */
function excludedDays(lines: readonly string[]): string[] {
  return lines
    .filter((line) => line.startsWith("EXDATE"))
    .flatMap((line) => line.slice(line.indexOf(":") + 1).split(","))
    .flatMap((value) => {
      const day = /^(\d{4})(\d{2})(\d{2})/.exec(value.trim());
      return day ? [`${day[1]}-${day[2]}-${day[3]}`] : [];
    });
}

/**
 * Google's events as calendar entries. An occurrence changed or dropped on
 * its own arrives as a separate event that names its series: the series
 * skips that day, and a changed one stands as an entry of its own.
 */
export function entriesOfGoogle(
  events: readonly GoogleEvent[],
): CalendarEntry[] {
  const overridden = events.reduce((days, event) => {
    const original = momentOf(event.originalStartTime);
    if (!event.recurringEventId || !original) return days;
    return days.set(event.recurringEventId, [
      ...(days.get(event.recurringEventId) ?? []),
      dayOf(original),
    ]);
  }, new Map<string, string[]>());

  return events.flatMap((event): CalendarEntry[] => {
    const start = momentOf(event.start);
    if (!start || event.status === "cancelled") return [];
    const end = momentOf(event.end);
    const summary = event.summary?.trim();
    const rule = event.recurrence
      ?.find((line) => line.startsWith("RRULE:"))
      ?.slice("RRULE:".length);
    return [
      {
        uid: event.id,
        title: summary === undefined || summary === "" ? "(No title)" : summary,
        start: start.instant,
        end:
          end && end.instant > start.instant
            ? end.instant
            : new Date(start.instant.getTime() + (start.allDay ? DAY_MS : 0)),
        allDay: start.allDay,
        ...(start.timezone ? { timezone: start.timezone } : {}),
        ...(event.location ? { location: event.location } : {}),
        ...(event.htmlLink ? { url: event.htmlLink } : {}),
        ...(event.description ? { description: event.description } : {}),
        ...(rule ? { recurrence: rule } : {}),
        excludedDates: [
          ...new Set([
            ...excludedDays(event.recurrence ?? []),
            ...(overridden.get(event.id) ?? []),
          ]),
        ].sort(),
        cancelled: false,
        ...(event.updated && !Number.isNaN(Date.parse(event.updated))
          ? { updated: new Date(event.updated) }
          : {}),
      },
    ];
  });
}

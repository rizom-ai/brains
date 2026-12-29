import type { EntityReader } from "@brains/sdk/services";
import type { EntityOf } from "@brains/sdk/entities";
import { sha256Hex } from "@brains/utils/hash";
import { z } from "@brains/utils/zod";
import { dayIn } from "./agenda";
import { eventEntity } from "./entity/event-entity";
import { utcDay } from "./model";
import { wallTimeOf } from "./zone";

type StoredEventRecord = EntityOf<typeof eventEntity>;

const times: {
  date: z.ZodString;
  startTime: z.ZodOptional<z.ZodString>;
  endTime: z.ZodOptional<z.ZodString>;
  endDate: z.ZodOptional<z.ZodString>;
} = {
  date: z.string().describe("The day it starts, or first started"),
  startTime: z.string().optional(),
  endTime: z.string().optional(),
  endDate: z.string().optional(),
};

type OpenedEventSchema = z.ZodObject<{
  id: z.ZodString;
  title: z.ZodString;
  notes: z.ZodString;
  date: z.ZodString;
  startTime: z.ZodOptional<z.ZodString>;
  endTime: z.ZodOptional<z.ZodString>;
  endDate: z.ZodOptional<z.ZodString>;
  timezone: z.ZodOptional<z.ZodString>;
  onCalendar: z.ZodOptional<z.ZodObject<typeof times>>;
  location: z.ZodOptional<z.ZodString>;
  url: z.ZodOptional<z.ZodString>;
  recurrence: z.ZodOptional<z.ZodString>;
  excludedDates: z.ZodOptional<z.ZodArray<z.ZodString>>;
  dateLabel: z.ZodOptional<z.ZodString>;
  cancelled: z.ZodBoolean;
  wordsRevision: z.ZodString;
  revision: z.ZodString;
}>;

/** One event the brain keeps, whole, as it was planned. */
export const openedEventSchema: OpenedEventSchema = z.object({
  id: z.string(),
  title: z.string(),
  notes: z.string(),
  ...times,
  timezone: z.string().optional().describe("The zone these times are in"),
  onCalendar: z
    .object(times)
    .optional()
    .describe("The same times in the calendar's own zone, where they differ"),
  location: z.string().optional(),
  url: z.string().optional(),
  recurrence: z.string().optional(),
  excludedDates: z.array(z.string()).optional(),
  dateLabel: z.string().optional(),
  cancelled: z.boolean(),
  wordsRevision: z.string().describe("The version of its title and notes"),
  revision: z.string(),
});
export type OpenedEvent = z.output<OpenedEventSchema>;

function versionOf(parts: unknown): string {
  return sha256Hex(JSON.stringify(parts)).slice(0, 16);
}

/** The version of an event's title and notes alone: moving it is no change to them. */
export function wordsRevisionOf(event: StoredEventRecord): string {
  return versionOf([event.metadata.title, event.content.trim()]);
}

/** The version of the whole event. */
export function revisionOf(event: StoredEventRecord): string {
  return versionOf([
    Object.entries(event.metadata).sort(([a], [b]) => a.localeCompare(b)),
    event.content.trim(),
  ]);
}

function clockIn(instant: Date, timezone: string): string {
  const { hour, minute } = wallTimeOf(instant, timezone);
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

type Times = NonNullable<OpenedEvent["onCalendar"]>;

/** When an event is, as people say it: the words `timesOf` reads back. */
function planOf(
  { metadata }: StoredEventRecord,
  calendarZone: string,
): Times & Pick<OpenedEvent, "timezone" | "onCalendar"> {
  const start = new Date(metadata.start);
  const over = metadata.end ? new Date(metadata.end) : start;
  // An event that ends as it starts has no length to state.
  const end = over.getTime() > start.getTime() ? over : undefined;
  if (metadata.allDay) {
    const date = utcDay(start);
    const last = end && utcDay(end);
    return { date, ...(last && last !== date ? { endDate: last } : {}) };
  }
  const timesIn = (zone: string): Times & { startTime: string } => {
    const date = dayIn(start, zone);
    const last = end && dayIn(end, zone);
    return {
      date,
      startTime: clockIn(start, zone),
      ...(end ? { endTime: clockIn(end, zone) } : {}),
      ...(last && last !== date ? { endDate: last } : {}),
    };
  };
  const timezone = metadata.timezone ?? calendarZone;
  const own = timesIn(timezone);
  const here = timesIn(calendarZone);
  // One that repeats may differ by another hour once a clock changes.
  const differs = !metadata.recurrence && here.startTime !== own.startTime;
  return { ...own, timezone, ...(differs ? { onCalendar: here } : {}) };
}

export function openedEventOf(
  event: StoredEventRecord,
  calendarZone: string,
): OpenedEvent {
  const { metadata } = event;
  const { location, url, recurrence, excludedDates, dateLabel } = metadata;
  return {
    id: event.id,
    title: metadata.title,
    notes: event.content.trim(),
    ...planOf(event, calendarZone),
    ...(location ? { location } : {}),
    ...(url ? { url } : {}),
    ...(recurrence ? { recurrence } : {}),
    ...(excludedDates?.length ? { excludedDates } : {}),
    ...(dateLabel ? { dateLabel } : {}),
    cancelled: metadata.cancelled === true,
    wordsRevision: wordsRevisionOf(event),
    revision: revisionOf(event),
  };
}

/** One event as its reader may see it; nothing when it is not here for them. */
export async function openEvent(
  entities: EntityReader,
  id: string,
  calendarZone: string,
): Promise<OpenedEvent | undefined> {
  const event = await entities.get(eventEntity, id);
  return event ? openedEventOf(event, calendarZone) : undefined;
}

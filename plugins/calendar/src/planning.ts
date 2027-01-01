import {
  defineAction,
  type ActionDefinition,
  type EntityReader,
  type OwnedEntityWriter,
} from "@brains/sdk/services";
import type { EntityOf } from "@brains/sdk/entities";
import { SdkError } from "@brains/contracts";
import { slugify } from "@brains/utils/string-utils";
import { z } from "@brains/utils/zod";
import { startOfDay } from "./agenda";
import { repeatProblem } from "./entity/entry";
import { eventEntity } from "./entity/event-entity";
import { eventMetadataSchema, type EventMetadata } from "./entity/schema";
import { instantOf, isTimeZone, offsetAt } from "./zone";

export const clockTime: z.ZodString = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, {
    message: "A clock time, such as 09:30",
  });

type WhenSchema = z.ZodObject<{
  date: z.ZodISODate;
  startTime: z.ZodOptional<z.ZodString>;
  endTime: z.ZodOptional<z.ZodString>;
  endDate: z.ZodOptional<z.ZodISODate>;
  timezone: z.ZodOptional<z.ZodString>;
}>;
export type WhenShape = WhenSchema["shape"];
/** When an event is, as people say it: a day and clock times in a zone. */
export const when: WhenShape = z.object({
  date: z.iso.date().describe("The day it starts: 2027-03-15"),
  startTime: clockTime
    .optional()
    .describe(
      "The clock time it starts, 24-hour: 09:30. Left out, it lasts all day.",
    ),
  endTime: clockTime.optional().describe("The clock time it ends: 10:30"),
  endDate: z.iso
    .date()
    .optional()
    .describe("The day it ends, for an event that runs past its first day"),
  timezone: z
    .string()
    .refine(isTimeZone, {
      message: "An IANA time zone, such as Europe/Amsterdam",
    })
    .optional()
    .describe(
      "The IANA zone the clock times are in. Left out, the calendar's own zone.",
    ),
}).shape;

type VisibilitySchema = z.ZodEnum<{
  restricted: "restricted";
  shared: "shared";
  public: "public";
}>;
/** Who sees an event: its Admins, the team, or anyone. */
const visibilitySchema: VisibilitySchema = z.enum([
  "restricted",
  "shared",
  "public",
]);

type AddInput = z.ZodObject<
  WhenShape & {
    title: z.ZodString;
    location: z.ZodOptional<z.ZodString>;
    url: z.ZodOptional<z.ZodString>;
    notes: z.ZodOptional<z.ZodString>;
    recurrence: z.ZodOptional<z.ZodString>;
    dateLabel: z.ZodOptional<z.ZodString>;
    visibility: z.ZodOptional<VisibilitySchema>;
  }
>;
export type PlannedOutput = z.ZodObject<{
  id: z.ZodString;
  start: z.ZodString;
  end: z.ZodOptional<z.ZodString>;
}>;
export const plannedOutput: PlannedOutput = z.object({
  id: z.string(),
  start: z.string(),
  end: z.string().optional(),
});

export const calendarAdd: ActionDefinition<"add", AddInput, PlannedOutput> =
  defineAction({
    name: "add",
    description:
      'Put an event in the calendar: its title, its day and, unless it lasts all day, its clock times as the user says them; the calendar works out the instants. Takes { title, date, startTime?, endTime?, endDate?, timezone?, location?, url?, notes?, recurrence?, dateLabel?, visibility? }. recurrence is an iCalendar rule such as FREQ=WEEKLY;BYDAY=MO. visibility is "restricted" unless said: "shared" makes it the whole team\'s, and "public" lets anyone see it and puts it on the site, so use it only when the user asks for a public event. dateLabel is how the date reads while it is not fixed, such as Early February 2027. Creates an "event" record and returns its id.',
    permission: "admin",
    input: z.object({
      title: z.string().trim().min(1).max(200),
      ...when,
      location: z.string().trim().min(1).max(300).optional(),
      url: z.string().url().optional(),
      notes: z.string().max(10_000).optional(),
      recurrence: z.string().trim().optional(),
      dateLabel: z.string().trim().min(1).max(80).optional(),
      visibility: visibilitySchema.optional(),
    }),
    output: plannedOutput,
  });

type RescheduleInput = z.ZodObject<WhenShape & { event: z.ZodString }>;
export const calendarReschedule: ActionDefinition<
  "reschedule",
  RescheduleInput,
  PlannedOutput
> = defineAction({
  name: "reschedule",
  description:
    'Move an event the brain keeps to another day or time, keeping everything else about it. Takes { event, date, startTime?, endTime?, endDate?, timezone? }: event is the id of its "event" record, as calendar_list names it; the times are given whole, as for add. A repeating event moves as a series.',
  permission: "admin",
  input: z.object({ event: z.string().min(1), ...when }),
  output: plannedOutput,
});

export function refuse(publicMessage: string): never {
  throw new SdkError("invalid_input", { publicMessage });
}

/** Refuse an event whose repeat rule could not be followed, saying why. */
function checkRepeats(metadata: EventMetadata): void {
  const problem = repeatProblem(metadata);
  if (problem) refuse(`The event was not saved: ${problem}`);
}

/** An instant as its zone writes it: 2027-07-05T10:00:00+02:00. */
function withOffset(instant: Date, timezone: string): string {
  const offset = offsetAt(instant, timezone);
  const minutes = Math.abs(offset) / 60_000;
  const pad = (value: number): string =>
    String(Math.floor(value)).padStart(2, "0");
  const wall = new Date(instant.getTime() + offset).toISOString().slice(0, 19);
  return `${wall}${offset < 0 ? "-" : "+"}${pad(minutes / 60)}:${pad(minutes % 60)}`;
}

function at(day: string, time: string, timezone: string): Date {
  const [year = 0, month = 1, date = 1] = day.split("-").map(Number);
  const [hour = 0, minute = 0] = time.split(":").map(Number);
  return instantOf(
    { year, month, day: date, hour, minute, second: 0 },
    timezone,
  );
}

/** The time fields of an event planned for a day and clock times in a zone. */
export function timesOf(
  input: z.output<WhenSchema>,
  calendarZone: string,
): Pick<EventMetadata, "start" | "end" | "allDay" | "timezone"> {
  const { date, startTime, endTime, endDate } = input;
  if (endDate && endDate < date) refuse("The event ends before it starts.");
  if (!startTime) {
    if (endTime) {
      return refuse("An event with an endTime needs a startTime too.");
    }
    return {
      start: `${date}T00:00:00Z`,
      ...(endDate && endDate !== date ? { end: `${endDate}T00:00:00Z` } : {}),
      allDay: true,
    };
  }
  const timezone = input.timezone ?? calendarZone;
  const start = at(date, startTime, timezone);
  const end = endTime
    ? at(endDate ?? date, endTime, timezone)
    : endDate
      ? startOfDay(endDate, timezone)
      : undefined;
  if (end && end.getTime() <= start.getTime()) {
    refuse(
      "The event ends before it starts: give a later endTime, or an endDate.",
    );
  }
  return {
    start: withOffset(start, timezone),
    ...(end ? { end: withOffset(end, timezone) } : {}),
    timezone,
  };
}

/** What `add` keeps: the record's id, fields, notes and who sees it. */
export function plannedEvent(
  input: z.output<AddInput>,
  calendarZone: string,
): {
  id: string;
  content: string;
  metadata: EventMetadata;
  visibility: z.output<VisibilitySchema>;
} {
  const fields: EventMetadata = {
    title: input.title,
    ...timesOf(input, calendarZone),
    ...(input.location ? { location: input.location } : {}),
    ...(input.url ? { url: input.url } : {}),
    ...(input.recurrence ? { recurrence: input.recurrence } : {}),
    ...(input.dateLabel ? { dateLabel: input.dateLabel } : {}),
  };
  checkRepeats(fields);
  const metadata = eventMetadataSchema.parse(fields);
  return {
    id: `${slugify(input.title)}-${input.date}`,
    content: input.notes ?? "",
    metadata,
    visibility: input.visibility ?? "restricted",
  };
}

/** An event's fields with its times replaced, the rest as they were. */
export function rescheduled(
  metadata: EventMetadata,
  input: z.output<WhenSchema>,
  calendarZone: string,
): EventMetadata {
  const {
    start: _start,
    end: _end,
    allDay: _allDay,
    timezone,
    ...rest
  } = metadata;
  return eventMetadataSchema.parse({
    ...rest,
    // A timed event stays in its own zone unless the move names another.
    ...timesOf(
      { ...input, timezone: input.timezone ?? timezone },
      calendarZone,
    ),
  });
}

export type EventAccess = EntityReader & OwnedEntityWriter<typeof eventEntity>;

/** Keep a planned event; one with that title on that day is already there. */
export async function addEvent(
  entities: EventAccess,
  input: z.output<AddInput>,
  calendarZone: string,
): Promise<z.output<PlannedOutput>> {
  const planned = plannedEvent(input, calendarZone);
  if (await entities.get(eventEntity, planned.id)) {
    refuse(
      `The calendar already has ${input.title} on ${input.date}: reschedule that event, or give this one another title.`,
    );
  }
  const { id } = await entities.create(eventEntity, planned);
  const { start, end } = planned.metadata;
  return { id, start, ...(end ? { end } : {}) };
}

/** What someone is told who names an event that is not there for them. */
export function noEvent(id: string): never {
  return refuse(`No event has the id ${id}: read calendar_list for the ids.`);
}

/** How often a change starts again before it is said that it did not go in. */
const TRIES = 5;

/**
 * Changes an event as it stands. When something else changed it in between,
 * the change is made again to what is there now, so neither is lost.
 */
export async function changeEvent(
  entities: EventAccess,
  id: string,
  change: (event: EntityOf<typeof eventEntity>) => {
    metadata: EventMetadata;
    content?: string;
  },
  tries: number = TRIES,
): Promise<z.output<PlannedOutput>> {
  const event = (await entities.get(eventEntity, id)) ?? noEvent(id);
  const next = change(event);
  checkRepeats(next.metadata);
  try {
    await entities.update(eventEntity, event, next);
  } catch (error) {
    const again =
      error instanceof SdkError && error.code === "conflict" && tries > 1;
    if (!again) throw error;
    return changeEvent(entities, id, change, tries - 1);
  }
  const { start, end } = next.metadata;
  return { id: event.id, start, ...(end ? { end } : {}) };
}

/** Move an event the brain keeps, as its caller may. */
export async function rescheduleEvent(
  entities: EventAccess,
  input: z.output<RescheduleInput>,
  calendarZone: string,
): Promise<z.output<PlannedOutput>> {
  return changeEvent(entities, input.event, ({ metadata }) => ({
    metadata: rescheduled(metadata, input, calendarZone),
  }));
}

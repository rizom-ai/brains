import {
  defineAction,
  defineWorkspaceAction,
  type ActionDefinition,
  type WorkspaceActionDefinition,
} from "@brains/sdk/services";
import { SdkError } from "@brains/contracts";
import { z } from "@brains/utils/zod";
import { eventMetadataSchema, type EventMetadata } from "./entity/schema";
import { isRecurrenceRule } from "./occurrences";
import { revisionOf, wordsRevisionOf } from "./opened-event";
import {
  clockTime,
  changeEvent,
  plannedOutput,
  refuse,
  timesOf,
  type EventAccess,
  type PlannedOutput,
} from "./planning";
import { isTimeZone } from "./zone";

type Planned = z.output<PlannedOutput>;

const TITLE_LENGTH = 200;
const LOCATION_LENGTH = 300;
const DATE_LABEL_LENGTH = 80;
/** The longest notes an event's page edits; longer ones are for the editor. */
const NOTES_LENGTH = 10_000;

const ASKED_FOR =
  "Did the user ask for this change to the event, or say that its plan is now this? Telling the new plan is a request: it is off, it is on again, we meet elsewhere. A question about it, or a suggestion they have not accepted, is not.";

type RewordInput = z.ZodObject<{
  event: z.ZodString;
  wordsRevision: z.ZodString;
  title: z.ZodOptional<z.ZodString>;
  notes: z.ZodOptional<z.ZodString>;
}>;
export const calendarReword: ActionDefinition<
  "reword",
  RewordInput,
  PlannedOutput
> = defineAction({
  name: "reword",
  description:
    "Change an event's title or notes. Read calendar_list with its id as event first, for open.wordsRevision and its current words. Send only what changes; notes replace the whole notes.",
  agentRequest: ASKED_FOR,
  permission: "admin",
  input: z.object({
    event: z.string().min(1),
    wordsRevision: z
      .string()
      .min(1)
      .describe(
        "Copy open.wordsRevision from calendar_list({event: id}). Never use an occurrence or guess a revision.",
      ),
    title: z.string().trim().min(1).max(TITLE_LENGTH).optional(),
    notes: z.string().max(NOTES_LENGTH).optional(),
  }),
  output: plannedOutput,
});

type DetailsInput = z.ZodObject<{
  event: z.ZodString;
  location: z.ZodOptional<z.ZodString>;
  url: z.ZodOptional<z.ZodString>;
  recurrence: z.ZodOptional<z.ZodString>;
  excludedDates: z.ZodOptional<z.ZodArray<z.ZodISODate>>;
  addExclusionsRevision: z.ZodOptional<z.ZodString>;
  removeExclusionsRevision: z.ZodOptional<z.ZodString>;
  dateLabel: z.ZodOptional<z.ZodString>;
  cancelled: z.ZodOptional<z.ZodBoolean>;
}>;
export const calendarDetails: ActionDefinition<
  "details",
  DetailsInput,
  PlannedOutput
> = defineAction({
  name: "details",
  description:
    "Change where an event is, its link, how it repeats (an iCalendar rule) or how its date reads, or call it off with cancelled true and back on with false; other calendars show a cancelled event as such, so prefer that to deleting it. Send only what changes; an empty text removes it. excludedDates is the whole list of days a repeating event skips.",
  agentRequest: ASKED_FOR,
  permission: "admin",
  input: z.object({
    event: z.string().min(1),
    location: z
      .string()
      .trim()
      .max(LOCATION_LENGTH)
      .optional()
      .describe(
        "Only a new meeting place. Never repeat the existing location when calling an event off. A reason is not a change of place.",
      ),
    url: z.string().trim().optional(),
    recurrence: z.string().trim().optional(),
    excludedDates: z
      .array(z.iso.date())
      .max(500)
      .optional()
      .describe(
        "Only to change skipped days. Otherwise omit (null in strict calls), never default to []. First read calendar_list({event: id}). To skip a day, keep all open.excludedDates, add that day and set addExclusionsRevision to open.revision.",
      ),
    addExclusionsRevision: z
      .string()
      .min(1)
      .optional()
      .describe(
        "Required when adding skipped days. Copy open.revision, not open.wordsRevision. Omit for all other changes.",
      ),
    removeExclusionsRevision: z
      .string()
      .min(1)
      .optional()
      .describe(
        "Only for removing a date from open.excludedDates on request. Copy open.revision. Omit when adding a skipped day or changing cancellation status.",
      ),
    dateLabel: z.string().trim().max(DATE_LABEL_LENGTH).optional(),
    cancelled: z
      .boolean()
      .optional()
      .describe(
        "Before calling an event off, find the occurrence by date if given, then read calendar_list({event: id}) and check open.cancelled. For one occurrence of a series use excludedDates instead. Only for a standalone event or the entire series send event and cancelled: true. False puts it back on. Include another change only if stated. Neither changes skipped days.",
      ),
  }),
  output: plannedOutput,
});

type EditInput = z.ZodObject<{
  event: z.ZodString;
  revision: z.ZodString;
  title: z.ZodString;
  date: z.ZodISODate;
  startTime: z.ZodOptional<z.ZodString>;
  endTime: z.ZodOptional<z.ZodString>;
  endDate: z.ZodOptional<z.ZodString>;
  timezone: z.ZodOptional<z.ZodString>;
  location: z.ZodOptional<z.ZodString>;
  url: z.ZodOptional<z.ZodString>;
  recurrence: z.ZodOptional<z.ZodString>;
  dateLabel: z.ZodOptional<z.ZodString>;
  notes: z.ZodOptional<z.ZodString>;
}>;
/** The whole event as its page's form holds it: what is empty there is gone. */
export const calendarEdit: WorkspaceActionDefinition<
  "edit",
  EditInput,
  PlannedOutput
> = defineWorkspaceAction({
  name: "edit",
  label: "Edit event",
  permission: "admin",
  // The brain changes one thing at a time: reword, reschedule or details.
  agent: false,
  input: z.object({
    event: z.string().min(1),
    revision: z.string().min(1),
    title: z.string().trim().min(1).max(TITLE_LENGTH),
    date: z.iso.date(),
    startTime: z.string().trim().optional(),
    endTime: z.string().trim().optional(),
    endDate: z.string().trim().optional(),
    timezone: z.string().trim().optional(),
    location: z.string().trim().max(LOCATION_LENGTH).optional(),
    url: z.string().trim().optional(),
    recurrence: z.string().trim().optional(),
    dateLabel: z.string().trim().max(DATE_LABEL_LENGTH).optional(),
    notes: z.string().max(NOTES_LENGTH).optional(),
  }),
  output: plannedOutput,
});

type Details = Omit<
  z.output<DetailsInput>,
  "event" | "addExclusionsRevision" | "removeExclusionsRevision"
>;

/** An event's fields with some of its details changed; an empty one is gone. */
function withDetails(metadata: EventMetadata, changes: Details): EventMetadata {
  const next = { ...metadata, ...changes };
  const { recurrence } = changes;
  if (recurrence && !isRecurrenceRule(recurrence)) {
    refuse(
      "How it repeats is an iCalendar rule, such as FREQ=WEEKLY;BYDAY=MO.",
    );
  }
  const kept = Object.fromEntries(
    Object.entries(next).filter(
      ([, value]) =>
        value !== undefined &&
        value !== "" &&
        value !== false &&
        !(Array.isArray(value) && value.length === 0),
    ),
  );
  const checked = eventMetadataSchema.safeParse(kept);
  if (checked.success) return checked.data;
  return refuse(
    `The event was not saved: ${checked.error.issues
      .map(({ path, message }) => `${path.join(".")}: ${message}`)
      .join("; ")}.`,
  );
}

function changedMeanwhile(what: string): never {
  throw new SdkError("conflict", {
    publicMessage: `Someone else changed this ${what} since you opened it, so it was not saved. Keep a copy of yours, then press Cancel to see theirs.`,
  });
}

/** Changes an event's title or notes, unless someone else did meanwhile. */
export async function rewordEvent(
  entities: EventAccess,
  input: z.output<RewordInput>,
): Promise<Planned> {
  return changeEvent(entities, input.event, (event) => {
    if (wordsRevisionOf(event) !== input.wordsRevision) {
      changedMeanwhile("text");
    }
    return {
      metadata: {
        ...event.metadata,
        title: input.title ?? event.metadata.title,
      },
      ...(input.notes === undefined ? {} : { content: input.notes.trim() }),
    };
  });
}

/** Changes the details named and leaves everything else as it was. */
export async function changeDetails(
  entities: EventAccess,
  {
    event: id,
    excludedDates,
    addExclusionsRevision,
    removeExclusionsRevision,
    ...changes
  }: z.output<DetailsInput>,
): Promise<Planned> {
  const revision = addExclusionsRevision ?? removeExclusionsRevision;
  if (excludedDates === undefined && revision !== undefined) {
    refuse("Only send a skipped-days revision with excludedDates.");
  }
  return changeEvent(entities, id, (event) => {
    const { metadata } = event;
    if (excludedDates === undefined) {
      return { metadata: withDetails(metadata, changes) };
    }
    // Compare with the caller's read on every attempt, including the first.
    if (revision === undefined) {
      refuse(
        "Read this event with calendar_list. Send open.revision as addExclusionsRevision to skip days or removeExclusionsRevision to restore them.",
      );
    }
    if (revision !== revisionOf(event)) {
      throw new SdkError("conflict", {
        publicMessage:
          "The event changed. Read it again with calendar_list before changing skipped days.",
      });
    }
    const previous = metadata.excludedDates ?? [];
    const adds = excludedDates.some((day) => !previous.includes(day));
    const removes = previous.some((day) => !excludedDates.includes(day));
    // One direction per write: an incomplete addition must never restore a day.
    if (
      (addExclusionsRevision !== undefined && (!adds || removes)) ||
      (removeExclusionsRevision !== undefined && (!removes || adds))
    ) {
      refuse(
        "To skip a day, keep all open.excludedDates and send open.revision as addExclusionsRevision. To restore a skipped day, remove it separately with removeExclusionsRevision. Otherwise omit all three fields.",
      );
    }
    return { metadata: withDetails(metadata, { ...changes, excludedDates }) };
  });
}

/** A form's field as it was left: nothing when empty. */
function filled(value: string | undefined): string | undefined {
  return value === "" ? undefined : value;
}

/** A day or clock time of the form, or what it should look like. */
function read(
  schema: z.ZodType<string>,
  value: string | undefined,
  expected: string,
): string | undefined {
  const text = filled(value);
  if (text !== undefined && !schema.safeParse(text).success) refuse(expected);
  return text;
}

/** Saves the whole event as its page's form holds it. */
export async function editEvent(
  entities: EventAccess,
  input: z.output<EditInput>,
  calendarZone: string,
): Promise<Planned> {
  const zone = filled(input.timezone);
  if (zone && !isTimeZone(zone)) {
    refuse("The time zone is a name such as Europe/Amsterdam.");
  }
  const { start, end, allDay, timezone } = timesOf(
    {
      date: input.date,
      startTime: read(
        clockTime,
        input.startTime,
        "Write when it starts as a clock time, such as 09:30.",
      ),
      endTime: read(
        clockTime,
        input.endTime,
        "Write when it ends as a clock time, such as 10:30.",
      ),
      endDate: read(
        z.iso.date(),
        input.endDate,
        "Write the last day as 2027-03-15.",
      ),
      timezone: zone,
    },
    calendarZone,
  );
  return changeEvent(entities, input.event, (event) => {
    if (revisionOf(event) !== input.revision) changedMeanwhile("event");
    const { excludedDates, cancelled } = event.metadata;
    return {
      metadata: withDetails(
        {
          title: input.title,
          start,
          end,
          allDay,
          timezone,
          excludedDates,
          cancelled,
        },
        {
          location: input.location,
          url: input.url,
          recurrence: input.recurrence,
          dateLabel: input.dateLabel,
        },
      ),
      content: input.notes?.trim() ?? "",
    };
  });
}

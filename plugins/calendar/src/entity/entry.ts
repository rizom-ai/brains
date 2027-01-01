import { DAY_MS, utcDay, type CalendarEntry } from "../model";
import { writtenProblem } from "../recurrence";
import { wallTimeAsUtc, wallTimeOf } from "../zone";
import type { EventMetadata } from "./schema";

/** What the calendar reads of a stored event. */
export interface StoredEvent {
  readonly id: string;
  readonly content: string;
  readonly updated?: string | undefined;
  readonly metadata: EventMetadata;
}

/** The day an event starts on, as its own zone shows it. */
export function startDay(
  metadata: Pick<EventMetadata, "start" | "timezone" | "allDay">,
): string {
  const start = new Date(metadata.start);
  return metadata.allDay || !metadata.timezone
    ? utcDay(start)
    : utcDay(new Date(wallTimeAsUtc(wallTimeOf(start, metadata.timezone))));
}

/**
 * Why an event is not kept with how it repeats; nothing when it can be. One
 * that is called off can be, so an event with a wrong rule can be as well.
 */
export function repeatProblem(
  metadata: Pick<
    EventMetadata,
    "allDay" | "timezone" | "recurrence" | "cancelled"
  > & { readonly start: string | Date },
): string | undefined {
  if (metadata.cancelled) return undefined;
  return writtenProblem({
    start: new Date(metadata.start),
    allDay: metadata.allDay === true,
    timezone: metadata.timezone,
    recurrence: metadata.recurrence,
  });
}

/** A stored event as the calendar reads it: its end exclusive, its notes its description. */
export function entryOfEvent(event: StoredEvent): CalendarEntry {
  const { metadata } = event;
  const start = new Date(metadata.start);
  const allDay = metadata.allDay === true;
  const last = metadata.end ? new Date(metadata.end) : start;
  const description = event.content.trim();
  return {
    uid: event.id,
    title: metadata.title,
    start,
    // An all-day event names its last day; it is over at the midnight after.
    end: allDay ? new Date(last.getTime() + DAY_MS) : last,
    allDay,
    timezone: metadata.timezone,
    location: metadata.location,
    url: metadata.url,
    description: description || undefined,
    recurrence: metadata.recurrence,
    excludedDates: metadata.excludedDates ?? [],
    cancelled: metadata.cancelled === true,
    updated: event.updated ? new Date(event.updated) : undefined,
  };
}

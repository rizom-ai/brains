/** @jsxImportSource react */
import type { JSX } from "react";
import { StructuredContentFormatter } from "@brains/content-formatters";
import {
  createTemplate,
  type Template,
} from "@brains/sdk/internal/site-runtime";
import { z } from "@rizom/site";
import { Part } from "../foundation/parts";
import { EntryList, type Entry } from "./list";

/**
 * The activities page's events: the brain's public events, read through the
 * calendar's datasource (see ../events-datasource), what is planned above
 * what has been. Its words are spliced over the live events by the content
 * overlay.
 */

type EventSchema = z.ZodObject<{
  id: z.ZodString;
  title: z.ZodString;
  day: z.ZodString;
  lastDay: z.ZodNullable<z.ZodString>;
  time: z.ZodNullable<z.ZodString>;
  dateLabel: z.ZodNullable<z.ZodString>;
  location: z.ZodNullable<z.ZodString>;
  url: z.ZodNullable<z.ZodString>;
  text: z.ZodNullable<z.ZodString>;
  repeats: z.ZodBoolean;
  cancelled: z.ZodBoolean;
}>;

/** A public event as the calendar's datasource hands it over. */
const eventSchema: EventSchema = z.object({
  id: z.string(),
  title: z.string(),
  day: z.string(),
  lastDay: z.string().nullable(),
  time: z.string().nullable(),
  dateLabel: z.string().nullable(),
  location: z.string().nullable(),
  url: z.string().nullable(),
  text: z.string().nullable(),
  repeats: z.boolean(),
  cancelled: z.boolean(),
});
type PublicEvent = z.output<EventSchema>;

type EventsSchema = z.ZodObject<{
  upcoming: z.ZodDefault<z.ZodArray<EventSchema>>;
  previous: z.ZodDefault<z.ZodArray<EventSchema>>;
  feed: z.ZodDefault<z.ZodNullable<z.ZodString>>;
}>;

/** The events a page lists; none, and no address, without a calendar. */
export const eventsSchema: EventsSchema = z.object({
  upcoming: z.array(eventSchema).default([]),
  previous: z.array(eventSchema).default([]),
  /** The path of the calendar address visitors subscribe to. */
  feed: z.string().nullable().default(null),
});

type CopySchema = z.ZodObject<{
  label: z.ZodDefault<z.ZodString>;
  heading: z.ZodDefault<z.ZodString>;
  intro: z.ZodDefault<z.ZodString>;
  upcomingLabel: z.ZodDefault<z.ZodString>;
  previousLabel: z.ZodDefault<z.ZodString>;
  joinLabel: z.ZodDefault<z.ZodString>;
  joinHref: z.ZodDefault<z.ZodString>;
  subscribe: z.ZodDefault<z.ZodString>;
}>;

const copySchema: CopySchema = z.object({
  label: z.string().default("Events"),
  heading: z.string().default("Where people meet"),
  intro: z
    .string()
    .default(
      "Evenings and meetings that bring people together around a shared problem.",
    ),
  upcomingLabel: z.string().default("Upcoming"),
  previousLabel: z.string().default("Previous"),
  joinLabel: z.string().default("Join the kick-off"),
  joinHref: z.string().default("/contact?topic=Digital%20Autonomy%20kick-off"),
  subscribe: z.string().default("Add these to your calendar"),
});

export const activitiesEventsSchema: z.ZodObject<
  EventsSchema["shape"] & CopySchema["shape"]
> = eventsSchema.extend(copySchema.shape);

const dayFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const at = (day: string): Date => new Date(`${day}T00:00:00Z`);

/** When an event is: its date phrase when it has one, else its day or days. */
function when(event: PublicEvent): string {
  if (event.dateLabel) return event.dateLabel;
  if (!event.lastDay) return dayFormat.format(at(event.day));
  // Days of one month share its name: 5–7 April 2027.
  return event.day.slice(0, 7) === event.lastDay.slice(0, 7)
    ? `${Number(event.day.slice(8))}–${dayFormat.format(at(event.lastDay))}`
    : `${dayFormat.format(at(event.day))} – ${dayFormat.format(at(event.lastDay))}`;
}

/** An event as a line of the list: its place under its words, or in their stead. */
function entryOf(event: PublicEvent): Entry {
  const place = [
    event.cancelled ? "Cancelled" : null,
    event.dateLabel ? null : event.time,
    event.location,
  ]
    .flatMap((part) => (part ? [part] : []))
    .join(" · ");
  // The first paragraph of its notes says what it is.
  const text = event.text?.split(/\n\s*\n/)[0]?.trim() ?? "";
  return {
    when: when(event),
    title: event.title,
    text: text || place,
    note: text ? place : "",
    href: event.url,
  };
}

export function ActivitiesEvents(
  data: z.output<typeof activitiesEventsSchema>,
): JSX.Element {
  return (
    <Part
      id="events"
      kind="act"
      label={data.label}
      heading={data.heading}
      intro={data.intro}
    >
      {data.upcoming.length > 0 && (
        <div className="act-group">
          <p className="act-label">{data.upcomingLabel}</p>
          <EntryList entries={data.upcoming.map(entryOf)} />
        </div>
      )}
      {(data.joinLabel || (data.feed && data.upcoming.length > 0)) && (
        <p className="act-doors">
          {data.joinLabel && data.joinHref && (
            <a className="sup-button" href={data.joinHref}>
              {data.joinLabel}
            </a>
          )}
          {data.feed && data.upcoming.length > 0 && (
            <a className="act-link" href={data.feed}>
              {data.subscribe}
            </a>
          )}
        </p>
      )}
      {data.previous.length > 0 && (
        <div className="act-group act-group--past">
          <p className="act-label">{data.previousLabel}</p>
          <EntryList entries={data.previous.map(entryOf)} />
        </div>
      )}
    </Part>
  );
}

const copyFormatter = new StructuredContentFormatter(copySchema, {
  title: "Events",
  mappings: [
    { key: "label", label: "Label", type: "string" },
    { key: "heading", label: "Heading", type: "string" },
    { key: "intro", label: "Intro", type: "string" },
    { key: "upcomingLabel", label: "Upcoming label", type: "string" },
    { key: "previousLabel", label: "Previous label", type: "string" },
    { key: "joinLabel", label: "Join label", type: "string" },
    { key: "joinHref", label: "Join link", type: "string" },
    { key: "subscribe", label: "Subscribe", type: "string" },
  ],
});

export const activitiesEventsTemplate: Template = createTemplate({
  name: "activities-events",
  description:
    "The activities page's events: the brain's public events, planned above held",
  schema: activitiesEventsSchema,
  dataSourceId: "rizom:events",
  overlayFormatter: copyFormatter,
  requiredPermission: "public",
  layout: { component: ActivitiesEvents },
});

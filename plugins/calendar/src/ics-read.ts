import { z } from "@brains/utils/zod";
import ICAL from "ical.js";
import { DAY_MS, utcDay, type CalendarEntry } from "./model";
import {
  instantOf,
  isTimeZone,
  wallTimeAsUtc,
  wallTimeOf,
  type WallTime,
} from "./zone";

/** A calendar as read from iCalendar text. */
export interface ReadCalendar {
  readonly name?: string | undefined;
  readonly entries: CalendarEntry[];
}

const NO_TITLE = "(no title)";

/** A component as ical.js parses it: its name, properties and parts. */
const jCalSchema = z.tuple([
  z.string(),
  z.array(z.unknown()),
  z.array(z.unknown()),
]);

function wallOf(time: ICAL.Time): WallTime {
  return {
    year: time.year,
    month: time.month,
    day: time.day,
    hour: time.isDate ? 0 : time.hour,
    minute: time.isDate ? 0 : time.minute,
    second: time.isDate ? 0 : time.second,
  };
}

/** The zones a calendar defines itself, by the name its events use. */
function definedZones(calendar: ICAL.Component): Map<string, ICAL.Timezone> {
  return new Map(
    calendar.getAllSubcomponents("vtimezone").flatMap((component) => {
      const tzid = component.getFirstPropertyValue("tzid");
      return typeof tzid === "string"
        ? [[tzid, new ICAL.Timezone({ component, tzid })] as const]
        : [];
    }),
  );
}

function textOf(component: ICAL.Component, name: string): string | undefined {
  const value = component.getFirstPropertyValue(name);
  return typeof value === "string" && value.trim() ? value : undefined;
}

function timesOf(component: ICAL.Component, name: string): ICAL.Property[] {
  return component.getAllProperties(name);
}

/** One VEVENT as an entry; none for one without a start. */
function entryOf(
  event: ICAL.Component,
  index: number,
  zones: Map<string, ICAL.Timezone>,
): (CalendarEntry & { readonly overrides?: Date | undefined }) | undefined {
  const startProperty = event.getFirstProperty("dtstart");
  const startValue = startProperty?.getFirstValue();
  if (!startProperty || !(startValue instanceof ICAL.Time)) return undefined;

  /** The instant a time names, by its own zone or the calendar's definition of it. */
  const instant = (property: ICAL.Property, time: ICAL.Time): Date => {
    const wall = wallOf(time);
    const tzid = property.getParameter("tzid");
    if (time.isDate || time.zone.tzid === "UTC" || typeof tzid !== "string") {
      return new Date(wallTimeAsUtc(wall));
    }
    if (isTimeZone(tzid)) return instantOf(wall, tzid);
    const defined = zones.get(tzid);
    return new Date(
      wallTimeAsUtc(wall) - (defined ? defined.utcOffset(time) * 1000 : 0),
    );
  };
  const instantOfProperty = (name: string): Date | undefined => {
    const property = event.getFirstProperty(name);
    const value = property?.getFirstValue();
    return property && value instanceof ICAL.Time
      ? instant(property, value)
      : undefined;
  };

  const allDay = startValue.isDate;
  const start = instant(startProperty, startValue);
  const tzid = startProperty.getParameter("tzid");
  const timezone =
    !allDay && typeof tzid === "string" && isTimeZone(tzid) ? tzid : undefined;
  const duration = event.getFirstPropertyValue("duration");
  const end =
    instantOfProperty("dtend") ??
    (duration instanceof ICAL.Duration
      ? new Date(start.getTime() + duration.toSeconds() * 1000)
      : new Date(start.getTime() + (allDay ? DAY_MS : 0)));
  const rule = event.getFirstPropertyValue("rrule");
  /** The day an instant falls on, as the event's own zone shows it. */
  const dayOf = (at: Date): string =>
    allDay
      ? utcDay(at)
      : utcDay(new Date(wallTimeAsUtc(wallTimeOf(at, timezone ?? "UTC"))));
  const excludedDates = timesOf(event, "exdate").flatMap((property) =>
    property
      .getValues()
      .flatMap((value) =>
        value instanceof ICAL.Time ? [dayOf(instant(property, value))] : [],
      ),
  );
  const overrides = instantOfProperty("recurrence-id");
  const uid = textOf(event, "uid") ?? `event-${index}`;
  return {
    uid: overrides ? `${uid}#${dayOf(overrides)}` : uid,
    title: textOf(event, "summary") ?? NO_TITLE,
    start,
    end: end.getTime() < start.getTime() ? start : end,
    allDay,
    timezone,
    location: textOf(event, "location"),
    url: textOf(event, "url"),
    description: textOf(event, "description"),
    recurrence:
      !overrides && rule instanceof ICAL.Recur ? rule.toString() : undefined,
    excludedDates,
    cancelled: textOf(event, "status")?.toUpperCase() === "CANCELLED",
    updated: instantOfProperty("last-modified") ?? instantOfProperty("dtstamp"),
    overrides,
  };
}

/**
 * Read iCalendar text (RFC 5545). An occurrence a series moved or changed
 * comes as an entry of its own, and its series skips that day.
 */
export function fromICalendar(text: string): ReadCalendar {
  const calendar = parse(text);
  const zones = definedZones(calendar);
  const read = calendar
    .getAllSubcomponents("vevent")
    .flatMap((event, index) => entryOf(event, index, zones) ?? []);
  const moved = read.flatMap((entry) =>
    entry.overrides ? [{ series: entry.uid.split("#")[0], entry }] : [],
  );
  const entries = read.map(({ overrides: _overrides, ...entry }) => {
    if (!entry.recurrence) return entry;
    const days = moved
      .filter(({ series }) => series === entry.uid)
      .map(({ entry: override }) => override.uid.slice(entry.uid.length + 1));
    return days.length > 0
      ? { ...entry, excludedDates: [...entry.excludedDates, ...days] }
      : entry;
  });
  return { name: textOf(calendar, "x-wr-calname"), entries };
}

function parse(text: string): ICAL.Component {
  try {
    const parsed: unknown = ICAL.parse(text);
    // Text holding several calendars parses as a list of them: the first.
    const first: unknown =
      Array.isArray(parsed) && Array.isArray(parsed[0]) ? parsed[0] : parsed;
    const component = new ICAL.Component(jCalSchema.parse(first));
    if (component.name !== "vcalendar") throw new Error("no calendar");
    return component;
  } catch {
    throw new Error("This is not an iCalendar file");
  }
}

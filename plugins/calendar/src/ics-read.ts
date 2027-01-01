import { z } from "@brains/utils/zod";
import ICAL from "ical.js";
import { truncateText } from "@brains/utils/string-utils";
import { DAY_MS, utcDay, type CalendarEntry, type UnreadEntry } from "./model";
import { boundZoneRules, checkUntil, problemOf } from "./recurrence";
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
  /** The events that could not be read; the others were. */
  readonly unread: UnreadEntry[];
}

const NO_TITLE = "(no title)";
const UNREAD_TITLE_LENGTH = 200;

/** A component as ical.js parses it: its name, properties and parts. */
const jCalSchema = z.tuple([
  z.string(),
  z.array(z.unknown()),
  z.array(z.unknown()),
]);

/** A rule as ical.js parses it, before it makes times of its parts. */
const parsedRuleSchema = z.looseObject({ until: z.string().optional() });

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
      boundZoneRules(component);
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

/** How far a zone the calendar defines is from UTC at a time; not at all when it does not. */
function offsetIn(
  tzid: string,
  time: ICAL.Time,
  zones: Map<string, ICAL.Timezone>,
): number {
  try {
    return (zones.get(tzid)?.utcOffset(time) ?? 0) * 1000;
  } catch {
    throw new Error(
      `The calendar's own time zone ${tzid} does not say when its clocks change`,
    );
  }
}

/** The rule an event repeats by, as the library writes it. */
function ruleOf(event: ICAL.Component): string | undefined {
  const property = event.getFirstProperty("rrule");
  const rule = property?.getFirstValue();
  if (!property || !(rule instanceof ICAL.Recur)) return undefined;
  const { until } = parsedRuleSchema.parse(property.jCal[3]);
  if (until !== undefined) checkUntil(until, "parsed");
  return rule.toString();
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
    return new Date(wallTimeAsUtc(wall) - offsetIn(tzid, time, zones));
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
    recurrence: overrides ? undefined : ruleOf(event),
    excludedDates,
    cancelled: textOf(event, "status")?.toUpperCase() === "CANCELLED",
    updated: instantOfProperty("last-modified") ?? instantOfProperty("dtstamp"),
    overrides,
  };
}

/**
 * Read iCalendar text (RFC 5545). An occurrence a series moved or changed
 * comes as an entry of its own, and its series skips that day. An event that
 * cannot be read is named, and never keeps the others from being read.
 */
export function fromICalendar(text: string): ReadCalendar {
  const { calendar, unread } = parse(text);
  const zones = definedZones(calendar);
  const results = calendar.getAllSubcomponents("vevent").map((event, index) => {
    try {
      return { entry: entryOf(event, index, zones) };
    } catch (error) {
      return { unread: unreadEntry(textOf(event, "summary"), error) };
    }
  });
  const read = results.flatMap(({ entry }) => entry ?? []);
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
  return {
    name: textOf(calendar, "x-wr-calname"),
    entries,
    unread: [...unread, ...results.flatMap((result) => result.unread ?? [])],
  };
}

function unreadEntry(title: string | undefined, error: unknown): UnreadEntry {
  return {
    title: truncateText(title ?? NO_TITLE, UNREAD_TITLE_LENGTH),
    problem: problemOf(error),
  };
}

function parse(text: string): {
  calendar: ICAL.Component;
  unread: UnreadEntry[];
} {
  try {
    return { calendar: parseCalendar(text), unread: [] };
  } catch {
    // One line the library cannot read fails the whole text.
    const { readable, unread } = withoutUnreadable(text);
    try {
      return { calendar: parseCalendar(readable), unread };
    } catch {
      throw new Error("This is not an iCalendar file");
    }
  }
}

function parseCalendar(text: string): ICAL.Component {
  const parsed: unknown = ICAL.parse(text);
  // Text holding several calendars parses as a list of them: the first.
  const first: unknown =
    Array.isArray(parsed) && Array.isArray(parsed[0]) ? parsed[0] : parsed;
  const component = new ICAL.Component(jCalSchema.parse(first));
  if (component.name !== "vcalendar") throw new Error("no calendar");
  return component;
}

const EVENT_START = /^(?=BEGIN:VEVENT[ \t]*\r?$)/im;
const EVENT_END = /^END:VEVENT[ \t]*\r?$/im;

/** iCalendar text without the events that do not parse by themselves. */
function withoutUnreadable(text: string): {
  readable: string;
  unread: UnreadEntry[];
} {
  const [head = "", ...parts] = text.split(EVENT_START);
  const read = parts.map((part) => {
    const end = EVENT_END.exec(part);
    const length = end ? end.index + end[0].length : part.length;
    const event = part.slice(0, length);
    try {
      ICAL.parse(event);
      return { text: part };
    } catch (error) {
      return {
        // What follows the last event, such as the end of the calendar.
        text: part.slice(length).trimStart(),
        unread: unreadEntry(titleIn(event), error),
      };
    }
  });
  return {
    readable: [head, ...read.map((part) => part.text)].join(""),
    unread: read.flatMap((part) => part.unread ?? []),
  };
}

/** The title in the text of an event that does not parse. */
function titleIn(event: string): string | undefined {
  const line = event
    .replace(/\r?\n[ \t]/g, "")
    .split(/\r?\n/)
    .find((candidate) => /^SUMMARY[:;]/i.test(candidate));
  try {
    const value = line && ICAL.Property.fromString(line).getFirstValue();
    return typeof value === "string" && value.trim() ? value : undefined;
  } catch {
    return undefined;
  }
}

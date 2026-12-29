import ICAL from "ical.js";
import { DAY_MS, type CalendarEntry } from "./model";
import { isRecurrenceRule } from "./occurrences";
import { offsetAt, wallTimeOf, type WallTime } from "./zone";

/** A calendar to write: its name, the host its UIDs belong to, and its events. */
export interface CalendarDocument {
  readonly name: string;
  readonly host: string;
  readonly entries: readonly CalendarEntry[];
  readonly now: Date;
}

const MINUTE_MS = 60_000;
/** How many years of a zone's clock changes are written ahead of now. */
const ZONE_YEARS_AHEAD = 5;
const ZONE_YEARS_BACK = 10;

function utc(instant: Date): ICAL.Time {
  return ICAL.Time.fromJSDate(instant, true);
}

function floating(wall: WallTime, isDate = false): ICAL.Time {
  return new ICAL.Time({ ...wall, isDate }, ICAL.Timezone.localTimezone);
}

/** A time in the form the entry's start takes: a day, a zoned wall time, or UTC. */
function timeProperty(
  name: string,
  instant: Date,
  entry: CalendarEntry,
  zone: string | undefined,
): ICAL.Property {
  const property = new ICAL.Property(name);
  if (entry.allDay) {
    property.resetType("date");
    property.setValue(floating(wallTimeOf(instant, "UTC"), true));
  } else if (zone) {
    property.setParameter("tzid", zone);
    property.setValue(floating(wallTimeOf(instant, zone)));
  } else {
    property.setValue(utc(instant));
  }
  return property;
}

/** A repeating timed event is written in its zone, so it follows the zone's clock. */
function zoneOf(entry: CalendarEntry): string | undefined {
  return !entry.allDay && entry.timezone && repeats(entry)
    ? entry.timezone
    : undefined;
}

function repeats(entry: CalendarEntry): boolean {
  return entry.recurrence !== undefined && isRecurrenceRule(entry.recurrence);
}

/** The instant an excluded day's occurrence would have started. */
function excludedStart(entry: CalendarEntry, day: string): Date {
  const zone = zoneOf(entry) ?? "UTC";
  const wall = wallTimeOf(entry.start, zone);
  const [year = 0, month = 1, date = 1] = day.split("-").map(Number);
  const asUtc = Date.UTC(
    year,
    month - 1,
    date,
    wall.hour,
    wall.minute,
    wall.second,
  );
  return new Date(asUtc - offsetAt(new Date(asUtc), zone));
}

function eventOf(
  entry: CalendarEntry,
  document: CalendarDocument,
): ICAL.Component {
  const event = new ICAL.Component("vevent");
  const zone = zoneOf(entry);
  event.addPropertyWithValue("uid", `${entry.uid}@${document.host}`);
  event.addPropertyWithValue("summary", entry.title);
  event.addProperty(timeProperty("dtstart", entry.start, entry, zone));
  if (entry.end.getTime() > entry.start.getTime()) {
    event.addProperty(timeProperty("dtend", entry.end, entry, zone));
  }
  if (entry.recurrence && repeats(entry)) {
    event.addPropertyWithValue(
      "rrule",
      ICAL.Recur.fromString(entry.recurrence.trim()),
    );
    entry.excludedDates.forEach((day) =>
      event.addProperty(
        timeProperty("exdate", excludedStart(entry, day), entry, zone),
      ),
    );
  }
  if (entry.location) event.addPropertyWithValue("location", entry.location);
  if (entry.url) event.addPropertyWithValue("url", entry.url);
  if (entry.description) {
    event.addPropertyWithValue("description", entry.description);
  }
  if (entry.cancelled) event.addPropertyWithValue("status", "CANCELLED");
  event.addPropertyWithValue("dtstamp", utc(entry.updated ?? document.now));
  return event;
}

/** The minute a zone's offset changes between two instants a day apart or less. */
function changeBetween(zone: string, before: number, after: number): number {
  if (after - before <= MINUTE_MS) return after;
  const middle =
    before + Math.floor((after - before) / 2 / MINUTE_MS) * MINUTE_MS;
  return offsetAt(new Date(middle), zone) === offsetAt(new Date(before), zone)
    ? changeBetween(zone, middle, after)
    : changeBetween(zone, before, middle);
}

function observance(
  kind: "standard" | "daylight",
  start: WallTime,
  from: number,
  to: number,
): ICAL.Component {
  const component = new ICAL.Component(kind);
  component.addPropertyWithValue("dtstart", floating(start));
  component.addPropertyWithValue(
    "tzoffsetfrom",
    ICAL.UtcOffset.fromSeconds(from / 1000),
  );
  component.addPropertyWithValue(
    "tzoffsetto",
    ICAL.UtcOffset.fromSeconds(to / 1000),
  );
  return component;
}

/**
 * A zone as a calendar client needs it: its offset to begin with, and each
 * clock change in the years around now as an observance of its own.
 */
function timezoneOf(
  zone: string,
  fromYear: number,
  toYear: number,
): ICAL.Component {
  const first = Date.UTC(fromYear, 0, 1);
  const days = Math.round((Date.UTC(toYear + 1, 0, 1) - first) / DAY_MS);
  const component = new ICAL.Component("vtimezone");
  component.addPropertyWithValue("tzid", zone);
  const initial = offsetAt(new Date(first), zone);
  component.addSubcomponent(
    observance(
      "standard",
      { year: 1970, month: 1, day: 1, hour: 0, minute: 0, second: 0 },
      initial,
      initial,
    ),
  );
  Array.from({ length: days }, (_, day) => first + day * DAY_MS)
    .filter(
      (day) =>
        offsetAt(new Date(day), zone) !==
        offsetAt(new Date(day + DAY_MS), zone),
    )
    .forEach((day) => {
      const change = changeBetween(zone, day, day + DAY_MS);
      const from = offsetAt(new Date(change - MINUTE_MS), zone);
      const to = offsetAt(new Date(change), zone);
      component.addSubcomponent(
        observance(
          to > from ? "daylight" : "standard",
          // An observance starts at the wall time the old offset shows.
          wallTimeOf(new Date(change + from), "UTC"),
          from,
          to,
        ),
      );
    });
  return component;
}

/** A calendar as iCalendar text (RFC 5545), which any calendar client reads. */
export function toICalendar(document: CalendarDocument): string {
  const calendar = new ICAL.Component("vcalendar");
  calendar.addPropertyWithValue("version", "2.0");
  calendar.addPropertyWithValue("prodid", "-//Rizom//Brain Calendar//EN");
  calendar.addPropertyWithValue("calscale", "GREGORIAN");
  calendar.addPropertyWithValue("x-wr-calname", document.name);

  const year = document.now.getUTCFullYear();
  const zoned = document.entries.flatMap((entry) => {
    const zone = zoneOf(entry);
    return zone ? [{ zone, year: entry.start.getUTCFullYear() }] : [];
  });
  [...new Set(zoned.map(({ zone }) => zone))].sort().forEach((zone) => {
    const earliest = Math.min(
      year,
      ...zoned.filter((item) => item.zone === zone).map((item) => item.year),
    );
    calendar.addSubcomponent(
      timezoneOf(
        zone,
        Math.max(earliest, year - ZONE_YEARS_BACK),
        year + ZONE_YEARS_AHEAD,
      ),
    );
  });
  document.entries.forEach((entry) =>
    calendar.addSubcomponent(eventOf(entry, document)),
  );
  return `${calendar.toString()}\r\n`;
}

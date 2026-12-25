import { describe, expect, it } from "bun:test";
import { fromICalendar } from "../src/ics-read";
import { toICalendar } from "../src/ics-write";
import type { CalendarEntry } from "../src/model";
import { occurrencesOf } from "../src/occurrences";

function entry(overrides: Partial<CalendarEntry>): CalendarEntry {
  return {
    uid: "kickoff-2027-03-15",
    title: "Kickoff",
    start: new Date("2027-03-15T09:00:00Z"),
    end: new Date("2027-03-15T10:00:00Z"),
    allDay: false,
    excludedDates: [],
    cancelled: false,
    ...overrides,
  };
}

const NOW = new Date("2027-01-01T00:00:00Z");

function written(entries: CalendarEntry[]): string {
  return toICalendar({
    name: "Brain",
    host: "brain.example",
    entries,
    now: NOW,
  });
}

/** The lines of a calendar, unfolded. */
function lines(text: string): string[] {
  return text.replace(/\r\n[ \t]/g, "").split("\r\n");
}

describe("writing a calendar", () => {
  it("writes a timed event in UTC, with what it holds", () => {
    const text = written([
      entry({
        location: "Room 1, upstairs",
        url: "https://example.com/kickoff",
        description: "Bring the plan.\nAnd coffee.",
        updated: new Date("2027-02-01T12:00:00Z"),
      }),
    ]);
    const all = lines(text);
    expect(all[0]).toBe("BEGIN:VCALENDAR");
    expect(all).toContain("X-WR-CALNAME:Brain");
    expect(all).toContain("UID:kickoff-2027-03-15@brain.example");
    expect(all).toContain("SUMMARY:Kickoff");
    expect(all).toContain("DTSTART:20270315T090000Z");
    expect(all).toContain("DTEND:20270315T100000Z");
    expect(all).toContain("LOCATION:Room 1\\, upstairs");
    expect(all).toContain("URL:https://example.com/kickoff");
    expect(all).toContain("DESCRIPTION:Bring the plan.\\nAnd coffee.");
    expect(all).toContain("DTSTAMP:20270201T120000Z");
    expect(text.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });

  it("writes an all-day event by its days", () => {
    const all = lines(
      written([
        entry({
          start: new Date("2027-05-04T00:00:00Z"),
          end: new Date("2027-05-06T00:00:00Z"),
          allDay: true,
        }),
      ]),
    );
    expect(all).toContain("DTSTART;VALUE=DATE:20270504");
    expect(all).toContain("DTEND;VALUE=DATE:20270506");
  });

  it("writes a repeating event in its zone, with the zone's clock changes", () => {
    const all = lines(
      written([
        entry({
          timezone: "Europe/Amsterdam",
          recurrence: "FREQ=WEEKLY;BYDAY=MO",
          excludedDates: ["2027-03-22"],
        }),
      ]),
    );
    expect(all).toContain("DTSTART;TZID=Europe/Amsterdam:20270315T100000");
    expect(all).toContain("DTEND;TZID=Europe/Amsterdam:20270315T110000");
    expect(all).toContain("RRULE:FREQ=WEEKLY;BYDAY=MO");
    expect(all).toContain("EXDATE;TZID=Europe/Amsterdam:20270322T100000");
    expect(all).toContain("TZID:Europe/Amsterdam");
    // Summer time begins on 28 March 2027, at 02:00 winter time.
    const daylight = all.indexOf("DTSTART:20270328T020000");
    expect(daylight).toBeGreaterThan(-1);
    expect(all.slice(daylight - 1, daylight + 3)).toEqual([
      "BEGIN:DAYLIGHT",
      "DTSTART:20270328T020000",
      "TZOFFSETFROM:+0100",
      "TZOFFSETTO:+0200",
    ]);
  });

  it("marks a cancelled event", () => {
    expect(lines(written([entry({ cancelled: true })]))).toContain(
      "STATUS:CANCELLED",
    );
  });
});

describe("reading a calendar", () => {
  it("reads back what it wrote", () => {
    const original = [
      entry({
        location: "Room 1, upstairs",
        url: "https://example.com/kickoff",
        description: "Bring the plan.\nAnd coffee.",
      }),
      entry({
        uid: "retreat",
        title: "Retreat",
        start: new Date("2027-05-04T00:00:00Z"),
        end: new Date("2027-05-06T00:00:00Z"),
        allDay: true,
      }),
      entry({
        uid: "weekly",
        title: "Weekly",
        timezone: "Europe/Amsterdam",
        recurrence: "FREQ=WEEKLY;BYDAY=MO",
        excludedDates: ["2027-03-22"],
      }),
    ];
    const read = fromICalendar(written(original));
    expect(read.name).toBe("Brain");
    expect(
      read.entries.map(({ updated: _updated, uid, ...rest }) => ({
        uid: uid.replace("@brain.example", ""),
        ...rest,
      })),
    ).toEqual(
      original.map((item) => ({
        location: undefined,
        url: undefined,
        description: undefined,
        timezone: undefined,
        recurrence: undefined,
        ...item,
      })),
    );
  });

  it("reads a zone it does not know from the calendar's own definition", () => {
    const read = fromICalendar(
      [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//Microsoft//Outlook//EN",
        "BEGIN:VTIMEZONE",
        "TZID:W. Europe Standard Time",
        "BEGIN:STANDARD",
        "DTSTART:16011028T030000",
        "RRULE:FREQ=YEARLY;BYDAY=-1SU;BYMONTH=10",
        "TZOFFSETFROM:+0200",
        "TZOFFSETTO:+0100",
        "END:STANDARD",
        "BEGIN:DAYLIGHT",
        "DTSTART:16010325T020000",
        "RRULE:FREQ=YEARLY;BYDAY=-1SU;BYMONTH=3",
        "TZOFFSETFROM:+0100",
        "TZOFFSETTO:+0200",
        "END:DAYLIGHT",
        "END:VTIMEZONE",
        "BEGIN:VEVENT",
        "UID:outlook-1",
        "DTSTAMP:20270101T000000Z",
        "DTSTART;TZID=W. Europe Standard Time:20270715T100000",
        "DTEND;TZID=W. Europe Standard Time:20270715T110000",
        "SUMMARY:Review",
        "END:VEVENT",
        "END:VCALENDAR",
      ].join("\r\n"),
    );
    expect(read.entries[0]?.start.toISOString()).toBe(
      "2027-07-15T08:00:00.000Z",
    );
    expect(read.entries[0]?.timezone).toBeUndefined();
  });

  it("takes a moved occurrence out of its series and reads it on its own", () => {
    const read = fromICalendar(
      [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "BEGIN:VEVENT",
        "UID:series",
        "DTSTART:20270315T090000Z",
        "DTEND:20270315T100000Z",
        "RRULE:FREQ=WEEKLY;COUNT=3",
        "SUMMARY:Series",
        "END:VEVENT",
        "BEGIN:VEVENT",
        "UID:series",
        "RECURRENCE-ID:20270322T090000Z",
        "DTSTART:20270323T140000Z",
        "DTEND:20270323T150000Z",
        "SUMMARY:Series (moved)",
        "END:VEVENT",
        "END:VCALENDAR",
      ].join("\r\n"),
    );
    const window = {
      from: new Date("2027-03-01T00:00:00Z"),
      to: new Date("2027-05-01T00:00:00Z"),
    };
    const happens = read.entries
      .flatMap((item) => occurrencesOf(item, window))
      .map((occurrence) => occurrence.start.toISOString())
      .sort();
    expect(happens).toEqual([
      "2027-03-15T09:00:00.000Z",
      "2027-03-23T14:00:00.000Z",
      "2027-03-29T09:00:00.000Z",
    ]);
    expect(new Set(read.entries.map((item) => item.uid)).size).toBe(2);
  });

  it("gives an event without an end no length, and an all-day one its day", () => {
    const read = fromICalendar(
      [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "BEGIN:VEVENT",
        "UID:a",
        "DTSTART:20270315T090000Z",
        "SUMMARY:Reminder",
        "END:VEVENT",
        "BEGIN:VEVENT",
        "UID:b",
        "DTSTART;VALUE=DATE:20270315",
        "STATUS:CANCELLED",
        "END:VEVENT",
        "END:VCALENDAR",
      ].join("\r\n"),
    );
    const [reminder, day] = read.entries;
    expect(reminder?.end.toISOString()).toBe("2027-03-15T09:00:00.000Z");
    expect(day?.end.toISOString()).toBe("2027-03-16T00:00:00.000Z");
    expect(day?.title).toBe("(no title)");
    expect(day?.cancelled).toBe(true);
  });

  it("refuses text that is no calendar", () => {
    expect(() => fromICalendar("<html>Sign in</html>")).toThrow(
      "not an iCalendar",
    );
  });
});

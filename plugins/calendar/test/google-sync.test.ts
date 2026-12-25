import { describe, expect, it } from "bun:test";
import { GoogleCalendarApi } from "../src/google/client";
import { entriesOfGoogle, googleBodyOf } from "../src/google/events";
import { syncGoogle } from "../src/google/sync";
import type { CalendarEntry } from "../src/model";
import { fakeGoogle } from "./fake-google";

function entry(
  fields: Partial<CalendarEntry> & { uid: string },
): CalendarEntry {
  return {
    title: "Kickoff",
    start: new Date("2027-03-15T09:00:00Z"),
    end: new Date("2027-03-15T10:00:00Z"),
    allDay: false,
    excludedDates: [],
    cancelled: false,
    ...fields,
  };
}

describe("a brain event as Google keeps it", () => {
  it("writes a timed event in its zone", () => {
    expect(
      googleBodyOf(
        entry({
          uid: "kickoff",
          timezone: "Europe/Amsterdam",
          location: "Room 1",
          description: "Bring the plan.",
          url: "https://plan.example/kickoff",
        }),
      ),
    ).toEqual({
      summary: "Kickoff",
      description: "Bring the plan.",
      location: "Room 1",
      start: {
        dateTime: "2027-03-15T09:00:00.000Z",
        timeZone: "Europe/Amsterdam",
      },
      end: {
        dateTime: "2027-03-15T10:00:00.000Z",
        timeZone: "Europe/Amsterdam",
      },
      recurrence: [],
      source: { title: "Kickoff", url: "https://plan.example/kickoff" },
    });
  });

  it("writes an all-day event by its days, the end exclusive", () => {
    expect(
      googleBodyOf(
        entry({
          uid: "retreat",
          start: new Date("2027-03-15T00:00:00Z"),
          end: new Date("2027-03-18T00:00:00Z"),
          allDay: true,
        }),
      ),
    ).toMatchObject({
      start: { date: "2027-03-15" },
      end: { date: "2027-03-18" },
    });
  });

  it("writes a repeating event's rule and the days it skips, at its own clock time", () => {
    expect(
      googleBodyOf(
        entry({
          uid: "standup",
          start: new Date("2027-03-15T08:30:00Z"),
          timezone: "Europe/Amsterdam",
          recurrence: "FREQ=WEEKLY;BYDAY=MO",
          // After the clocks change, the event still starts at 09:30.
          excludedDates: ["2027-03-29"],
        }),
      ).recurrence,
    ).toEqual([
      "RRULE:FREQ=WEEKLY;BYDAY=MO",
      "EXDATE;TZID=Europe/Amsterdam:20270329T093000",
    ]);
  });
});

describe("Google's events as the brain reads them", () => {
  it("reads timed, all-day and repeating events", () => {
    const entries = entriesOfGoogle([
      {
        id: "a",
        summary: "Dentist",
        location: "Main street 1",
        htmlLink: "https://www.google.com/calendar/event?eid=a",
        start: {
          dateTime: "2027-03-16T14:00:00+01:00",
          timeZone: "Europe/Amsterdam",
        },
        end: {
          dateTime: "2027-03-16T14:30:00+01:00",
          timeZone: "Europe/Amsterdam",
        },
      },
      { id: "b", start: { date: "2027-03-20" }, end: { date: "2027-03-22" } },
      {
        id: "c",
        summary: "Yoga",
        start: {
          dateTime: "2027-03-17T18:00:00+01:00",
          timeZone: "Europe/Amsterdam",
        },
        end: {
          dateTime: "2027-03-17T19:00:00+01:00",
          timeZone: "Europe/Amsterdam",
        },
        recurrence: [
          "RRULE:FREQ=WEEKLY;BYDAY=WE",
          "EXDATE;TZID=Europe/Amsterdam:20270324T180000",
        ],
      },
    ]);
    expect(entries[0]).toMatchObject({
      uid: "a",
      title: "Dentist",
      start: new Date("2027-03-16T13:00:00Z"),
      end: new Date("2027-03-16T13:30:00Z"),
      allDay: false,
      timezone: "Europe/Amsterdam",
      location: "Main street 1",
      url: "https://www.google.com/calendar/event?eid=a",
    });
    expect(entries[1]).toMatchObject({
      title: "(No title)",
      allDay: true,
      start: new Date("2027-03-20T00:00:00Z"),
      end: new Date("2027-03-22T00:00:00Z"),
    });
    expect(entries[2]).toMatchObject({
      recurrence: "FREQ=WEEKLY;BYDAY=WE",
      excludedDates: ["2027-03-24"],
    });
  });

  it("drops a cancelled event, and takes a moved occurrence out of its series", () => {
    const entries = entriesOfGoogle([
      {
        id: "yoga",
        summary: "Yoga",
        start: {
          dateTime: "2027-03-17T18:00:00+01:00",
          timeZone: "Europe/Amsterdam",
        },
        end: {
          dateTime: "2027-03-17T19:00:00+01:00",
          timeZone: "Europe/Amsterdam",
        },
        recurrence: ["RRULE:FREQ=WEEKLY;BYDAY=WE"],
      },
      {
        id: "yoga_moved",
        summary: "Yoga",
        recurringEventId: "yoga",
        originalStartTime: {
          dateTime: "2027-03-24T18:00:00+01:00",
          timeZone: "Europe/Amsterdam",
        },
        start: {
          dateTime: "2027-03-25T18:00:00+01:00",
          timeZone: "Europe/Amsterdam",
        },
        end: {
          dateTime: "2027-03-25T19:00:00+01:00",
          timeZone: "Europe/Amsterdam",
        },
      },
      {
        id: "yoga_dropped",
        status: "cancelled",
        recurringEventId: "yoga",
        originalStartTime: {
          dateTime: "2027-03-31T18:00:00+02:00",
          timeZone: "Europe/Amsterdam",
        },
      },
    ]);
    expect(entries.map(({ uid }) => uid)).toEqual(["yoga", "yoga_moved"]);
    expect(entries[0]?.excludedDates).toEqual(["2027-03-24", "2027-03-31"]);
  });
});

describe("keeping Google and the brain in step", () => {
  const api = (google: ReturnType<typeof fakeGoogle>): GoogleCalendarApi =>
    new GoogleCalendarApi("access-1", google.fetch);

  it("copies the brain's events to Google and returns the person's own", async () => {
    const google = fakeGoogle();
    google.plan({
      summary: "Dentist",
      start: { date: "2027-03-16" },
      end: { date: "2027-03-17" },
    });
    const result = await syncGoogle(api(google), [
      entry({ uid: "kickoff" }),
      entry({ uid: "review", title: "Review" }),
    ]);
    expect(result).toMatchObject({ added: 2, changed: 0, removed: 0 });
    expect(result.entries.map(({ title }) => title)).toEqual(["Dentist"]);
    expect(google.events.map((event) => event["summary"])).toEqual([
      "Dentist",
      "Kickoff",
      "Review",
    ]);
  });

  it("writes nothing when nothing changed", async () => {
    const google = fakeGoogle();
    const planned = [entry({ uid: "kickoff" })];
    await syncGoogle(api(google), planned);
    google.calls.length = 0;
    expect(await syncGoogle(api(google), planned)).toMatchObject({
      added: 0,
      changed: 0,
      removed: 0,
      entries: [],
    });
    expect(google.calls).toEqual([
      "GET https://www.googleapis.com/calendar/v3/calendars/primary/events",
    ]);
  });

  it("rewrites a copy whose event changed", async () => {
    const google = fakeGoogle();
    await syncGoogle(api(google), [entry({ uid: "kickoff" })]);
    const result = await syncGoogle(api(google), [
      entry({ uid: "kickoff", title: "Kickoff, moved", location: "Room 2" }),
    ]);
    expect(result).toMatchObject({ added: 0, changed: 1, removed: 0 });
    expect(google.events).toHaveLength(1);
    expect(google.events[0]).toMatchObject({
      summary: "Kickoff, moved",
      location: "Room 2",
    });
  });

  it("takes away the copy of an event the brain deleted or cancelled", async () => {
    const google = fakeGoogle();
    await syncGoogle(api(google), [
      entry({ uid: "kickoff" }),
      entry({ uid: "review" }),
    ]);
    const result = await syncGoogle(api(google), [
      entry({ uid: "review", cancelled: true }),
    ]);
    expect(result).toMatchObject({ added: 0, changed: 0, removed: 2 });
    expect(google.events).toEqual([]);
  });

  it("never touches what the person planned in Google", async () => {
    const google = fakeGoogle();
    const own = google.plan({
      summary: "Dentist",
      start: { date: "2027-03-16" },
    });
    await syncGoogle(api(google), [entry({ uid: "kickoff" })]);
    await syncGoogle(api(google), []);
    expect(google.events).toEqual([own]);
  });

  it("reads a calendar longer than one page", async () => {
    const google = fakeGoogle({ pageSize: 2 });
    ["One", "Two", "Three", "Four", "Five"].forEach((summary) =>
      google.plan({ summary, start: { date: "2027-03-16" } }),
    );
    const { entries } = await syncGoogle(api(google), []);
    expect(entries).toHaveLength(5);
  });

  it("fails whole when Google refuses", async () => {
    const google = fakeGoogle();
    google.failing = 500;
    await expect(syncGoogle(api(google), [])).rejects.toThrow(
      "Google Calendar refused (500): Backend Error",
    );
  });
});

import { describe, expect, it } from "bun:test";
import type { CalendarEntry } from "../src/model";
import { occurrencesOf } from "../src/occurrences";
import { isRecurrenceRule } from "../src/recurrence";

function entry(overrides: Partial<CalendarEntry>): CalendarEntry {
  return {
    uid: "standup",
    title: "Standup",
    start: new Date("2027-03-15T09:00:00Z"),
    end: new Date("2027-03-15T09:30:00Z"),
    allDay: false,
    excludedDates: [],
    cancelled: false,
    ...overrides,
  };
}

const starts = (item: CalendarEntry, from: string, to: string): string[] =>
  occurrencesOf(item, { from: new Date(from), to: new Date(to) }).map(
    (occurrence) => occurrence.start.toISOString(),
  );

describe("occurrences", () => {
  it("gives a single event once, when it overlaps the window", () => {
    const once = entry({});
    expect(
      starts(once, "2027-03-15T00:00:00Z", "2027-03-16T00:00:00Z"),
    ).toEqual(["2027-03-15T09:00:00.000Z"]);
    expect(
      starts(once, "2027-03-15T09:15:00Z", "2027-03-16T00:00:00Z"),
    ).toEqual(["2027-03-15T09:00:00.000Z"]);
    expect(
      starts(once, "2027-03-16T00:00:00Z", "2027-03-17T00:00:00Z"),
    ).toEqual([]);
  });

  it("keeps a weekly event at its wall time across the clock change", () => {
    const weekly = entry({
      // 10:00 in Amsterdam, in winter time.
      timezone: "Europe/Amsterdam",
      recurrence: "FREQ=WEEKLY",
    });
    expect(
      starts(weekly, "2027-03-20T00:00:00Z", "2027-04-06T00:00:00Z"),
    ).toEqual([
      "2027-03-22T09:00:00.000Z",
      // Summer time began on 28 March: 10:00 is an hour earlier in UTC.
      "2027-03-29T08:00:00.000Z",
      "2027-04-05T08:00:00.000Z",
    ]);
  });

  it("skips excluded days and keeps each occurrence's length", () => {
    const weekly = entry({
      recurrence: "FREQ=WEEKLY;COUNT=3",
      excludedDates: ["2027-03-22"],
    });
    const found = occurrencesOf(weekly, {
      from: new Date("2027-03-01T00:00:00Z"),
      to: new Date("2027-12-01T00:00:00Z"),
    });
    expect(found.map((occurrence) => occurrence.start.toISOString())).toEqual([
      "2027-03-15T09:00:00.000Z",
      "2027-03-29T09:00:00.000Z",
    ]);
    expect(found[1]?.end.toISOString()).toBe("2027-03-29T09:30:00.000Z");
  });

  it("repeats an all-day event by its day", () => {
    const birthday = entry({
      start: new Date("2020-05-04T00:00:00Z"),
      end: new Date("2020-05-05T00:00:00Z"),
      allDay: true,
      recurrence: "FREQ=YEARLY",
    });
    expect(
      starts(birthday, "2027-01-01T00:00:00Z", "2029-01-01T00:00:00Z"),
    ).toEqual(["2027-05-04T00:00:00.000Z", "2028-05-04T00:00:00.000Z"]);
  });

  it("stops at the limit it is given", () => {
    const daily = entry({ recurrence: "FREQ=DAILY" });
    expect(
      occurrencesOf(daily, {
        from: new Date("2027-03-15T00:00:00Z"),
        to: new Date("2030-01-01T00:00:00Z"),
        limit: 5,
      }),
    ).toHaveLength(5);
  });

  it("knows a recurrence rule from text that is none", () => {
    expect(isRecurrenceRule("FREQ=WEEKLY;BYDAY=MO,WE")).toBe(true);
    expect(isRecurrenceRule("every monday")).toBe(false);
    expect(isRecurrenceRule("BYDAY=MO")).toBe(false);
  });
});

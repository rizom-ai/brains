import { beforeEach, describe, expect, it } from "bun:test";
import { publicEventsSchema } from "../src/public-events";
import { calendarBrain, type CalendarBrain } from "./brain";

// A site lists the brain's public events through this data source.
// Now is Wednesday 10 March 2027, 09:00 in Amsterdam.
describe("the public events a site reads", () => {
  let brain: CalendarBrain;

  async function events(
    query: Record<string, unknown> = {},
  ): Promise<ReturnType<typeof publicEventsSchema.parse>> {
    const source = brain.harness.getDataSources().get("calendar:events");
    if (!source?.fetch) throw new Error("No calendar:events data source");
    return source.fetch(query, publicEventsSchema, {
      entityService: brain.harness.getEntityService(),
    });
  }

  beforeEach(async () => {
    brain = await calendarBrain();
    await brain.event(
      "Open evening",
      {
        start: "2027-03-20T19:00:00+01:00",
        end: "2027-03-20T21:00:00+01:00",
        location: "The harbor hall",
        url: "https://events.example/open-evening",
      },
      {
        visibility: "public",
        notes: "Everyone is welcome.\n\nDoors at 18:30.",
      },
    );
    await brain.event(
      "Kick-off",
      {
        start: "2027-04-01T00:00:00Z",
        allDay: true,
        dateLabel: "Early April 2027",
      },
      { visibility: "public" },
    );
    await brain.event(
      "Winter meeting",
      {
        start: "2027-01-12T00:00:00Z",
        end: "2027-01-13T00:00:00Z",
        allDay: true,
      },
      { visibility: "public" },
    );
    await brain.event(
      "First meeting",
      { start: "2026-11-03T19:00:00+01:00" },
      { visibility: "public" },
    );
    await brain.event(
      "Monthly meeting",
      {
        start: "2027-02-04T16:00:00+01:00",
        end: "2027-02-04T17:00:00+01:00",
        timezone: "Europe/Amsterdam",
        recurrence: "FREQ=MONTHLY",
      },
      { visibility: "public" },
    );
    await brain.event(
      "Board meeting",
      { start: "2027-03-22T10:00:00+01:00" },
      { visibility: "shared" },
    );
    await brain.event("Dentist", { start: "2027-03-23T10:00:00+01:00" });
  });

  it("lists what is planned, soonest first, and only what is public", async () => {
    const { upcoming, timezone, feed } = await events();
    expect(timezone).toBe("Europe/Amsterdam");
    expect(feed).toBe("/calendar/public.ics");
    expect(upcoming.map((event) => event.title)).toEqual([
      "Open evening",
      "Kick-off",
      "Monthly meeting",
    ]);
    expect(upcoming[0]).toEqual({
      id: "open-evening-2027-03-20",
      title: "Open evening",
      day: "2027-03-20",
      lastDay: null,
      time: "19:00–21:00",
      dateLabel: null,
      location: "The harbor hall",
      url: "https://events.example/open-evening",
      text: "Everyone is welcome.\n\nDoors at 18:30.",
      repeats: false,
      cancelled: false,
    });
  });

  it("carries how a date reads while it is not fixed", async () => {
    const { upcoming } = await events();
    expect(upcoming[1]).toMatchObject({
      day: "2027-04-01",
      time: null,
      dateLabel: "Early April 2027",
    });
  });

  it("lists a repeating event once, at the next time it happens", async () => {
    const { upcoming } = await events();
    expect(upcoming[2]).toMatchObject({
      title: "Monthly meeting",
      day: "2027-04-04",
      time: "16:00–17:00",
      repeats: true,
    });
    expect(
      upcoming.filter((event) => event.title === "Monthly meeting"),
    ).toHaveLength(1);
  });

  it("lists what has been, newest first", async () => {
    const { previous } = await events();
    expect(previous.map((event) => event.title)).toEqual([
      "Winter meeting",
      "First meeting",
    ]);
    expect(previous[0]).toMatchObject({
      day: "2027-01-12",
      lastDay: "2027-01-13",
    });
  });

  it("gives as many of each as the page asks for", async () => {
    const { upcoming, previous } = await events({
      query: { limit: 1, previousLimit: 1 },
    });
    expect(upcoming.map((event) => event.title)).toEqual(["Open evening"]);
    expect(previous.map((event) => event.title)).toEqual(["Winter meeting"]);
  });
});

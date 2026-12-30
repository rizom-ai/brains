import { beforeEach, describe, expect, it } from "bun:test";
import type { z } from "@brains/utils/zod";
import { calendarList, listingOf, listOutput } from "../src/reading";
import { calendarDetails } from "../src/event-changes";
import { eventEntity } from "../src/entity/event-entity";
import { calendarBrain, MEMBER, type CalendarBrain } from "./brain";

type Listed = z.output<typeof listOutput>;

// Now is Wednesday 10 March 2027, 09:00 in Amsterdam.
describe("reading the calendar", () => {
  let brain: CalendarBrain;

  async function list(
    input: Record<string, unknown> = {},
    caller?: typeof MEMBER,
  ): Promise<Listed> {
    const result = await brain.call("calendar_list", input, caller);
    if (!result.success) throw new Error(result.error);
    return listOutput.parse(result.data);
  }

  beforeEach(async () => {
    brain = await calendarBrain();
    await brain.event(
      "Kickoff",
      {
        start: "2027-03-15T10:00:00+01:00",
        end: "2027-03-15T11:30:00+01:00",
        location: "Room 1",
      },
      { notes: "Bring the plan." },
    );
    await brain.event("Standup", {
      start: "2027-03-08T09:30:00+01:00",
      end: "2027-03-08T09:45:00+01:00",
      timezone: "Europe/Amsterdam",
      recurrence: "FREQ=WEEKLY;BYDAY=MO",
    });
    await brain.event(
      "Team day",
      { start: "2027-03-12T00:00:00Z", allDay: true },
      { visibility: "shared" },
    );
  });

  it("opens the month although a calendar could not be read, and says what is missing", async () => {
    const read = (more: boolean, stale: boolean): Promise<Listed> =>
      listingOf(
        [
          {
            id: "brain",
            name: "Calendar",
            kind: "brain",
            entries: [],
            ...(stale && { error: "stale" }),
          },
        ],
        async () => ({ entries: [], more }),
        { month: "2027-03", present: true },
        "Europe/Amsterdam",
        new Date("2027-03-01"),
      );
    expect((await read(false, false)).incomplete).toBeUndefined();
    for (const listed of [await read(true, false), await read(false, true)])
      expect(listed).toMatchObject({
        incomplete: true,
        more: true,
        pageView: { query: { month: "2027-03", view: "month" } },
      });
  });
  it("presents the requested month only, counting occurrences before the preview limit", async () => {
    const shown = await list({
      present: true,
      month: "this",
      view: "list",
      show: "events",
      limit: 1,
    });
    expect(shown.events).toHaveLength(1);
    expect(shown).toMatchObject({
      more: true,
      pageView: {
        query: { month: "2027-03", view: "list", show: "events" },
        total: 6,
      },
    });
    expect(await list({ month: "this" })).not.toHaveProperty("pageView");
    expect(await list({ present: true }, MEMBER)).toMatchObject({
      pageView: { query: { month: "2027-03", view: "month" }, total: 1 },
    });
    expect(await list({ present: true, show: "deadlines" })).toMatchObject({
      pageView: { total: 0 },
      events: [],
    });
    for (const input of [
      { view: "setup" },
      { event: "private" },
      { from: "2027-03-01" },
      { projectScope: "invalid" },
      { status: "open" },
    ])
      expect(
        await brain.call("calendar_list", { present: true, ...input }),
      ).not.toHaveProperty("data.pageView");
  });
  it("lists a whole month, this one or another, as the page shows it", async () => {
    const march = await list({ month: "this" });
    // Its first and last midnights, on either side of the clock change.
    expect(march.from).toBe("2027-02-28T23:00:00.000Z");
    expect(march.to).toBe("2027-03-31T22:00:00.000Z");
    expect(march.events[0]).toMatchObject({ day: "2027-03-08" });
    expect((await list({ month: "2027-03" })).events).toEqual(march.events);
    expect((await list({ month: "2027-04" })).events[0]).toMatchObject({
      title: "Standup",
      day: "2027-04-05",
    });
  });

  it("lists the next thirty days from today, in the calendar's zone", async () => {
    const listed = await list();
    expect(listed.timezone).toBe("Europe/Amsterdam");
    // Today began at midnight in Amsterdam.
    expect(listed.from).toBe("2027-03-09T23:00:00.000Z");
    expect(listed.to).toBe("2027-04-08T22:00:00.000Z");
    expect(
      listed.events.map(({ title, day, time }) => [title, day, time]),
    ).toEqual([
      ["Team day", "2027-03-12", undefined],
      ["Standup", "2027-03-15", "09:30–09:45"],
      ["Kickoff", "2027-03-15", "10:00–11:30"],
      ["Standup", "2027-03-22", "09:30–09:45"],
      // Summer time began on 28 March; the standup keeps its clock time.
      ["Standup", "2027-03-29", "09:30–09:45"],
      ["Standup", "2027-04-05", "09:30–09:45"],
    ]);
  });

  it("finds an event for a change by its occurrence date, not a text match", async () => {
    expect(eventEntity.instructions).toContain(
      "Start with calendar_list even when the exact event name is given",
    );
    expect(eventEntity.instructions).toContain(
      "Do not use system_search to find a cancellation target",
    );
    expect(calendarList.description).toContain("not system_search");
    expect(calendarList.description).toContain(
      "from that date, to the next date",
    );
    expect(calendarDetails.input.shape.cancelled.description).toContain(
      "calendar_list({event: id})",
    );
    expect(calendarDetails.input.shape.cancelled.description).toContain(
      "For one occurrence of a series use excludedDates instead",
    );
    const { events } = await list({ from: "2027-03-22", to: "2027-03-23" });
    expect(events).toHaveLength(1);
    const occurrence = events[0];
    expect(occurrence).toMatchObject({
      title: "Standup",
      day: "2027-03-22",
      event: "standup-2027-03-08",
    });
    const { open } = await list({ event: occurrence?.event });
    expect(open?.id).toBe("standup-2027-03-08");
  });

  it("finds a skipped day through another occurrence before restoring it", async () => {
    const day = "2027-03-23";
    const window = { from: day, to: "2027-03-24" };
    await brain.event("Office hours", {
      start: "2027-03-16T10:00:00+01:00",
      timezone: "Europe/Amsterdam",
      recurrence: "FREQ=WEEKLY;BYDAY=TU",
      excludedDates: [day],
    });
    expect((await list(window)).events).toEqual([]);
    const { events } = await list({ from: "2027-03-30", to: "2027-03-31" });
    const event = events[0]?.event;
    expect(event).toBe("office-hours-2027-03-16");
    const { open } = await list({ event });
    expect(open?.excludedDates).toEqual([day]);
    await brain.call("calendar_act", {
      action: "details",
      items: [
        { event, excludedDates: [], removeExclusionsRevision: open?.revision },
      ],
    });
    expect((await list(window)).events).toMatchObject([{ event, day }]);
    expect(calendarList.description).toContain("through another occurrence");
    expect(calendarList.description).toContain("in open.excludedDates");
  });

  it("says what each event is", async () => {
    const { events } = await list({ from: "2027-03-15", to: "2027-03-16" });
    expect(events).toEqual([
      {
        occurrence: "brain:standup-2027-03-08:2027-03-15T08:30:00.000Z",
        calendar: "Test Brain",
        kind: "brain",
        event: "standup-2027-03-08",
        title: "Standup",
        start: "2027-03-15T08:30:00.000Z",
        end: "2027-03-15T08:45:00.000Z",
        allDay: false,
        day: "2027-03-15",
        time: "09:30–09:45",
        repeats: true,
        cancelled: false,
      },
      {
        occurrence: "brain:kickoff-2027-03-15:2027-03-15T09:00:00.000Z",
        calendar: "Test Brain",
        kind: "brain",
        event: "kickoff-2027-03-15",
        title: "Kickoff",
        start: "2027-03-15T09:00:00.000Z",
        end: "2027-03-15T10:30:00.000Z",
        allDay: false,
        day: "2027-03-15",
        time: "10:00–11:30",
        location: "Room 1",
        notes: "Bring the plan.",
        repeats: false,
        cancelled: false,
      },
    ]);
  });

  it("takes a window as days or as instants", async () => {
    const days = await list({ from: "2027-03-12", to: "2027-03-13" });
    expect(days.events.map((event) => event["title"])).toEqual(["Team day"]);
    const instants = await list({
      from: "2027-03-15T09:00:00Z",
      to: "2027-03-15T12:00:00Z",
    });
    expect(instants.events.map((event) => event["title"])).toEqual(["Kickoff"]);
  });

  it("shows a member only what is shared", async () => {
    const listed = await list({}, MEMBER);
    expect(listed.events.map((event) => event["title"])).toEqual(["Team day"]);
  });

  it("names the calendars it read", async () => {
    expect((await list()).calendars).toEqual([
      { id: "brain", name: "Test Brain", kind: "brain", events: 3 },
    ]);
  });

  it("refuses a window that ends before it starts", async () => {
    const result = await brain.call("calendar_list", {
      from: "2027-03-15",
      to: "2027-03-01",
    });
    expect(result.success).toBe(false);
  });
});

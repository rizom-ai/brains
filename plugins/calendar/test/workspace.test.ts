import { beforeEach, describe, expect, it } from "bun:test";
import { z } from "@brains/utils/zod";
import { calendarBrain, MEMBER_IN_STUDIO, type CalendarBrain } from "./brain";

interface Block {
  type: string;
  id?: string | undefined;
  label?: string | undefined;
  blocks?: Block[] | undefined;
  items?: Record<string, unknown>[] | undefined;
  primary?: Block[] | undefined;
  aside?: Block[] | undefined;
}

const blockSchema: z.ZodType<Block> = z.lazy(() =>
  z.object({
    type: z.string(),
    id: z.string().optional(),
    label: z.string().optional(),
    blocks: z.array(blockSchema).optional(),
    items: z.array(z.record(z.string(), z.unknown())).optional(),
    primary: z.array(blockSchema).optional(),
    aside: z.array(blockSchema).optional(),
  }),
);

const HOLIDAYS = [
  "BEGIN:VCALENDAR",
  "VERSION:2.0",
  "X-WR-CALNAME:Public holidays",
  "BEGIN:VEVENT",
  "UID:spring",
  "DTSTART;VALUE=DATE:20270320",
  "DTEND;VALUE=DATE:20270323",
  "SUMMARY:Spring festival",
  "URL:https://holidays.example/spring",
  "END:VEVENT",
  "END:VCALENDAR",
].join("\r\n");

// Now is Wednesday 10 March 2027, 09:00 in Amsterdam.
describe("the Calendar page", () => {
  let brain: CalendarBrain;

  async function columns(
    ...page: Parameters<CalendarBrain["page"]>
  ): Promise<{ view: Record<string, unknown>; days: Block[]; aside: Block[] }> {
    const { view } = await brain.page(...page);
    const [block] = z.array(blockSchema).parse(view["blocks"]);
    return { view, days: block?.primary ?? [], aside: block?.aside ?? [] };
  }

  beforeEach(async () => {
    brain = await calendarBrain({ fetchCalendar: async () => HOLIDAYS });
    await brain.event(
      "Kickoff",
      {
        start: "2027-03-11T10:00:00+01:00",
        end: "2027-03-11T11:30:00+01:00",
        location: "Room 1",
      },
      { notes: "Bring the plan.\nAnd coffee." },
    );
    await brain.event(
      "Team day",
      { start: "2027-03-10T00:00:00Z", allDay: true, cancelled: true },
      { visibility: "shared" },
    );
    await brain.event("Standup", {
      start: "2027-03-08T09:30:00+01:00",
      end: "2027-03-08T09:45:00+01:00",
      timezone: "Europe/Amsterdam",
      recurrence: "FREQ=WEEKLY;BYDAY=MO",
    });
  });

  it("lists what is planned, a day at a time", async () => {
    const { view, days } = await columns();
    expect(view).toMatchObject({
      title: "The next 30 days",
      description: "Times are shown in Europe/Amsterdam.",
      status: { label: "6 events" },
    });
    expect(days.map((day) => day.label).slice(0, 3)).toEqual([
      "Today, Wednesday 10 March",
      "Tomorrow, Thursday 11 March",
      "Monday 15 March",
    ]);
    const [today, tomorrow, monday] = days.map((day) => day.blocks?.[0]?.items);
    expect(today).toEqual([
      {
        id: "brain:team-day-2027-03-10:2027-03-10T00:00:00.000Z",
        title: "Team day",
        metadata: ["All day"],
        badges: [{ label: "Cancelled", tone: "warn" }],
        link: {
          kind: "entity",
          entityType: "event",
          id: "team-day-2027-03-10",
        },
      },
    ]);
    expect(tomorrow?.[0]).toMatchObject({
      title: "Kickoff",
      description: "Bring the plan.",
      metadata: ["10:00–11:30", "Room 1"],
    });
    expect(monday?.[0]).toMatchObject({
      title: "Standup",
      metadata: ["09:30–09:45", "Repeats"],
    });
  });

  it("looks as far ahead as the period chosen", async () => {
    const week = await columns(undefined, { period: "week" });
    expect(week.view).toMatchObject({
      title: "The next 7 days",
      status: { label: "3 events" },
    });
    const quarter = await columns(undefined, { period: "quarter" });
    expect(quarter.view["title"]).toBe("The next 90 days");
    expect(quarter.days.length).toBeGreaterThan(week.days.length);
  });

  it("shows a followed calendar's events with their calendar's name", async () => {
    await brain.pageAct("subscribe", {
      url: "https://holidays.example/nl.ics",
    });
    const { days, aside } = await columns();
    const festival = days
      .flatMap((day) => day.blocks?.[0]?.items ?? [])
      .find((item) => item["title"] === "Spring festival");
    expect(festival).toMatchObject({
      metadata: ["All day", "Until Monday 22 March", "Public holidays"],
      link: { kind: "external", href: "https://holidays.example/spring" },
    });
    const calendars = aside[0]?.blocks?.[0]?.items;
    expect(calendars?.map((item) => item["title"])).toEqual([
      "Test Brain",
      "Public holidays",
    ]);
    expect(JSON.stringify(calendars?.[1])).toContain("unsubscribe");
  });

  it("adds an event from its form", async () => {
    expect(
      await brain.pageAct("add", {
        title: "Review",
        date: "2027-03-12",
        startTime: "15:00",
        endTime: "16:00",
      }),
    ).toMatchObject({ id: "review-2027-03-12" });
    const { days } = await columns();
    expect(JSON.stringify(days)).toContain("15:00–16:00");
  });

  it("gives who runs the calendar its calendars and addresses", async () => {
    const { view, aside } = await columns();
    expect(view["primaryAction"]).toMatchObject({ actionId: "add" });
    expect(aside.map((card) => card.label)).toEqual([
      "Calendars",
      "Google Calendar",
      "Show these events elsewhere",
    ]);
    expect(JSON.stringify(aside[2])).toContain(
      "https://brain.example/calendar/feed/",
    );
  });

  it("shows a member the team's events and nothing to run", async () => {
    await brain.pageAct("subscribe", {
      url: "https://holidays.example/nl.ics",
    });
    const { view, days, aside } = await columns(MEMBER_IN_STUDIO);
    expect(
      days
        .flatMap((day) => day.blocks?.[0]?.items ?? [])
        .map((item) => item["title"]),
    ).toEqual(["Team day"]);
    expect(aside).toEqual([]);
    expect(view["primaryAction"]).toBeUndefined();
    expect(JSON.stringify(view)).not.toContain("/calendar/feed/");
    await expect(
      brain.pageAct(
        "add",
        { title: "Mine", date: "2027-03-12" },
        MEMBER_IN_STUDIO,
      ),
    ).rejects.toThrow();
  });

  it("says so when nothing is planned", async () => {
    const empty = await calendarBrain();
    const { view } = await empty.page();
    expect(JSON.stringify(view)).toContain(
      "Nothing is planned in the next 30 days.",
    );
  });
});

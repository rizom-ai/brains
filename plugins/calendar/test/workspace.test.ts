import { beforeEach, describe, expect, it } from "bun:test";
import { z } from "@brains/utils/zod";
import { calendarBrain, MEMBER_IN_STUDIO, type CalendarBrain } from "./brain";

interface Block {
  type: string;
  id?: string | undefined;
  label?: string | undefined;
  month?: string | undefined;
  today?: string | undefined;
  blocks?: Block[] | undefined;
  master?: { primary: Block[] } | undefined;
  items?: Record<string, unknown>[] | undefined;
}

const blockSchema: z.ZodType<Block> = z.lazy(() =>
  z.object({
    type: z.string(),
    id: z.string().optional(),
    label: z.string().optional(),
    month: z.string().optional(),
    today: z.string().optional(),
    blocks: z.array(blockSchema).optional(),
    master: z.object({ primary: z.array(blockSchema) }).optional(),
    items: z.array(z.record(z.string(), z.unknown())).optional(),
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

  /** The page seen each way: as a month, as a list, and its setup. */
  async function columns(...page: Parameters<CalendarBrain["page"]>): Promise<{
    view: Record<string, unknown>;
    blocks: Block[];
    grid: Block | undefined;
    days: Block[];
    aside: Block[];
  }> {
    const [actor, query] = page;
    const seen = async (
      view?: string,
    ): Promise<{ view: Record<string, unknown>; blocks: Block[] }> => {
      const drawn = await brain.page(actor, {
        ...query,
        ...(view ? { view } : {}),
      });
      return {
        view: drawn.view,
        // The days stand in a block that opens an event beside them.
        blocks: z
          .array(blockSchema)
          .parse(drawn.view["blocks"])
          .flatMap((block) => block.master?.primary ?? [block]),
      };
    };
    const [month, list, setup] = [
      await seen(),
      await seen("list"),
      await seen("setup"),
    ];
    return {
      view: month.view,
      blocks: month.blocks,
      grid: month.blocks.find(({ type }) => type === "month"),
      days: list.blocks.filter(({ type }) => type !== "links"),
      aside: setup.blocks,
    };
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
      title: "March 2027",
      description: "Times are shown in Europe/Amsterdam.",
      status: { label: "6 events" },
    });
    expect(days.map((day) => day.label).slice(0, 4)).toEqual([
      "Monday 8 March",
      "Today, Wednesday 10 March",
      "Tomorrow, Thursday 11 March",
      "Monday 15 March",
    ]);
    const [, today, tomorrow, monday] = days.map(
      (day) => day.blocks?.[0]?.items,
    );
    expect(today).toEqual([
      {
        id: "brain:team-day-2027-03-10:2027-03-10T00:00:00.000Z",
        title: "Team day",
        metadata: ["All day"],
        badges: [{ label: "Cancelled", tone: "warn" }],
        link: {
          kind: "query",
          query: { event: "team-day-2027-03-10", month: "2027-03" },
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

  it("draws the month as a calendar, each event on its day", async () => {
    await brain.pageAct("subscribe", {
      url: "https://holidays.example/nl.ics",
    });
    const { grid } = await columns();
    expect(grid).toMatchObject({
      label: "March 2027",
      month: "2027-03",
      today: "2027-03-10",
    });
    const on = (day: string): Record<string, unknown>[] =>
      (grid?.items ?? []).filter((item) => item["day"] === day);
    expect(on("2027-03-11")).toEqual([
      {
        id: "brain:kickoff-2027-03-11:2027-03-11T09:00:00.000Z@2027-03-11",
        day: "2027-03-11",
        title: "Kickoff",
        time: "10:00",
        link: {
          kind: "query",
          query: { event: "kickoff-2027-03-11", month: "2027-03" },
        },
      },
    ]);
    // A followed calendar's event opens its page there.
    expect(on("2027-03-20")[0]?.["link"]).toEqual({
      kind: "external",
      href: "https://holidays.example/spring",
    });
    // A cancelled event stays, marked; an event of several days is on each.
    expect(on("2027-03-10")).toMatchObject([
      { title: "Team day", tone: "warn" },
    ]);
    expect(
      [
        "2027-03-19",
        "2027-03-20",
        "2027-03-21",
        "2027-03-22",
        "2027-03-23",
      ].map((day) => on(day).map((item) => item["title"])),
    ).toEqual([
      [],
      ["Spring festival"],
      ["Spring festival"],
      // Monday 22 March also has the weekly standup.
      ["Spring festival", "Standup"],
      [],
    ]);
    expect(on("2027-03-29").map((item) => item["time"])).toEqual(["09:30"]);
  });

  it("has the brain read the month it shows", () => {
    expect(brain.asked({ month: "2027-04", view: "list" })).toEqual({
      tool: "calendar_list",
      input: { month: "2027-04", view: "list" },
    });
    expect(brain.asked({})).toEqual({
      tool: "calendar_list",
      input: { month: "this" },
    });
  });

  it("opens an event that has no page of its own in the list", async () => {
    brain = await calendarBrain({
      fetchCalendar: async () =>
        HOLIDAYS.replace("URL:https://holidays.example/spring\r\n", ""),
    });
    await brain.pageAct("subscribe", {
      url: "https://holidays.example/nl.ics",
    });
    const { grid } = await columns();
    expect(grid?.items?.[0]).toMatchObject({
      title: "Spring festival",
      link: { kind: "query", query: { view: "list" } },
    });
  });

  it("is one page, seen as a month or a list, with its setup for who runs it", async () => {
    const owner = await columns();
    expect(owner.view["viewQuery"]).toEqual({
      key: "view",
      label: "View",
      allLabel: "Month",
      allFirst: true,
      options: [
        { value: "list", label: "List" },
        { value: "setup", label: "Setup" },
      ],
    });
    expect(owner.blocks.map(({ type }) => type)).toEqual(["links", "month"]);
    const { view: list } = await brain.page(undefined, { view: "list" });
    expect(list["viewQuery"]).toMatchObject({ value: "list" });
    // The setup holds no days, so there is nothing to show or leave out.
    const { view: setup } = await brain.page(undefined, { view: "setup" });
    expect(setup["viewQuery"]).toMatchObject({ value: "setup" });
    expect(setup["headQuery"]).toBeUndefined();

    // Whoever does not run the calendar gets the month instead.
    const { view: member } = await brain.page(MEMBER_IN_STUDIO, {
      view: "setup",
    });
    expect(member["viewQuery"]).toMatchObject({
      options: [{ value: "list", label: "List" }],
    });
    expect(member["viewQuery"]).not.toHaveProperty("value");
    expect(JSON.stringify(member["blocks"])).toContain('"type":"month"');
  });

  it("shows the month asked for, with the way to the months beside it", async () => {
    const march = await columns();
    const moves = (blocks: Block[]): unknown =>
      blocks.find(({ id }) => id === "months")?.items;
    expect(moves(march.blocks)).toEqual([
      {
        label: "February",
        target: { kind: "query", query: { month: "2027-02" } },
      },
      {
        label: "April",
        target: { kind: "query", query: { month: "2027-04" } },
      },
    ]);

    const april = await columns(undefined, { month: "2027-04" });
    expect(april.view).toMatchObject({
      title: "April 2027",
      status: { label: "5 events" },
    });
    expect(april.grid).toMatchObject({ month: "2027-04", today: "2027-03-10" });
    // The grid's weeks run from Monday 29 March to Sunday 2 May.
    expect(april.days[0]?.label).toBe("Monday 29 March");
    expect(moves(april.blocks)).toEqual([
      {
        label: "March",
        target: { kind: "query", query: { month: "2027-03" } },
      },
      {
        label: "This month",
        target: { kind: "query", query: { month: null } },
      },
      { label: "May", target: { kind: "query", query: { month: "2027-05" } } },
    ]);

    const january = await columns(undefined, { month: "2027-01" });
    expect(moves(january.blocks)).toMatchObject([
      { label: "December 2026" },
      { label: "This month" },
      { label: "February" },
    ]);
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
    // Its setup is the month again.
    expect(aside.map(({ type }) => type)).toEqual(["links", "month"]);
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
    const list = async (query?: Record<string, string>): Promise<string> =>
      JSON.stringify(
        (await empty.page(undefined, { view: "list", ...query })).view,
      );
    expect(await list()).toContain("Nothing is planned in March 2027.");
    expect(await list({ show: "deadlines" })).toContain(
      "Nothing is due in March 2027.",
    );
  });
});

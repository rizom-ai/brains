import { beforeEach, describe, expect, it } from "bun:test";
import type { z } from "@brains/utils/zod";
import { eventEntity } from "../src/entity/event-entity";
import { publicEvents } from "../src/public-events";
import { listOutput } from "../src/reading";
import {
  calendarBrain,
  MEMBER,
  MEMBER_IN_STUDIO,
  NOW,
  type Answer,
  type CalendarBrain,
} from "./brain";

type Listed = z.output<typeof listOutput>;

/** Rules no day matches: looking for their next date never ends by itself. */
const ENDLESS = [
  "FREQ=DAILY;BYDAY=1MO",
  "FREQ=DAILY;BYMONTH=2;BYMONTHDAY=30",
  "FREQ=HOURLY;BYMONTH=4;BYMONTHDAY=31",
  "FREQ=DAILY;BYMONTHDAY=13;BYDAY=FR;BYMONTH=2;BYSETPOS=1;INTERVAL=7",
  "FREQ=WEEKLY;BYWEEKNO=53;BYMONTH=6",
  "FREQ=MONTHLY;BYDAY=MO;BYSETPOS=6",
  "FREQ=DAILY;INTERVAL=99999999999",
  "FREQ=HOURLY;INTERVAL=999999999999999",
];

/** Rules the library refuses to run at all. */
const REFUSED = [
  "FREQ=MONTHLY;BYDAY=6MO",
  "FREQ=WEEKLY;BYMONTHDAY=13;BYDAY=FR",
  "FREQ=YEARLY;INTERVAL=1000000",
];

/** An end written with dashes, which is read as one long past. */
const DASHED = "FREQ=WEEKLY;UNTIL=2027-06-01";

const WRONG = [...ENDLESS, ...REFUSED, DASHED];

const ADDRESS = "https://office.example/c.ics";

function vevent(uid: string, title: string, ...lines: string[]): string[] {
  return [
    "BEGIN:VEVENT",
    `UID:${uid}`,
    ...(lines.some((line) => line.startsWith("DTSTART"))
      ? []
      : ["DTSTART:20270301T090000Z", "DTEND:20270301T100000Z"]),
    ...lines,
    `SUMMARY:${title}`,
    "END:VEVENT",
  ];
}

/** An office calendar: one event as given, and a lunch nothing is wrong with. */
function office(...events: string[][]): string {
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "X-WR-CALNAME:Office",
    ...events.flat(),
    ...vevent("lunch", "Lunch", "RRULE:FREQ=WEEKLY;BYDAY=MO"),
    "END:VCALENDAR",
  ].join("\r\n");
}

// A repeat rule can be well written and still name no day at all, or none the
// calendar can work out. Whoever wrote it, the brain keeps running and the
// Calendar opens with everything else in it.
describe("a repeat rule that cannot be followed", () => {
  let brain: CalendarBrain;
  let served: string;

  const act = async (
    action: string,
    item: Record<string, unknown>,
  ): Promise<Answer> => brain.call("calendar_act", { action, items: [item] });

  const list = async (caller?: typeof MEMBER): Promise<Listed> => {
    const answer = await brain.call(
      "calendar_list",
      { month: "2027-03" },
      caller,
    );
    if (!answer.success) throw new Error(answer.error);
    return listOutput.parse(answer.data);
  };

  const titles = async (): Promise<string[]> =>
    (await list()).events.map(({ title }) => title);

  const page = async (
    ...[actor, query]: Parameters<CalendarBrain["page"]>
  ): Promise<string> =>
    JSON.stringify((await brain.page(actor, { view: "list", ...query })).view);

  const stored = async (): Promise<
    { id: string; metadata: Record<string, unknown> }[]
  > =>
    brain.harness.getEntityService().listEntities({
      entityType: "event",
      options: { filter: { visibilityScope: "restricted" } },
    });

  /** A record as an earlier version of the brain kept it: its rule unchecked. */
  const kept = async (
    recurrence: string,
    fields: Record<string, unknown> = {},
  ): Promise<void> => {
    await brain.harness.getEntityService().createEntity({
      entity: {
        id: "odd-one-2027-03-01",
        entityType: "event",
        content: "",
        visibility: "shared",
        metadata: {
          title: "Odd one",
          start: "2027-03-01T09:00:00+01:00",
          end: "2027-03-01T10:00:00+01:00",
          timezone: "Europe/Amsterdam",
          recurrence,
          ...fields,
        },
      },
    });
  };

  beforeEach(async () => {
    served = office();
    brain = await calendarBrain({ fetchCalendar: async () => served });
    await brain.event(
      "Kickoff",
      {
        start: "2027-03-11T10:00:00+01:00",
        end: "2027-03-11T11:30:00+01:00",
      },
      { visibility: "shared" },
    );
  });

  describe("asked for in chat", () => {
    const odd = {
      title: "Odd one",
      date: "2027-03-01",
      startTime: "09:00",
      endTime: "10:00",
    };

    it.each(WRONG)("is refused: %s", async (recurrence) => {
      const answer = JSON.stringify(await act("add", { ...odd, recurrence }));
      expect(answer).toContain("was not saved");
      expect(answer).not.toContain('"status":"done"');
      expect(await stored()).toHaveLength(1);
      expect(await titles()).toEqual(["Kickoff"]);
      expect(await page()).toContain("Kickoff");
    });

    it("is refused with what to write instead", async () => {
      const said = async (recurrence: string): Promise<string> =>
        JSON.stringify(await act("add", { ...odd, recurrence }));
      expect(await said("FREQ=DAILY;BYDAY=1MO")).toContain(
        "FREQ=MONTHLY;BYDAY=1MO",
      );
      // Every Monday is not every first Monday.
      expect(await said("FREQ=WEEKLY;BYDAY=1MO")).toContain(
        "FREQ=MONTHLY;BYDAY=1MO",
      );
      expect(await said(DASHED)).toContain("20270601");
      expect(await said("FREQ=MONTHLY;BYDAY=6MO")).toContain("at most five");
      expect(await said("FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=30")).toContain(
        "BYMONTHDAY",
      );
      expect(await said("FREQ=WEEKLY;BYMONTHDAY=13;BYDAY=FR")).toContain(
        "BYMONTHDAY",
      );
      expect(await said("FREQ=WEEKLY;BYDAY=MON")).toContain("MON");
      expect(await said("FREQ=WEEKLY;BYWEEKDAY=MO")).toContain("BYWEEKDAY");
      expect(await said("FREQ=WEEKLY;COUNT=0")).toContain("COUNT");
      expect(await said("FREQ=WEEKLY;UNTIL=20260101")).toContain(
        "before it starts",
      );
      expect(await stored()).toHaveLength(1);
    });

    it("is refused when an event is given one later", async () => {
      await act("add", { ...odd, recurrence: "FREQ=WEEKLY;UNTIL=20270401" });
      const event = "odd-one-2027-03-01";
      expect(
        JSON.stringify(
          await act("details", { event, recurrence: "FREQ=DAILY;BYDAY=1MO" }),
        ),
      ).toContain("FREQ=MONTHLY;BYDAY=1MO");
      // Moved past the end of its rule, it would never happen again.
      expect(
        JSON.stringify(await act("reschedule", { event, date: "2027-05-03" })),
      ).toContain("before it starts");
      expect(
        (await stored()).find(({ id }) => id === event)?.metadata,
      ).toMatchObject({
        start: "2027-03-01T09:00:00+01:00",
        recurrence: "FREQ=WEEKLY;UNTIL=20270401",
      });
    });

    it("is refused however the record is written", async () => {
      await expect(
        brain.event("Odd one", {
          start: "2027-03-01T09:00:00+01:00",
          recurrence: "FREQ=DAILY;BYDAY=1MO",
        }),
      ).rejects.toThrow("FREQ=MONTHLY;BYDAY=1MO");
      // As the editor, system_update and a file of the brain's folder write it.
      const written = (recurrence: string, more = ""): (() => unknown) => {
        const content = `---\ntitle: Odd one\nstart: 2027-03-01T09:00:00+01:00\nrecurrence: ${recurrence}\n${more}---\nNotes\n`;
        return () =>
          eventEntity.validatePersist?.({ content, visibility: "shared" });
      };
      expect(written("FREQ=DAILY;BYDAY=1MO")).toThrow("FREQ=MONTHLY;BYDAY=1MO");
      expect(written("FREQ=MONTHLY;BYDAY=1MO")).not.toThrow();
      // An event with such a rule can still be called off.
      expect(
        written("FREQ=DAILY;BYDAY=1MO", "cancelled: true\n"),
      ).not.toThrow();
    });

    it("keeps the rules people do use", async () => {
      const rules = [
        "FREQ=MONTHLY;BYDAY=1MO",
        "FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1",
        "FREQ=MONTHLY;BYMONTHDAY=13;BYDAY=FR",
        "FREQ=MONTHLY;BYMONTHDAY=31",
        "FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=29",
        "FREQ=YEARLY;BYMONTH=11;BYDAY=4TH",
        "FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,WE;WKST=SU",
        "FREQ=WEEKLY;UNTIL=20270601",
        "FREQ=WEEKLY;UNTIL=20270601T215959Z",
        "FREQ=DAILY;COUNT=1",
        "FREQ=HOURLY;COUNT=3",
      ];
      const answers = await Promise.all(
        rules.map(async (recurrence, index) =>
          JSON.stringify(
            await act("add", { ...odd, title: `Event ${index}`, recurrence }),
          ),
        ),
      );
      expect(answers.filter((answer) => !answer.includes('"done"'))).toEqual(
        [],
      );
    });
  });

  describe("already kept by the brain", () => {
    it.each(WRONG)("shows on its first day, and is named: %s", async (rule) => {
      await kept(rule);
      expect(await titles()).toEqual(["Odd one", "Kickoff"]);
      const listed = await list();
      expect(listed.skipped?.events).toMatchObject([
        { event: "odd-one-2027-03-01", title: "Odd one", kind: "brain" },
      ]);
      expect(listed.incomplete).toBe(true);
      // Everyone who sees the event is told, in every view.
      expect(await page()).toContain("“Odd one” is shown on its first day");
      expect(await page(MEMBER_IN_STUDIO, { view: "month" })).toContain(
        "“Odd one” is shown on its first day",
      );
      expect(await page(undefined, { month: "2029-06" })).toContain("Odd one");
    });

    it("is on the site's list of public events once", () => {
      const { upcoming, previous } = publicEvents(
        [
          {
            id: "odd-one-2027-03-01",
            content: "",
            metadata: {
              title: "Odd one",
              start: "2027-03-01T09:00:00+01:00",
              recurrence: "FREQ=DAILY;BYDAY=1MO",
            },
          },
        ],
        {},
        NOW,
        "Europe/Amsterdam",
      );
      expect(upcoming).toEqual([]);
      expect(previous.map(({ title }) => title)).toEqual(["Odd one"]);
    });

    it("can be given a rule that can, or called off", async () => {
      await kept("FREQ=DAILY;BYDAY=1MO");
      const event = "odd-one-2027-03-01";
      // Any other change waits for the rule to be put right.
      const moved = await act("reschedule", { event, date: "2027-03-02" });
      expect(JSON.stringify(moved)).toContain("FREQ=MONTHLY;BYDAY=1MO");
      const off = await act("details", { event, cancelled: true });
      expect(JSON.stringify(off)).toContain('"done"');
      expect((await list()).skipped).toBeUndefined();
      const mended = await act("details", {
        event,
        cancelled: false,
        recurrence: "FREQ=MONTHLY;BYDAY=1MO",
      });
      expect(JSON.stringify(mended)).toContain('"done"');
      const listed = await list();
      expect(listed.skipped).toBeUndefined();
      expect(listed.incomplete).toBeUndefined();
    });
  });

  describe("in a calendar the brain follows", () => {
    it.each(WRONG)("is left out, and named: %s", async (rule) => {
      served = office(vevent("odd", "Odd one", `RRULE:${rule}`));
      await act("subscribe", { url: ADDRESS });
      const listed = await list();
      const shown = listed.events.map(({ title }) => title);
      expect(shown).toContain("Kickoff");
      expect(shown.filter((title) => title === "Lunch")).toHaveLength(5);
      expect(shown).not.toContain("Odd one");
      expect(listed.skipped?.events).toMatchObject([
        { title: "Odd one", calendar: "Office", kind: "subscribed" },
      ]);
      expect(await page()).toContain("“Odd one” from Office is not shown");
    });

    it.each([
      ["a weekday that is none", "RRULE:FREQ=WEEKLY;BYDAY=MON"],
      ["a frequency that is none", "RRULE:FREQ=FORTNIGHTLY"],
      ["a rule without a frequency", "RRULE:BYDAY=MO"],
      ["an end that is no date", "RRULE:FREQ=WEEKLY;UNTIL=June"],
      ["a length that is none", "DURATION:long"],
      ["a start that is no time", "DTSTART:soon"],
    ])("is left out alone when it holds %s", async (_what, line) => {
      served = office(vevent("odd", "Odd\\, one", line));
      await act("subscribe", { url: ADDRESS });
      const listed = await list();
      expect(listed.events.map(({ title }) => title)).toContain("Lunch");
      expect(listed.skipped?.events.map(({ title }) => title)).toEqual([
        "Odd, one",
      ]);
    });

    it("is left out when its own time zone never changes its clocks", async () => {
      served = office(
        [
          "BEGIN:VTIMEZONE",
          "TZID:Office Time",
          "BEGIN:STANDARD",
          "DTSTART:20200101T000000",
          "TZOFFSETFROM:+0200",
          "TZOFFSETTO:+0100",
          "RRULE:FREQ=DAILY;BYDAY=1MO",
          "END:STANDARD",
          "END:VTIMEZONE",
        ],
        vevent("odd", "Odd one", "DTSTART;TZID=Office Time:20270301T090000"),
      );
      await act("subscribe", { url: ADDRESS });
      const listed = await list();
      expect(listed.events.map(({ title }) => title)).toContain("Lunch");
      expect(listed.skipped?.events).toMatchObject([
        { title: "Odd one", problem: expect.stringContaining("Office Time") },
      ]);
    });

    it("is silent about a series that was ended before it began", async () => {
      // Calendars keep these when all of a series is deleted from its start.
      served = office(
        vevent("odd", "Odd one", "RRULE:FREQ=WEEKLY;UNTIL=20270228T235959Z"),
      );
      await act("subscribe", { url: ADDRESS });
      const listed = await list();
      expect(listed.skipped).toBeUndefined();
      expect(listed.events.map(({ title }) => title)).not.toContain("Odd one");
    });

    it("shows every event of a large calendar that goes back years", async () => {
      served = office(
        ...Array.from({ length: 300 }, (_, index) =>
          vevent(
            `weekly-${index}`,
            `Weekly ${index}`,
            "DTSTART:20150302T090000Z",
            "RRULE:FREQ=WEEKLY;BYDAY=MO",
          ),
        ),
      );
      await act("subscribe", { url: ADDRESS });
      const answer = await brain.call("calendar_list", {
        from: "2027-03-08",
        to: "2027-03-09",
        limit: 500,
      });
      const listed = listOutput.parse(answer.data);
      expect(listed.events).toHaveLength(301);
      expect(listed.skipped).toBeUndefined();
    });

    it("takes no longer for hundreds of them than for some", async () => {
      served = office(
        ...Array.from({ length: 400 }, (_, index) =>
          vevent(
            `odd-${index}`,
            `Odd ${index}`,
            "RRULE:FREQ=DAILY;BYMONTHDAY=13;BYDAY=FR;BYMONTH=2;BYSETPOS=1;INTERVAL=7",
          ),
        ),
      );
      await act("subscribe", { url: ADDRESS });
      // Each alone may be followed for 200,000 steps, all together for 50 times
      // that: without what they share, this runs out of time.
      const listed = await list();
      expect(listed.events.map(({ title }) => title)).toContain("Lunch");
      expect(listed.skipped?.total).toBe(400);
      expect(listed.skipped?.events).toHaveLength(20);
    });

    it("is for the Admin to know, like the calendar itself", async () => {
      served = office(vevent("odd", "Odd one", "RRULE:FREQ=DAILY;BYDAY=1MO"));
      await act("subscribe", { url: ADDRESS });
      expect((await list(MEMBER)).skipped).toBeUndefined();
      expect(await page(MEMBER_IN_STUDIO)).not.toContain("Odd one");
    });
  });
});

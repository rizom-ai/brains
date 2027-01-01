import { describe, expect, it } from "bun:test";
import { z } from "@brains/utils/zod";
import { calendarBrain, type CalendarBrain } from "./brain";
import { withPermits } from "./dated";

const words = (length: number): string =>
  "Workshop with the harbor team and guests "
    .repeat(20)
    .slice(0, length - 1)
    .concat(".");

const feed = (summary: string, location: string): string =>
  [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "X-WR-CALNAME:Clients",
    "BEGIN:VEVENT",
    "UID:one",
    "DTSTART:20270312T090000Z",
    "DTEND:20270312T100000Z",
    `SUMMARY:${summary}`,
    `LOCATION:${location}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");

interface Found {
  title: string;
  metadata?: string[] | undefined;
  link?: unknown;
}
const rowSchema: z.ZodType<Found> = z.looseObject({
  title: z.string(),
  metadata: z.array(z.string()).optional(),
  link: z.unknown().optional(),
});

/** Every row of a page that stands on a day or in a list. */
function rows(value: unknown): Found[] {
  if (value === null || typeof value !== "object") return [];
  const items: unknown = Reflect.get(value, "items");
  return [
    ...(Array.isArray(items)
      ? items.flatMap((item) => {
          const row = rowSchema.safeParse(item);
          return row.success ? [row.data] : [];
        })
      : []),
    ...Object.values(value).flatMap(rows),
  ];
}

/** The page seen each way opens, and shows this. */
async function seen(
  brain: CalendarBrain,
): Promise<Record<"month" | "list", Found[]>> {
  await brain.page(undefined, { view: "setup" });
  return {
    month: rows(await brain.page()),
    list: rows(await brain.page(undefined, { view: "list" })),
  };
}

// Now is Wednesday 10 March 2027, 09:00 in Amsterdam.
describe("the Calendar page, however long a title is", () => {
  it("opens with an event of its own longer than a day has room for", async () => {
    const brain = await calendarBrain();
    await brain.pageAct("add", {
      title: words(161),
      date: "2027-03-12",
      allDay: true,
      visibility: "shared",
    });

    const shown = `${words(161).slice(0, 159).trimEnd()}…`;
    const { month, list } = await seen(brain);
    expect(month.map(({ title }) => title)).toContain(shown);
    expect(list.map(({ title }) => title)).toContain(words(161));
  });

  it("opens with an event from a followed calendar with a long title and a long place", async () => {
    const brain = await calendarBrain({
      fetchCalendar: async () => feed(words(180), words(600)),
    });
    await brain.call("calendar_act", {
      action: "subscribe",
      items: [{ url: "https://calendar.example/clients.ics" }],
    });

    const shown = `${words(180).slice(0, 159).trimEnd()}…`;
    const { month, list } = await seen(brain);
    expect(month.map(({ title }) => title)).toContain(shown);
    expect(list.map(({ title }) => title)).toContain(words(180));
    expect(list.flatMap(({ metadata }) => metadata ?? [])).toContain(
      `${words(600).slice(0, 499).trimEnd()}…`,
    );
  });

  it("opens with a deadline whose title is longer than 120 characters, and links to it", async () => {
    const brain = await calendarBrain();
    const { permit } = await withPermits(brain);
    permit(words(140), { answerBy: "2027-03-12" });

    const { month } = await seen(brain);
    const entityId = words(140).toLowerCase().replaceAll(" ", "-");
    expect(
      month.filter((row) =>
        JSON.stringify(row.link ?? null).includes(entityId),
      ),
    ).not.toHaveLength(0);
  });
});

import { beforeEach, describe, expect, it } from "bun:test";
import { z } from "@brains/utils/zod";
import { listOutput } from "../src/reading";
import {
  calendarBrain,
  MEMBER,
  MEMBER_IN_STUDIO,
  type CalendarBrain,
} from "./brain";
import { withPermits } from "./dated";

type Row = Record<string, unknown>;
const rows = z.array(z.record(z.string(), z.unknown()));
const block = z.looseObject({
  master: z.object({ primary: z.array(z.looseObject({})) }),
});
const dayCard = z.looseObject({
  label: z.string(),
  blocks: z.array(z.looseObject({ items: rows })),
});

// Now is Wednesday 10 March 2027, 09:00 in Amsterdam.
describe("the dates of other entries on the calendar", () => {
  let brain: CalendarBrain;
  let keep: Awaited<ReturnType<typeof withPermits>>;

  async function shown(
    query: Record<string, string> = {},
    actor?: Parameters<CalendarBrain["page"]>[0],
  ): Promise<Row & { primary: Row[] }> {
    const { view } = await brain.page(actor, query);
    const [detail] = z
      .array(z.unknown())
      .parse(view["blocks"])
      .flatMap((candidate) => block.safeParse(candidate).data ?? []);
    return { ...view, primary: detail?.master.primary ?? [] };
  }

  /** What the month draws on a day, or on every day. */
  async function drawn(
    day?: string,
    ...page: Parameters<typeof shown>
  ): Promise<Row[]> {
    const { primary } = await shown(...page);
    const month = primary.find(({ type }) => type === "month");
    return rows
      .parse(month?.["items"])
      .filter((item) => day === undefined || item["day"] === day);
  }

  const titles = (items: readonly Row[]): unknown[] =>
    items.map(({ title }) => title);

  beforeEach(async () => {
    brain = await calendarBrain();
    keep = await withPermits(brain);
    await brain.event(
      "Kickoff",
      {
        start: "2027-03-18T10:00:00+01:00",
        end: "2027-03-18T11:30:00+01:00",
      },
      { visibility: "shared" },
    );
    keep.permit("Harbor stage", { answerBy: "2027-03-18" });
  });

  it("stand on their day, said for what they are, and open on their page", async () => {
    expect(await drawn("2027-03-18")).toEqual([
      {
        id: "permit:harbor-stage:answerBy",
        day: "2027-03-18",
        title: "Harbor stage",
        label: "Answer",
        link: { kind: "entity", entityType: "permit", id: "harbor-stage" },
      },
      expect.objectContaining({ title: "Kickoff", time: "10:00" }),
    ]);
  });

  it("count while the entry is in a state that waits for them", async () => {
    keep.permit("Lantern walk", {
      status: "granted",
      answerBy: "2027-03-19",
      expires: "2027-03-25",
    });
    keep.permit("Old fair", { status: "withdrawn", answerBy: "2027-03-19" });
    expect(await drawn("2027-03-19")).toEqual([]);
    expect(await drawn("2027-03-25")).toMatchObject([
      { title: "Lantern walk", label: "Runs out" },
    ]);
  });

  it("are only those a type declares", async () => {
    keep.memo("Sent on the day", "2027-03-18");
    expect(titles(await drawn("2027-03-18"))).toEqual([
      "Harbor stage",
      "Kickoff",
    ]);
  });

  it("are marked once their day has passed", async () => {
    keep.permit("Pier lights", { answerBy: "2027-03-09" });
    keep.permit("Due today", { answerBy: "2027-03-10" });
    expect(await drawn("2027-03-09")).toMatchObject([{ tone: "warn" }]);
    expect((await drawn("2027-03-10"))[0]).not.toHaveProperty("tone");
    const { primary } = await shown({ view: "list" });
    const late = primary
      .flatMap((card) => dayCard.safeParse(card).data ?? [])
      .find(({ label }) => label === "Tuesday 9 March");
    expect(late?.blocks[0]?.items).toEqual([
      {
        id: "permit:pier-lights:answerBy",
        title: "Pier lights",
        badges: [{ label: "Overdue", tone: "warn" }],
        link: { kind: "entity", entityType: "permit", id: "pier-lights" },
      },
    ]);
  });

  it("show to whoever may read the entry, and to no one else", async () => {
    keep.permit("Secret show", {
      answerBy: "2027-03-18",
      visibility: "restricted",
    });
    expect(titles(await drawn("2027-03-18"))).toContain("Secret show");
    expect(titles(await drawn("2027-03-18", {}, MEMBER_IN_STUDIO))).toEqual([
      "Harbor stage",
      "Kickoff",
    ]);
    const listed = await brain.call("calendar_list", {}, MEMBER);
    expect(JSON.stringify(listed)).not.toContain("Secret show");
  });

  it("reach every week the month draws, the days outside it too", async () => {
    // April's grid runs from Monday 29 March to Sunday 2 May.
    keep.permit("End of March", { answerBy: "2027-03-29" });
    keep.permit("Start of May", { answerBy: "2027-05-02" });
    keep.permit("Too early", { answerBy: "2027-03-28" });
    keep.permit("Too late", { answerBy: "2027-05-03" });
    expect(titles(await drawn(undefined, { month: "2027-04" }))).toEqual([
      "End of March",
      "Start of May",
    ]);
  });

  it("leave out a day that is none, and the page stands", async () => {
    keep.permit("Typed wrong", { answerBy: "2027-03-32" });
    keep.permit("Typed loosely", { answerBy: "2027-03-18, noon" });
    expect(titles(await drawn("2027-03-18"))).toEqual([
      "Harbor stage",
      "Kickoff",
    ]);
  });

  it("can be all it shows, or be left out", async () => {
    const all = await shown();
    expect(all["headQuery"]).toMatchObject({
      key: "show",
      allLabel: "Everything",
      allFirst: true,
      options: [
        { value: "events", label: "Events" },
        { value: "deadlines", label: "Deadlines" },
      ],
    });
    expect(all["status"]).toMatchObject({ label: "1 event, 1 deadline" });
    expect(titles(await drawn("2027-03-18", { show: "events" }))).toEqual([
      "Kickoff",
    ]);
    const due = await shown({ show: "deadlines" });
    expect(due["headQuery"]).toMatchObject({ value: "deadlines" });
    expect(due["status"]).toMatchObject({ label: "1 deadline" });
    expect(titles(await drawn("2027-03-18", { show: "deadlines" }))).toEqual([
      "Harbor stage",
    ]);
  });

  it("are what the brain reads too, apart from the events", async () => {
    expect(brain.asked({ month: "2027-03", show: "deadlines" })).toEqual({
      tool: "calendar_list",
      input: { month: "2027-03", show: "deadlines" },
    });
    const read = async (
      input: Record<string, unknown>,
    ): Promise<z.output<typeof listOutput>> =>
      listOutput.parse((await brain.call("calendar_list", input)).data);
    const month = await read({ month: "2027-03" });
    expect(titles(month.events)).toEqual(["Kickoff"]);
    expect(month.dates).toEqual([
      {
        entityType: "permit",
        id: "harbor-stage",
        title: "Harbor stage",
        label: "Answer",
        field: "answerBy",
        day: "2027-03-18",
        status: "asked",
        overdue: false,
      },
    ]);
    const presented = await read({
      month: "2027-03",
      show: "deadlines",
      present: true,
    });
    expect(presented).toMatchObject({
      pageView: {
        query: { month: "2027-03", show: "deadlines", view: "month" },
        total: 1,
      },
      events: [],
      dates: month.dates,
    });
    expect(
      (await read({ month: "2027-03", present: true })).pageView?.total,
    ).toBe(2);
    expect((await read({ show: "events" })).dates).toEqual([]);
    expect((await read({ show: "deadlines" })).events).toEqual([]);
    // A day by itself has its dates, and one event read alone has none.
    const day = { from: "2027-03-18", to: "2027-03-19" };
    expect(titles((await read(day)).dates)).toEqual(["Harbor stage"]);
    expect(
      (await read({ from: "2027-03-19", to: "2027-03-20" })).dates,
    ).toEqual([]);
    const [kickoff] = month.events;
    expect((await read({ event: kickoff?.event })).dates).toEqual([]);
  });

  it("reach across a year when a window does", async () => {
    keep.permit("Next winter", { answerBy: "2028-01-20" });
    const answer = await brain.call("calendar_list", {
      from: "2027-03-01",
      to: "2028-02-01",
    });
    expect(titles(listOutput.parse(answer.data).dates)).toEqual([
      "Harbor stage",
      "Next winter",
    ]);
  });

  it("stand in a project's calendar, though one of its records does not read", async () => {
    keep.permit("Pier lights", { answerBy: "2027-03-19" });
    const service = brain.harness.getEntityService();
    const harbor = (
      await service.listEntities({
        entityType: "permit",
        options: { filter: { visibilityScope: "restricted" } },
      })
    ).find(({ id }) => id === "harbor-stage");
    if (!harbor) throw new Error("No permit");
    const asked: unknown[] = [];
    // A record that does not read is counted, and not among the entities.
    service.queryGroupingMembers = async (
      request,
    ): ReturnType<typeof service.queryGroupingMembers> => {
      asked.push(request.entityTypes);
      return { entities: [harbor], total: 2 };
    };
    const projectScope = JSON.stringify({ grouping: "areas", value: "Pier" });
    expect(await drawn(undefined, { projectScope })).toMatchObject([
      { day: "2027-03-18", title: "Harbor stage", label: "Answer" },
    ]);
    expect(asked).toEqual([["event", "permit"]]);
  });

  it("never enter the calendar other programs follow", async () => {
    const links = await brain.call("calendar_links", {});
    const [every] = z
      .object({ links: z.array(z.object({ url: z.string() })) })
      .parse(links.data).links;
    const feed = await (await brain.request(every?.url ?? "")).text();
    expect(feed).toContain("Kickoff");
    expect(feed).not.toContain("Harbor stage");
  });
});

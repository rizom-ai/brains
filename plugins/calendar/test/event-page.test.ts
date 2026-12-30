import { beforeEach, describe, expect, it, spyOn } from "bun:test";
import { z } from "@brains/utils/zod";
import {
  calendarBrain,
  MEMBER,
  MEMBER_IN_STUDIO,
  type Answer,
  type CalendarBrain,
} from "./brain";

const control = z.looseObject({
  actionId: z.string(),
  label: z.string(),
  input: z.record(z.string(), z.unknown()).optional(),
  form: z.looseObject({ presentation: z.string().optional() }).optional(),
});
const panel = z.looseObject({
  type: z.string(),
  id: z.string().optional(),
  text: z.string().optional(),
  actionId: z.string().optional(),
  items: z.array(z.record(z.string(), z.unknown())).optional(),
});
const detail = z.looseObject({
  type: z.literal("detail"),
  queryKey: z.string(),
  master: z.looseObject({
    type: z.string(),
    primary: z.array(panel),
    aside: z.array(panel),
  }),
  open: z
    .looseObject({
      forId: z.string(),
      title: z.string(),
      record: z.object({ entityType: z.string(), id: z.string() }).optional(),
      blocks: z.array(panel),
    })
    .optional(),
});

type Detail = z.output<typeof detail>;
type Open = NonNullable<Detail["open"]>;

const KICKOFF = "kickoff-2027-03-11";
const STANDUP = "standup-2027-03-08";

// Now is Wednesday 10 March 2027, 09:00 in Amsterdam.
describe("an event's page", () => {
  let brain: CalendarBrain;

  async function shown(
    query: Record<string, string>,
    actor?: Parameters<CalendarBrain["page"]>[0],
    seen: "month" | "list" = "month",
  ): Promise<Detail> {
    const { view } = await brain.page(actor, { ...query, view: seen });
    return detail.parse(z.array(z.unknown()).parse(view["blocks"])[0]);
  }

  async function open(
    id = KICKOFF,
    actor?: Parameters<CalendarBrain["page"]>[0],
  ): Promise<Open> {
    const { open: pane } = await shown({ event: id }, actor);
    if (!pane) throw new Error(`${id} is not open`);
    return pane;
  }

  /** The form an event is edited in, as the page fills it. */
  async function form(id = KICKOFF): Promise<Record<string, unknown>> {
    const words = (await open(id)).blocks.find(
      ({ actionId }) => actionId === "edit",
    );
    return control.parse(words).input ?? {};
  }

  function facts(pane: Open): Record<string, unknown> {
    return Object.fromEntries(
      pane.blocks
        .filter(({ type }) => type === "key-values")
        .flatMap(({ items }) => items ?? [])
        .map((item) => [String(item["label"]), item["value"]]),
    );
  }

  async function stored(id = KICKOFF): Promise<{
    content: string;
    metadata: Record<string, unknown>;
  }> {
    const events = await brain.harness.getEntityService().listEntities({
      entityType: "event",
      options: { filter: { visibilityScope: "restricted" } },
    });
    const event = events.find((candidate) => candidate.id === id);
    if (!event) throw new Error(`No event ${id}`);
    return event;
  }

  async function act(
    action: string,
    item: Record<string, unknown>,
    caller?: typeof MEMBER,
  ): Promise<Answer> {
    return brain.call("calendar_act", { action, items: [item] }, caller);
  }

  /** What the brain reads of one event before it changes its words. */
  async function read(id = KICKOFF): Promise<Record<string, unknown>> {
    const answer = await brain.call("calendar_list", { event: id });
    return z
      .looseObject({ open: z.record(z.string(), z.unknown()) })
      .parse(answer.data).open;
  }

  beforeEach(async () => {
    brain = await calendarBrain();
    await brain.event(
      "Kickoff",
      {
        start: "2027-03-11T10:00:00+01:00",
        end: "2027-03-11T11:30:00+01:00",
        timezone: "Europe/Amsterdam",
        location: "Room 1",
        url: "https://events.example/kickoff",
      },
      { notes: "Bring the plan.\n\nAnd coffee.", visibility: "shared" },
    );
    await brain.event("Standup", {
      start: "2027-03-08T09:30:00+01:00",
      end: "2027-03-08T09:45:00+01:00",
      timezone: "Europe/Amsterdam",
      recurrence: "FREQ=WEEKLY;BYDAY=MO",
    });
  });

  it("opens beside the month and the list, as a record of its own", async () => {
    expect((await shown({})).open).toBeUndefined();
    const query = { event: KICKOFF, month: "2027-03" };
    for (const tab of ["month", "list"] as const) {
      const block = await shown({ ...query, view: tab }, undefined, tab);
      expect(block.queryKey).toBe("event");
      expect(block.open).toMatchObject({
        forId: KICKOFF,
        title: "Kickoff",
        record: { entityType: "event", id: KICKOFF },
      });
    }
    expect(facts(await open())).toEqual({
      When: "Thursday 11 March 2027, 10:00–11:30",
      Where: "Room 1",
    });
    expect(facts(await open(STANDUP))).toMatchObject({
      When: "Monday 8 March 2027, 09:30–09:45",
      Repeats: "Every week on Monday",
    });
  });

  it("says its time on this calendar too, when it is planned in another zone", async () => {
    await brain.event("Call with Tokyo", {
      start: "2027-03-12T08:00:00+09:00",
      end: "2027-03-12T09:00:00+09:00",
      timezone: "Asia/Tokyo",
    });
    expect(facts(await open("call-with-tokyo-2027-03-12"))).toEqual({
      When: "Friday 12 March 2027, 08:00–09:00",
      "Time zone": "Asia/Tokyo",
      "On this calendar (Europe/Amsterdam)":
        "Friday 12 March 2027, 00:00–01:00",
    });
  });

  it("is opened by choosing it, in the month that was shown", async () => {
    const { master } = await shown({ month: "2027-03" });
    const grid = master.primary.find(({ type }) => type === "month");
    expect(
      grid?.items?.find((item) => item["title"] === "Kickoff")?.["link"],
    ).toEqual({
      kind: "query",
      query: { event: KICKOFF, month: "2027-03" },
    });
    // Its day is the one listed where the grid has no room for words.
    const beside = await shown({ event: KICKOFF, month: "2027-03" });
    expect(
      beside.master.primary.find(({ type }) => type === "month"),
    ).toMatchObject({ chosen: "2027-03-11" });
  });

  it("shows its own month when no month was asked for", async () => {
    await act("add", { title: "Summer party", date: "2027-07-02" });
    const { view } = await brain.page(undefined, {
      event: "summer-party-2027-07-02",
    });
    expect(view["title"]).toBe("July 2027");
    // A repeating event that began before is shown in this month.
    const { view: now } = await brain.page(undefined, { event: STANDUP });
    expect(now["title"]).toBe("March 2027");
  });

  it("says the same of an event that is gone and one that is not the reader's", async () => {
    const gone = await open("nothing-here");
    expect(gone.title).toBe("Not here");
    expect(gone.record).toBeUndefined();
    const hidden = await open(STANDUP, MEMBER_IN_STUDIO);
    expect(hidden.blocks).toEqual(gone.blocks);
    expect(hidden.title).toBe(gone.title);
  });

  it("is edited where it stands, whole", async () => {
    const before = await form();
    expect(before).toMatchObject({
      event: KICKOFF,
      title: "Kickoff",
      date: "2027-03-11",
      startTime: "10:00",
      endTime: "11:30",
      location: "Room 1",
      url: "https://events.example/kickoff",
      notes: "Bring the plan.\n\nAnd coffee.",
    });
    await brain.pageAct("edit", {
      ...before,
      title: "Project kickoff",
      startTime: "14:00",
      endTime: "15:00",
      // Emptied in the form: no longer part of the event.
      location: "",
      url: "",
      notes: "Bring the budget.",
    });
    const { content, metadata } = await stored();
    expect(content).toContain("Bring the budget.");
    expect(content).not.toContain("coffee");
    expect(metadata).toEqual({
      title: "Project kickoff",
      start: "2027-03-11T14:00:00+01:00",
      end: "2027-03-11T15:00:00+01:00",
      timezone: "Europe/Amsterdam",
    });
  });

  it("keeps what the form does not show", async () => {
    await act("details", {
      event: STANDUP,
      addExclusionsRevision: (await read(STANDUP))["revision"],
      excludedDates: ["2027-03-22"],
      cancelled: true,
    });
    await brain.pageAct("edit", { ...(await form(STANDUP)), title: "Daily" });
    expect((await stored(STANDUP)).metadata).toMatchObject({
      title: "Daily",
      recurrence: "FREQ=WEEKLY;BYDAY=MO",
      excludedDates: ["2027-03-22"],
      cancelled: true,
    });
  });

  it("takes changes made at the same moment, each on top of the other", async () => {
    await act("details", { event: KICKOFF, cancelled: true });
    const answers = await Promise.all([
      act("reschedule", { event: KICKOFF, date: "2027-03-12" }),
      act("details", { event: KICKOFF, location: "Room 2", cancelled: false }),
      act("reword", {
        event: KICKOFF,
        wordsRevision: (await read())["wordsRevision"],
        title: "Project kickoff",
      }),
    ]);
    expect(answers.map(({ data }) => data)).toMatchObject([
      { done: 1 },
      { done: 1 },
      { done: 1 },
    ]);
    const { metadata } = await stored();
    expect(metadata).toMatchObject({
      title: "Project kickoff",
      start: expect.stringContaining("2027-03-12"),
      location: "Room 2",
    });
    expect(metadata).not.toHaveProperty("cancelled");
  });

  it("is not saved over what someone else changed meanwhile", async () => {
    const before = await form();
    await act("reschedule", { event: KICKOFF, date: "2027-03-12" });
    await expect(
      brain.pageAct("edit", { ...before, title: "Mine" }),
    ).rejects.toMatchObject({
      code: "conflict",
      publicMessage: expect.stringContaining("Someone else changed this event"),
    });
    expect((await stored()).metadata["title"]).toBe("Kickoff");
  });

  it("is called off and put back on", async () => {
    const button = async (): Promise<z.output<typeof control>> => {
      const row = (await open()).blocks.find(({ type }) => type === "actions");
      return control.parse(row?.items?.[0]);
    };
    const cancel = await button();
    expect(cancel).toMatchObject({ label: "Cancel event" });
    await brain.pageAct(cancel.actionId, cancel.input ?? {});
    expect((await stored()).metadata["cancelled"]).toBe(true);
    const back = await button();
    expect(back).toMatchObject({ label: "Put back on" });
    await brain.pageAct(back.actionId, back.input ?? {});
    expect((await stored()).metadata["cancelled"]).toBeUndefined();
  });

  it("is read by a member, and changed by an Admin", async () => {
    const pane = await open(KICKOFF, MEMBER_IN_STUDIO);
    expect(pane.blocks.find(({ type }) => type === "text")?.["text"]).toBe(
      "Bring the plan.\n\nAnd coffee.",
    );
    expect(
      pane.blocks.filter(({ type }) => type === "action" || type === "actions"),
    ).toEqual([]);
    await expect(
      brain.pageAct(
        "edit",
        { ...(await form()), title: "Mine" },
        MEMBER_IN_STUDIO,
      ),
    ).rejects.toThrow();
  });

  it("lists a month with something on every day", async () => {
    await act("add", {
      title: "Breathing",
      date: "2027-03-01",
      startTime: "08:00",
      recurrence: "FREQ=DAILY",
    });
    const { master } = await shown({ view: "list" }, undefined, "list");
    // A way to the months beside it, then each of its days.
    expect(master.primary[0]?.type).toBe("links");
    expect(master.primary).toHaveLength(1 + 35);
  });

  // The same page, changed by the brain when someone asks it to.
  describe("changed by the brain", () => {
    it("reads one event whole, with its version", async () => {
      const event = await read();
      expect(event).toMatchObject({
        id: KICKOFF,
        title: "Kickoff",
        notes: "Bring the plan.\n\nAnd coffee.",
      });
      expect(event["wordsRevision"]).toBeString();
      const listed = await brain.call("calendar_list", { event: KICKOFF });
      expect(JSON.stringify(listed.data)).not.toContain("Standup");
      const missing = await brain.call("calendar_list", { event: "nothing" });
      expect(JSON.stringify(missing)).toContain("No event");
    });

    it("rewords its title or notes, not over someone else's words", async () => {
      const { wordsRevision } = await read();
      await act("reword", {
        event: KICKOFF,
        wordsRevision,
        notes: "Bring the budget.",
      });
      const { content, metadata } = await stored();
      expect(content).toContain("Bring the budget.");
      expect(metadata).toMatchObject({ title: "Kickoff", location: "Room 1" });
      const late = await act("reword", {
        event: KICKOFF,
        wordsRevision,
        title: "Late",
      });
      expect(JSON.stringify(late)).toContain("Someone else changed");
      expect((await stored()).metadata["title"]).toBe("Kickoff");
      // Moving it is no change to its words.
      const moved = (await read())["wordsRevision"];
      await act("reschedule", { event: KICKOFF, date: "2027-03-12" });
      expect((await read())["wordsRevision"]).toBe(moved);
    });

    it("does not mistake putting a cancelled event back on for removing skipped days", async () => {
      await act("details", { event: KICKOFF, cancelled: true });
      const before = await read(KICKOFF);
      const wrong = await act("details", {
        event: KICKOFF,
        cancelled: false,
        excludedDates: [],
        removeExclusionsRevision: before["revision"],
      });
      expect(wrong.data).toMatchObject({ done: 0, failed: 1 });
      expect(await read(KICKOFF)).toEqual(before);
      await act("details", { event: KICKOFF, cancelled: false });
      expect((await read(KICKOFF))["cancelled"]).toBe(false);
    });

    it("does not put a skipped day back by accident or from a stale event", async () => {
      const first = "2027-03-15";
      const second = "2027-03-22";
      await act("details", {
        event: STANDUP,
        excludedDates: [first],
        addExclusionsRevision: (await read(STANDUP))["revision"],
      });
      const before = await read(STANDUP);
      expect(before["excludedDates"]).toEqual([first]);
      for (const excludedDates of [[second], []]) {
        const result = await act("details", {
          event: STANDUP,
          excludedDates,
          addExclusionsRevision: before["revision"],
          location: "New room",
        });
        expect(result.data).toMatchObject({ done: 0, failed: 1 });
        expect(await read(STANDUP)).toEqual(before);
      }
      await act("details", {
        event: STANDUP,
        excludedDates: [first, second],
        addExclusionsRevision: before["revision"],
      });
      const current = await read(STANDUP);
      expect(current["excludedDates"]).toEqual([first, second]);
      const incomplete = await act("details", {
        event: STANDUP,
        removeExclusionsRevision: current["revision"],
      });
      expect(incomplete.data).toMatchObject({ done: 0, failed: 1 });
      const stale = await act("details", {
        event: STANDUP,
        excludedDates: [],
        removeExclusionsRevision: before["revision"],
      });
      expect(stale.data).toMatchObject({ done: 0, failed: 1 });
      expect(await read(STANDUP)).toEqual(current);
      await act("details", {
        event: STANDUP,
        excludedDates: [second],
        removeExclusionsRevision: current["revision"],
      });
      const oneLeft = await read(STANDUP);
      expect(oneLeft["excludedDates"]).toEqual([second]);
      await act("details", {
        event: STANDUP,
        excludedDates: [],
        removeExclusionsRevision: oneLeft["revision"],
      });
      expect(await read(STANDUP)).not.toHaveProperty("excludedDates");
    });

    it("requires exactly the revision for the requested direction", async () => {
      const before = await read(STANDUP);
      const revision = before["revision"];
      const add = { addExclusionsRevision: revision };
      const remove = { removeExclusionsRevision: revision };
      const excludedDates = ["2027-03-15"];
      for (const change of [
        add,
        { ...add, excludedDates: [] },
        { ...remove, excludedDates },
        { ...add, ...remove, excludedDates },
      ]) {
        const result = await act("details", {
          event: STANDUP,
          location: "New room",
          ...change,
        });
        expect(result.data).toMatchObject({ done: 0, failed: 1 });
        expect(await read(STANDUP)).toEqual(before);
      }
    });

    it("rejects a skip prepared before another writer restored a day", async () => {
      const first = "2027-03-15";
      await act("details", {
        event: STANDUP,
        excludedDates: [first],
        addExclusionsRevision: (await read(STANDUP))["revision"],
      });
      const before = await read(STANDUP);
      expect(before["excludedDates"]).toEqual([first]);
      await act("details", {
        event: STANDUP,
        excludedDates: [],
        removeExclusionsRevision: before["revision"],
      });
      const restored = await read(STANDUP);
      expect(restored).not.toHaveProperty("excludedDates");
      for (const snapshot of [
        { addExclusionsRevision: before["revision"] },
        {},
      ]) {
        const result = await act("details", {
          event: STANDUP,
          excludedDates: [first, "2027-03-22"],
          location: "New room",
          ...snapshot,
        });
        expect(result.data).toMatchObject({ done: 0, failed: 1 });
        expect(await read(STANDUP)).toEqual(restored);
      }
    });

    it("does not retry an old skip list over a concurrent restoration", async () => {
      const first = "2027-03-15";
      await act("details", {
        event: STANDUP,
        excludedDates: [first],
        addExclusionsRevision: (await read(STANDUP))["revision"],
      });
      const before = await read(STANDUP);
      const service = brain.harness.getEntityService();
      const update = service.updateEntity.bind(service);
      let restoration: Answer | undefined;
      // Commit the restoration between the addition's read and write.
      spyOn(service, "updateEntity").mockImplementationOnce(async (input) => {
        restoration = await act("details", {
          event: STANDUP,
          excludedDates: [],
          removeExclusionsRevision: before["revision"],
        });
        return update(input);
      });
      const skip = await act("details", {
        event: STANDUP,
        excludedDates: [first, "2027-03-22"],
        addExclusionsRevision: before["revision"],
        location: "New room",
      });
      expect(restoration?.data).toMatchObject({ done: 1, failed: 0 });
      expect(skip.data).toMatchObject({ done: 0, failed: 1 });
      const after = await read(STANDUP);
      expect(after).not.toHaveProperty("excludedDates");
      expect(after["location"]).toBe(before["location"]);
    });

    it("does not let concurrent skips overwrite one another", async () => {
      const addExclusionsRevision = (await read(STANDUP))["revision"];
      const results = await Promise.all(
        ["2027-03-15", "2027-03-22"].map((day) =>
          act("details", {
            event: STANDUP,
            excludedDates: [day],
            addExclusionsRevision,
          }),
        ),
      );
      const done = results.map(
        ({ data }) => z.object({ done: z.number() }).parse(data).done,
      );
      expect([...done].sort()).toEqual([0, 1]);
      expect((await read(STANDUP))["excludedDates"]).toEqual([
        done[0] ? "2027-03-15" : "2027-03-22",
      ]);
    });

    it("sets one detail and leaves the rest", async () => {
      await act("details", { event: KICKOFF, location: "Pier 4" });
      expect((await stored()).metadata).toMatchObject({
        title: "Kickoff",
        location: "Pier 4",
        url: "https://events.example/kickoff",
      });
      await act("details", { event: KICKOFF, url: "", cancelled: true });
      const { metadata, content } = await stored();
      expect(metadata["url"]).toBeUndefined();
      expect(metadata).toMatchObject({ location: "Pier 4", cancelled: true });
      expect(content).toContain("Bring the plan.");
    });

    it("is an Admin's to ask", async () => {
      await act("details", { event: KICKOFF, location: "Pier 4" }, MEMBER);
      expect((await stored()).metadata["location"]).toBe("Room 1");
    });
  });
});

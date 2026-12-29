import { beforeEach, describe, expect, it } from "bun:test";
import { deferred } from "@brains/utils/deferred";
import type { z } from "@brains/utils/zod";
import { listOutput } from "../src/reading";
import {
  calendarBrain,
  MEMBER,
  type Answer,
  type CalendarBrain,
} from "./brain";

const HOLIDAYS = [
  "BEGIN:VCALENDAR",
  "VERSION:2.0",
  "X-WR-CALNAME:Public holidays",
  "BEGIN:VEVENT",
  "UID:kings-day",
  "DTSTART;VALUE=DATE:20270427",
  "SUMMARY:King's Day",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "UID:long-ago",
  "DTSTART;VALUE=DATE:20200101",
  "SUMMARY:Long ago",
  "END:VEVENT",
  "END:VCALENDAR",
].join("\r\n");

type Listed = z.output<typeof listOutput>;

// The brain follows calendars kept elsewhere by their iCalendar address and
// shows their events beside its own; it never copies them into records.
describe("calendars the brain subscribes to", () => {
  let brain: CalendarBrain;
  let served: Record<string, string | Error>;
  let asked: string[];

  async function act(
    action: string,
    item: Record<string, unknown>,
    caller?: typeof MEMBER,
  ): Promise<Answer> {
    const asked = await brain.call(
      "calendar_act",
      { action, items: [item] },
      caller,
    );
    // A destructive action asks first; the test says yes.
    return asked.needsConfirmation
      ? brain.call("calendar_act", asked.args ?? {}, caller)
      : asked;
  }

  async function list(
    input: Record<string, unknown> = { from: "2027-04-01", to: "2027-05-01" },
    caller?: typeof MEMBER,
  ): Promise<Listed> {
    const result = await brain.call("calendar_list", input, caller);
    if (!result.success) throw new Error(result.error);
    return listOutput.parse(result.data);
  }

  beforeEach(async () => {
    served = { "https://holidays.example/nl.ics": HOLIDAYS };
    asked = [];
    brain = await calendarBrain({
      fetchCalendar: async (url) => {
        asked.push(url);
        const answer = served[url];
        if (answer === undefined) throw new Error("404 Not Found");
        if (answer instanceof Error) throw answer;
        return answer;
      },
    });
  });

  it("shows a subscribed calendar's events beside the brain's own", async () => {
    await brain.event("Planning", { start: "2027-04-27T10:00:00+02:00" });
    const subscribed = await act("subscribe", {
      url: "https://holidays.example/nl.ics",
    });
    expect(JSON.stringify(subscribed)).toContain("Public holidays");
    const listed = await list();
    expect(
      listed.events.map(({ title, calendar, kind }) => [title, calendar, kind]),
    ).toEqual([
      ["King's Day", "Public holidays", "subscribed"],
      ["Planning", "Test Brain", "brain"],
    ]);
    expect(listed.events[0]).not.toHaveProperty("event");
    expect(listed.calendars[1]).toMatchObject({
      id: "public-holidays",
      name: "Public holidays",
      kind: "subscribed",
      // What ended long ago is not kept.
      events: 1,
      checkedAt: "2027-03-10T08:00:00.000Z",
    });
  });

  it("takes a name, and a webcal address as the https one it is", async () => {
    await act("subscribe", {
      url: "webcal://holidays.example/nl.ics",
      name: "Days off",
    });
    expect(asked).toEqual(["https://holidays.example/nl.ics"]);
    expect((await list()).calendars[1]).toMatchObject({
      id: "days-off",
      name: "Days off",
    });
  });

  it("refuses an address that serves no calendar, and says why", async () => {
    served["https://holidays.example/login"] = "<html>Sign in</html>";
    const page = await act("subscribe", {
      url: "https://holidays.example/login",
    });
    expect(JSON.stringify(page)).toContain("not an iCalendar");
    const missing = await act("subscribe", {
      url: "https://holidays.example/gone.ics",
    });
    expect(JSON.stringify(missing)).toContain("could not be read");
    const insecure = await act("subscribe", {
      url: "http://holidays.example/nl.ics",
    });
    expect(JSON.stringify(insecure)).toContain("https");
    expect((await list()).calendars).toHaveLength(1);
  });

  it("does not subscribe to the same calendar twice", async () => {
    await act("subscribe", { url: "https://holidays.example/nl.ics" });
    const again = await act("subscribe", {
      url: "https://holidays.example/nl.ics",
    });
    expect(JSON.stringify(again)).toContain("already");
    expect((await list()).calendars).toHaveLength(2);
  });

  it("reads again when asked, and keeps the last good events when that fails", async () => {
    await act("subscribe", { url: "https://holidays.example/nl.ics" });
    served["https://holidays.example/nl.ics"] = HOLIDAYS.replace(
      "King's Day",
      "Koningsdag",
    );
    await act("refresh", {});
    expect((await list()).events[0]?.["title"]).toBe("Koningsdag");

    served["https://holidays.example/nl.ics"] = new Error("503 Unavailable");
    await act("refresh", {});
    const listed = await list();
    expect(listed.events[0]?.["title"]).toBe("Koningsdag");
    expect(listed.calendars[1]?.["error"]).toContain("503 Unavailable");
  });

  it("stops following a calendar", async () => {
    await act("subscribe", { url: "https://holidays.example/nl.ics" });
    await act("unsubscribe", { id: "public-holidays" });
    const listed = await list();
    expect(listed.events).toEqual([]);
    expect(listed.calendars).toHaveLength(1);
  });

  it("is the Admin's: a member neither subscribes nor sees those events", async () => {
    await act("subscribe", { url: "https://holidays.example/nl.ics" });
    const refused = await act(
      "subscribe",
      { url: "https://holidays.example/nl.ics", name: "Mine" },
      MEMBER,
    );
    expect(JSON.stringify(refused)).not.toContain("Mine");
    const listed = await list(undefined, MEMBER);
    expect(listed.events).toEqual([]);
    expect(listed.calendars).toHaveLength(1);
  });

  it("never hands the address back", async () => {
    served["https://holidays.example/private-abc123.ics"] = HOLIDAYS;
    const subscribed = await act("subscribe", {
      url: "https://holidays.example/private-abc123.ics",
    });
    expect(JSON.stringify(subscribed)).not.toContain("abc123");
    expect(JSON.stringify(await list())).not.toContain("abc123");
  });
});

// An address may be slow, and the Admin may change what the brain follows
// before it answers.
describe("a read that ends after the subscription changed", () => {
  const OLD = "https://holidays.example/old.ics";
  const NEW = "https://holidays.example/new.ics";
  const named = (title: string): string =>
    HOLIDAYS.replace("SUMMARY:King's Day", `SUMMARY:${title}`);

  it("does not put the calendar left over the one followed now", async () => {
    const slow = deferred<string>();
    let followed = false;
    const reached = deferred();
    const brain = await calendarBrain({
      fetchCalendar: async (url) => {
        if (url === NEW) return named("New");
        if (!followed) return named("Old");
        reached.resolve();
        return slow.promise;
      },
    });
    const act = async (
      action: string,
      item: Record<string, unknown>,
    ): Promise<void> => {
      const asked = await brain.call("calendar_act", { action, items: [item] });
      if (asked.needsConfirmation) {
        await brain.call("calendar_act", asked.args ?? {});
      }
    };
    await act("subscribe", { url: OLD, name: "Days off" });
    followed = true;
    const reading = act("refresh", {});
    await reached.promise;
    await act("unsubscribe", { id: "days-off" });
    await act("subscribe", { url: NEW, name: "Days off" });
    slow.resolve(named("Old"));
    await reading;

    const listed = listOutput.parse(
      (
        await brain.call("calendar_list", {
          from: "2027-04-01",
          to: "2027-05-01",
        })
      ).data,
    );
    expect(listed.events.map(({ title }) => title)).toEqual(["New"]);
  });
});

import { beforeEach, describe, expect, it } from "bun:test";
import type { z } from "@brains/utils/zod";
import { linksOutput } from "../src/feed";
import { fromICalendar } from "../src/ics-read";
import { calendarBrain, MEMBER, type CalendarBrain } from "./brain";

type Links = z.output<typeof linksOutput>;

// Another calendar (Google, Apple, Outlook) follows the brain's events by
// subscribing to an address only its holder knows.
describe("the calendar's feed", () => {
  let brain: CalendarBrain;

  async function links(): Promise<Links["links"]> {
    const result = await brain.call("calendar_links", {});
    if (!result.success) throw new Error(result.error);
    return linksOutput.parse(result.data).links;
  }

  async function titles(url: string): Promise<string[]> {
    const response = await brain.request(url);
    expect(response.status).toBe(200);
    return fromICalendar(await response.text())
      .entries.map((entry) => entry.title)
      .sort();
  }

  beforeEach(async () => {
    brain = await calendarBrain();
    await brain.event("Kickoff", {
      start: "2027-03-15T10:00:00+01:00",
      end: "2027-03-15T11:30:00+01:00",
    });
    await brain.event(
      "Team day",
      { start: "2027-03-12T00:00:00Z", allDay: true },
      { visibility: "shared" },
    );
    await brain.event(
      "Open evening",
      { start: "2027-03-20T19:00:00+01:00" },
      { visibility: "public" },
    );
  });

  it("gives an Admin an address for every event and one for the team's", async () => {
    const [mine, team, open] = await links();
    // The public address is no secret: it is the same for everyone.
    expect(open).toEqual({
      id: "public",
      label: "Public events",
      description:
        "Only events anyone may see. Safe to put on a site; it is the same address for everyone.",
      url: "https://brain.example/calendar/public.ics",
    });
    expect(mine).toMatchObject({ id: "restricted", label: "Every event" });
    expect(team).toMatchObject({ id: "shared", label: "The team's events" });
    expect(mine?.url).toMatch(
      /^https:\/\/brain\.example\/calendar\/feed\/[A-Za-z0-9_-]{40,}\.ics$/,
    );
    expect(team?.url).not.toBe(mine?.url);
    // The addresses stay the same from one read to the next.
    const again = await links();
    expect(again[0]?.url).toBe(mine?.url);
    expect(again[1]?.url).toBe(team?.url);
  });

  it("keeps the addresses from a member", async () => {
    const result = await brain.call("calendar_links", {}, MEMBER);
    expect(result.success).toBe(false);
  });

  it("serves the events as a calendar", async () => {
    const [mine] = await links();
    const response = await brain.request(mine?.url ?? "");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe(
      "text/calendar; charset=utf-8",
    );
    const read = fromICalendar(await response.text());
    expect(read.name).toBe("Test Brain");
    expect(read.entries.map((entry) => entry.uid).sort()).toEqual([
      "kickoff-2027-03-15@brain.example",
      "open-evening-2027-03-20@brain.example",
      "team-day-2027-03-12@brain.example",
    ]);
  });

  it("serves the team's address only what is shared", async () => {
    const [, team] = await links();
    expect(await titles(team?.url ?? "")).toEqual(["Open evening", "Team day"]);
  });

  it("serves anyone the public events, and a shared cache may keep them", async () => {
    const url = "https://brain.example/calendar/public.ics";
    expect(await titles(url)).toEqual(["Open evening"]);
    const response = await brain.request(url);
    expect(response.headers.get("content-type")).toBe(
      "text/calendar; charset=utf-8",
    );
    expect(response.headers.get("cache-control")).toBe("public, max-age=300");
    // Replacing the secret addresses leaves the public one where it was.
    const asked = await brain.call("calendar_act", {
      action: "reset-links",
      items: [{}],
    });
    await brain.call("calendar_act", asked.args ?? {});
    expect(await titles(url)).toEqual(["Open evening"]);
  });

  it("knows no other address", async () => {
    const [mine] = await links();
    const wrong = (mine?.url ?? "").replace(/.{6}\.ics$/, "aaaaaa.ics");
    expect((await brain.request(wrong)).status).toBe(404);
    expect(
      (await brain.request("https://brain.example/calendar/feed/x.ics")).status,
    ).toBe(404);
    expect(
      (await brain.request("https://brain.example/calendar/feed/")).status,
    ).toBe(404);
  });

  it("gives new addresses when asked, and the old ones stop working", async () => {
    // The two secret addresses; the public one after them never changes.
    const before = (await links()).slice(0, 2).map(({ url }) => url);
    expect(before).toHaveLength(2);
    const asked = await brain.call("calendar_act", {
      action: "reset-links",
      items: [{}],
    });
    expect(asked.needsConfirmation).toBe(true);
    await brain.call("calendar_act", asked.args ?? {});
    const after = (await links()).slice(0, 2).map(({ url }) => url);
    expect(after).toHaveLength(2);
    expect(after.filter((url) => before.includes(url))).toEqual([]);
    expect((await brain.request(before[0] ?? "")).status).toBe(404);
    expect(await titles(after[0] ?? "")).toEqual([
      "Kickoff",
      "Open evening",
      "Team day",
    ]);
  });
});

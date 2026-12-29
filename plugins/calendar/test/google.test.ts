import { beforeEach, describe, expect, it } from "bun:test";
import { z } from "@brains/utils/zod";
import { listOutput } from "../src/reading";
import { calendarBrain, OWNER_SESSION, type CalendarBrain } from "./brain";
import { fakeGoogle, type FakeGoogle } from "./fake-google";

const CONNECTION = "/api/connections/google-calendar";
const APP = { clientId: "client-1", clientSecret: "secret-1" };

type Listing = z.output<typeof listOutput>;

// Now is Wednesday 10 March 2027, 09:00 in Amsterdam.
describe("the Google Calendar connection", () => {
  let brain: CalendarBrain;
  let google: FakeGoogle;
  let clock: Date;

  /** Save the Google app under Studio's Connections. */
  async function saveApp(
    input: unknown = APP,
    revision = 0,
  ): Promise<Response> {
    return brain.request(`https://brain.example${CONNECTION}`, {
      method: "POST",
      headers: {
        origin: "https://brain.example",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        action: "save",
        revision,
        input,
        instanceId: revision > 0 ? "primary" : undefined,
      }),
    });
  }

  async function start(): Promise<Response> {
    return brain.request("https://brain.example/calendar/google/oauth/start");
  }

  /** Consent at Google and come back with its code. */
  async function connect(answer = "code=code-1"): Promise<Response> {
    const consent = new URL((await start()).headers.get("Location") ?? "");
    return brain.request(
      `https://brain.example/calendar/google/oauth/callback?${answer}&state=${consent.searchParams.get("state")}`,
    );
  }

  async function status(): Promise<Record<string, unknown>> {
    const read = await brain.call("calendar_google-status", {});
    return z.record(z.string(), z.unknown()).parse(read.data);
  }

  async function listing(): Promise<Listing> {
    return listOutput.parse((await brain.call("calendar_list", {})).data);
  }

  async function refresh(): Promise<void> {
    await brain.call("calendar_act", { action: "refresh", items: [{}] });
  }

  beforeEach(async () => {
    google = fakeGoogle();
    clock = new Date("2027-03-10T08:00:00Z");
    brain = await calendarBrain({
      googleFetch: google.fetch,
      now: () => clock,
    });
    await brain.event("Kickoff", {
      start: "2027-03-11T10:00:00+01:00",
      end: "2027-03-11T11:30:00+01:00",
    });
    google.plan({
      summary: "Dentist",
      start: {
        dateTime: "2027-03-12T14:00:00+01:00",
        timeZone: "Europe/Amsterdam",
      },
      end: {
        dateTime: "2027-03-12T14:30:00+01:00",
        timeZone: "Europe/Amsterdam",
      },
    });
  });

  it("asks for the Google app until an Admin adds it under Connections", async () => {
    expect(await status()).toMatchObject({ status: "not-set-up" });
    expect((await start()).headers.get("Location")).toContain("google=failed");
    expect(
      JSON.stringify((await brain.page(undefined, { view: "setup" })).view),
    ).toContain("Add the Google app");
  });

  it("sends the Anchor to Google's consent page for events only, with renewal", async () => {
    expect((await saveApp()).status).toBe(200);
    expect(await status()).toMatchObject({
      status: "disconnected",
      startUrl: "https://brain.example/calendar/google/oauth/start",
    });
    const response = await start();
    expect(response.status).toBe(302);
    const consent = new URL(response.headers.get("Location") ?? "");
    expect(consent.origin + consent.pathname).toBe(
      "https://accounts.google.com/o/oauth2/v2/auth",
    );
    expect(Object.fromEntries(consent.searchParams)).toMatchObject({
      client_id: "client-1",
      redirect_uri: "https://brain.example/calendar/google/oauth/callback",
      scope: "https://www.googleapis.com/auth/calendar.events",
      access_type: "offline",
      prompt: "consent",
      response_type: "code",
    });
  });

  it("starts for the signed-in Anchor only", async () => {
    await saveApp();
    brain.session = undefined;
    expect((await start()).status).toBe(401);
    brain.session = {
      ...OWNER_SESSION,
      isAnchor: false,
    };
    expect((await start()).status).toBe(403);
  });

  it("connects, copies the brain's events to Google and shows Google's own", async () => {
    await saveApp();
    const returned = await connect();
    expect(returned.status).toBe(303);
    expect(returned.headers.get("Location")).toBe(
      "/studio/workspaces/calendar%3Acalendar?view=setup&google=connected",
    );
    expect(google.tokenRequests[0]?.get("code")).toBe("code-1");
    expect(google.tokenRequests[0]?.get("client_secret")).toBe("secret-1");

    expect(google.events.map((event) => event["summary"])).toEqual([
      "Dentist",
      "Kickoff",
    ]);
    const { events, calendars } = await listing();
    expect(events.map(({ title, kind }) => [title, kind])).toEqual([
      ["Kickoff", "brain"],
      ["Dentist", "google"],
    ]);
    expect(calendars).toContainEqual(
      expect.objectContaining({ id: "google", kind: "google", events: 1 }),
    );
    expect(await status()).toMatchObject({
      status: "connected",
      events: 1,
      checkedAt: "2027-03-10T08:00:00.000Z",
    });
  });

  it("keeps the tokens out of everything it shows", async () => {
    await saveApp();
    await connect();
    const shown = JSON.stringify([
      await status(),
      await brain.page(undefined, { view: "setup" }),
      await listing(),
    ]);
    expect(shown).not.toContain("refresh-1");
    expect(shown).not.toContain("access-1");
    expect(shown).not.toContain("secret-1");
    expect([...brain.accountSettings.records.keys()].join()).toContain(
      "google-calendar",
    );
  });

  it("says on the Calendar page how connecting went", async () => {
    await saveApp();
    expect(
      (await connect("error=access_denied")).headers.get("Location"),
    ).toContain("google=declined");
    expect(await status()).toMatchObject({ status: "disconnected" });
    const page = JSON.stringify(
      (await brain.page(undefined, { view: "setup", google: "declined" })).view,
    );
    expect(page).toContain("Google Calendar was not connected.");
    expect(page).toContain("Connect Google Calendar");
  });

  it("refuses a state it did not issue, or one used before", async () => {
    await saveApp();
    const forged = await brain.request(
      "https://brain.example/calendar/google/oauth/callback?code=code-1&state=forged",
    );
    expect(forged.headers.get("Location")).toContain("google=failed");
    const consent = new URL((await start()).headers.get("Location") ?? "");
    const url = `https://brain.example/calendar/google/oauth/callback?code=code-1&state=${consent.searchParams.get("state")}`;
    expect((await brain.request(url)).headers.get("Location")).toContain(
      "connected",
    );
    expect((await brain.request(url)).headers.get("Location")).toContain(
      "failed",
    );
  });

  it("brings later changes across on a refresh, renewing its access first", async () => {
    await saveApp();
    await connect();
    await brain.call("calendar_act", {
      action: "add",
      items: [{ title: "Review", date: "2027-03-15", startTime: "15:00" }],
    });
    google.plan({
      summary: "Haircut",
      start: { date: "2027-03-13" },
      end: { date: "2027-03-14" },
    });
    // Two hours on, the access token has ended.
    clock = new Date("2027-03-10T10:00:00Z");
    await refresh();
    expect(google.tokenRequests.at(-1)?.get("grant_type")).toBe(
      "refresh_token",
    );
    expect(google.tokenRequests.at(-1)?.get("refresh_token")).toBe("refresh-1");
    expect(google.events.map((event) => event["summary"])).toEqual([
      "Dentist",
      "Kickoff",
      "Haircut",
      "Review",
    ]);
    expect((await listing()).events.map(({ title }) => title)).toEqual([
      "Kickoff",
      "Dentist",
      "Haircut",
      "Review",
    ]);
  });

  it("keeps what it read when Google cannot be reached, and says so", async () => {
    await saveApp();
    await connect();
    google.failing = 503;
    await refresh();
    expect(await status()).toMatchObject({
      status: "connected",
      events: 1,
      error: "Google Calendar refused (503): Backend Error",
    });
    expect((await listing()).events.map(({ title }) => title)).toContain(
      "Dentist",
    );
    expect(
      JSON.stringify((await brain.page(undefined, { view: "setup" })).view),
    ).toContain("Google could not be reached");
  });

  it("asks to connect again once Google stops honoring the connection", async () => {
    await saveApp();
    await connect();
    google.revoked = true;
    clock = new Date("2027-03-10T10:00:00Z");
    await refresh();
    expect(await status()).toMatchObject({
      status: "disconnected",
      next: expect.stringContaining("no longer accepts"),
    });
    expect((await listing()).events.map(({ title }) => title)).toEqual([
      "Kickoff",
    ]);
    expect(brain.accountSettings.records.size).toBe(0);
  });

  it("reads and writes nothing for someone who is no longer the Anchor", async () => {
    await saveApp();
    await connect();
    brain.session = {
      ...OWNER_SESSION,
      isAnchor: false,
    };
    google.calls.length = 0;
    await refresh();
    expect(google.calls).toEqual([]);
    expect((await listing()).events.map(({ title }) => title)).toEqual([
      "Kickoff",
    ]);
  });

  it("keeps no token of the Anchor before, once another one connects", async () => {
    await saveApp();
    await connect();
    brain.session = { ...OWNER_SESSION, userId: "successor" };
    expect((await connect("code=code-2")).headers.get("Location")).toContain(
      "google=connected",
    );

    expect(
      [...brain.accountSettings.records.keys()].map((key) => JSON.parse(key)),
    ).toEqual([expect.arrayContaining(["successor"])]);
    expect(await status()).toMatchObject({ status: "connected" });
  });

  it("disconnects only after asking, and leaves Google's copies alone", async () => {
    await saveApp();
    await connect();
    const asked = await brain.call("calendar_act", {
      action: "google-disconnect",
      items: [{}],
    });
    expect(asked).toMatchObject({ needsConfirmation: true });
    expect(await status()).toMatchObject({ status: "connected" });
    await brain.call("calendar_act", asked.args ?? {});
    expect(await status()).toMatchObject({ status: "disconnected" });
    expect(brain.accountSettings.records.size).toBe(0);
    expect((await listing()).events.map(({ title }) => title)).toEqual([
      "Kickoff",
    ]);
    expect(google.events.map((event) => event["summary"])).toEqual([
      "Dentist",
      "Kickoff",
    ]);
  });

  it("answers the agent's shared connection tools", async () => {
    await saveApp();
    expect(
      await brain.call("system_connections", { connection: "google-calendar" }),
    ).toMatchObject({ success: true, data: { status: "disconnected" } });
  });
});

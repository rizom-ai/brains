import { beforeEach, describe, expect, it } from "bun:test";
import { waitUntil } from "@brains/test-utils";
import { deferred, type Deferred } from "@brains/utils/deferred";
import { calendarBrain, type CalendarBrain } from "./brain";
import { fakeGoogle, type FakeGoogle } from "./fake-google";

/** A call to Google the test holds open until it says what Google answers. */
interface HeldCall {
  readonly reached: Deferred;
  readonly answer: Deferred<Response | undefined>;
}

// Google takes its time, and the Anchor does not wait for it: a sync may end
// after the connection it was for is gone.
describe("a Google sync that overlaps another change", () => {
  let brain: CalendarBrain;
  let google: FakeGoogle;
  let clock: Date;
  let held: HeldCall | undefined;

  /** Hold the next renewal; answered with nothing, Google renews as usual. */
  function holdRenewal(): HeldCall {
    held = { reached: deferred(), answer: deferred<Response | undefined>() };
    return held;
  }

  async function connect(): Promise<void> {
    const start = await brain.request(
      "https://brain.example/calendar/google/oauth/start",
    );
    const consent = new URL(start.headers.get("Location") ?? "");
    const returned = await brain.request(
      `https://brain.example/calendar/google/oauth/callback?code=code-1&state=${consent.searchParams.get("state")}`,
    );
    expect(returned.headers.get("Location")).toContain("google=connected");
  }

  async function disconnect(): Promise<void> {
    const asked = await brain.call("calendar_act", {
      action: "google-disconnect",
      items: [{}],
    });
    await brain.call("calendar_act", asked.args ?? {});
  }

  async function refresh(): Promise<void> {
    await brain.call("calendar_act", { action: "refresh", items: [{}] });
  }

  async function status(): Promise<unknown> {
    return (await brain.call("calendar_google-status", {})).data;
  }

  function storedToken(): unknown {
    return [...brain.accountSettings.records.values()][0]?.values[
      "accessToken"
    ];
  }

  beforeEach(async () => {
    google = fakeGoogle();
    clock = new Date("2027-03-10T08:00:00Z");
    held = undefined;
    brain = await calendarBrain({
      googleFetch: async (input, init) => {
        const renewal = String(init?.body).includes("grant_type=refresh_token");
        const call = renewal ? held : undefined;
        if (!call) return google.fetch(input, init);
        held = undefined;
        call.reached.resolve();
        return (await call.answer.promise) ?? google.fetch(input, init);
      },
      now: () => clock,
    });
    await brain.request(
      "https://brain.example/api/connections/google-calendar",
      {
        method: "POST",
        headers: {
          origin: "https://brain.example",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          action: "save",
          revision: 0,
          input: { clientId: "client-1", clientSecret: "secret-1" },
        }),
      },
    );
    await connect();
    // Two hours on, the access token has ended and a sync renews it first.
    clock = new Date("2027-03-10T10:00:00Z");
  });

  it("leaves a new connection standing when Google revoked the one before it", async () => {
    const renewal = holdRenewal();
    const syncing = refresh();
    await renewal.reached.promise;
    const before = storedToken();
    const connecting = connect();
    await waitUntil(
      () => storedToken() !== before,
      "the new connection's token",
    );
    renewal.answer.resolve(
      Response.json({ error: "invalid_grant" }, { status: 400 }),
    );
    await Promise.all([syncing, connecting]);

    expect(await status()).toMatchObject({ status: "connected", events: 0 });
    expect(brain.accountSettings.records.size).toBe(1);
  });

  it("keeps no token renewed after the Anchor disconnected", async () => {
    const renewal = holdRenewal();
    const syncing = refresh();
    await renewal.reached.promise;
    await disconnect();
    renewal.answer.resolve(undefined);
    await syncing;

    expect(brain.accountSettings.records.size).toBe(0);
    expect(await status()).toMatchObject({ status: "disconnected" });
  });

  it("copies a new event to Google once when two syncs are asked for together", async () => {
    await brain.call("calendar_act", {
      action: "add",
      items: [{ title: "Review", date: "2027-03-15", startTime: "15:00" }],
    });
    await Promise.all([refresh(), refresh()]);

    expect(google.events.map((event) => event["summary"])).toEqual(["Review"]);
  });

  it("syncs again after a sync Google refused", async () => {
    google.failing = 503;
    await refresh();
    google.failing = undefined;
    await refresh();
    const after = await status();
    expect(after).toMatchObject({ status: "connected" });
    expect(after).not.toHaveProperty("error");
  });
});

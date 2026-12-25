import { describe, expect, it } from "bun:test";
import { createMemoryRuntimeStateNamespace } from "@brains/plugins/test";
import { z } from "@brains/utils/zod";
import type { ListChange, ListChangeResult } from "../src/access";
import { personKey } from "../src/access";
import { pastePageRoute } from "../src";
import {
  PaidWaitlist,
  WAITLIST_LIMITS,
  WAITLIST_NOTICE,
  WAITLIST_PATH,
  type WaitlistRuntime,
} from "../src/waitlist";

const ORIGIN = "https://paperstage.test";
const NOON = Date.parse("2026-12-10T12:00:00Z");
const PEER = "203.0.113.9";

interface Setup {
  waitlist: PaidWaitlist;
  state: ReturnType<typeof createMemoryRuntimeStateNamespace>;
  changes: ListChange[];
  list: { answers: ListChangeResult };
}

function setup(): Setup {
  const state = createMemoryRuntimeStateNamespace();
  const changes: ListChange[] = [];
  const list: Setup["list"] = { answers: "done" };
  const runtime: WaitlistRuntime = {
    state,
    changeList: async (change) => {
      if (list.answers === "done" || list.answers === "confirming")
        changes.push(change);
      return list.answers;
    },
  };
  return {
    waitlist: new PaidWaitlist(runtime, () => NOON),
    state,
    changes,
    list,
  };
}

const join = (
  body: unknown,
  { origin = ORIGIN }: { origin?: string } = {},
): Request =>
  new Request(`${ORIGIN}${WAITLIST_PATH}`, {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify(body),
  });

async function joined(
  s: Setup,
  email: string,
  peer = PEER,
): Promise<{ status: number; body: unknown }> {
  const response = await s.waitlist.join(join({ email }), {
    remoteAddress: peer,
  });
  expect(response.headers.get("cache-control")).toBe("no-store");
  return { status: response.status, body: await response.json() };
}

describe("the paid waitlist", () => {
  it("tells the page what it records consent to, by version", async () => {
    const s = setup();
    const response = s.waitlist.notice();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      notice: WAITLIST_NOTICE.text,
      version: WAITLIST_NOTICE.version,
    });
    expect(WAITLIST_NOTICE.text).toContain("one email");
    expect(WAITLIST_NOTICE.text).toContain("unsubscribe");
  });

  it("keeps an address on the list, hashed as its key, with the consent it gave, and adds it to the newsletter", async () => {
    const s = setup();
    expect(await joined(s, " Reader@Example.com ")).toEqual({
      status: 200,
      body: { status: "joined" },
    });
    expect(s.changes).toEqual([
      { action: "subscribe", email: "Reader@Example.com" },
    ]);
    const kept = await s.waitlist.entryOf("reader@example.com");
    expect(kept).toEqual({
      email: "Reader@Example.com",
      joinedAt: new Date(NOON).toISOString(),
      consent: {
        at: new Date(NOON).toISOString(),
        notice: WAITLIST_NOTICE.version,
      },
      list: "added",
    });
    const stored = await s.state
      .scoped({ namespace: "paperstage-paid-waitlist", schema: z.unknown() })
      .list();
    expect(stored.map((entry) => entry.key)).toEqual([
      personKey("reader@example.com"),
    ]);
    expect(await s.waitlist.count()).toEqual({
      waiting: 1,
      onNewsletter: 1,
      confirming: 0,
      pending: 0,
    });
  });

  it("never vouches for an address, and counts one asked to confirm apart until it asks again", async () => {
    const s = setup();
    s.list.answers = "confirming";
    expect(await joined(s, "reader@example.com")).toEqual({
      status: 200,
      body: { status: "joined" },
    });
    expect(s.changes).toEqual([
      { action: "subscribe", email: "reader@example.com" },
    ]);
    expect(await s.waitlist.count()).toEqual({
      waiting: 1,
      onNewsletter: 0,
      confirming: 1,
      pending: 0,
    });
    // The maintenance mails nobody twice; the visitor asking again does.
    expect(await s.waitlist.syncList()).toBe(0);
    expect(s.changes).toHaveLength(1);
    await joined(s, "reader@example.com");
    expect(s.changes).toHaveLength(2);
  });

  it("answers an address already on the list as it answered the first time, and keeps it once", async () => {
    const s = setup();
    await joined(s, "reader@example.com");
    expect(await joined(s, "READER@example.com")).toEqual({
      status: 200,
      body: { status: "joined" },
    });
    expect(s.changes).toHaveLength(1);
    expect(await s.waitlist.count()).toMatchObject({ waiting: 1 });
  });

  it("refuses what is not an address, and another site's page, keeping nothing", async () => {
    const s = setup();
    expect(await joined(s, "not an email")).toEqual({
      status: 400,
      body: { error: "invalid-email" },
    });
    const bad = await s.waitlist.join(join({}), { remoteAddress: PEER });
    expect(bad.status).toBe(400);
    const elsewhere = await s.waitlist.join(
      join({ email: "reader@example.com" }, { origin: "https://evil.test" }),
      { remoteAddress: PEER },
    );
    expect(elsewhere.status).toBe(403);
    expect(await s.waitlist.count()).toMatchObject({ waiting: 0 });
    expect(s.changes).toHaveLength(0);
  });

  it("holds a network to its asks an hour, and one address to fewer", async () => {
    const s = setup();
    const statuses: number[] = [];
    for (let i = 0; i <= WAITLIST_LIMITS.perAskerPerHour; i++)
      statuses.push((await joined(s, `reader${i}@example.com`)).status);
    expect(statuses.at(-1)).toBe(429);
    expect(await joined(s, "late@example.com")).toEqual({
      status: 429,
      body: { error: "rate-limited" },
    });

    const one: number[] = [];
    for (let i = 0; i <= WAITLIST_LIMITS.perAddressPerHour; i++)
      one.push(
        (await joined(s, "same@example.com", `198.51.100.${i + 1}`)).status,
      );
    expect(one.at(-1)).toBe(429);
    expect(one.slice(0, -1).every((status) => status === 200)).toBe(true);
  });

  it("holds the brain to its asks an hour, however many networks ask", async () => {
    const s = setup();
    const statuses: number[] = [];
    // Exercise all 601 admissions in order, including the first refusal.
    // The serial state writes can take over five seconds on a slow runner.
    const attempts = Array.from(
      { length: WAITLIST_LIMITS.brainPerHour + 1 },
      (_, index) => index,
    );
    for (const i of attempts)
      statuses.push(
        (
          await joined(
            s,
            `reader${i}@example.com`,
            `198.${Math.floor(i / 250)}.${i % 250}.4`,
          )
        ).status,
      );
    expect(statuses.at(-1)).toBe(429);
    expect(statuses.filter((status) => status === 200)).toHaveLength(
      WAITLIST_LIMITS.brainPerHour,
    );
  }, 20_000);

  it("keeps the newsletter's addition waiting while the brain has no newsletter, or it refuses, and makes it later", async () => {
    const s = setup();
    s.list.answers = "unavailable";
    expect(await joined(s, "reader@example.com")).toEqual({
      status: 200,
      body: { status: "joined" },
    });
    s.list.answers = "failed";
    await joined(s, "other@example.com");
    expect(await s.waitlist.count()).toEqual({
      waiting: 2,
      onNewsletter: 0,
      confirming: 0,
      pending: 2,
    });
    expect((await s.waitlist.entryOf("reader@example.com"))?.list).toBe(
      "pending",
    );

    s.list.answers = "done";
    expect(await s.waitlist.syncList()).toBe(2);
    expect(s.changes.map((change) => change.email).sort()).toEqual([
      "other@example.com",
      "reader@example.com",
    ]);
    expect(await s.waitlist.count()).toEqual({
      waiting: 2,
      onNewsletter: 2,
      confirming: 0,
      pending: 0,
    });
    // Nothing left to make.
    expect(await s.waitlist.syncList()).toBe(0);
  });

  it("serves its route as a public POST at its path", () => {
    const s = setup();
    expect(s.waitlist.joinRoute()).toMatchObject({
      path: WAITLIST_PATH,
      method: "POST",
      public: true,
      preview: true,
    });
    expect(WAITLIST_PATH).toBe("/paperstage/waitlist");
  });
});

describe("the paperstage pages", () => {
  it("hand a GET of the waitlist's path to its notice", async () => {
    const s = setup();
    const route = pastePageRoute(
      {
        entityReads: {
          getEntity: async () => null,
          listEntities: async () => [],
        },
        themeCSS: "",
        siteUrl: ORIGIN,
        localSiteUrl: undefined,
        preferLocalUrls: false,
      },
      { waitlist: s.waitlist },
    );
    const response = await route.handler(
      new Request(`${ORIGIN}${WAITLIST_PATH}`),
    );
    expect(await response.json()).toMatchObject({
      version: WAITLIST_NOTICE.version,
    });
  });
});

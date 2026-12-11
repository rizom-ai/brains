import { describe, expect, it } from "bun:test";
import { createMemoryRuntimeStateNamespace } from "@brains/plugins/test";
import type { DrawPieceInput } from "@brains/paperstage-format";
import { z } from "@brains/utils/zod";
import {
  ACCESS_PATH,
  CONSENT_NOTICE,
  DRAWS_PER_DAY,
  DrawAccess,
  LINK_LIMITS,
  VERIFY_PATH,
  type AccessRuntime,
  type ListChange,
} from "../src/access";
import { PieceDrawing, type DrawRuntime } from "../src/draw";
import type { JobPlace } from "../src/job-place";
import { fakeBudget } from "./paid";

const ORIGIN = "https://paperstage.test";
const NOON = Date.parse("2026-12-10T12:00:00Z");
const PEER = "203.0.113.9";

interface Setup {
  access: DrawAccess;
  drawing: PieceDrawing;
  mails: { to: string; link: string }[];
  changes: ListChange[];
  queued: DrawPieceInput[];
  jobs: Map<string, string>;
  clock: { now: number };
  mail: { works: boolean };
  list: { answers: "done" | "unavailable" | "failed" };
}

function setup(budgetUsd = 5): Setup {
  const state = createMemoryRuntimeStateNamespace();
  const clock = { now: NOON };
  const mails: Setup["mails"] = [];
  const changes: ListChange[] = [];
  const mail = { works: true };
  const list: Setup["list"] = { answers: "done" };
  const runtime: AccessRuntime = {
    state,
    sendLink: async (to, link) => {
      if (!mail.works) return "unavailable";
      mails.push({ to, link });
      return "sent";
    },
    changeList: async (change) => {
      if (list.answers === "done") changes.push(change);
      return list.answers;
    },
  };
  const access = new DrawAccess(runtime, () => clock.now);
  const queued: DrawPieceInput[] = [];
  const jobs = new Map<string, string>();
  const drawRuntime: DrawRuntime = {
    queue: async (input): Promise<string> => {
      queued.push(input);
      const id = `job-${queued.length}`;
      jobs.set(id, "pending");
      return id;
    },
    jobPlace: async (id): Promise<JobPlace | null> => {
      const status = jobs.get(id);
      return status === undefined ? null : { status, ahead: 0 };
    },
    storedPiece: async (): Promise<string | null> => null,
    readAsset: async (): Promise<Uint8Array> => new Uint8Array(),
    state,
    paid: fakeBudget(budgetUsd),
  };
  const drawing = new PieceDrawing(drawRuntime, () => clock.now, access);
  return {
    access,
    drawing,
    mails,
    changes,
    queued,
    jobs,
    clock,
    mail,
    list,
  };
}

const requestLink = (
  body: unknown,
  { origin = ORIGIN }: { origin?: string } = {},
): Request =>
  new Request(`${ORIGIN}${ACCESS_PATH}`, {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify(body),
  });

const ASK = { prompt: "a lighthouse in a storm", stage: "riso" };
const drawAsk = (cookie?: string): Request =>
  new Request(`${ORIGIN}/paperstage/draw`, {
    method: "POST",
    headers: {
      origin: ORIGIN,
      "content-type": "application/json",
      ...(cookie ? { cookie } : {}),
    },
    body: JSON.stringify(ASK),
  });

/** The cookie a verified link sets, as the browser sends it back. */
async function verified(
  s: Setup,
  email = "reader@example.com",
  news = true,
): Promise<string> {
  await s.access.requestLink(requestLink({ email, news }), PEER);
  const link = s.mails.at(-1)?.link ?? "";
  const response = await s.access.verify(new Request(link));
  const cookie = response.headers.get("set-cookie") ?? "";
  return cookie.split(";")[0] ?? "";
}

describe("drawing behind an email", () => {
  it("sends a single-use link to the address given, naming no email in it", async () => {
    const s = setup();
    const response = await s.access.requestLink(
      requestLink({ email: "reader@example.com", news: true }),
      PEER,
    );
    expect(response.status).toBe(202);
    expect(await response.json()).toEqual({ status: "sent" });
    expect(s.mails).toHaveLength(1);
    expect(s.mails[0]?.to).toBe("reader@example.com");
    const link = new URL(s.mails[0]?.link ?? "");
    expect(`${link.origin}${link.pathname}`).toBe(`${ORIGIN}${VERIFY_PATH}`);
    expect(link.href).not.toContain("reader");
  });

  it("refuses an address that is not one, and another site's page", async () => {
    const s = setup();
    const bad = await s.access.requestLink(
      requestLink({ email: "not an email", news: true }),
      PEER,
    );
    expect(bad.status).toBe(400);
    expect(await bad.json()).toEqual({ error: "invalid-email" });
    expect(
      (
        await s.access.requestLink(
          requestLink(
            { email: "reader@example.com", news: true },
            { origin: "https://evil.test" },
          ),
          PEER,
        )
      ).status,
    ).toBe(403);
    expect(s.mails).toHaveLength(0);
  });

  it("holds a network to its links an hour, and one address to fewer", async () => {
    const s = setup();
    const asks = Array.from(
      { length: LINK_LIMITS.perAskerPerHour + 1 },
      (_, i) => `reader${i}@example.com`,
    );
    const statuses: number[] = [];
    for (const email of asks)
      statuses.push(
        (await s.access.requestLink(requestLink({ email, news: true }), PEER))
          .status,
      );
    expect(statuses.at(-1)).toBe(429);

    const other = "198.51.100.4";
    const one: number[] = [];
    for (let i = 0; i < 4; i++)
      one.push(
        (
          await s.access.requestLink(
            requestLink({ email: "same@example.com", news: true }),
            other,
          )
        ).status,
      );
    expect(one).toEqual([202, 202, 202, 429]);
  });

  it("holds the brain to its links an hour, however many networks ask", async () => {
    const s = setup();
    const statuses: number[] = [];
    for (let i = 0; i <= LINK_LIMITS.brainPerHour; i++)
      statuses.push(
        (
          await s.access.requestLink(
            requestLink({ email: `r${i}@example.com`, news: true }),
            `198.${i}.100.4`,
          )
        ).status,
      );
    expect(statuses.slice(0, -1).every((status) => status === 202)).toBe(true);
    expect(statuses.at(-1)).toBe(429);
    s.clock.now += 3_600_000;
    expect(
      (
        await s.access.requestLink(
          requestLink({ email: "later@example.com", news: true }),
          PEER,
        )
      ).status,
    ).toBe(202);
  });

  it("says drawing by email is unavailable when the brain cannot send mail", async () => {
    const s = setup();
    s.mail.works = false;
    const response = await s.access.requestLink(
      requestLink({ email: "reader@example.com", news: true }),
      PEER,
    );
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "unavailable" });
  });

  it("verifies once: the link sets an opaque cookie for 90 days and returns to the editor", async () => {
    const s = setup();
    await s.access.requestLink(
      requestLink({ email: "reader@example.com", news: false }),
      PEER,
    );
    const link = s.mails[0]?.link ?? "";
    const first = await s.access.verify(new Request(link));
    expect(first.status).toBe(303);
    expect(first.headers.get("location")).toBe("/paperstage/new?drawing=ready");
    const cookie = first.headers.get("set-cookie") ?? "";
    expect(cookie).toMatch(/^ps_drawer=[A-Za-z0-9_-]{32,};/);
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("Secure");
    expect(cookie).toContain("SameSite=Lax");
    expect(cookie).toContain(`Max-Age=${90 * 86_400}`);
    expect(cookie).not.toContain("reader");

    const again = await s.access.verify(new Request(link));
    expect(again.headers.get("location")).toBe(
      "/paperstage/new?drawing=expired",
    );
    expect(again.headers.get("set-cookie")).toBeNull();
  });

  it("lets a link expire after half an hour", async () => {
    const s = setup();
    await s.access.requestLink(
      requestLink({ email: "reader@example.com", news: true }),
      PEER,
    );
    s.clock.now += 31 * 60_000;
    const late = await s.access.verify(new Request(s.mails[0]?.link ?? ""));
    expect(late.headers.get("location")).toBe(
      "/paperstage/new?drawing=expired",
    );
    const forged = await s.access.verify(
      new Request(`${ORIGIN}${VERIFY_PATH}?t=made-up`),
    );
    expect(forged.headers.get("location")).toBe(
      "/paperstage/new?drawing=expired",
    );
  });

  it("tells the editor whether this browser may draw, and how many are left today", async () => {
    const s = setup();
    const before = await s.access.status(
      new Request(`${ORIGIN}${ACCESS_PATH}`),
    );
    expect(await before.json()).toEqual({ verified: false });
    const cookie = await verified(s);
    const after = await s.access.status(
      new Request(`${ORIGIN}${ACCESS_PATH}`, { headers: { cookie } }),
    );
    expect(await after.json()).toEqual({
      verified: true,
      left: DRAWS_PER_DAY,
    });
  });
});

describe("drawing, once verified", () => {
  it("asks for an email before the first draw", async () => {
    const s = setup();
    const response = await s.drawing.start(drawAsk(), PEER);
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "email-needed" });
    expect(s.queued).toHaveLength(0);
  });

  it("draws five a day for one address, then refuses until tomorrow, in any browser", async () => {
    const s = setup();
    const cookie = await verified(s);
    const statuses: number[] = [];
    for (let i = 0; i < DRAWS_PER_DAY; i++)
      statuses.push(
        (await s.drawing.start(drawAsk(cookie), `198.51.100.${i}`)).status,
      );
    expect(statuses.every((status) => status === 202)).toBe(true);
    const sixth = await s.drawing.start(drawAsk(cookie), "198.51.100.99");
    expect(sixth.status).toBe(429);
    expect(await sixth.json()).toEqual({ error: "allowance" });

    // The same address verified in another browser has the same day.
    s.clock.now += 60_000;
    const second = await verified(s);
    expect(
      (await s.drawing.start(drawAsk(second), "198.51.100.98")).status,
    ).toBe(429);

    s.clock.now = NOON + 86_400_000;
    expect((await s.drawing.start(drawAsk(cookie), PEER)).status).toBe(202);
  });

  it("does not count a draw that failed", async () => {
    const s = setup();
    const cookie = await verified(s);
    const started = await s.drawing.start(drawAsk(cookie), PEER);
    const { id } = z.object({ id: z.string() }).parse(await started.json());
    s.jobs.set("job-1", "failed");
    const polled = await s.drawing.progress(
      new Request(`${ORIGIN}/paperstage/draw/${id}`),
    );
    expect(await polled.json()).toEqual({ id, status: "failed" });
    // Polled again: refunded once only.
    await s.drawing.progress(new Request(`${ORIGIN}/paperstage/draw/${id}`));
    const status = await s.access.status(
      new Request(`${ORIGIN}${ACCESS_PATH}`, { headers: { cookie } }),
    );
    expect(await status.json()).toEqual({
      verified: true,
      left: DRAWS_PER_DAY,
    });
  });

  it("refuses drawing as spent once the brain's budget is used, and counts nothing", async () => {
    // Room for one piece only.
    const s = setup(0.06);
    const cookie = await verified(s);
    expect((await s.drawing.start(drawAsk(cookie), PEER)).status).toBe(202);
    const refused = await s.drawing.start(drawAsk(cookie), "198.51.100.7");
    expect(refused.status).toBe(429);
    expect(await refused.json()).toEqual({ error: "spent" });
    const status = await s.access.status(
      new Request(`${ORIGIN}${ACCESS_PATH}`, { headers: { cookie } }),
    );
    expect(await status.json()).toEqual({
      verified: true,
      left: DRAWS_PER_DAY - 1,
    });
  });
});

describe("the newsletter, for those who did not decline", () => {
  it("adds a verified address that did not tick No news, and keeps the consent", async () => {
    const s = setup();
    await verified(s, "reader@example.com", true);
    expect(s.changes).toEqual([
      { action: "subscribe", email: "reader@example.com" },
    ]);
    const consent = await s.access.consentOf("reader@example.com");
    expect(consent).toEqual({
      at: new Date(NOON).toISOString(),
      notice: CONSENT_NOTICE.version,
      choice: "news",
      list: "added",
    });
  });

  it("adds nobody who ticked No news, and they still draw", async () => {
    const s = setup();
    const cookie = await verified(s, "quiet@example.com", false);
    expect(s.changes).toEqual([]);
    expect((await s.access.consentOf("quiet@example.com"))?.choice).toBe(
      "no-news",
    );
    expect((await s.drawing.start(drawAsk(cookie), PEER)).status).toBe(202);
  });

  it("keeps the addition until the list is there, and makes it then", async () => {
    const s = setup();
    s.list.answers = "unavailable";
    await verified(s, "reader@example.com", true);
    expect((await s.access.consentOf("reader@example.com"))?.list).toBe(
      "pending",
    );
    s.list.answers = "done";
    expect(await s.access.syncList()).toBe(1);
    expect(s.changes).toEqual([
      { action: "subscribe", email: "reader@example.com" },
    ]);
    expect((await s.access.consentOf("reader@example.com"))?.list).toBe(
      "added",
    );
    expect(await s.access.syncList()).toBe(0);
  });

  it("takes an address off the list when its owner later says No news", async () => {
    const s = setup();
    await verified(s, "reader@example.com", true);
    s.clock.now += 60_000;
    await verified(s, "reader@example.com", false);
    expect(s.changes).toEqual([
      { action: "subscribe", email: "reader@example.com" },
      { action: "unsubscribe", email: "reader@example.com" },
    ]);
    expect((await s.access.consentOf("reader@example.com"))?.list).toBe(
      "removed",
    );
  });
});

import { describe, expect, it } from "bun:test";
import { createMemoryRuntimeStateNamespace } from "@brains/plugins/test";
import type { DrawPieceInput } from "@brains/paperstage-format";
import { waitUntil } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import {
  ACCESS_PATH,
  CONSENT_NOTICE,
  DRAWS_PER_DAY,
  DrawAccess,
  LINK_LIMITS,
  DRAW_CODE_PATH,
  SIGN_IN_CODE_PATH,
  SIGN_IN_PATH,
  CODE_TRIES,
  CODE_TRIES_PER_HOUR,
  linkMail,
  SIGN_IN_VERIFY_PATH,
  SIGN_OUT_PATH,
  VERIFY_PATH,
  clearingOldCookies,
  personKey,
  type AccessRuntime,
  type ListChange,
} from "../src/access";
import { PieceDrawing, type DrawRuntime } from "../src/draw";
import type { JobPlace } from "../src/job-place";
import { readAtOnce } from "./wrapped-state";
import { fakeBudget } from "./paid";
import { pressed } from "./pressed";

const ORIGIN = "https://paperstage.test";
const PREVIEW = "https://preview.paperstage.test";
const NOON = Date.parse("2026-12-10T12:00:00Z");
const PEER = "203.0.113.9";

interface Setup {
  access: DrawAccess;
  drawing: PieceDrawing;
  mails: { to: string; link: string; purpose: string; code: string }[];
  state: ReturnType<typeof createMemoryRuntimeStateNamespace>;
  changes: ListChange[];
  queued: DrawPieceInput[];
  jobs: Map<string, string>;
  clock: { now: number };
  mail: { works: boolean };
  list: {
    answers: "done" | "unavailable" | "failed";
    /** Holds the next change made to the list until it settles. */
    hold?: { action: ListChange["action"]; until: Promise<void> } | undefined;
  };
}

function setup(
  budgetUsd = 5,
  state: Setup["state"] = createMemoryRuntimeStateNamespace(),
): Setup {
  const clock = { now: NOON };
  const mails: Setup["mails"] = [];
  const changes: ListChange[] = [];
  const mail = { works: true };
  const list: Setup["list"] = { answers: "done" };
  const runtime: AccessRuntime = {
    state,
    origins: [
      ORIGIN,
      PREVIEW,
      "http://localhost:8080",
      "http://preview.localhost:8080",
    ],
    sendLink: async (to, link, purpose, code) => {
      if (!mail.works) return "unavailable";
      mails.push({ to, link, purpose, code });
      return "sent";
    },
    insecurePage: (asked) => new Response(asked, { status: 403 }),
    linkPage: () => new Response("The link works"),
    changeList: async (change) => {
      const { hold } = list;
      if (hold?.action === change.action) {
        list.hold = undefined;
        await hold.until;
      }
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
    keyed: async (): Promise<string | undefined> => undefined,
    storedPiece: async (): Promise<string | null> => null,
    readAsset: async (): Promise<Uint8Array> => new Uint8Array(),
    state,
    paid: fakeBudget(budgetUsd),
  };
  const drawing = new PieceDrawing(drawRuntime, () => clock.now, access);
  return {
    access,
    drawing,
    state,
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

/** Has `networks` networks, from the `first` on, ask for `each` links, every one for another address; how many were mailed. */
async function mailsFrom(
  s: Setup,
  networks: number,
  each: number,
  first = 0,
): Promise<number> {
  const before = s.mails.length;
  for (const network of Array(networks).keys())
    for (const ask of Array(each).keys())
      await s.access.requestLink(
        requestLink({
          email: `r${first + network}-${ask}@example.com`,
          news: true,
        }),
        {
          remoteAddress: `198.${18 + Math.floor((first + network) / 250)}.${(first + network) % 250}.4`,
        },
      );
  return s.mails.length - before;
}

describe("the address a mailed link leads to", () => {
  const EVIL = "https://evil.test";
  const asks = {
    drawing: (at: string): [string, RequestInit] => [
      `${at}${ACCESS_PATH}`,
      {
        method: "POST",
        headers: { origin: at, "content-type": "application/json" },
        body: JSON.stringify({ email: "victim@example.com", news: true }),
      },
    ],
    "sign-in": (at: string): [string, RequestInit] => [
      `${at}${SIGN_IN_PATH}`,
      {
        method: "POST",
        headers: {
          origin: at,
          "content-type": "application/x-www-form-urlencoded",
        },
        body: "email=victim%40example.com",
      },
    ],
  };
  const send = (
    s: Setup,
    what: keyof typeof asks,
    at: string,
  ): Promise<Response> => {
    const request = new Request(...asks[what](at));
    return what === "drawing"
      ? s.access.requestLink(request, { remoteAddress: PEER })
      : s.access.requestSignIn(request, { remoteAddress: PEER });
  };

  it.each(["drawing", "sign-in"] as const)(
    "mails no %s link for a request that names another site as its host, and counts nothing",
    async (what) => {
      const s = setup();
      const refused = await send(s, what, EVIL);
      expect(s.mails).toEqual([]);
      expect(refused.status).toBe(403);
      for (const _ of Array(LINK_LIMITS.perAddressPerHour).keys())
        await send(s, what, ORIGIN);
      expect(s.mails).toHaveLength(LINK_LIMITS.perAddressPerHour);
      expect(s.mails.every(({ link }) => link.startsWith(`${ORIGIN}/`))).toBe(
        true,
      );
    },
  );

  it.each([ORIGIN, PREVIEW])(
    "leads back to the brain's own address the visitor asked at, %s",
    async (at) => {
      const s = setup();
      await send(s, "sign-in", at);
      expect(
        s.mails[0]?.link.startsWith(`${at}${SIGN_IN_VERIFY_PATH}?t=`),
      ).toBe(true);
    },
  );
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
  await s.access.requestLink(requestLink({ email, news }), {
    remoteAddress: PEER,
  });
  const link = s.mails.at(-1)?.link ?? "";
  const response = await s.access.verify(pressed(link), "draw", {
    remoteAddress: PEER,
  });
  const cookie = response.headers.get("set-cookie") ?? "";
  return cookie.split(";")[0] ?? "";
}

describe("drawing behind an email", () => {
  it("sends a single-use link to the address given, naming no email in it", async () => {
    const s = setup();
    const response = await s.access.requestLink(
      requestLink({ email: "reader@example.com", news: true }),
      { remoteAddress: PEER },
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
      { remoteAddress: PEER },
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
          { remoteAddress: PEER },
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
        (
          await s.access.requestLink(requestLink({ email, news: true }), {
            remoteAddress: PEER,
          })
        ).status,
      );
    expect(statuses.at(-1)).toBe(429);

    const other = "198.51.100.4";
    const one: number[] = [];
    for (let i = 0; i < 4; i++)
      one.push(
        (
          await s.access.requestLink(
            requestLink({ email: "same@example.com", news: true }),
            { remoteAddress: other },
          )
        ).status,
      );
    expect(one).toEqual([202, 202, 202, 429]);
  });

  it("holds the brain to its links an hour, however many networks ask", async () => {
    const s = setup();
    expect(await mailsFrom(s, 300, 1)).toBe(LINK_LIMITS.brainPerHour);
    expect(
      (
        await s.access.requestLink(
          requestLink({ email: "late@example.com", news: true }),
          { remoteAddress: PEER },
        )
      ).status,
    ).toBe(429);
    s.clock.now += 3_600_000;
    expect(
      (
        await s.access.requestLink(
          requestLink({ email: "later@example.com", news: true }),
          { remoteAddress: PEER },
        )
      ).status,
    ).toBe(202);
  });

  it("leaves everyone else a link to draw and to sign in with after twelve networks used up theirs", async () => {
    const s = setup();
    expect(await mailsFrom(s, 12, LINK_LIMITS.perAskerPerHour)).toBe(60);

    expect(
      (
        await s.access.requestLink(
          requestLink({ email: "reader@example.com", news: true }),
          { remoteAddress: PEER },
        )
      ).status,
    ).toBe(202);
    const signIn = await s.access.requestSignIn(
      signInAsk({ email: "maker@example.com" }),
      { remoteAddress: "192.0.2.9" },
    );
    expect(signIn.headers.get("location")).toBe("/paperstage/mine?sent=1");
  });

  it("takes 240 networks, each asking for all it can, to use up the brain's hour", async () => {
    const s = setup();
    expect(await mailsFrom(s, 239, LINK_LIMITS.perAskerPerHour)).toBe(
      239 + LINK_LIMITS.againPerHour,
    );
    expect(await mailsFrom(s, 1, 1, 239)).toBe(1);
    expect(s.mails).toHaveLength(LINK_LIMITS.brainPerHour);
    expect(await mailsFrom(s, 1, 1, 240)).toBe(0);
  });

  it("says drawing by email is unavailable when the brain cannot send mail", async () => {
    const s = setup();
    s.mail.works = false;
    const response = await s.access.requestLink(
      requestLink({ email: "reader@example.com", news: true }),
      { remoteAddress: PEER },
    );
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "unavailable" });
  });

  it("verifies once: the link sets an opaque cookie for 90 days and returns to the editor", async () => {
    const s = setup();
    await s.access.requestLink(
      requestLink({ email: "reader@example.com", news: false }),
      { remoteAddress: PEER },
    );
    const link = s.mails[0]?.link ?? "";
    const first = await s.access.verify(pressed(link), "draw", {
      remoteAddress: PEER,
    });
    expect(first.status).toBe(303);
    expect(first.headers.get("location")).toBe("/write?drawing=ready");
    const cookie = first.headers.get("set-cookie") ?? "";
    expect(cookie).toMatch(/^__Host-ps_drawer=[A-Za-z0-9_-]{32,};/);
    expect(cookie).toContain("; Path=/;");
    expect(cookie).not.toMatch(/domain=/i);
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("Secure");
    expect(cookie).toContain("SameSite=Lax");
    expect(cookie).toContain(`Max-Age=${90 * 86_400}`);
    expect(cookie).not.toContain("reader");

    const again = await s.access.verify(pressed(link), "draw", {
      remoteAddress: PEER,
    });
    expect(again.headers.get("location")).toBe("/write?drawing=expired");
    expect(again.headers.get("set-cookie")).toBeNull();
  });

  it("lets a link expire after half an hour", async () => {
    const s = setup();
    await s.access.requestLink(
      requestLink({ email: "reader@example.com", news: true }),
      { remoteAddress: PEER },
    );
    s.clock.now += 31 * 60_000;
    const late = await s.access.verify(
      pressed(s.mails[0]?.link ?? ""),
      "draw",
      { remoteAddress: PEER },
    );
    expect(late.headers.get("location")).toBe("/write?drawing=expired");
    const forged = await s.access.verify(
      pressed(`${ORIGIN}${VERIFY_PATH}?t=made-up`),
      "draw",
      { remoteAddress: PEER },
    );
    expect(forged.headers.get("location")).toBe("/write?drawing=expired");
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
    const response = await s.drawing.start(drawAsk(), { remoteAddress: PEER });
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
        (
          await s.drawing.start(drawAsk(cookie), {
            remoteAddress: `198.51.100.${i}`,
          })
        ).status,
      );
    expect(statuses.every((status) => status === 202)).toBe(true);
    const sixth = await s.drawing.start(drawAsk(cookie), {
      remoteAddress: "198.51.100.99",
    });
    expect(sixth.status).toBe(429);
    expect(await sixth.json()).toEqual({ error: "allowance" });

    // The same address verified in another browser has the same day.
    s.clock.now += 60_000;
    const second = await verified(s);
    expect(
      (
        await s.drawing.start(drawAsk(second), {
          remoteAddress: "198.51.100.98",
        })
      ).status,
    ).toBe(429);

    s.clock.now = NOON + 86_400_000;
    expect(
      (await s.drawing.start(drawAsk(cookie), { remoteAddress: PEER })).status,
    ).toBe(202);
  });

  it("does not count a draw that failed", async () => {
    const s = setup();
    const cookie = await verified(s);
    const started = await s.drawing.start(drawAsk(cookie), {
      remoteAddress: PEER,
    });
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
    expect(
      (await s.drawing.start(drawAsk(cookie), { remoteAddress: PEER })).status,
    ).toBe(202);
    const refused = await s.drawing.start(drawAsk(cookie), {
      remoteAddress: "198.51.100.7",
    });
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

describe("a draw that failed with nobody watching", () => {
  const left = async (s: Setup, cookie: string): Promise<unknown> =>
    (
      await s.access.status(
        new Request(`${ORIGIN}${ACCESS_PATH}`, { headers: { cookie } }),
      )
    ).json();

  it("is given back once by the brain itself", async () => {
    const s = setup();
    const cookie = await verified(s);
    await s.drawing.start(drawAsk(cookie), { remoteAddress: PEER });
    await s.drawing.start(drawAsk(cookie), { remoteAddress: PEER });
    s.jobs.set("job-1", "failed");

    await s.drawing.settleDraws();
    await s.drawing.settleDraws();

    expect(await left(s, cookie)).toEqual({
      verified: true,
      left: DRAWS_PER_DAY - 1,
    });
  });

  it("gives nothing back on a later day than it was counted", async () => {
    const s = setup();
    const cookie = await verified(s);
    const started = await s.drawing.start(drawAsk(cookie), {
      remoteAddress: PEER,
    });
    const { id } = z.object({ id: z.string() }).parse(await started.json());
    s.jobs.set("job-1", "failed");
    s.clock.now += 86_400_000;
    await s.drawing.start(drawAsk(cookie), { remoteAddress: PEER });

    await s.drawing.progress(new Request(`${ORIGIN}/paperstage/draw/${id}`));

    expect(await left(s, cookie)).toEqual({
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
      { action: "subscribe", email: "reader@example.com", confirmed: true },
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
    expect(
      (await s.drawing.start(drawAsk(cookie), { remoteAddress: PEER })).status,
    ).toBe(202);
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
      { action: "subscribe", email: "reader@example.com", confirmed: true },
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
      { action: "subscribe", email: "reader@example.com", confirmed: true },
      { action: "unsubscribe", email: "reader@example.com" },
    ]);
    expect((await s.access.consentOf("reader@example.com"))?.list).toBe(
      "removed",
    );
  });
});

describe("the newsletter's list, changed while a change is on its way", () => {
  it("takes off someone who declined while they were being added", async () => {
    const s = setup();
    s.list.answers = "unavailable";
    await verified(s, "reader@example.com", true);
    s.list.answers = "done";
    const landed = Promise.withResolvers<void>();
    s.list.hold = { action: "subscribe", until: landed.promise };
    const maintenance = s.access.syncList();
    await waitUntil(
      () => s.list.hold === undefined,
      "the change to be on its way",
    );

    await verified(s, "reader@example.com", false);
    landed.resolve();
    await maintenance;

    expect(s.changes.at(-1)).toEqual({
      action: "unsubscribe",
      email: "reader@example.com",
    });
    expect(await s.access.consentOf("reader@example.com")).toMatchObject({
      choice: "no-news",
      list: "removed",
    });
  });

  it("adds someone who came back while they were being taken off", async () => {
    const s = setup();
    await verified(s, "reader@example.com", true);
    const landed = Promise.withResolvers<void>();
    s.list.hold = { action: "unsubscribe", until: landed.promise };
    const leaving = verified(s, "reader@example.com", false);
    await waitUntil(
      () => s.list.hold === undefined,
      "the change to be on its way",
    );

    await verified(s, "reader@example.com", true);
    landed.resolve();
    await leaving;

    expect(s.changes.at(-1)?.action).toBe("subscribe");
    expect(await s.access.consentOf("reader@example.com")).toMatchObject({
      choice: "news",
      list: "added",
    });
  });

  it("does not take off someone who declined before anything was sent", async () => {
    const s = setup();
    s.list.answers = "unavailable";
    await verified(s, "reader@example.com", true);
    s.list.answers = "done";
    await verified(s, "reader@example.com", false);

    expect(await s.access.syncList()).toBe(0);
    expect(s.changes).toEqual([]);
    expect((await s.access.consentOf("reader@example.com"))?.list).toBe(
      "declined",
    );
  });
});

const signInAsk = (
  values: Record<string, string>,
  { origin = ORIGIN }: { origin?: string } = {},
): Request =>
  new Request(`${ORIGIN}${SIGN_IN_PATH}`, {
    method: "POST",
    headers: { origin, "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(values).toString(),
  });

const EDIT_KEY = "a".repeat(64);

describe("signing in by email, to edit", () => {
  it("mails a sign-in link and says the same thing for every address", async () => {
    const s = setup();
    const response = await s.access.requestSignIn(
      signInAsk({ email: "maker@example.com" }),
      { remoteAddress: PEER },
    );
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("/paperstage/mine?sent=1");
    expect(s.mails).toHaveLength(1);
    expect(s.mails[0]?.purpose).toBe("sign-in");
    const link = new URL(s.mails[0]?.link ?? "");
    expect(link.pathname).toBe(SIGN_IN_VERIFY_PATH);
    expect(link.href).not.toContain("maker");
    const other = await s.access.requestSignIn(
      signInAsk({ email: "nobody@example.com" }),
      { remoteAddress: "198.51.100.4" },
    );
    expect(other.headers.get("location")).toBe("/paperstage/mine?sent=1");
  });

  it("refuses a bad address and another site's page", async () => {
    const s = setup();
    const bad = await s.access.requestSignIn(
      signInAsk({ email: "nope", edit: EDIT_KEY }),
      { remoteAddress: PEER },
    );
    expect(bad.headers.get("location")).toBe(
      `/paperstage/mine?error=invalid-email&edit=${EDIT_KEY}`,
    );
    const evil = await s.access.requestSignIn(
      signInAsk(
        { email: "maker@example.com" },
        { origin: "https://evil.test" },
      ),
      { remoteAddress: PEER },
    );
    expect(evil.status).toBe(403);
    expect(s.mails).toHaveLength(0);
  });

  it("shares the hourly limits with drawing links, per address and per network", async () => {
    const s = setup();
    await s.access.requestLink(
      requestLink({ email: "maker@example.com", news: true }),
      { remoteAddress: PEER },
    );
    const said: (string | null)[] = [];
    for (let i = 0; i < 3; i++)
      said.push(
        (
          await s.access.requestSignIn(
            signInAsk({ email: "maker@example.com" }),
            { remoteAddress: `198.51.100.${i}` },
          )
        ).headers.get("location"),
      );
    expect(said).toEqual([
      "/paperstage/mine?sent=1",
      "/paperstage/mine?sent=1",
      "/paperstage/mine?error=rate-limited",
    ]);
    expect(s.mails).toHaveLength(3);
  });

  it("signs the browser in once, for a quarter of an hour, and lands on the paperstage to edit", async () => {
    const s = setup();
    await s.access.requestSignIn(
      signInAsk({ email: "Maker@Example.com", edit: EDIT_KEY }),
      { remoteAddress: PEER },
    );
    const link = s.mails[0]?.link ?? "";
    const first = await s.access.verify(pressed(link), "sign-in", {
      remoteAddress: PEER,
    });
    expect(first.status).toBe(303);
    expect(first.headers.get("location")).toBe(`/write?edit=${EDIT_KEY}`);
    const cookie = (first.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
    expect(cookie).toMatch(/^__Host-ps_drawer=/);
    expect(
      await s.access.personOf(new Request(ORIGIN, { headers: { cookie } })),
    ).toBe(personKey("maker@example.com"));
    // The address itself, to claim what this browser makes with it.
    expect(
      await s.access.emailOf(new Request(ORIGIN, { headers: { cookie } })),
    ).toBe("Maker@Example.com");
    expect(await s.access.emailOf(new Request(ORIGIN))).toBeUndefined();

    const again = await s.access.verify(pressed(link), "sign-in", {
      remoteAddress: PEER,
    });
    expect(again.headers.get("location")).toBe("/paperstage/mine?link=expired");

    await s.access.requestSignIn(signInAsk({ email: "maker@example.com" }), {
      remoteAddress: "198.51.100.8",
    });
    s.clock.now += 16 * 60_000;
    const late = await s.access.verify(
      pressed(s.mails[1]?.link ?? ""),
      "sign-in",
      { remoteAddress: PEER },
    );
    expect(late.headers.get("location")).toBe("/paperstage/mine?link=expired");
  });

  it("marks the cookie Secure behind the brain's proxy, which forwards https as http", async () => {
    const s = setup();
    await s.access.requestSignIn(signInAsk({ email: "maker@example.com" }), {
      remoteAddress: PEER,
    });
    const link = new URL(s.mails[0]?.link ?? "");
    link.protocol = "http:";
    const landed = await s.access.verify(
      pressed(link.href, {
        origin: ORIGIN,
        "x-forwarded-proto": "https",
      }),
      "sign-in",
      { remoteAddress: "10.0.0.2", visitorAddress: PEER },
    );
    const cookie = landed.headers.get("set-cookie") ?? "";
    expect(cookie).toMatch(/^__Host-ps_drawer=/);
    expect(cookie).toContain("; Secure");
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Lax");
  });

  it("lands on My paperstages when no paperstage was named", async () => {
    const s = setup();
    await s.access.requestSignIn(signInAsk({ email: "maker@example.com" }), {
      remoteAddress: PEER,
    });
    const landed = await s.access.verify(
      pressed(s.mails[0]?.link ?? ""),
      "sign-in",
      { remoteAddress: PEER },
    );
    expect(landed.headers.get("location")).toBe("/paperstage/mine");
  });

  it("neither draws nor joins the newsletter, and signs out", async () => {
    const s = setup();
    await s.access.requestSignIn(signInAsk({ email: "maker@example.com" }), {
      remoteAddress: PEER,
    });
    const landed = await s.access.verify(
      pressed(s.mails[0]?.link ?? ""),
      "sign-in",
      { remoteAddress: PEER },
    );
    const cookie = (landed.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
    expect(s.changes).toEqual([]);
    expect(await s.access.consentOf("maker@example.com")).toBeUndefined();
    const status = await s.access.status(
      new Request(`${ORIGIN}${ACCESS_PATH}`, { headers: { cookie } }),
    );
    expect(await status.json()).toEqual({ verified: false });
    expect(
      (await s.drawing.start(drawAsk(cookie), { remoteAddress: PEER })).status,
    ).toBe(401);

    const out = await s.access.signOut(
      new Request(`${ORIGIN}${SIGN_OUT_PATH}`, {
        method: "POST",
        headers: { origin: ORIGIN, cookie },
      }),
      { remoteAddress: PEER },
    );
    expect(out.status).toBe(303);
    expect(out.headers.get("set-cookie")).toContain("Max-Age=0");
    expect(
      await s.access.personOf(new Request(ORIGIN, { headers: { cookie } })),
    ).toBeUndefined();
  });

  it("is signed in too by a link to draw", async () => {
    const s = setup();
    const cookie = await verified(s, "maker@example.com");
    expect(
      await s.access.personOf(new Request(ORIGIN, { headers: { cookie } })),
    ).toBe(personKey("maker@example.com"));
  });
});

/** The pending cookie a request for a link sets, as the browser sends it back. */
const pendingOf = (response: Response): string =>
  (response.headers.get("set-cookie") ?? "").split(";")[0] ?? "";

const codeAsk = (
  code: string,
  pending: string,
  { origin = ORIGIN }: { origin?: string } = {},
): Request =>
  new Request(`${ORIGIN}${SIGN_IN_CODE_PATH}`, {
    method: "POST",
    headers: {
      origin,
      "content-type": "application/x-www-form-urlencoded",
      ...(pending ? { cookie: pending } : {}),
    },
    body: new URLSearchParams({ code }).toString(),
  });

const drawCodeAsk = (code: string, pending: string): Request =>
  new Request(`${ORIGIN}${DRAW_CODE_PATH}`, {
    method: "POST",
    headers: {
      origin: ORIGIN,
      "content-type": "application/json",
      ...(pending ? { cookie: pending } : {}),
    },
    body: JSON.stringify({ code }),
  });

const drawerOf = (response: Response): string =>
  (response.headers.get("set-cookie") ?? "").split(";")[0] ?? "";

/** Run `run` `times` times, one after the other, and keep what each gave. */
const inTurn = <T>(times: number, run: () => Promise<T>): Promise<T[]> =>
  Array.from({ length: times }).reduce<Promise<T[]>>(
    (done) => done.then(async (all) => [...all, await run()]),
    Promise.resolve([]),
  );

const wrong = (code: string): string =>
  String((Number(code) + 1) % 1_000_000).padStart(6, "0");

describe("a code from the email, for a browser or app the link does not open in", () => {
  it("mails a six-digit code with the link, in the text and the html", async () => {
    const s = setup();
    await s.access.requestSignIn(signInAsk({ email: "maker@example.com" }), {
      remoteAddress: PEER,
    });
    const code = s.mails[0]?.code ?? "";
    expect(code).toMatch(/^\d{6}$/);
    const mail = linkMail("https://x.test/l", "Paperstage", "sign-in", code);
    expect(mail.body).toContain(code);
    expect(mail.html).toContain(code);
  });

  it("signs in the browser that asked, as the link would, and the link is used up", async () => {
    const s = setup();
    const asked = await s.access.requestSignIn(
      signInAsk({ email: "maker@example.com", edit: EDIT_KEY }),
      { remoteAddress: PEER },
    );
    const pending = pendingOf(asked);
    expect(pending).toMatch(/^__Host-ps_pending=[A-Za-z0-9_-]{32,}$/);
    expect(asked.headers.get("set-cookie")).toContain("; Path=/;");
    expect(asked.headers.get("set-cookie")).toContain("; Secure");
    expect(asked.headers.get("set-cookie")).toContain("HttpOnly");
    expect(asked.headers.get("set-cookie")).toContain("SameSite=Lax");
    const used = await s.access.useCode(
      codeAsk(s.mails[0]?.code ?? "", pending),
      { remoteAddress: PEER },
      "sign-in",
    );
    expect(used.status).toBe(303);
    expect(used.headers.get("location")).toBe(`/write?edit=${EDIT_KEY}`);
    const cookie = drawerOf(used);
    expect(cookie).toMatch(/^__Host-ps_drawer=/);
    expect(
      await s.access.personOf(new Request(ORIGIN, { headers: { cookie } })),
    ).toBe(personKey("maker@example.com"));
    const link = await s.access.verify(
      pressed(s.mails[0]?.link ?? ""),
      "sign-in",
      { remoteAddress: PEER },
    );
    expect(link.headers.get("location")).toBe("/paperstage/mine?link=expired");
  });

  it("is used up by the link", async () => {
    const s = setup();
    const asked = await s.access.requestSignIn(
      signInAsk({ email: "maker@example.com" }),
      { remoteAddress: PEER },
    );
    await s.access.verify(pressed(s.mails[0]?.link ?? ""), "sign-in", {
      remoteAddress: PEER,
    });
    const used = await s.access.useCode(
      codeAsk(s.mails[0]?.code ?? "", pendingOf(asked)),
      { remoteAddress: PEER },
      "sign-in",
    );
    expect(used.headers.get("location")).toBe(
      "/paperstage/mine?sent=1&code=wrong",
    );
    expect(used.headers.get("set-cookie")).toBeNull();
  });

  it("answers an unknown and a wrong code alike, and voids the link after five wrong ones", async () => {
    const s = setup();
    const asked = await s.access.requestSignIn(
      signInAsk({ email: "maker@example.com" }),
      { remoteAddress: PEER },
    );
    const pending = pendingOf(asked);
    const code = s.mails[0]?.code ?? "";
    const unknown = await s.access.useCode(
      codeAsk(code, ""),
      { remoteAddress: PEER },
      "sign-in",
    );
    const bad = await s.access.useCode(
      codeAsk(wrong(code), pending),
      { remoteAddress: PEER },
      "sign-in",
    );
    expect(unknown.status).toBe(bad.status);
    expect(unknown.headers.get("location")).toBe(bad.headers.get("location"));
    await inTurn(CODE_TRIES - 1, () =>
      s.access.useCode(
        codeAsk(wrong(code), pending),
        { remoteAddress: PEER },
        "sign-in",
      ),
    );
    const late = await s.access.useCode(
      codeAsk(code, pending),
      { remoteAddress: PEER },
      "sign-in",
    );
    expect(late.headers.get("set-cookie")).toBeNull();
    const link = await s.access.verify(
      pressed(s.mails[0]?.link ?? ""),
      "sign-in",
      { remoteAddress: PEER },
    );
    expect(link.headers.get("location")).toBe("/paperstage/mine?link=expired");
  });

  /** Codes for one link that all arrive before any is answered. */
  const together = (codes: number): Setup =>
    setup(
      5,
      readAtOnce(
        createMemoryRuntimeStateNamespace(),
        "paperstage-draw-links",
        codes,
      ),
    );

  it("counts wrong codes sent at the same moment, each of them", async () => {
    const s = together(CODE_TRIES);
    const asked = await s.access.requestSignIn(
      signInAsk({ email: "maker@example.com" }),
      { remoteAddress: PEER },
    );
    const code = s.mails[0]?.code ?? "";
    const pending = pendingOf(asked);
    const from = (remoteAddress: string, tried: string): Promise<Response> =>
      s.access.useCode(codeAsk(tried, pending), { remoteAddress }, "sign-in");
    const answers = await Promise.all(
      Array.from({ length: CODE_TRIES }, (_, n) =>
        from(`198.51.100.${n + 1}`, wrong(code)),
      ),
    );
    expect(new Set(answers.map((a) => a.headers.get("location")))).toEqual(
      new Set(["/paperstage/mine?sent=1&code=wrong"]),
    );
    expect((await from(PEER, code)).headers.get("set-cookie")).toBeNull();
  });

  it("looks at no more than five codes, however many arrive at once", async () => {
    const s = together(CODE_TRIES + 1);
    const asked = await s.access.requestSignIn(
      signInAsk({ email: "maker@example.com" }),
      { remoteAddress: PEER },
    );
    const code = s.mails[0]?.code ?? "";
    // The right one comes sixth, before any of the five was answered.
    const answers = await Promise.all(
      Array.from({ length: CODE_TRIES + 1 }, (_, n) =>
        s.access.useCode(
          codeAsk(n === CODE_TRIES ? code : wrong(code), pendingOf(asked)),
          { remoteAddress: `198.51.100.${n + 1}` },
          "sign-in",
        ),
      ),
    );
    expect(answers.map((a) => a.headers.get("set-cookie"))).toEqual(
      answers.map(() => null),
    );
  });

  it("lives as long as the link", async () => {
    const s = setup();
    const asked = await s.access.requestSignIn(
      signInAsk({ email: "maker@example.com" }),
      { remoteAddress: PEER },
    );
    s.clock.now += 16 * 60_000;
    const late = await s.access.useCode(
      codeAsk(s.mails[0]?.code ?? "", pendingOf(asked)),
      { remoteAddress: PEER },
      "sign-in",
    );
    expect(late.headers.get("set-cookie")).toBeNull();
  });

  it("holds one network to its tries an hour", async () => {
    const s = setup();
    const asked = await s.access.requestSignIn(
      signInAsk({ email: "maker@example.com" }),
      { remoteAddress: PEER },
    );
    const answers = await inTurn(CODE_TRIES_PER_HOUR + 1, async () =>
      (
        await s.access.useCode(
          codeAsk("000000", "ps_pending=nothing"),
          { remoteAddress: "198.51.100.7" },
          "sign-in",
        )
      ).headers.get("location"),
    );
    expect(answers.at(-1)).toBe("/paperstage/mine?sent=1&code=rate-limited");
    // Another network is not held, and the code still works there.
    const used = await s.access.useCode(
      codeAsk(s.mails[0]?.code ?? "", pendingOf(asked)),
      { remoteAddress: PEER },
      "sign-in",
    );
    expect(drawerOf(used)).toMatch(/^__Host-ps_drawer=/);
  });

  it("refuses another site", async () => {
    const s = setup();
    const asked = await s.access.requestSignIn(
      signInAsk({ email: "maker@example.com" }),
      { remoteAddress: PEER },
    );
    const forged = await s.access.useCode(
      codeAsk(s.mails[0]?.code ?? "", pendingOf(asked), {
        origin: "https://elsewhere.test",
      }),
      { remoteAddress: PEER },
      "sign-in",
    );
    expect(forged.status).toBe(403);
  });

  it("keeps only a hash of the code", async () => {
    const s = setup();
    await s.access.requestSignIn(signInAsk({ email: "maker@example.com" }), {
      remoteAddress: PEER,
    });
    const code = s.mails[0]?.code ?? "";
    const stored = await s.state
      .scoped({ namespace: "paperstage-draw-links", schema: z.unknown() })
      .list();
    expect(stored).toHaveLength(1);
    expect(JSON.stringify(stored)).not.toContain(`"${code}"`);
  });

  it("lets the browser that asked draw, as the drawing link would", async () => {
    const s = setup();
    const asked = await s.access.requestLink(
      requestLink({ email: "reader@example.com", news: true }),
      { remoteAddress: PEER },
    );
    expect(asked.status).toBe(202);
    const pending = pendingOf(asked);
    const bad = await s.access.useCode(
      drawCodeAsk("12", pending),
      { remoteAddress: PEER },
      "draw",
    );
    expect(bad.status).toBe(400);
    const nope = await s.access.useCode(
      drawCodeAsk(wrong(s.mails[0]?.code ?? ""), pending),
      { remoteAddress: PEER },
      "draw",
    );
    expect(nope.status).toBe(400);
    expect(await nope.json()).toEqual({ error: "wrong-code" });
    const used = await s.access.useCode(
      drawCodeAsk(s.mails[0]?.code ?? "", pending),
      { remoteAddress: PEER },
      "draw",
    );
    expect(used.status).toBe(200);
    expect(await used.json()).toEqual({ status: "ready" });
    const cookie = drawerOf(used);
    const status = await s.access.status(
      new Request(`${ORIGIN}${ACCESS_PATH}`, { headers: { cookie } }),
    );
    expect(await status.json()).toEqual({
      verified: true,
      left: DRAWS_PER_DAY,
    });
    expect(s.changes).toEqual([
      { action: "subscribe", email: "reader@example.com", confirmed: true },
    ]);
  });
});

describe("the cookies' names", () => {
  const LOCAL = "http://localhost:8080";
  const visit = (origin: string, cookie: string): Request =>
    new Request(`${origin}${ACCESS_PATH}`, { headers: { cookie } });

  it("signs nobody in under the name from before the prefix", async () => {
    const s = setup();
    const cookie = await verified(s, "maker@example.com");
    const old = cookie.replace("__Host-", "");
    expect(old).toMatch(/^ps_drawer=/);
    expect(await s.access.personOf(visit(ORIGIN, old))).toBeUndefined();
    expect(
      await s.access.personOf(visit(ORIGIN, `ps_drawer=planted; ${cookie}`)),
    ).toBe(personKey("maker@example.com"));
  });

  it("clears an old cookie where it was set, on any answer, and only when one is held", async () => {
    const s = setup();
    const route = clearingOldCookies({
      path: ACCESS_PATH,
      method: "GET",
      public: true,
      handler: (request) => s.access.status(request),
    });
    const old = await route.handler(
      visit(ORIGIN, "ps_drawer=old; ps_pending=older"),
    );
    expect(await old.json()).toEqual({ verified: false });
    expect(old.headers.getSetCookie()).toEqual([
      "ps_drawer=; Path=/paperstage; Max-Age=0; HttpOnly; Secure; SameSite=Lax",
      "ps_pending=; Path=/paperstage; Max-Age=0; HttpOnly; Secure; SameSite=Lax",
    ]);

    const cookie = await verified(s);
    const current = await route.handler(visit(ORIGIN, cookie));
    expect(await current.json()).toMatchObject({ verified: true });
    expect(current.headers.has("set-cookie")).toBe(false);

    // On plain http://localhost those are the names in use.
    const local = await route.handler(visit(LOCAL, "ps_drawer=in-use"));
    expect(local.headers.has("set-cookie")).toBe(false);
  });

  it.each([LOCAL, "http://preview.localhost:8080"])(
    "stay unprefixed on plain %s, and sign in and out there",
    async (origin) => {
      const s = setup();
      const asked = await s.access.requestSignIn(
        new Request(`${origin}${SIGN_IN_PATH}`, {
          method: "POST",
          headers: {
            origin,
            "content-type": "application/x-www-form-urlencoded",
          },
          body: new URLSearchParams({ email: "maker@example.com" }).toString(),
        }),
        { remoteAddress: "127.0.0.1" },
      );
      expect(asked.headers.get("set-cookie")).toMatch(/^ps_pending=/);
      expect(asked.headers.get("set-cookie")).not.toContain("Secure");
      const used = await s.access.useCode(
        new Request(`${origin}${SIGN_IN_CODE_PATH}`, {
          method: "POST",
          headers: {
            origin,
            "content-type": "application/x-www-form-urlencoded",
            cookie: pendingOf(asked),
          },
          body: new URLSearchParams({
            code: s.mails[0]?.code ?? "",
          }).toString(),
        }),
        { remoteAddress: "127.0.0.1" },
        "sign-in",
      );
      const cookie = drawerOf(used);
      expect(cookie).toMatch(/^ps_drawer=/);
      expect(used.headers.get("set-cookie")).not.toContain("Secure");
      expect(await s.access.personOf(visit(origin, cookie))).toBe(
        personKey("maker@example.com"),
      );
      const out = await s.access.signOut(
        new Request(`${origin}${SIGN_OUT_PATH}`, {
          method: "POST",
          headers: { origin, cookie },
        }),
        { remoteAddress: "127.0.0.1" },
      );
      expect(out.headers.get("set-cookie")).toMatch(/^ps_drawer=;/);
      expect(await s.access.personOf(visit(origin, cookie))).toBeUndefined();
    },
  );
});

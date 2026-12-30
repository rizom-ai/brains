import { describe, expect, it } from "bun:test";
import { newsletterSubscribersContract } from "@brains/contracts";
import { newsletterConfirmedContract } from "@brains/contracts/newsletter-subscribers";
import {
  createServicePluginContext,
  instantiatePluginPackageDefinition,
} from "@brains/plugins";
import { createMemoryRuntimeStateNamespace } from "@brains/plugins/test";
import { createMockLogger } from "@brains/test-utils";
import { withinTime } from "@brains/utils/within-time";
import { z } from "@brains/utils/zod";
import type { ListChange, ListChangeResult } from "../src/access";
import { personKey } from "../src/access";
import { createPaperstagePastePackage, pastePageRoute } from "../src";
import { brain } from "./brain";
import { firstUseAfter, untilStopped, watched } from "./wrapped-state";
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
  logger: ReturnType<typeof createMockLogger>;
  state: ReturnType<typeof createMemoryRuntimeStateNamespace>;
  changes: ListChange[];
  list: { answers: ListChangeResult };
}

function setup(): Setup {
  const state = createMemoryRuntimeStateNamespace();
  const changes: ListChange[] = [];
  const list: Setup["list"] = { answers: "done" };
  const logger = createMockLogger();
  const runtime: WaitlistRuntime = {
    state,
    logger,
    changeList: async (change) => {
      if (list.answers === "done" || list.answers === "confirming")
        changes.push(change);
      return list.answers;
    },
  };
  return {
    waitlist: new PaidWaitlist(runtime, () => NOON),
    logger,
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

/** A visitor joined and was answered, and their sign-up went on without them. */
async function joined(
  s: Pick<Setup, "waitlist">,
  email: string,
  peer = PEER,
): Promise<{ status: number; body: unknown }> {
  const response = await s.waitlist.join(join({ email }), {
    remoteAddress: peer,
  });
  expect(response.headers.get("cache-control")).toBe("no-store");
  await s.waitlist.settled();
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

  it("mails nobody who confirmed another link, and counts them as on the newsletter", async () => {
    const s = setup();
    s.list.answers = "confirming";
    await joined(s, "Reader@example.com");
    expect(s.changes).toHaveLength(1);
    await s.waitlist.confirmed("reader@Example.com");
    expect((await s.waitlist.entryOf("reader@example.com"))?.list).toBe(
      "added",
    );
    expect(await joined(s, "reader@example.com")).toEqual({
      status: 200,
      body: { status: "joined" },
    });
    expect(await s.waitlist.syncList()).toBe(0);
    expect(s.changes).toHaveLength(1);
    expect(await s.waitlist.count()).toEqual({
      waiting: 1,
      onNewsletter: 1,
      confirming: 0,
      pending: 0,
    });
  });

  it("does not ask someone to confirm who did so elsewhere while their sign-up waited", async () => {
    const s = setup();
    s.list.answers = "unavailable";
    await joined(s, "reader@example.com");
    await s.waitlist.confirmed("reader@example.com");
    s.list.answers = "confirming";
    expect(await s.waitlist.syncList()).toBe(0);
    expect(s.changes).toEqual([]);
  });

  it("hears it from the newsletter, as the paste package", async () => {
    const { harness } = await brain({ domain: "brain.test" });
    const [paste] = instantiatePluginPackageDefinition(
      createPaperstagePastePackage(),
      {},
      { name: "@brains/paperstage-intake", version: "0.0.0-test" },
      { pluginId: "paperstage-paste" },
    );
    if (!paste) throw new Error("No plugin");
    await harness.installPlugin(paste);
    const shell = harness.getMockShell();
    const waitlist = new PaidWaitlist(
      {
        state: shell.getRuntimeState(),
        logger: createMockLogger(),
        changeList: async (): Promise<ListChangeResult> => "confirming",
      },
      () => NOON,
    );
    await joined({ waitlist }, "reader@example.com");
    await createServicePluginContext(shell, "newsletter").messaging.command(
      newsletterConfirmedContract,
      { email: "reader@example.com" },
    );
    expect((await waitlist.entryOf("reader@example.com"))?.list).toBe("added");
  });

  it("puts nobody on the list who confirmed the newsletter without joining it", async () => {
    const s = setup();
    await s.waitlist.confirmed("reader@example.com");
    expect(await s.waitlist.entryOf("reader@example.com")).toBeUndefined();
    expect(await s.waitlist.count()).toMatchObject({ waiting: 0 });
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

describe("one mail, whoever has it sent", () => {
  const READER = "reader@example.com";
  const MINUTE = 60_000;

  interface Newsletter {
    /** Every address it was asked to mail. */
    mailed: string[];
    changeList: WaitlistRuntime["changeList"];
    /** The first ask is on its way. */
    asked: Promise<void>;
    /** The first ask is answered. */
    answer: () => void;
  }

  /** A newsletter that mails a link at each ask, and answers the first only when told. */
  function slow(): Newsletter {
    const asked = Promise.withResolvers<void>();
    const answered = Promise.withResolvers<void>();
    const mailed: string[] = [];
    return {
      mailed,
      changeList: async ({ email }): Promise<ListChangeResult> => {
        mailed.push(email);
        if (mailed.length === 1) {
          asked.resolve();
          await answered.promise;
        }
        return "confirming";
      },
      asked: asked.promise,
      answer: () => answered.resolve(),
    };
  }

  /** Someone who joined before the brain had a newsletter. */
  async function waiting(): Promise<Setup["state"]> {
    const s = setup();
    s.list.answers = "unavailable";
    await joined(s, READER);
    return s.state;
  }

  const listOf = async (waitlist: PaidWaitlist): Promise<string | undefined> =>
    (await waitlist.entryOf(READER))?.list;

  it("when the maintenance comes while they join", async () => {
    const newsletter = slow();
    const waitlist = new PaidWaitlist(
      {
        state: createMemoryRuntimeStateNamespace(),
        logger: createMockLogger(),
        changeList: newsletter.changeList,
      },
      () => NOON,
    );
    const joining = waitlist.join(join({ email: READER }), {
      remoteAddress: PEER,
    });
    await newsletter.asked;
    expect(await waitlist.syncList()).toBe(0);
    // Until the newsletter answers, they count among those waiting for it.
    expect(await waitlist.count()).toMatchObject({ waiting: 1, pending: 1 });
    newsletter.answer();
    expect((await joining).status).toBe(200);
    await waitlist.settled();
    expect(newsletter.mailed).toEqual([READER]);
    expect(await listOf(waitlist)).toBe("confirming");
  });

  it("when they ask again, twice, while the maintenance is at it", async () => {
    const newsletter = slow();
    const waitlist = new PaidWaitlist(
      {
        state: await waiting(),
        logger: createMockLogger(),
        changeList: newsletter.changeList,
      },
      () => NOON,
    );
    const syncing = waitlist.syncList();
    await newsletter.asked;
    const again = await Promise.all(
      [1, 2].map(() =>
        waitlist.join(join({ email: READER }), { remoteAddress: PEER }),
      ),
    );
    expect(again.map((response) => response.status)).toEqual([200, 200]);
    newsletter.answer();
    expect(await syncing).toBe(1);
    await waitlist.settled();
    expect(newsletter.mailed).toEqual([READER]);
    expect(await listOf(waitlist)).toBe("confirming");
  });

  it("when the maintenance is done with them between their asking and the answer", async () => {
    const state = await waiting();
    const mailed: string[] = [];
    const changeList = async ({
      email,
    }: ListChange): Promise<ListChangeResult> => {
      mailed.push(email);
      return "confirming";
    };
    const logger = createMockLogger();
    const maintenance = new PaidWaitlist(
      { state, logger, changeList },
      () => NOON,
    );
    const waitlist = new PaidWaitlist(
      {
        state: firstUseAfter(state, "paperstage-waitlist-brain", () =>
          maintenance.syncList(),
        ),
        logger,
        changeList,
      },
      () => NOON,
    );
    await joined({ waitlist }, READER);
    expect(mailed).toEqual([READER]);
  });

  it("none, when they confirmed before anyone passed it on, as the newsletter then says", async () => {
    const s = setup();
    s.list.answers = "confirming";
    await joined(s, READER);
    s.list.answers = "done";
    expect(await joined(s, READER)).toEqual({
      status: 200,
      body: { status: "joined" },
    });
    expect(await listOf(s.waitlist)).toBe("added");
    await joined(s, READER);
    expect(s.changes).toHaveLength(2);
  });

  it("does not write over one who confirmed while the newsletter was asked", async () => {
    const newsletter = slow();
    const waitlist = new PaidWaitlist(
      {
        state: createMemoryRuntimeStateNamespace(),
        logger: createMockLogger(),
        changeList: newsletter.changeList,
      },
      () => NOON,
    );
    const joining = waitlist.join(join({ email: READER }), {
      remoteAddress: PEER,
    });
    await newsletter.asked;
    await waitlist.confirmed(READER);
    newsletter.answer();
    await joining;
    await waitlist.settled();
    expect(await listOf(waitlist)).toBe("added");
  });

  it("is sent later when it could not be sent again at once", async () => {
    const s = setup();
    s.list.answers = "confirming";
    await joined(s, READER);
    s.list.answers = "failed";
    await joined(s, READER);
    s.list.answers = "confirming";
    expect(await s.waitlist.syncList()).toBe(1);
    expect(s.changes).toHaveLength(2);
    expect(await s.waitlist.syncList()).toBe(0);
  });

  it("is asked for once more when the brain stopped while it asked, and not before that is certain", async () => {
    const before = createMemoryRuntimeStateNamespace();
    const { state, stop } = untilStopped(before);
    const stopping = new PaidWaitlist(
      {
        state,
        logger: createMockLogger(),
        changeList: async (): Promise<ListChangeResult> => {
          stop();
          return "confirming";
        },
      },
      () => NOON,
    );
    await joined({ waitlist: stopping }, READER);

    const mailed: string[] = [];
    const clock = { now: NOON + MINUTE };
    const restarted = new PaidWaitlist(
      {
        state: before,
        logger: createMockLogger(),
        changeList: async ({ email }): Promise<ListChangeResult> => {
          mailed.push(email);
          return "confirming";
        },
      },
      () => clock.now,
    );
    // Another process may still be asking.
    expect(await restarted.syncList()).toBe(0);
    expect(mailed).toEqual([]);
    clock.now = NOON + 11 * MINUTE;
    expect(await restarted.syncList()).toBe(1);
    expect(mailed).toEqual([READER]);
    expect(await listOf(restarted)).toBe("confirming");
  });
});

describe("what the answer tells about an address", () => {
  const READER = "reader@example.com";
  const ENTRIES = "paperstage-paid-waitlist";

  it("comes without waiting for the newsletter", async () => {
    const waitlist = new PaidWaitlist(
      {
        state: createMemoryRuntimeStateNamespace(),
        logger: createMockLogger(),
        changeList: (): Promise<ListChangeResult> =>
          new Promise(() => undefined),
      },
      () => NOON,
    );
    const response = await withinTime(1_000, () =>
      waitlist.join(join({ email: READER }), { remoteAddress: PEER }),
    );
    expect(response?.status).toBe(200);
    expect(await response?.json()).toEqual({ status: "joined" });
  });

  it("is the same, after the same work, for one on the newsletter, one mailed a link and one who is new", async () => {
    const calls: string[] = [];
    const waitlist = new PaidWaitlist(
      {
        state: watched(createMemoryRuntimeStateNamespace(), ENTRIES, (call) =>
          calls.push(call),
        ),
        logger: createMockLogger(),
        changeList: async ({ email }): Promise<ListChangeResult> =>
          email === READER ? "done" : "confirming",
      },
      () => NOON,
    );
    /** What a visitor gets, and what of the list was asked before they got it. */
    const told = async (email: string): Promise<unknown> => {
      calls.length = 0;
      const response = await waitlist.join(join({ email }), {
        remoteAddress: PEER,
      });
      const before = [...calls];
      await waitlist.settled();
      return {
        status: response.status,
        headers: [...response.headers],
        body: await response.json(),
        before,
      };
    };
    const first = await told(READER);
    expect(await told("other@example.com")).toEqual(first);
    // Joined before: the one is on the newsletter, the other was mailed.
    expect(await told(READER)).toEqual(first);
    expect(await told("other@example.com")).toEqual(first);
    expect(await waitlist.count()).toMatchObject({
      onNewsletter: 1,
      confirming: 1,
    });
  });

  it("is not changed by a sign-up that fails, which is logged without the address, and made later", async () => {
    const s = setup();
    const failing = new PaidWaitlist(
      {
        state: s.state,
        logger: s.logger,
        changeList: async ({ email }): Promise<ListChangeResult> => {
          throw new Error(`No answer for ${email}`);
        },
      },
      () => NOON,
    );
    expect(await joined({ waitlist: failing }, READER)).toEqual({
      status: 200,
      body: { status: "joined" },
    });
    expect(s.logger.error).toHaveBeenCalledTimes(1);
    expect(s.logger.error).toHaveBeenCalledWith(
      "Passing a waitlist entry on to the newsletter failed",
      { error: "No answer for [address]" },
    );
    expect(await s.waitlist.syncList()).toBe(1);
  });

  it("is not changed by a store that fails after it, which is logged too", async () => {
    const { state, stop } = untilStopped(createMemoryRuntimeStateNamespace());
    const logger = createMockLogger();
    const waitlist = new PaidWaitlist(
      {
        state,
        logger,
        changeList: async (): Promise<ListChangeResult> => {
          stop();
          return "confirming";
        },
      },
      () => NOON,
    );
    expect((await joined({ waitlist }, READER)).status).toBe(200);
    expect(logger.error).toHaveBeenCalledWith(
      "Passing a waitlist entry on to the newsletter failed",
      { error: "The brain stopped" },
    );
  });

  it("leaves a sign-up on its way that the package waits for when it stops", async () => {
    const { harness } = await brain({ domain: "brain.test" });
    const [paste] = instantiatePluginPackageDefinition(
      createPaperstagePastePackage(),
      {},
      { name: "@brains/paperstage-intake", version: "0.0.0-test" },
      { pluginId: "paperstage-paste" },
    );
    if (!paste) throw new Error("No plugin");
    await harness.installPlugin(paste);
    const asked = Promise.withResolvers<void>();
    const answered = Promise.withResolvers<void>();
    harness.subscribe<unknown>(newsletterSubscribersContract.name, async () => {
      asked.resolve();
      await answered.promise;
      return { success: true, data: { status: "confirming" } };
    });
    const route = paste
      .getWebRoutes?.()
      .find(({ path, method }) => path === WAITLIST_PATH && method === "POST");
    if (!route) throw new Error("No waitlist route");
    const response = await route.handler(
      new Request(`https://brain.test${WAITLIST_PATH}`, {
        method: "POST",
        headers: {
          origin: "https://brain.test",
          "content-type": "application/json",
        },
        body: JSON.stringify({ email: READER }),
      }),
      { remoteAddress: PEER },
    );
    expect(response.status).toBe(200);
    await asked.promise;

    const ends: string[] = [];
    const stopped = Promise.resolve(paste.shutdown?.()).then(() =>
      ends.push("the package"),
    );
    await Bun.sleep(20);
    ends.push("the sign-up");
    answered.resolve();
    await stopped;
    expect(ends).toEqual(["the sign-up", "the package"]);
    const kept = new PaidWaitlist({
      state: harness.getMockShell().getRuntimeState(),
      logger: createMockLogger(),
      changeList: async (): Promise<ListChangeResult> => "unavailable",
    });
    expect((await kept.entryOf(READER))?.list).toBe("confirming");
  });
});

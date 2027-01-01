import { describe, expect, it, spyOn } from "bun:test";
import type { GuestTurnSettlement } from "@brains/contracts/chat";
import {
  DEFAULT_TRUSTED_PROXY,
  visitorAddress,
  type TrustedProxy,
} from "@brains/utils/network";
import type { EnabledGuestPolicy } from "../src/guest-policy";
import { createDefaultGuestPolicy } from "../src/guest-preset";
import { guestDoor, type GuestBrowser, type GuestDoor } from "./guest-door";

const minuteMs = 60_000;
const hourMs = 60 * minuteMs;

/** What a hosted brain runs with, on a budget of $10 a month. */
function hosted(): EnabledGuestPolicy {
  const policy = createDefaultGuestPolicy(
    "https://brain.test",
    "openai:gpt-6-luna",
  );
  if (!policy.enabled) throw new Error("The default policy is off");
  return { ...policy, budgeted: true };
}

function settledAt(microUsd: number): GuestTurnSettlement {
  return {
    usage: {
      modelCalls: 1,
      inputTokens: 1,
      cachedInputTokens: 0,
      outputTokens: 1,
      reasoningTokens: 0,
      embeddingTokens: 0,
    },
    cost: { state: "known", microUsd, pricing: "test" },
  };
}

/** Each answer costs what the runtime measured, or reports no cost at all. */
function answering(guest: GuestDoor, microUsd: number | undefined): void {
  guest.chat = async (): Promise<Answer> => ({
    text: "Compost.",
    usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
    ...(microUsd === undefined ? {} : { guestSettlement: settledAt(microUsd) }),
  });
}

type Answer = Awaited<ReturnType<GuestDoor["chat"]>>;

interface Drain {
  answered: number;
  refused: Response | undefined;
}

/**
 * One computer that forgets its cookie before every question, asking until it
 * is turned away, `most` times at most. `pause` is how long it waits in
 * between.
 */
async function askUntilRefused(
  guest: GuestDoor,
  address: (question: number) => string,
  pause: number,
  most = 400,
  question = 0,
): Promise<Drain> {
  if (question === most) return { answered: question, refused: undefined };
  guest.now += pause;
  const browser = await guest.visit(address(question));
  if (browser.opened.status !== 200)
    return { answered: question, refused: browser.opened };
  const response = await browser.ask(`question-${question}`);
  if (response.status !== 200) return { answered: question, refused: response };
  await response.text();
  return askUntilRefused(guest, address, pause, most, question + 1);
}

async function expectServed(browser: GuestBrowser): Promise<void> {
  expect(browser.opened.status).toBe(200);
  const answer = await browser.ask("mine");
  expect(answer.status).toBe(200);
  expect(await answer.text()).toContain("Compost.");
}

const retrySchema = { error: "network-rate-limit" };

/** What the host makes of a visitor behind the proxy on the container network. */
function resolved(
  headers: Record<string, string>,
  proxy: TrustedProxy = DEFAULT_TRUSTED_PROXY,
): string {
  const address = visitorAddress("172.18.0.2", new Headers(headers), proxy);
  if (!address) throw new Error("The host resolved nobody");
  return address;
}

describe("a brain behind a proxy it was not told about", () => {
  // nginx, Caddy or Traefik: every visitor in the world has the proxy's address.
  const anyone = resolved({ "x-forwarded-for": "203.0.113.5" });

  it("answers more questions than one network may ask in an hour or a day", async () => {
    const guest = await guestDoor({}, undefined, hosted());
    answering(guest, 10);
    // Each from a browser of its own, where one network has twenty.
    const asked = await askUntilRefused(guest, () => anyone, 3_000, 70);
    expect(asked).toEqual({ answered: 70, refused: undefined });
  });

  it("keeps no share of the budget from them", async () => {
    const guest = await guestDoor({}, undefined, hosted());
    answering(guest, undefined);
    await askUntilRefused(guest, () => anyone, 3_000, 20);
    // One network's share of a day is $0.30.
    expect(guest.spend.chargedMicroUsd).toBe(1_000_000);
  });

  it("answers as many at once as the site does", async () => {
    const guest = await guestDoor({}, undefined, hosted());
    const writing = Promise.withResolvers<void>();
    guest.chat = async (): Promise<Answer> => {
      await writing.promise;
      return {
        text: "Compost.",
        usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
        guestSettlement: settledAt(10),
      };
    };
    const start = async (): Promise<Response> =>
      (await guest.visit(anyone)).ask("slow");
    const asked = [await start(), await start(), await start(), await start()];
    expect(asked.map(({ status }) => status)).toEqual([200, 200, 200, 429]);
    expect(await asked[3]?.json()).toMatchObject({ error: "deployment-busy" });
    writing.resolve();
    await Promise.all(asked.slice(0, 3).map((response) => response.text()));
  });

  it("limits each network again once it is told", async () => {
    const guest = await guestDoor({}, undefined, hosted());
    answering(guest, 10);
    const told = resolved(
      { "x-forwarded-for": "203.0.113.5" },
      "reverse-proxy",
    );
    const { answered } = await askUntilRefused(guest, () => told, 3_000);
    expect(answered).toBe(20);
  });
});

describe("the generated deployment: Cloudflare, then Kamal's proxy", () => {
  const visitor = (address: string): string =>
    resolved({
      "cf-connecting-ip": address,
      // Kamal's proxy names the Cloudflare edge it saw.
      "x-forwarded-for": "172.68.10.20",
      "x-forwarded-proto": "https",
    });

  it("limits each visitor's network with nothing set", async () => {
    const guest = await guestDoor({}, undefined, hosted());
    answering(guest, 10);
    const { answered } = await askUntilRefused(
      guest,
      () => visitor("203.0.113.5"),
      3_000,
    );
    expect(answered).toBe(20);
    await expectServed(await guest.visit(visitor("198.51.100.9")));
  });
});

describe("one anonymous computer", () => {
  it("cannot use up the month's public budget, and is told when to come back", async () => {
    const guest = await guestDoor({}, undefined, hosted());
    answering(guest, undefined);
    const { refused } = await askUntilRefused(
      guest,
      () => "203.0.113.5",
      2_000,
    );
    // Each of these is charged the whole cap, as its cost is not known.
    expect(guest.spend.chargedMicroUsd).toBeLessThanOrEqual(200_000);
    expect(refused?.status).toBe(429);
    const body: unknown = await refused?.json();
    expect(body).toMatchObject(retrySchema);
    const wait = Number(refused?.headers.get("Retry-After"));
    expect(wait).toBeGreaterThan(0);
    expect(wait).toBeLessThanOrEqual(3_600);

    await expectServed(await guest.visit("198.51.100.9"));

    // Not a second earlier than it was told, and then it is answered.
    guest.now += (wait - 1) * 1_000;
    const early = await (await guest.visit("203.0.113.5")).ask("early");
    expect(early.status).toBe(429);
    guest.now += 1_000;
    await expectServed(await guest.visit("203.0.113.5"));
  });

  it("can ask again once its hour has passed, and no more than its share in a day", async () => {
    const guest = await guestDoor({}, undefined, hosted());
    answering(guest, undefined);
    const day = await Array.from({ length: 20 }).reduce<Promise<number>>(
      async (asked) => {
        const before = await asked;
        const { answered } = await askUntilRefused(
          guest,
          () => "203.0.113.5",
          1_000,
        );
        guest.now += hourMs;
        return before + answered;
      },
      Promise.resolve(0),
    );
    expect(day).toBeGreaterThan(4);
    // Three hundredths of the month's $10, whatever it asks in twenty hours.
    expect(guest.spend.chargedMicroUsd).toBeLessThanOrEqual(300_000);
    await expectServed(await guest.visit("198.51.100.9"));
  });

  it("cannot take every question the site answers, however cheap they are", async () => {
    const guest = await guestDoor({}, undefined, hosted());
    answering(guest, 10);
    const { answered, refused } = await askUntilRefused(
      guest,
      () => "203.0.113.5",
      10,
    );
    expect(answered).toBe(20);
    expect(refused?.status).toBe(429);
    await expectServed(await guest.visit("198.51.100.9"));
  });

  it("is one network over all the addresses of an IPv6 /64", async () => {
    const guest = await guestDoor({}, undefined, hosted());
    answering(guest, 10);
    const { answered } = await askUntilRefused(
      guest,
      (question) => `2001:db8:1:2::${(question + 1).toString(16)}`,
      10,
    );
    expect(answered).toBe(20);
    await expectServed(await guest.visit("2001:db8:1:3::1"));
  });

  it("is the address the host resolved, whatever its headers claim", async () => {
    const guest = await guestDoor({}, undefined, hosted());
    answering(guest, 10);
    const ask = async (question: number): Promise<number> => {
      guest.now += 10;
      const browser = await guest.visit("203.0.113.5", {
        "X-Forwarded-For": `198.51.${question}.1`,
        "CF-Connecting-IP": `198.51.${question}.1`,
        "X-Forwarded-Host": `host-${question}.test`,
      });
      if (browser.opened.status !== 200) return question;
      const response = await browser.ask(`question-${question}`);
      await response.text();
      return response.status === 200 && question < 100
        ? ask(question + 1)
        : question;
    };
    expect(await ask(0)).toBe(20);
  });

  it("cannot hold every place for an answer that is being written", async () => {
    const guest = await guestDoor({}, undefined, hosted());
    const writing = Promise.withResolvers<void>();
    guest.chat = async (): Promise<Answer> => {
      await writing.promise;
      return {
        text: "Compost.",
        usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
        guestSettlement: settledAt(10),
      };
    };
    const start = async (address: string): Promise<Response> =>
      (await guest.visit(address)).ask("slow");
    const mine = [
      await start("203.0.113.5"),
      await start("203.0.113.6"),
      await start("203.0.113.7"),
    ];
    expect(mine.map((response) => response.status)).toEqual([200, 200, 429]);
    expect(await mine[2]?.json()).toMatchObject({ error: "network-busy" });
    const theirs = await start("198.51.100.9");
    expect(theirs.status).toBe(200);
    writing.resolve();
    await Promise.all(
      [...mine.slice(0, 2), theirs].map((response) => response.text()),
    );
  });

  it("ties up none of the budget with questions that are turned away", async () => {
    const guest = await guestDoor({}, undefined, hosted());
    answering(guest, 10);
    const browser = await guest.visit("203.0.113.5");
    const writing = Promise.withResolvers<void>();
    const quick = guest.chat;
    guest.chat = async (...args): Promise<Answer> => {
      await writing.promise;
      return quick(...args);
    };
    const mine = await browser.ask("slow");
    const reserve = spyOn(guest.spend, "reserve");
    const again = await browser.ask("more");
    expect(again.status).toBe(429);
    // Enough of these at once, at five cents each, would be the whole budget.
    expect(reserve).not.toHaveBeenCalled();
    writing.resolve();
    await mine.text();
  });

  it("cannot take every browser credential the site gives out", async () => {
    const guest = await guestDoor({}, undefined, hosted());
    const opened = await Array.from({ length: 40 }).reduce<Promise<Response[]>>(
      async (before) => {
        const responses = await before;
        guest.now += 10;
        return [...responses, (await guest.visit("203.0.113.5")).opened];
      },
      Promise.resolve([]),
    );
    expect(opened.filter(({ status }) => status === 200)).toHaveLength(20);
    const refused = opened.at(-1);
    expect(refused?.status).toBe(429);
    expect(await refused?.json()).toMatchObject(retrySchema);
    expect(Number(refused?.headers.get("Retry-After"))).toBeGreaterThan(0);
    await expectServed(await guest.visit("198.51.100.9"));
  });
});

import { describe, expect, it } from "bun:test";
import { createMemoryRuntimeStateNamespace } from "@brains/plugins/test";
import { a2aConfigSchema } from "../src/config";
import {
  publicAsksConfigSchema,
  RuntimePublicAskAllowance,
  type PublicAskAdmission,
  type PublicAskHold,
} from "../src/public-asks";

const DAY = 86_400_000;
const T0 = Date.parse("2026-10-09T10:00:00.000Z");

function allowance(
  config: Partial<ReturnType<typeof publicAsksConfigSchema.parse>> = {},
  clock: { now: number } = { now: T0 },
  state: ReturnType<
    typeof createMemoryRuntimeStateNamespace
  > = createMemoryRuntimeStateNamespace(),
): RuntimePublicAskAllowance {
  return new RuntimePublicAskAllowance(
    publicAsksConfigSchema.parse(config),
    state,
    { now: () => clock.now },
  );
}

/** Ask one after another, as many times as given; every ask must be admitted. */
async function admitTimes(
  asks: RuntimePublicAskAllowance,
  caller: string | null,
  times: number,
): Promise<PublicAskHold[]> {
  return Array.from({ length: times }).reduce(
    (previous: Promise<PublicAskHold[]>) =>
      previous.then(async (holds) => {
        const admission = await asks.admit(caller);
        if (!admission.ok) throw new Error(admission.reason);
        return [...holds, admission.hold];
      }),
    Promise.resolve([]),
  );
}

/** Ask one after another and keep every answer, admitted or refused. */
async function askTimes(
  asks: RuntimePublicAskAllowance,
  caller: string | null,
  times: number,
): Promise<PublicAskAdmission[]> {
  return Array.from({ length: times }).reduce(
    (previous: Promise<PublicAskAdmission[]>) =>
      previous.then(async (admissions) => [
        ...admissions,
        await asks.admit(caller),
      ]),
    Promise.resolve([]),
  );
}

async function settleAll(
  asks: RuntimePublicAskAllowance,
  holds: PublicAskHold[],
  tokens: number,
): Promise<void> {
  await holds.reduce(
    (previous: Promise<void>, hold) =>
      previous.then(() => asks.settle(hold, tokens)),
    Promise.resolve(),
  );
}

describe("public ask allowance", () => {
  it("has modest defaults and is on, also when the interface config omits it", () => {
    const defaults = {
      enabled: true,
      perCallerPerDay: 60,
      perDay: 600,
      tokensPerCallerPerDay: 300_000,
      tokensPerDay: 3_000_000,
      tokensPerAsk: 150_000,
    };
    expect(publicAsksConfigSchema.parse({})).toEqual(defaults);
    expect(a2aConfigSchema.parse({}).publicAsks).toEqual(defaults);
    expect(
      a2aConfigSchema.parse({ publicAsks: { enabled: false } }).publicAsks,
    ).toEqual({ ...defaults, enabled: false });
  });

  it("admits a caller until its daily count is reached", async () => {
    const asks = allowance({ perCallerPerDay: 2 });
    await settleAll(asks, await admitTimes(asks, "jo.example", 2), 10);
    expect(await asks.admit("jo.example")).toEqual({
      ok: false,
      reason:
        "jo.example has reached today's allowance of 2 public questions on this brain.",
    });
    expect(await asks.admit("sam.example")).toMatchObject({ ok: true });
  });

  it("caps the day for everyone together", async () => {
    const asks = allowance({ perCallerPerDay: 5, perDay: 3 });
    await admitTimes(asks, "jo.example", 2);
    await admitTimes(asks, "sam.example", 1);
    expect(await asks.admit("kai.example")).toEqual({
      ok: false,
      reason:
        "This brain has reached today's allowance of public questions; ask again tomorrow.",
    });
  });

  it("stops a caller whose answers have used today's tokens", async () => {
    const asks = allowance({ tokensPerCallerPerDay: 1_000 });
    await settleAll(asks, await admitTimes(asks, "jo.example", 1), 1_000);
    expect(await asks.admit("jo.example")).toEqual({
      ok: false,
      reason:
        "jo.example has used today's allowance of answer tokens on this brain.",
    });
    expect(await asks.admit("sam.example")).toMatchObject({ ok: true });
  });

  it("stops everyone when the day's tokens are used", async () => {
    const asks = allowance({ tokensPerDay: 1_000 });
    await settleAll(asks, await admitTimes(asks, "jo.example", 1), 600);
    await settleAll(asks, await admitTimes(asks, "sam.example", 1), 400);
    expect(await asks.admit("kai.example")).toEqual({
      ok: false,
      reason:
        "This brain has used today's allowance of answer tokens for public questions; ask again tomorrow.",
    });
  });

  it("cannot be spent past the day's tokens by asks admitted before any is answered", async () => {
    const asks = allowance();
    const config = publicAsksConfigSchema.parse({});
    const callers = Array.from({ length: 10 }, (_, i) => `d${i}.example`);
    const admissions = await callers.reduce(
      (previous: Promise<PublicAskAdmission[]>, caller) =>
        previous.then(async (done) => [
          ...done,
          ...(await askTimes(asks, caller, 60)),
        ]),
      Promise.resolve([]),
    );
    const holds = admissions.flatMap((admission) =>
      admission.ok ? [admission.hold] : [],
    );
    // Every admitted answer uses all it was expected to, and only then settles.
    const spent = holds.length * config.tokensPerAsk;
    await settleAll(asks, holds, config.tokensPerAsk);

    expect(spent).toBeLessThanOrEqual(
      config.tokensPerDay + config.tokensPerAsk,
    );
    expect(await asks.admit("new.example")).toEqual({
      ok: false,
      reason:
        "This brain has used today's allowance of answer tokens for public questions; ask again tomorrow.",
    });
  });

  it("holds a caller's answer tokens while its answers are given", async () => {
    const asks = allowance({ tokensPerCallerPerDay: 1_000, tokensPerAsk: 600 });
    const holds = await admitTimes(asks, "jo.example", 2);
    expect(await asks.admit("jo.example")).toEqual({
      ok: false,
      reason:
        "jo.example is waiting on answers that may use the rest of today's allowance of answer tokens on this brain; ask again once they are answered.",
    });
    expect(await asks.admit("sam.example")).toMatchObject({ ok: true });
    // Settled to what the answers used, the rest of the hold is free again.
    await settleAll(asks, holds, 100);
    expect(await asks.admit("jo.example")).toMatchObject({ ok: true });
  });

  it("holds the day's answer tokens while answers are given", async () => {
    const asks = allowance({ tokensPerDay: 1_000, tokensPerAsk: 600 });
    const [first] = await admitTimes(asks, "jo.example", 1);
    await admitTimes(asks, "sam.example", 1);
    expect(await asks.admit("kai.example")).toEqual({
      ok: false,
      reason:
        "This brain is answering as many public questions as today's allowance of answer tokens holds; ask again shortly.",
    });
    if (!first) throw new Error("jo.example was not admitted");
    // A turn that ends without an answer releases its hold.
    await asks.settle(first, 0);
    expect(await asks.admit("kai.example")).toMatchObject({ ok: true });
  });

  it("lets no hold outlive the process that admitted it", async () => {
    const config = { tokensPerCallerPerDay: 1_000, tokensPerAsk: 600 };
    const clock = { now: T0 };
    const state = createMemoryRuntimeStateNamespace();
    const before = allowance(config, clock, state);
    await admitTimes(before, "jo.example", 2);
    expect(await before.admit("jo.example")).toMatchObject({ ok: false });
    // The brain restarts with both answers in flight: they are never settled.
    const after = allowance(config, clock, state);
    expect(await after.admit("jo.example")).toMatchObject({ ok: true });
    // What was counted and settled is kept across the restart.
    const limited = allowance({ perCallerPerDay: 3 }, clock, state);
    expect(await limited.admit("jo.example")).toMatchObject({ ok: false });
  });

  it("admits no more than its holds allow when asked at once", async () => {
    const asks = allowance({ tokensPerDay: 1_000, tokensPerAsk: 600 });
    const callers = Array.from({ length: 5 }, (_, i) => `d${i}.example`);
    const admissions = await Promise.all(
      callers.map((caller) => asks.admit(caller)),
    );
    expect(admissions.filter((admission) => admission.ok)).toHaveLength(2);
  });

  it("settles an answer into the day it was asked on", async () => {
    const clock = { now: T0 };
    const asks = allowance(
      { tokensPerCallerPerDay: 1_000, tokensPerAsk: 1_000 },
      clock,
    );
    const [yesterday] = await admitTimes(asks, "jo.example", 1);
    clock.now = T0 + DAY;
    await admitTimes(asks, "jo.example", 1);
    if (!yesterday) throw new Error("jo.example was not admitted");
    await asks.settle(yesterday, 10);
    // Today's question still holds today's allowance.
    expect(await asks.admit("jo.example")).toMatchObject({ ok: false });
  });

  it("counts a search as a question without holding answer tokens", async () => {
    const asks = allowance({ perCallerPerDay: 3, tokensPerCallerPerDay: 1 });
    expect(await asks.count("jo.example")).toEqual({ ok: true });
    expect(await asks.admit("jo.example")).toMatchObject({ ok: true });
    // The answer still being given holds the caller's tokens, not its searches.
    expect(await asks.admit("jo.example")).toMatchObject({ ok: false });
    expect(await asks.count("jo.example")).toEqual({ ok: true });
    expect(await asks.count("jo.example")).toEqual({
      ok: false,
      reason:
        "jo.example has reached today's allowance of 3 public questions on this brain.",
    });
  });

  it("pools unsigned callers as one anonymous caller", async () => {
    const asks = allowance({ perCallerPerDay: 1 });
    await admitTimes(asks, null, 1);
    expect(await asks.admit(null)).toEqual({
      ok: false,
      reason:
        "anonymous has reached today's allowance of 1 public question on this brain.",
    });
    expect(await asks.admit("jo.example")).toMatchObject({ ok: true });
  });

  it("starts over at midnight UTC", async () => {
    const clock = { now: T0 };
    const asks = allowance({ perCallerPerDay: 1 }, clock);
    await admitTimes(asks, "jo.example", 1);
    expect(await asks.admit("jo.example")).toMatchObject({ ok: false });
    clock.now = T0 + DAY;
    expect(await asks.admit("jo.example")).toMatchObject({ ok: true });
  });

  it("refuses everyone while switched off", async () => {
    const asks = allowance({ enabled: false });
    expect(await asks.admit("jo.example")).toEqual({
      ok: false,
      reason:
        "This brain is not answering public questions over A2A at the moment.",
    });
  });
});

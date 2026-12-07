import { describe, expect, it } from "bun:test";
import { createMemoryRuntimeStateNamespace } from "@brains/plugins/test";
import { a2aConfigSchema } from "../src/config";
import {
  publicAsksConfigSchema,
  RuntimePublicAskAllowance,
} from "../src/public-asks";
import { RuntimeSearchAllowance } from "../src/search-allowance";

const T0 = Date.parse("2026-10-09T10:15:00.000Z");

function allowance(
  options: {
    perHour?: number;
    perCallerPerDay?: number;
    clock?: { now: number };
  } = {},
): RuntimeSearchAllowance {
  const clock = options.clock ?? { now: T0 };
  const state = createMemoryRuntimeStateNamespace();
  const now = (): number => clock.now;
  return new RuntimeSearchAllowance(
    options.perHour ?? 60,
    state,
    new RuntimePublicAskAllowance(
      publicAsksConfigSchema.parse({
        perCallerPerDay: options.perCallerPerDay ?? 1_000,
      }),
      state,
      { now },
    ),
    { now },
  );
}

async function admitTimes(
  searches: RuntimeSearchAllowance,
  caller: string | null,
  times: number,
): Promise<void> {
  await Array.from({ length: times }).reduce(
    (previous: Promise<unknown>) =>
      previous.then(async () => {
        const admission = await searches.admit(caller);
        if (!admission.ok) throw new Error("refused too soon");
      }),
    Promise.resolve(),
  );
}

describe("searches from other brains", () => {
  it("are sixty an hour per caller by default", () => {
    expect(a2aConfigSchema.parse({}).searchesPerCallerPerHour).toBe(60);
  });

  it("admits a caller until its hourly count is reached, then says when its hour is up", async () => {
    const clock = { now: T0 };
    const searches = allowance({ perHour: 2, clock });
    await admitTimes(searches, "jo.example", 2);
    expect(await searches.admit("jo.example")).toEqual({
      ok: false,
      retryAfterSeconds: 45 * 60,
    });
    // Another caller has its own count.
    expect(await searches.admit("al.example")).toEqual({ ok: true });
    // The next hour, the caller is admitted again.
    clock.now = T0 + 45 * 60_000;
    expect(await searches.admit("jo.example")).toEqual({ ok: true });
  });

  it("counts unsigned callers together", async () => {
    const searches = allowance({ perHour: 1 });
    await admitTimes(searches, null, 1);
    expect((await searches.admit(null)).ok).toBe(false);
  });

  it("counts each search against the daily allowance, and past it says when the day is up", async () => {
    const searches = allowance({ perCallerPerDay: 2 });
    await admitTimes(searches, "jo.example", 2);
    expect(await searches.admit("jo.example")).toEqual({
      ok: false,
      retryAfterSeconds: (13 * 60 + 45) * 60,
    });
  });
});

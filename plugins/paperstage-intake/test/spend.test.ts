import { describe, expect, it } from "bun:test";
import { createMemoryRuntimeStateNamespace } from "@brains/plugins/test";
import {
  DEFAULT_DAILY_SPEND_CAP_USD,
  PAID_CALL_COST_MICRO_USD,
  SpendBudget,
} from "../src/spend";
import { VisitorLedger } from "../src/visitors";

const DAY = 86_400_000;
const NOON = Date.parse("2026-12-10T12:00:00Z");

describe("the brain's daily spend", () => {
  it("charges each paid call until the day's cap, then refuses", async () => {
    const state = createMemoryRuntimeStateNamespace();
    const clock = { now: NOON };
    // Room for exactly two pieces.
    const capUsd = (2 * PAID_CALL_COST_MICRO_USD.piece) / 1_000_000;
    const budget = new SpendBudget(state, () => clock.now, capUsd);
    expect(await budget.charge("piece")).toBe("allowed");
    expect(await budget.charge("piece")).toBe("allowed");
    expect(await budget.charge("piece")).toBe("over");
    // A cheaper call no longer fits either once the day is spent.
    expect(await budget.charge("strip")).toBe("over");
  });

  it("is kept in the brain's state: a new process sees the day's spend, and two share one cap", async () => {
    const state = createMemoryRuntimeStateNamespace();
    const now = (): number => NOON;
    const capUsd = (3 * PAID_CALL_COST_MICRO_USD.piece) / 1_000_000;
    const one = new SpendBudget(state, now, capUsd);
    const two = new SpendBudget(state, now, capUsd);
    expect(await one.charge("piece")).toBe("allowed");
    expect(await two.charge("piece")).toBe("allowed");
    expect(await new SpendBudget(state, now, capUsd).charge("piece")).toBe(
      "allowed",
    );
    expect(await one.charge("piece")).toBe("over");
    expect(await two.charge("piece")).toBe("over");
  });

  it("starts again the next day", async () => {
    const state = createMemoryRuntimeStateNamespace();
    const clock = { now: NOON };
    const capUsd = PAID_CALL_COST_MICRO_USD.piece / 1_000_000;
    const budget = new SpendBudget(state, () => clock.now, capUsd);
    expect(await budget.charge("piece")).toBe("allowed");
    expect(await budget.charge("piece")).toBe("over");
    clock.now += DAY;
    expect(await budget.charge("piece")).toBe("allowed");
  });

  it("holds to the cap the brain set today when a caller sets none", async () => {
    const state = createMemoryRuntimeStateNamespace();
    const now = (): number => NOON;
    const capUsd = PAID_CALL_COST_MICRO_USD.piece / 1_000_000;
    expect(await new SpendBudget(state, now, capUsd).charge("piece")).toBe(
      "allowed",
    );
    expect(await new SpendBudget(state, now).charge("answer")).toBe("over");
    // With nothing recorded, the default holds.
    const fresh = new SpendBudget(createMemoryRuntimeStateNamespace(), now);
    expect(fresh.capMicroUsd()).toBe(DEFAULT_DAILY_SPEND_CAP_USD * 1_000_000);
  });
});

describe("a visitor ledger with a budget", () => {
  it("refuses as rate-limited once the day's spend is used, across instances", async () => {
    const state = createMemoryRuntimeStateNamespace();
    const now = (): number => NOON;
    const capUsd = (2 * PAID_CALL_COST_MICRO_USD.piece) / 1_000_000;
    const ledger = (): VisitorLedger =>
      new VisitorLedger(
        state,
        "test-ledger",
        { perAskerPerHour: 50 },
        now,
        new SpendBudget(state, now, capUsd),
      );
    expect(await ledger().admit("10.0.0.1", "piece")).toBe("allowed");
    expect(await ledger().admit("10.0.0.2", "piece")).toBe("allowed");
    expect(await ledger().admit("10.0.0.3", "piece")).toBe("rate-limited");
  });

  it("bounds the brain by its day's spend alone: a raised cap lets many networks past any count", async () => {
    const state = createMemoryRuntimeStateNamespace();
    const now = (): number => NOON;
    const pieces = 150;
    const capUsd = (pieces * PAID_CALL_COST_MICRO_USD.piece) / 1_000_000;
    const ledger = new VisitorLedger(
      state,
      "test-ledger",
      { perAskerPerHour: 6 },
      now,
      new SpendBudget(state, now, capUsd),
    );
    const outcomes = await Array.from(
      { length: pieces + 1 },
      (_, index) => (): Promise<string> =>
        ledger.admit(`10.0.${Math.floor(index / 250)}.${index % 250}`, "piece"),
    ).reduce<Promise<string[]>>(
      async (done, next) => [...(await done), await next()],
      Promise.resolve([]),
    );
    expect(outcomes.slice(0, pieces).every((o) => o === "allowed")).toBe(true);
    expect(outcomes.at(-1)).toBe("rate-limited");
  });

  it("keeps an asker's hour across a restart, while other askers still come in", async () => {
    const state = createMemoryRuntimeStateNamespace();
    const now = (): number => NOON;
    const ledger = (): VisitorLedger =>
      new VisitorLedger(
        state,
        "answers",
        { perAskerPerHour: 2 },
        now,
        new SpendBudget(state, now, 1),
      );
    expect(await ledger().admit("a", "answer")).toBe("allowed");
    expect(await ledger().admit("a", "answer")).toBe("allowed");
    expect(await ledger().admit("a", "answer")).toBe("rate-limited");
    expect(await ledger().admit("b", "answer")).toBe("allowed");
    expect(await ledger().admit("c", "answer")).toBe("allowed");
  });
});

describe("the intake's configuration", () => {
  it("takes the day's cap from spend, and hands the rest to the forms engine", async () => {
    const { paperstageIntakeConfig } = await import("../src");
    expect(
      paperstageIntakeConfig({
        intake: { http: {} },
        spend: { dailyCapUsd: 2 },
      }),
    ).toEqual({ forms: { intake: { http: {} } }, dailySpendCapUsd: 2 });
    expect(paperstageIntakeConfig(undefined)).toEqual({
      forms: {},
      dailySpendCapUsd: DEFAULT_DAILY_SPEND_CAP_USD,
    });
    expect(() =>
      paperstageIntakeConfig({ spend: { dailyCapUsd: -1 } }),
    ).toThrow();
  });
});

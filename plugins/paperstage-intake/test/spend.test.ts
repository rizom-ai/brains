import { describe, expect, it } from "bun:test";
import { createMemoryRuntimeStateNamespace } from "@brains/plugins/test";
import {
  DEFAULT_DAILY_SPEND_CAP_USD,
  PAID_CALL_COST_MICRO_USD,
  SpendBudget,
} from "../src/spend";
import { HOUR, VisitorLedger } from "../src/visitors";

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
    const limits = {
      perAskerPerHour: 50,
      brainPerWindow: 500,
      brainWindowMs: DAY,
    };
    const capUsd = (2 * PAID_CALL_COST_MICRO_USD.piece) / 1_000_000;
    const ledger = (): VisitorLedger =>
      new VisitorLedger(
        state,
        "test-ledger",
        limits,
        now,
        new SpendBudget(state, now, capUsd),
      );
    expect(await ledger().admit("10.0.0.1", "piece")).toBe("allowed");
    expect(await ledger().admit("10.0.0.2", "piece")).toBe("allowed");
    expect(await ledger().admit("10.0.0.3", "piece")).toBe("rate-limited");
  });

  it("keeps a showing's hour across a restart, and two instances share the brain's bound", async () => {
    const state = createMemoryRuntimeStateNamespace();
    const now = (): number => NOON;
    const limits = {
      perAskerPerHour: 2,
      brainPerWindow: 3,
      brainWindowMs: HOUR,
    };
    const ledger = (): VisitorLedger =>
      new VisitorLedger(state, "answers", limits, now);
    expect(await ledger().admit("a")).toBe("allowed");
    expect(await ledger().admit("a")).toBe("allowed");
    expect(await ledger().admit("a")).toBe("rate-limited");
    expect(await ledger().admit("b")).toBe("allowed");
    expect(await ledger().admit("c")).toBe("rate-limited");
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

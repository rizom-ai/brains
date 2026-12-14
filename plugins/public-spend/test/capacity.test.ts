import { describe, expect, it } from "bun:test";
import { spendCapacity } from "../src/capacity";
import type { SpendStatus } from "@brains/contracts";

const period = (
  key: string,
  chargedMicroUsd: number,
): SpendStatus["month"] => ({
  key,
  chargedMicroUsd,
  features: [],
});

describe("spendCapacity", () => {
  it("reports the monthly budget and daily ceiling in dollars with what is charged", () => {
    expect(
      spendCapacity({
        budget: { monthlyMicroUsd: 100_000_000, dailyMicroUsd: 20_000_000 },
        month: period("2026-12", 12_500_000),
        day: period("2026-12-13", 2_000_000),
        heldMicroUsd: 0,
      }),
    ).toEqual([
      {
        area: "public spend",
        limit: "monthly budget",
        value: 100,
        unit: "USD",
        used: 12.5,
        setIn: "Studio → Spending → Set budget",
      },
      {
        area: "public spend",
        limit: "daily ceiling",
        value: 20,
        unit: "USD",
        used: 2,
        setIn: "Studio → Spending → Set budget",
      },
    ]);
  });

  it("reports a missing budget as zero, since every paid call is refused", () => {
    expect(
      spendCapacity({
        month: period("2026-12", 0),
        day: period("2026-12-13", 0),
        heldMicroUsd: 0,
        refusing: "no-budget",
      }),
    ).toEqual([
      {
        area: "public spend",
        limit: "monthly budget",
        value: 0,
        unit: "USD",
        used: 0,
        setIn: "Studio → Spending → Set budget",
      },
    ]);
  });
});

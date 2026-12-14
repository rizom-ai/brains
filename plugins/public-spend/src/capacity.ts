import type { CapacityLimit, SpendStatus } from "@brains/contracts";

const SET_IN = "Studio → Spending → Set budget";
const usd = (microUsd: number): number => microUsd / 1_000_000;

/** The spend budget for the capacity report, in dollars. No budget reads as
 * zero: every paid call is refused until one is set. */
export function spendCapacity(status: SpendStatus): CapacityLimit[] {
  const monthly: CapacityLimit = {
    area: "public spend",
    limit: "monthly budget",
    value: usd(status.budget?.monthlyMicroUsd ?? 0),
    unit: "USD",
    used: usd(status.month.chargedMicroUsd),
    setIn: SET_IN,
  };
  const daily = status.budget?.dailyMicroUsd;
  return daily
    ? [
        monthly,
        {
          area: "public spend",
          limit: "daily ceiling",
          value: usd(daily),
          unit: "USD",
          used: usd(status.day.chargedMicroUsd),
          setIn: SET_IN,
        },
      ]
    : [monthly];
}

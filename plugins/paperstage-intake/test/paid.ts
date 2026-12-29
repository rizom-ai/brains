import type { SpendRefusal } from "@brains/contracts";
import type { PaidReservation } from "../src/paid-calls";
import { PAID_CALL_COST_MICRO_USD, type PaidCalls } from "../src/paid-calls";

/** A brain's budget for calls made for others, in memory: reserve the quote, settle the cost. */
export interface FakeBudget extends PaidCalls {
  /** What has been charged, in micro-USD: settled costs, and open reservations at their quote. */
  charged(): number;
  open(): number;
}

/** A budget of `budgetUsd` (none when undefined); one instance stands for the brain's one ledger. */
export function fakeBudget(budgetUsd: number | undefined): FakeBudget {
  const leases = new Map<string, number>();
  let settled = 0;
  let next = 0;
  const held = (): number => [...leases.values()].reduce((a, b) => a + b, 0);
  return {
    reserve: async (call): Promise<PaidReservation> => {
      const quote = PAID_CALL_COST_MICRO_USD[call];
      const refused = (
        reason: SpendRefusal,
      ): { kind: "refused"; reason: SpendRefusal } => ({
        kind: "refused",
        reason,
      });
      if (budgetUsd === undefined) return refused("no-budget");
      if (settled + held() + quote > budgetUsd * 1_000_000)
        return refused("month-used");
      next += 1;
      const leaseId = `lease-${next}`;
      leases.set(leaseId, quote);
      return { kind: "reserved", leaseId };
    },
    settle: async (leaseId, cost): Promise<void> => {
      const quote = leases.get(leaseId);
      if (quote === undefined) return;
      leases.delete(leaseId);
      settled += cost === "unknown" ? quote : cost;
    },
    charged: () => settled + held(),
    open: () => leases.size,
  };
}

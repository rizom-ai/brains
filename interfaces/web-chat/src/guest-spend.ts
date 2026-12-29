import {
  spendAdoptBudgetContract,
  spendReserveContract,
  spendSettleContract,
  spendStatusContract,
  type BusContract,
  type BusResult,
  type SpendReservation,
  type SpendStatus,
} from "@brains/contracts";
import type { z } from "@brains/utils/zod";

/** How public Ask names itself in the brain's budget. */
export const guestSpendFeature: { id: string; label: string } = {
  id: "guest-chat",
  label: "Public Ask",
};

/**
 * The brain's one budget, as guest chat spends from it: reserve an answer's
 * cap before it runs, settle its measured cost after. Anything that cannot
 * reach the budget refuses; it never grants.
 */
export interface GuestSpend {
  reserve(quoteMicroUsd: number, leaseMs: number): Promise<SpendReservation>;
  settle(leaseId: string, cost: number | "unknown"): Promise<boolean>;
  status(): Promise<SpendStatus | undefined>;
  /**
   * Hand a monthly budget guest chat kept itself to the brain: whether it
   * became the brain's, or undefined when the budget could not be reached.
   */
  adopt(
    monthlyMicroUsd: number,
    chargedMicroUsd: number,
  ): Promise<boolean | undefined>;
}

type Request = <TRequest extends z.ZodType, TResponse extends z.ZodType>(
  contract: BusContract<TRequest, TResponse, "request">,
  request: z.input<TRequest>,
) => Promise<BusResult<z.output<TResponse>>>;

/** The brain's budget over the bus; no answer means refused. */
export function busGuestSpend(request: Request): GuestSpend {
  const ask = async <TRequest extends z.ZodType, TResponse extends z.ZodType>(
    contract: BusContract<TRequest, TResponse, "request">,
    input: z.input<TRequest>,
  ): Promise<z.output<TResponse> | undefined> => {
    try {
      const result = await request(contract, input);
      return result.status === "answered" ? result.data : undefined;
    } catch {
      // A budget that cannot be asked refuses: no answer is no credit.
      return undefined;
    }
  };
  return {
    reserve: async (quoteMicroUsd, leaseMs) =>
      (await ask(spendReserveContract, {
        feature: guestSpendFeature,
        quoteMicroUsd,
        leaseMs,
      })) ?? { kind: "refused", reason: "busy" },
    settle: async (leaseId, cost) =>
      (await ask(spendSettleContract, { leaseId, cost }))?.settled === true,
    status: () => ask(spendStatusContract, {}),
    adopt: async (monthlyMicroUsd, chargedMicroUsd) =>
      (
        await ask(spendAdoptBudgetContract, {
          feature: guestSpendFeature,
          monthlyMicroUsd,
          chargedMicroUsd,
        })
      )?.adopted,
  };
}

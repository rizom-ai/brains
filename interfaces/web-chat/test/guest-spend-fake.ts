import { randomUUID } from "node:crypto";
import type { SpendReservation, SpendStatus } from "@brains/contracts";
import type { GuestSpend } from "../src/guest-spend";

/**
 * The brain's budget as guest chat sees it, in memory: holds each quote
 * until settled, charges unknown cost at the quote, refuses past the month.
 */
export class FakeGuestSpend implements GuestSpend {
  monthlyMicroUsd: number | undefined;
  chargedMicroUsd: number = 0;
  reachable: boolean = true;
  readonly leases: Map<string, { quote: number; leaseMs: number }> = new Map();
  readonly adopted: Array<{ monthly: number; charged: number }> = [];

  constructor(monthlyMicroUsd?: number) {
    this.monthlyMicroUsd = monthlyMicroUsd;
  }

  get heldMicroUsd(): number {
    return [...this.leases.values()].reduce((sum, l) => sum + l.quote, 0);
  }

  async reserve(
    quoteMicroUsd: number,
    leaseMs: number,
  ): Promise<SpendReservation> {
    if (!this.reachable) return { kind: "refused", reason: "busy" };
    if (this.monthlyMicroUsd === undefined)
      return { kind: "refused", reason: "no-budget" };
    if (
      this.chargedMicroUsd + this.heldMicroUsd + quoteMicroUsd >
      this.monthlyMicroUsd
    )
      return { kind: "refused", reason: "month-used" };
    const leaseId = randomUUID();
    this.leases.set(leaseId, { quote: quoteMicroUsd, leaseMs });
    return { kind: "reserved", leaseId };
  }

  async settle(leaseId: string, cost: number | "unknown"): Promise<boolean> {
    if (!this.reachable) return false;
    const lease = this.leases.get(leaseId);
    if (!lease) return false;
    this.leases.delete(leaseId);
    this.chargedMicroUsd += cost === "unknown" ? lease.quote : cost;
    return true;
  }

  /** Leases past their time, charged their full quote as the ledger does. */
  expireAll(): void {
    this.chargedMicroUsd += this.heldMicroUsd;
    this.leases.clear();
  }

  async status(): Promise<SpendStatus | undefined> {
    if (!this.reachable) return undefined;
    const period = (key: string): SpendStatus["month"] => ({
      key,
      chargedMicroUsd: this.chargedMicroUsd,
      features: [],
    });
    const refusing =
      this.monthlyMicroUsd === undefined
        ? ("no-budget" as const)
        : this.chargedMicroUsd >= this.monthlyMicroUsd
          ? ("month-used" as const)
          : undefined;
    return {
      ...(this.monthlyMicroUsd !== undefined
        ? { budget: { monthlyMicroUsd: this.monthlyMicroUsd } }
        : {}),
      month: period("2026-09"),
      day: period("2026-09-10"),
      heldMicroUsd: this.heldMicroUsd,
      ...(refusing ? { refusing } : {}),
    };
  }

  async adopt(monthly: number, charged: number): Promise<boolean | undefined> {
    if (!this.reachable) return undefined;
    this.adopted.push({ monthly, charged });
    this.chargedMicroUsd += charged;
    if (this.monthlyMicroUsd !== undefined) return false;
    this.monthlyMicroUsd = monthly;
    return true;
  }
}

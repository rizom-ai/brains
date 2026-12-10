import { describe, expect, it } from "bun:test";
import { spendReserveContract } from "@brains/contracts";
import { busGuestSpend } from "../src/guest-spend";

describe("guest chat's view of the brain's budget over the bus", () => {
  it("refuses when nothing answers, and when asking fails", async () => {
    for (const spend of [
      busGuestSpend(async () => ({ status: "unavailable" as const })),
      busGuestSpend(async () => {
        throw new Error("bus down");
      }),
    ]) {
      expect(await spend.reserve(50_000, 60_000)).toEqual({
        kind: "refused",
        reason: "busy",
      });
      expect(await spend.settle("lease", 0)).toBe(false);
      expect(await spend.status()).toBeUndefined();
      expect(await spend.adopt(1_000_000, 0)).toBeUndefined();
    }
  });

  it("reserves as Public Ask, with the quote and hold it is given", async () => {
    const asked: unknown[] = [];
    const spend = busGuestSpend(async (contract, request) => {
      asked.push({ channel: contract.name, request });
      return {
        status: "answered" as const,
        data: contract.response.parse({ kind: "reserved", leaseId: "lease-1" }),
      };
    });
    expect(await spend.reserve(50_000, 180_000)).toEqual({
      kind: "reserved",
      leaseId: "lease-1",
    });
    expect(asked).toEqual([
      {
        channel: spendReserveContract.name,
        request: {
          feature: { id: "guest-chat", label: "Public Ask" },
          quoteMicroUsd: 50_000,
          leaseMs: 180_000,
        },
      },
    ]);
  });
});

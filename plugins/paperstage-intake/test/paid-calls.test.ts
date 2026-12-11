import { describe, expect, it } from "bun:test";
import { DRAW_LEASE_MS, busPaidCalls } from "../src/paid-calls";

describe("paid calls over the bus", () => {
  it("refuses as no budget on a brain without the public-spend plugin", async () => {
    const paid = busPaidCalls({
      request: async () => ({ status: "unavailable" }),
    });
    expect(await paid.reserve("piece")).toEqual({
      kind: "refused",
      reason: "no-budget",
    });
  });

  it("refuses as busy when the ledger fails to answer", async () => {
    const paid = busPaidCalls({
      request: async () => ({
        status: "failed",
        error: { code: "handler_failed", message: "down" },
      }),
    });
    expect(await paid.reserve("answer")).toEqual({
      kind: "refused",
      reason: "busy",
    });
  });
});

describe("how long a paid call's reservation is held", () => {
  it("holds a draw long enough for its queued job, and the rest for the default", async () => {
    const asked: unknown[] = [];
    const paid = busPaidCalls({
      request: async (_contract, request) => {
        asked.push(request);
        return { status: "unavailable" };
      },
    });
    await paid.reserve("piece");
    await paid.reserve("strip");
    await paid.reserve("redraw");
    await paid.reserve("outline");
    expect(asked).toMatchObject([
      { leaseMs: DRAW_LEASE_MS },
      { leaseMs: DRAW_LEASE_MS },
      {
        leaseMs: DRAW_LEASE_MS,
        feature: { id: "paperstage-draw" },
        quoteMicroUsd: 63_000,
      },
      {},
    ]);
    expect(asked[3]).not.toHaveProperty("leaseMs");
  });
});

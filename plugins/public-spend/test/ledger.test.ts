import { describe, expect, it } from "bun:test";
import { createMemoryRuntimeStateNamespace } from "@brains/plugins/test";
import { SpendLedger } from "../src/ledger";

const NOON = Date.parse("2026-12-10T12:00:00Z");
const DAY = 86_400_000;
const MICRO = 1_000_000;

const draw = { id: "paperstage-draw", label: "Drawing" } as const;
const chat = { id: "guest-chat", label: "Public Ask" } as const;

function setup(now = NOON): {
  ledger: (at?: () => number) => SpendLedger;
  clock: { now: number };
} {
  const state = createMemoryRuntimeStateNamespace();
  const clock = { now };
  return {
    ledger: (at = (): number => clock.now): SpendLedger =>
      new SpendLedger(state, at),
    clock,
  };
}

const usd = (amount: number): number => Math.round(amount * MICRO);

describe("a brain with no budget", () => {
  it("refuses every paid call until the owner sets one", async () => {
    const { ledger } = setup();
    expect(await ledger().reserve(draw, usd(0.055))).toEqual({
      kind: "refused",
      reason: "no-budget",
    });
    const status = await ledger().status();
    expect(status.budget).toBeUndefined();
    expect(status.refusing).toBe("no-budget");
  });
});

describe("the monthly budget", () => {
  it("lets calls in while the month has room, counting open reservations", async () => {
    const { ledger } = setup();
    expect(await ledger().setBudget({ monthlyUsd: 0.1 })).toBe(true);
    const first = await ledger().reserve(draw, usd(0.055));
    expect(first.kind).toBe("reserved");
    // The first quote is still held: a second one does not fit.
    expect(await ledger().reserve(chat, usd(0.055))).toEqual({
      kind: "refused",
      reason: "month-used",
    });
  });

  it("charges the measured cost and frees the rest of the quote", async () => {
    const { ledger } = setup();
    await ledger().setBudget({ monthlyUsd: 0.1 });
    const lease = await ledger().reserve(chat, usd(0.05));
    if (lease.kind !== "reserved") throw new Error("not reserved");
    expect(await ledger().settle(lease.leaseId, usd(0.01))).toBe(true);
    const status = await ledger().status();
    expect(status.month.chargedMicroUsd).toBe(usd(0.01));
    expect(status.month.features).toEqual([
      { id: "guest-chat", label: "Public Ask", chargedMicroUsd: usd(0.01) },
    ]);
    expect((await ledger().reserve(draw, usd(0.055))).kind).toBe("reserved");
  });

  it("charges the whole quote when the cost is unknown", async () => {
    const { ledger } = setup();
    await ledger().setBudget({ monthlyUsd: 1 });
    const lease = await ledger().reserve(chat, usd(0.05));
    if (lease.kind !== "reserved") throw new Error("not reserved");
    await ledger().settle(lease.leaseId, "unknown");
    expect((await ledger().status()).month.chargedMicroUsd).toBe(usd(0.05));
  });

  it("frees a reservation whose call was never made", async () => {
    const { ledger } = setup();
    await ledger().setBudget({ monthlyUsd: 0.06 });
    const lease = await ledger().reserve(draw, usd(0.055));
    if (lease.kind !== "reserved") throw new Error("not reserved");
    await ledger().settle(lease.leaseId, 0);
    expect((await ledger().status()).month.chargedMicroUsd).toBe(0);
    expect((await ledger().reserve(draw, usd(0.055))).kind).toBe("reserved");
  });

  it("charges the whole quote of a reservation nobody settled, once it is overdue", async () => {
    const { ledger, clock } = setup();
    await ledger().setBudget({ monthlyUsd: 1 });
    const lease = await ledger().reserve(draw, usd(0.055), 60_000);
    if (lease.kind !== "reserved") throw new Error("not reserved");
    clock.now += 60_000;
    const status = await ledger().status();
    expect(status.month.chargedMicroUsd).toBe(usd(0.055));
    expect(status.heldMicroUsd).toBe(0);
    // A settle that arrives late changes nothing.
    expect(await ledger().settle(lease.leaseId, usd(0.001))).toBe(false);
    expect((await ledger().status()).month.chargedMicroUsd).toBe(usd(0.055));
  });

  it("starts over on the first of the month, UTC", async () => {
    const { ledger, clock } = setup(Date.parse("2026-12-31T23:00:00Z"));
    await ledger().setBudget({ monthlyUsd: 0.06 });
    const lease = await ledger().reserve(draw, usd(0.055));
    if (lease.kind !== "reserved") throw new Error("not reserved");
    await ledger().settle(lease.leaseId, usd(0.055));
    expect((await ledger().reserve(draw, usd(0.055))).kind).toBe("refused");
    clock.now = Date.parse("2027-01-01T00:00:00Z");
    expect((await ledger().reserve(draw, usd(0.055))).kind).toBe("reserved");
  });

  it("is shared by every process and kept across a restart", async () => {
    const { ledger } = setup();
    await ledger().setBudget({ monthlyUsd: 0.11 });
    const one = ledger();
    const two = ledger();
    expect((await one.reserve(draw, usd(0.055))).kind).toBe("reserved");
    expect((await two.reserve(draw, usd(0.055))).kind).toBe("reserved");
    expect((await ledger().reserve(draw, usd(0.055))).kind).toBe("refused");
  });

  it("keeps the month's charge when the owner changes the budget", async () => {
    const { ledger } = setup();
    await ledger().setBudget({ monthlyUsd: 1 });
    const lease = await ledger().reserve(draw, usd(0.5));
    if (lease.kind !== "reserved") throw new Error("not reserved");
    await ledger().settle(lease.leaseId, usd(0.5));
    await ledger().setBudget({ monthlyUsd: 2 });
    const status = await ledger().status();
    expect(status.budget).toEqual({ monthlyMicroUsd: usd(2) });
    expect(status.month.chargedMicroUsd).toBe(usd(0.5));
  });

  it("refuses a budget it cannot hold safely", async () => {
    const { ledger } = setup();
    expect(await ledger().setBudget({ monthlyUsd: 0 })).toBe(false);
    expect(await ledger().setBudget({ monthlyUsd: 10_001 })).toBe(false);
    expect(await ledger().setBudget({ monthlyUsd: 10, dailyUsd: 11 })).toBe(
      false,
    );
    expect((await ledger().status()).budget).toBeUndefined();
  });
});

describe("the optional daily ceiling", () => {
  it("refuses once the day is used, though the month has room, and starts over the next day", async () => {
    const { ledger, clock } = setup();
    await ledger().setBudget({ monthlyUsd: 10, dailyUsd: 0.1 });
    const lease = await ledger().reserve(draw, usd(0.1));
    if (lease.kind !== "reserved") throw new Error("not reserved");
    await ledger().settle(lease.leaseId, usd(0.1));
    expect(await ledger().reserve(draw, usd(0.055))).toEqual({
      kind: "refused",
      reason: "day-used",
    });
    expect((await ledger().status()).refusing).toBe("day-used");
    clock.now += DAY;
    expect((await ledger().reserve(draw, usd(0.055))).kind).toBe("reserved");
  });

  it("is gone when the owner sets a budget without one", async () => {
    const { ledger } = setup();
    await ledger().setBudget({ monthlyUsd: 10, dailyUsd: 0.05 });
    expect((await ledger().reserve(draw, usd(0.055))).kind).toBe("refused");
    await ledger().setBudget({ monthlyUsd: 10 });
    expect((await ledger().reserve(draw, usd(0.055))).kind).toBe("reserved");
  });
});

describe("adopting a budget set before the ledger", () => {
  it("takes the budget when none is set, and carries the month's charge under its feature", async () => {
    const { ledger } = setup();
    expect(await ledger().adoptBudget(chat, usd(20), usd(1.5))).toBe(true);
    const status = await ledger().status();
    expect(status.budget).toEqual({ monthlyMicroUsd: usd(20) });
    expect(status.month.chargedMicroUsd).toBe(usd(1.5));
    expect(status.month.features).toEqual([
      { id: "guest-chat", label: "Public Ask", chargedMicroUsd: usd(1.5) },
    ]);
  });

  it("keeps a budget the owner already set, and still carries the charge", async () => {
    const { ledger } = setup();
    await ledger().setBudget({ monthlyUsd: 5 });
    expect(await ledger().adoptBudget(chat, usd(20), usd(1))).toBe(false);
    const status = await ledger().status();
    expect(status.budget).toEqual({ monthlyMicroUsd: usd(5) });
    expect(status.month.chargedMicroUsd).toBe(usd(1));
  });
});

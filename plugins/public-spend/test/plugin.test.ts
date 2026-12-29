import { describe, expect, it } from "bun:test";
import {
  spendAdoptBudgetContract,
  spendReservationSchema,
  spendReserveContract,
  spendSettleContract,
  spendSettledChannel,
  spendStatusContract,
  capacityReportContract,
} from "@brains/contracts";
import { createPluginHarness } from "@brains/plugins/test";
import publicSpendPackage, { SpendLedger } from "../src";
import { publicSpendPlugin } from "./public-spend-plugin";
import { spendingWidget } from "../src/studio";

const feature = { id: "paperstage-draw", label: "Drawing" };

describe("public spend", () => {
  it("default-exports its service package definition", () => {
    expect(publicSpendPackage).toMatchObject({
      kind: "rizom-plugin-package",
      family: "service",
      id: "public-spend",
    });
  });

  it("reports its budget for the capacity report in the web process only", async () => {
    const harness = createPluginHarness();
    await harness.installPlugin(publicSpendPlugin());
    expect(await harness.sendMessage(capacityReportContract.name, {})).toEqual([
      expect.objectContaining({ limit: "monthly budget", value: 0, used: 0 }),
    ]);
    const worker = createPluginHarness();
    await publicSpendPlugin().register(worker.getMockShell(), {
      executionOnly: true,
    });
    expect(
      worker
        .getMockShell()
        .getMessageBus()
        .getHandlerCount(capacityReportContract.name),
    ).toBe(0);
  });

  it("explains why spending needs attention instead of flagging a dollar amount", async () => {
    const ledger = new SpendLedger(
      createPluginHarness().getMockShell().getRuntimeState(),
    );
    const data = await ledger.status();
    expect(spendingWidget.digest?.({ data })).toEqual({
      items: [{ label: "Guest AI off", value: "No budget set" }],
      attention: 0,
    });
    for (const [refusing, value] of [
      ["month-used", "Monthly budget reached"],
      ["day-used", "Daily ceiling reached"],
    ] as const) {
      expect(spendingWidget.digest?.({ data: { ...data, refusing } })).toEqual({
        items: [{ label: "Guest AI paused", value, tone: "warn" }],
        attention: 1,
      });
    }
    await ledger.setBudget({ monthlyUsd: 1 });
    expect(spendingWidget.digest?.({ data: await ledger.status() })).toEqual({
      items: [{ label: "This month", value: "$0.00" }],
      attention: 0,
    });
  });

  it("says that without a budget public chat is refused too", async () => {
    const data = await new SpendLedger(
      createPluginHarness().getMockShell().getRuntimeState(),
    ).status();
    const view = spendingWidget.view({ data });
    expect(JSON.stringify(view)).toContain(
      "Set a budget to turn on drawing, public Ask and public chat.",
    );
  });

  it("refuses over the bus while no budget is set", async () => {
    const harness = createPluginHarness();
    await harness.installPlugin(publicSpendPlugin());
    expect(
      await harness.sendMessage(spendReserveContract.name, {
        feature,
        quoteMicroUsd: 55_000,
      }),
    ).toEqual({ kind: "refused", reason: "no-budget" });
    expect(
      await harness.sendMessage(spendStatusContract.name, {}),
    ).toMatchObject({ refusing: "no-budget" });
  });

  it("reserves and settles over the bus in a worker-only process, against the brain's one ledger", async () => {
    const harness = createPluginHarness();
    await publicSpendPlugin().register(harness.getMockShell(), {
      executionOnly: true,
    });
    // The owner set the budget from Studio, in the web process.
    await new SpendLedger(harness.getMockShell().getRuntimeState()).setBudget({
      monthlyUsd: 1,
    });
    const reserved = await harness.sendMessage(spendReserveContract.name, {
      feature,
      quoteMicroUsd: 55_000,
    });
    const parsed = spendReservationSchema.parse(reserved);
    if (parsed.kind !== "reserved") throw new Error("not reserved");
    const leaseId = parsed.leaseId;
    expect(
      await harness.sendMessage(spendSettleContract.name, {
        leaseId,
        cost: 53_000,
      }),
    ).toEqual({ settled: true });
    expect(
      await harness.sendMessage(spendStatusContract.name, {}),
    ).toMatchObject({
      month: {
        chargedMicroUsd: 53_000,
        features: [
          { id: "paperstage-draw", label: "Drawing", chargedMicroUsd: 53_000 },
        ],
      },
    });
  });

  it("settles a lease announced on the settled channel, in a worker-only process", async () => {
    const harness = createPluginHarness();
    await publicSpendPlugin().register(harness.getMockShell(), {
      executionOnly: true,
    });
    await new SpendLedger(harness.getMockShell().getRuntimeState()).setBudget({
      monthlyUsd: 1,
    });
    const parsed = spendReservationSchema.parse(
      await harness.sendMessage(spendReserveContract.name, {
        feature,
        quoteMicroUsd: 55_000,
      }),
    );
    if (parsed.kind !== "reserved") throw new Error("not reserved");
    // A draw job announces what the drawing cost.
    await harness.sendMessage(
      spendSettledChannel.name,
      { leaseId: parsed.leaseId, cost: 53_530 },
      "paperstage",
      true,
    );
    expect(
      await harness.sendMessage(spendStatusContract.name, {}),
    ).toMatchObject({ month: { chargedMicroUsd: 53_530 }, heldMicroUsd: 0 });
  });
});

describe("adopting a budget over the bus", () => {
  it("sets the brain's budget once and carries the charge", async () => {
    const harness = createPluginHarness();
    await harness.installPlugin(publicSpendPlugin());
    expect(
      await harness.sendMessage(spendAdoptBudgetContract.name, {
        feature: { id: "guest-chat", label: "Public Ask" },
        monthlyMicroUsd: 20_000_000,
        chargedMicroUsd: 400_000,
      }),
    ).toEqual({ adopted: true });
    expect(
      await harness.sendMessage(spendStatusContract.name, {}),
    ).toMatchObject({
      budget: { monthlyMicroUsd: 20_000_000 },
      month: { chargedMicroUsd: 400_000 },
    });
  });
});

describe("the agent's spending tools", () => {
  const admin = {
    interfaceType: "mcp",
    actor: { kind: "user", userId: "owner" },
    userPermissionLevel: "admin",
  } as const;

  it("offers the owner the budget as a read and an action", async () => {
    const harness = createPluginHarness();
    const capabilities = await harness.installPlugin(publicSpendPlugin());
    expect(
      capabilities.tools.map(({ name, visibility }) => ({ name, visibility })),
    ).toEqual([
      { name: "public-spend_status", visibility: "admin" },
      { name: "public-spend_act", visibility: "admin" },
    ]);
    expect(
      await harness.executeTool("public-spend_status", {}, admin),
    ).toMatchObject({ success: true, data: { refusing: "no-budget" } });
  });

  it("asks before it sets the budget, naming what it will do", async () => {
    const harness = createPluginHarness();
    await harness.installPlugin(publicSpendPlugin());
    expect(
      await harness.executeTool(
        "public-spend_act",
        {
          action: "set-budget",
          items: [{ monthlyUsd: 5, dailyUsd: 1 }],
        },
        admin,
      ),
    ).toMatchObject({
      needsConfirmation: true,
      summary: expect.stringContaining(
        "to $5.00 a month with a daily ceiling of $1.00?",
      ),
    });
    expect(
      await harness.executeTool("public-spend_status", {}, admin),
    ).toMatchObject({ data: { refusing: "no-budget" } });
  });
});

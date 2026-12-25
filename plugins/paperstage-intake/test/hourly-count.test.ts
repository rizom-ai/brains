import { expect, it } from "bun:test";
import { createMemoryRuntimeStateNamespace } from "@brains/plugins/test";
import { z } from "@brains/utils/zod";
import { HourlyCount } from "../src/visitors";

const ledgerSchema = z.looseObject({
  askers: z.record(z.string(), z.number()),
});

it("keeps no more askers than it has room for, and forgets the least busy first", async () => {
  const state = createMemoryRuntimeStateNamespace();
  const hours = new HourlyCount(
    state,
    "test-hours",
    { perAskerPerHour: 3 },
    () => 1_000,
  );
  const busy = "203.0.113.1";
  for (let ask = 0; ask < 3; ask += 1)
    expect(await hours.count(busy)).toBe("allowed");

  for (let asker = 0; asker < 2_100; asker += 1)
    expect(await hours.count(`asker-${asker}`)).toBe("allowed");

  const kept = await state
    .scoped({ namespace: "test-hours", schema: ledgerSchema })
    .get("ledger");
  expect(Object.keys(kept?.askers ?? {})).toHaveLength(2_000);
  // An asker whose hour is used stays refused, however many come after.
  expect(await hours.count(busy)).toBe("rate-limited");
  // The newest is still counted.
  await hours.count("asker-2099");
  await hours.count("asker-2099");
  expect(await hours.count("asker-2099")).toBe("rate-limited");
});

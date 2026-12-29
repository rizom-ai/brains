import { expect, it } from "bun:test";
import { createMemoryRuntimeStateNamespace } from "@brains/plugins/test";
import { sha256Hex } from "@brains/utils/hash";
import { z } from "@brains/utils/zod";
import { HourlyCount } from "../src/visitors";

const ledgerSchema = z.object({
  revision: z.number(),
  hourStart: z.number(),
  askers: z.record(z.string(), z.number()),
});

it("keeps no more askers than it has room for, and forgets the least busy first", async () => {
  const state = createMemoryRuntimeStateNamespace();
  const ledger = state.scoped({
    namespace: "test-hours",
    schema: ledgerSchema,
  });
  const busy = "203.0.113.1";
  // A full hour: one asker who used it up, and 1,999 who asked once.
  await ledger.set("ledger", {
    revision: 1,
    hourStart: 1_000,
    askers: Object.fromEntries([
      [sha256Hex(busy), 3],
      ...Array.from({ length: 1_999 }, (_, asker) => [
        sha256Hex(`asker-${asker}`),
        1,
      ]),
    ]),
  });
  const hours = new HourlyCount(
    state,
    "test-hours",
    { perAskerPerHour: 3 },
    () => 1_000,
  );

  for (const asker of ["new-1", "new-2", "new-3"])
    expect(await hours.count(asker)).toBe("allowed");

  const kept = await ledger.get("ledger");
  expect(Object.keys(kept?.askers ?? {})).toHaveLength(2_000);
  // An asker whose hour is used stays refused, however many come after.
  expect(await hours.count(busy)).toBe("rate-limited");
  // The newest is still counted.
  await hours.count("new-3");
  await hours.count("new-3");
  expect(await hours.count("new-3")).toBe("rate-limited");
});

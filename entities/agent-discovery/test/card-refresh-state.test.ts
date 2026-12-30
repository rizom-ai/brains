import { describe, expect, it } from "bun:test";
import { createMemoryRuntimeStateNamespace } from "@brains/plugins/test";
import {
  cardRefreshStore,
  cardState,
  recordApplied,
  recordFailure,
  recordUnavailable,
  type CardRefreshStore,
} from "../src/lib/card-refresh-state";

const AGENT = "peer.example";
const NOW = "2026-05-01T00:00:00.000Z";
const LATER = "2026-05-02T00:00:00.000Z";

function store(): CardRefreshStore {
  return cardRefreshStore({
    runtimeState: createMemoryRuntimeStateNamespace(),
  });
}

async function failed(records: CardRefreshStore, times: number): Promise<void> {
  await Array.from({ length: times }).reduce<Promise<void>>(
    (before) =>
      before.then(() => recordFailure(records, AGENT, "Timed out", NOW)),
    Promise.resolve(),
  );
}

describe("the record of an agent's card", () => {
  it("fails twice and is unavailable at the third failure, since then", async () => {
    const records = store();
    await recordApplied(records, AGENT, "cid-1", NOW);
    await failed(records, 2);
    const failing = (await records.get(AGENT)) ?? {};
    expect(cardState(failing, NOW)).toBe("failing");
    expect(failing.cid).toBe("cid-1");

    await failed(records, 1);
    await recordFailure(records, AGENT, "Timed out again", LATER);

    expect(await records.get(AGENT)).toEqual({
      cid: "cid-1",
      lastError: "Timed out again",
      failureCount: 4,
      unavailableAt: NOW,
    });
  });

  it("stays unavailable when a deleted card cannot be read either", async () => {
    const records = store();
    await recordUnavailable(records, AGENT, {
      observedAt: NOW,
      error: "Deleted",
      staleAfter: LATER,
    });
    await recordFailure(records, AGENT, "Timed out", NOW);

    const record = (await records.get(AGENT)) ?? {};
    expect(record).toEqual({
      lastError: "Timed out",
      failureCount: 1,
      unavailableAt: NOW,
      staleAfter: LATER,
    });
    expect(cardState(record, NOW)).toBe("unavailable");
    expect(cardState(record, LATER)).toBe("stale");
  });

  it("is fresh again once a card is applied, whatever it was", async () => {
    const records = store();
    await recordUnavailable(records, AGENT, {
      observedAt: NOW,
      error: "Deleted",
      staleAfter: NOW,
    });

    await recordApplied(records, AGENT, "cid-2", LATER);

    const record = (await records.get(AGENT)) ?? {};
    expect(record).toEqual({ cid: "cid-2" });
    expect(cardState(record, LATER)).toBe("fresh");
  });
});

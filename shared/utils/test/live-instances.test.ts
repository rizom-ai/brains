import { describe, expect, it } from "bun:test";
import { INSTANCE_STALE_MS, otherLiveInstances } from "../src/live-instances";

function records(beats: Record<string, number>): {
  kept: Map<string, { beatAt: number }>;
  store: Parameters<typeof otherLiveInstances<{ beatAt: number }>>[0];
} {
  const kept = new Map(
    Object.entries(beats).map(([key, beatAt]) => [key, { beatAt }]),
  );
  return {
    kept,
    store: {
      list: async ({
        keyPrefix,
      }): Promise<{ key: string; value: { beatAt: number } }[]> =>
        [...kept]
          .filter(([key]) => key.startsWith(keyPrefix))
          .map(([key, value]) => ({ key, value })),
      delete: async (key): Promise<boolean> => kept.delete(key),
    },
  };
}

describe("otherLiveInstances", () => {
  it("finds the others that said lately that they run, and forgets the rest", async () => {
    const now = INSTANCE_STALE_MS * 2;
    const { kept, store } = records({
      "bot/own": 0,
      "bot/running": now - INSTANCE_STALE_MS,
      "bot/gone": now - INSTANCE_STALE_MS - 1,
      "other/gone": 0,
    });

    const others = await otherLiveInstances(store, {
      ownKey: "bot/own",
      keyPrefix: "bot/",
      now,
    });

    expect(others.map(({ key }) => key)).toEqual(["bot/running"]);
    // Its own record is its own to renew, however old it is.
    expect([...kept.keys()]).toEqual(["bot/own", "bot/running", "other/gone"]);
  });
});

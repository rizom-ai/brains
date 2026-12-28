import { expect, it } from "bun:test";
import { RoomVault } from "../src/room-vault";
import { reviewHistory } from "../src/project-review-history";

it("keeps comparisons private and draft revisions bound to the unchanged sources, opportunity, thread and owner", async () => {
  const rows = new Map<string, string>();
  const vault = new RoomVault(
    {
      get: async (k): Promise<string | null> => rows.get(k) ?? null,
      setIfNotExists: async (k, v): Promise<boolean> => {
        if (rows.has(k)) return false;
        rows.set(k, v);
        return true;
      },
      compareAndSet: async (k, t, v): Promise<boolean> => {
        if (rows.get(k) !== t) return false;
        rows.set(k, v);
        return true;
      },
    },
    {
      seal: (v, k): string => btoa(k + v),
      open: (v, k = ""): string => atob(v).slice(k.length),
    },
  );
  const identity = {
    userId: "u",
    personId: "a",
    project: "work",
    conversationId: "thread",
  };
  const versions = { a: "v1", b: "v1" };
  const first = await reviewHistory(vault, identity, versions, 100);
  expect(first.changes).toBeNull();
  const section = {
    requirement: "Budget",
    state: "supported" as const,
    draft: "private words",
  };
  await first.save({ opportunity: "call", sections: [section] });
  expect(JSON.stringify([...rows])).not.toContain("private words");
  const next = await reviewHistory(vault, identity, versions, 101);
  expect(next.revise("call")).toEqual([section]);
  expect(() => next.revise("other")).toThrow();
  const changed = await reviewHistory(
    vault,
    { ...identity, conversationId: "new" },
    { a: "v2", c: "v1" },
    102,
  );
  expect(changed.changes).toEqual({
    updated: 1,
    newlyVisible: 1,
    noLongerVisible: 1,
  });
  expect(() => changed.revise("call")).toThrow();
  for (const patch of [
    { userId: "someone" },
    { personId: "someone" },
    { project: "elsewhere" },
    { conversationId: "different" },
  ]) {
    const other = await reviewHistory(
      vault,
      { ...identity, ...patch },
      versions,
      103,
    );
    expect(() => other.revise("call")).toThrow();
  }
  const lost = await reviewHistory(vault, identity, { a: "v1" }, 104);
  expect(() => lost.revise("call")).toThrow();
  await next.save({
    opportunity: "call",
    sections: [{ ...section, draft: "new words" }],
  });
  await expect(changed.save()).rejects.toThrow();
  const expired = await reviewHistory(vault, identity, versions, 100000000);
  expect(expired.changes).toBeNull();
  expect(() => expired.revise("call")).toThrow();
});

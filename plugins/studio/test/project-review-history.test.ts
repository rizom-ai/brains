import { expect, it } from "bun:test";
import { sha256Hex } from "@brains/utils/hash";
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
    note: "",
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
  // Another review finished first: its record stands.
  expect(await changed.save()).toBe(false);
  // Yet a draft someone waited for is kept, beside what the other one left.
  const busy = { ...identity, project: "busy" };
  const [mine, theirs] = await Promise.all([
    reviewHistory(vault, busy, versions, 104),
    reviewHistory(vault, identity, versions, 104),
  ]);
  expect(await theirs.save()).toBe(true);
  expect(await mine.save({ opportunity: "call", sections: [section] })).toBe(
    true,
  );
  expect(
    (await reviewHistory(vault, busy, versions, 105)).revise("call"),
  ).toEqual([section]);
  expect((await reviewHistory(vault, identity, versions, 105)).changes).toEqual(
    { updated: 0, newlyVisible: 0, noLongerVisible: 0 },
  );
  const baseline = await reviewHistory(vault, identity, versions, 106);
  const target = "opportunity:call";
  await baseline.save(undefined, { target, sections: [section] });
  const refreshed = await reviewHistory(vault, identity, { a: "v2" }, 107);
  const gap = { ...section, state: "gap" as const };
  expect(refreshed.transitions(target, [gap])).toEqual([
    { requirement: "Budget", from: "supported", to: "gap" },
  ]);
  expect(refreshed.transitions("event:call", [gap])).toBeNull();
  expect(
    (
      await reviewHistory(
        vault,
        { ...identity, conversationId: "other" },
        versions,
        108,
      )
    ).transitions(target, [gap]),
  ).toBeNull();
  expect(await refreshed.save(undefined, { target, sections: [gap] })).toBe(
    true,
  );
  expect(
    await baseline.save({ opportunity: "call", sections: [section] }),
  ).toBe(false);
  const compare = await reviewHistory(vault, identity, versions, 109);
  await compare.save(undefined, {
    target,
    sections: [{ ...section, dependencies: ["a"] }],
  });
  const changedPrice = await reviewHistory(
    vault,
    identity,
    { ...versions, a: "v3" },
    110,
  );
  expect(
    changedPrice.transitions(target, [{ ...section, dependencies: ["a"] }]),
  ).toEqual([
    {
      requirement: "Budget",
      from: "supported",
      to: "supported",
      evidenceChanged: true,
    },
  ]);
  const expired = await reviewHistory(vault, identity, versions, 100000000);
  expect(expired.changes).toBeNull();
  expect(() => expired.revise("call")).toThrow();
});

it("starts afresh from a history that no longer opens", async () => {
  const rows = new Map<string, string>();
  const vault = new RoomVault(
    {
      get: async (k): Promise<string | null> => rows.get(k) ?? null,
      setIfNotExists: async (): Promise<boolean> => false,
      compareAndSet: async (k, t, v): Promise<boolean> => {
        if (rows.get(k) !== t) return false;
        rows.set(k, v);
        return true;
      },
    },
    { seal: (v): string => v, open: (v): string => v },
  );
  const read = (now: number): ReturnType<typeof reviewHistory> =>
    reviewHistory(
      vault,
      { userId: "u", personId: "a", project: "work", conversationId: "thread" },
      { a: "v1" },
      now,
    );
  const key = `reviews:${sha256Hex(JSON.stringify(["a", "u"]))}`;
  for (const stored of ["sealed with another key", '[{"project":"older"}]']) {
    rows.set(key, stored);
    const review = await read(100);
    expect(review.changes).toBeNull();
    expect(await review.save()).toBe(true);
    expect((await read(101)).changes).toMatchObject({ updated: 0 });
  }
});

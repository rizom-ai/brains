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
  await first.save({ draft: { opportunity: "call", sections: [section] } });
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
    draft: {
      opportunity: "call",
      sections: [{ ...section, draft: "new words" }],
    },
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
  expect(
    await mine.save({ draft: { opportunity: "call", sections: [section] } }),
  ).toBe(true);
  expect(
    (await reviewHistory(vault, busy, versions, 105)).revise("call"),
  ).toEqual([section]);
  expect((await reviewHistory(vault, identity, versions, 105)).changes).toEqual(
    { updated: 0, newlyVisible: 0, noLongerVisible: 0 },
  );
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

function memoryVault(): RoomVault {
  const rows = new Map<string, string>();
  return new RoomVault(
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
}
const asker = {
  userId: "u",
  personId: "a",
  project: "work",
  conversationId: "thread",
};
const judged = (
  requirement: string,
  state: "gap" | "supported",
  ...dependencies: string[]
): {
  requirement: string;
  state: "gap" | "supported";
  draft: string;
  note: string;
  dependencies: string[];
} => ({ requirement, state, draft: "", note: "", dependencies });

it("tells a change in the records from another reading of the same ones", async () => {
  const vault = memoryVault();
  const versions = { call: "v1", a: "v1", b: "v1" };
  const at = (
    now: number,
    records: Record<string, string>,
    who = asker,
  ): ReturnType<typeof reviewHistory> =>
    reviewHistory(vault, who, records, now);
  const key = "call";
  const first = await at(1, versions);
  expect(first.compare({ key, sections: [] })).toBeNull();
  await first.save({
    assessment: {
      key,
      sections: [judged("Budget", "supported", "a"), judged("Permit", "gap")],
    },
  });

  // The same records: quoting others, or judging otherwise, is no news.
  const same = await at(2, versions);
  expect(
    same.compare({
      key,
      sections: [
        judged("Budget", "supported", "a", "b"),
        judged("Permit", "gap", "b"),
      ],
    }),
  ).toEqual({ transitions: [], rejudged: [] });
  expect(
    same.compare({ key, sections: [judged("Budget", "gap", "b")] }),
  ).toEqual({
    transitions: [],
    rejudged: [{ requirement: "Budget", from: "supported", to: "gap" }],
  });
  expect(same.previously(key)).toEqual(["supported", "gap"]);

  // One changed, one new, one gone.
  const changed = { requirement: "Budget", from: "supported", to: "supported" };
  expect(
    (await at(3, { ...versions, a: "v2" })).compare({
      key,
      sections: [judged("Budget", "supported", "a"), judged("Permit", "gap")],
    }),
  ).toEqual({ transitions: [changed], rejudged: [] });
  expect(
    (await at(3, { ...versions, c: "v1" })).compare({
      key,
      sections: [judged("Permit", "supported", "c")],
    })?.transitions,
  ).toEqual([{ requirement: "Permit", from: "gap", to: "supported" }]);
  expect(
    (await at(3, { call: "v1", b: "v1" })).compare({
      key,
      sections: [judged("Budget", "gap")],
    })?.transitions,
  ).toEqual([{ requirement: "Budget", from: "supported", to: "gap" }]);

  // Other wording may ask for other things: nothing is carried over.
  expect((await at(3, { ...versions, call: "v2" })).previously(key)).toBe(
    undefined,
  );
  const elsewhere = await at(3, versions, { ...asker, conversationId: "x" });
  expect(elsewhere.compare({ key, sections: [] })).toBeNull();
  expect(elsewhere.previously(key)).toBeUndefined();
});

it("keeps an assessment and a draft that finish beside another review", async () => {
  const vault = memoryVault();
  const versions = { call: "v1", a: "v1" };
  const open = (project = "work"): ReturnType<typeof reviewHistory> =>
    reviewHistory(vault, { ...asker, project }, versions, 1);
  const assessment = { key: "call", sections: [judged("Budget", "gap", "a")] };
  const draft = {
    opportunity: "call",
    sections: [{ ...judged("Budget", "gap"), draft: "Words" }],
  };
  const [other, assessing, drafting] = await Promise.all([
    open("other"),
    open(),
    open(),
  ]);
  expect(await other.save({ assessment })).toBe(true);
  expect(await assessing.save({ assessment })).toBe(true);
  expect(await drafting.save({ draft })).toBe(true);

  const both = await open();
  expect(both.previously("call")).toEqual(["gap"]);
  expect(both.revise("call")).toMatchObject([{ draft: "Words" }]);
  expect((await open("other")).previously("call")).toEqual(["gap"]);

  // Each target in each conversation keeps its own last check.
  const grant = { key: "grant", sections: [judged("Permit", "supported")] };
  await (await open()).save({ assessment: grant });
  const chat = await reviewHistory(
    vault,
    { ...asker, conversationId: "second" },
    versions,
    2,
  );
  await chat.save({ assessment: { ...assessment, sections: [] } });
  const kept = await open();
  expect(kept.compare(assessment)).toEqual({ transitions: [], rejudged: [] });
  expect(kept.compare(grant)).toEqual({ transitions: [], rejudged: [] });

  // Two rewordings of one draft: the second would undo the first.
  const [one, two] = await Promise.all([open(), open()]);
  const reworded = { ...draft, reworded: true };
  expect(await one.save({ draft: { ...reworded, sections: [] } })).toBe(true);
  expect(await two.save({ draft: reworded })).toBe(false);
});

import { describe, expect, it } from "bun:test";
import type { ShelfPlan } from "../src/redraw";
import { shelfDrawingTools } from "../src/shelf-tools";

const PLAN: ShelfPlan = {
  pieces: 2,
  existing: 1,
  missing: [
    { from: "org-tree", family: "flat" },
    { from: "pit-bin", family: "cut-paper" },
    { from: "pit-bin", family: "flat" },
  ],
  estimatedMicroUsd: 189_000,
};

function tools(plan: ShelfPlan = PLAN): {
  check: ReturnType<typeof shelfDrawingTools>[0];
  draw: ReturnType<typeof shelfDrawingTools>[1];
  queued: ShelfPlan[];
} {
  const queued: ShelfPlan[] = [];
  const [check, draw] = shelfDrawingTools({
    shelfPlan: async () => plan,
    queueShelf: async (planned) => {
      queued.push(planned);
      return planned.missing.length;
    },
  });
  return { check, draw, queued };
}

const signal = new AbortController().signal;

describe("the shelves' drawings, for the owner", () => {
  it("are checked without drawing anything: how many are missing and what they would cost", async () => {
    const { check, queued } = tools();
    expect(check.permission).toBe("admin");
    expect(check.confirmation).toBeUndefined();
    expect(await check.execute({ input: {}, signal })).toEqual({
      pieces: 2,
      existing: 1,
      missing: 3,
      estimatedUsd: 0.19,
    });
    expect(queued).toEqual([]);
  });

  it("are drawn only once the owner confirms the count they checked, and its cost", async () => {
    const { draw, queued } = tools();
    expect(draw.permission).toBe("admin");
    const confirmation = draw.confirmation;
    expect(typeof confirmation).toBe("function");
    if (typeof confirmation !== "function") return;
    expect(confirmation({ count: 3 })).toBe(
      "Draw 3 shelf pictures in the families they lack, about $0.19 on the brain's image key.",
    );

    expect(await draw.execute({ input: { count: 3 }, signal })).toEqual({
      queued: 3,
    });
    expect(queued).toEqual([PLAN]);
  });

  it("refuses a count that no longer matches the shelves", async () => {
    const { draw, queued } = tools();
    await expect(
      Promise.resolve(draw.execute({ input: { count: 5 }, signal })),
    ).rejects.toThrow("3 drawings are missing now");
    expect(queued).toEqual([]);
  });
});

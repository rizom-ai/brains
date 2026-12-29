import { describe, expect, it } from "bun:test";
import { addRepairs, eachType, repairEach } from "../src/entity-maintenance";

describe("startup repair helpers", () => {
  it("repairs records one at a time and counts the ones that refuse", async () => {
    const seen: string[] = [];
    const failed: string[] = [];
    const result = await repairEach(
      ["a", "b", "c"],
      async (id) => {
        seen.push(`start ${id}`);
        await Bun.sleep(1);
        if (id === "b") throw new Error("refused");
        seen.push(`end ${id}`);
      },
      (id) => failed.push(id),
    );
    expect(result).toEqual({ changed: 2, skipped: 1 });
    expect(failed).toEqual(["b"]);
    // Never concurrently: each repair settles before the next starts.
    expect(seen).toEqual(["start a", "end a", "start b", "start c", "end c"]);
  });

  it("runs each type in order and folds the results", async () => {
    const order: string[] = [];
    const total = await eachType(
      ["x", "y"],
      async (type) => {
        order.push(type);
        return type === "x"
          ? { changed: 1, skipped: 0 }
          : { changed: 2, skipped: 3 };
      },
      addRepairs,
      { changed: 0, skipped: 0 },
    );
    expect(total).toEqual({ changed: 3, skipped: 3 });
    expect(order).toEqual(["x", "y"]);
    expect(
      await repairEach(
        [],
        async () => {},
        () => {},
      ),
    ).toEqual({
      changed: 0,
      skipped: 0,
    });
  });
});

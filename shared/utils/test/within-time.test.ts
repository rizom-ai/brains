import { describe, expect, it } from "bun:test";
import { deferred } from "../src/deferred";
import { withinTime } from "../src/within-time";

describe("withinTime", () => {
  it("is what the call comes to when it settles in time", async () => {
    expect(await withinTime(1_000, async () => "answer")).toBe("answer");
  });

  it("is nothing when the call fails", async () => {
    expect(
      await withinTime(1_000, async () => {
        throw new Error("down");
      }),
    ).toBeUndefined();
  });

  it("is nothing once the time is up, without waiting for the call", async () => {
    const slow = deferred<string>();
    const started = Date.now();
    expect(await withinTime(20, () => slow.promise)).toBeUndefined();
    expect(Date.now() - started).toBeLessThan(1_000);
    slow.resolve("late");
  });
});

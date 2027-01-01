import { describe, expect, it, jest } from "bun:test";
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

  it("is nothing when the call throws before returning a promise", async () => {
    const answer = await withinTime(1_000, () => {
      throw new Error("down");
    });
    expect(answer).toBeUndefined();
  });

  it("is nothing once the time is up, without waiting for the call", async () => {
    jest.useFakeTimers();
    try {
      const slow = deferred<string>();
      const answer = withinTime(20, () => slow.promise);
      jest.advanceTimersByTime(20);
      expect(await answer).toBeUndefined();
      slow.reject(new Error("late failure"));
    } finally {
      jest.useRealTimers();
    }
  });
});

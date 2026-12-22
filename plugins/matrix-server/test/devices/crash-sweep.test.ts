import { describe, expect, it } from "bun:test";
import { sweepHistory, sweepInUse, sweepSetUp } from "./crash-sweep";

// Some of the places a crash can hit; the script tries them all.
describe("a device whose process is killed", () => {
  it("finishes setting up when it starts again", async () => {
    const { crashes, failures } = await sweepSetUp({ first: 2, step: 5 });
    expect(failures).toEqual([]);
    expect(crashes).toBeGreaterThan(3);
  }, 60_000);

  it("has every older room key in the end", async () => {
    const { crashes, failures } = await sweepHistory({ first: 4, step: 9 });
    expect(failures).toEqual([]);
    expect(crashes).toBeGreaterThan(2);
  }, 60_000);

  it("loses and repeats nothing", async () => {
    const { crashes, failures } = await sweepInUse({ first: 3, step: 6 });
    expect(failures).toEqual([]);
    expect(crashes).toBeGreaterThan(3);
  }, 60_000);
});

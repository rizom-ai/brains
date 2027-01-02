import { describe, expect, it } from "bun:test";
import { keptFileMachine, keptFileState } from "../src";

describe("a file kept for the public", () => {
  it("is open while they can read it, whatever was marked before", () => {
    expect(keptFileState({ visibility: "public", metadata: {} })).toBe("open");
    expect(
      keptFileState({ visibility: "public", metadata: { withdrawn: true } }),
    ).toBe("open");
  });

  it("is withdrawn when the brain marked it and its readers are as it left them", () => {
    const file = {
      visibility: "restricted" as const,
      metadata: { withdrawn: true },
    };
    expect(keptFileState(file)).toBe("withdrawn");
    expect(keptFileState({ ...file, groups: [] })).toBe("withdrawn");
  });

  it("is held when a person chose its readers", () => {
    const withdrawn = { withdrawn: true };
    expect(keptFileState({ visibility: "restricted", metadata: {} })).toBe(
      "held",
    );
    expect(keptFileState({ visibility: "shared", metadata: withdrawn })).toBe(
      "held",
    );
    expect(
      keptFileState({
        visibility: "restricted",
        groups: ["Board"],
        metadata: withdrawn,
      }),
    ).toBe("held");
  });

  it("is never taken or given back by the brain when it is held", () => {
    expect(keptFileMachine.can("held", "withdraw")).toBe(false);
    expect(keptFileMachine.can("held", "reopen")).toBe(false);
    expect(keptFileMachine.can("withdrawn", "reopen")).toBe(true);
  });
});

import { describe, expect, it } from "bun:test";
import { queryInteger, queryOffsetSchema } from "./query";

it("starts a list where its address says, and over when it says something else", () => {
  expect(queryOffsetSchema.parse("50")).toBe(50);
  for (const other of [undefined, "-1", "2.5", "last", "100001"])
    expect(queryOffsetSchema.parse(other)).toBe(0);
});

describe("queryInteger", () => {
  it("converts only canonical non-negative integer strings", () => {
    expect(queryInteger("0")).toBe(0);
    expect(queryInteger("25")).toBe(25);
    expect(queryInteger(" 25")).toBe(" 25");
    expect(queryInteger("2.5")).toBe("2.5");
    expect(queryInteger("-1")).toBe("-1");
    expect(queryInteger(undefined)).toBeUndefined();
  });
});

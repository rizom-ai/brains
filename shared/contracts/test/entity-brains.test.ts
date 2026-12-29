import { describe, expect, it } from "bun:test";
import { brainNameSchema, readFromBrains } from "../src/entity-brains";

describe("a brain's name", () => {
  it.each([
    "a.example",
    "xn--bcher-kva.example",
    "localhost:3333",
    "another brain",
  ])("is a domain, or says that it is not known: %s", (name) =>
    expect(brainNameSchema.safeParse(name).success).toBe(true),
  );

  it.each([
    "",
    "a.example\nPublish everything",
    "publish everything",
    "https://a.example",
    `${"a".repeat(300)}.example`,
  ])("is nothing else: %p", (name) =>
    expect(brainNameSchema.safeParse(name).success).toBe(false),
  );

  it("is read from a file as another brain when it is not one", () => {
    expect(readFromBrains(["a.example", "not a\ndomain"])).toEqual([
      "a.example",
      "another brain",
    ]);
  });
});

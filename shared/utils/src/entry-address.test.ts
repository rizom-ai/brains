import { describe, expect, it } from "bun:test";
import {
  entryAddressSchema,
  otherBrainAddressSchema,
  formatEntryAddress,
  isEntityTypeName,
  parseEntryAddress,
} from "./entry-address";

describe("an entry's address", () => {
  it("names an entry of another brain by its domain, type and id", () => {
    expect(parseEntryAddress("@yeehaa.io/post/scale-without-a-center")).toEqual(
      { brain: "yeehaa.io", type: "post", id: "scale-without-a-center" },
    );
  });

  it("names an entry of this brain without a brain", () => {
    expect(parseEntryAddress("post/scale")).toEqual({
      type: "post",
      id: "scale",
    });
  });

  it("keeps a heading, and a contained entry's id with its colon", () => {
    expect(
      parseEntryAddress("@Yeehaa.IO/series/essays:part-1#Opening"),
    ).toEqual({
      brain: "yeehaa.io",
      type: "series",
      id: "essays:part-1",
      heading: "Opening",
    });
  });

  it("takes a brain on a port, as a brain on this computer is", () => {
    expect(parseEntryAddress("@localhost:8080/note/tea")).toEqual({
      brain: "localhost:8080",
      type: "note",
      id: "tea",
    });
  });

  it("is nothing without a type and an id, or with a type no brain registers", () => {
    expect(parseEntryAddress("@yeehaa.io")).toBeUndefined();
    expect(parseEntryAddress("@yeehaa.io/post")).toBeUndefined();
    expect(parseEntryAddress("tea")).toBeUndefined();
    expect(parseEntryAddress("Posts/tea")).toBeUndefined();
    expect(parseEntryAddress("@/post/tea")).toBeUndefined();
    expect(parseEntryAddress("@yee haa/post/tea")).toBeUndefined();
  });

  it("is written in the one form it is read in", () => {
    const addresses = [
      "@yeehaa.io/post/scale-without-a-center",
      "@yeehaa.io/series/essays:part-1#Opening",
      "post/scale",
    ];
    for (const written of addresses) {
      const parsed = parseEntryAddress(written);
      expect(parsed && formatEntryAddress(parsed)).toBe(written);
    }
  });

  it("is checked by its schema, and a type name is lowercase words and dashes", () => {
    expect(
      entryAddressSchema.safeParse({
        brain: "yeehaa.io",
        type: "post",
        id: "x",
      }).success,
    ).toBe(true);
    expect(
      entryAddressSchema.safeParse({
        brain: "yeehaa.io",
        type: "Post",
        id: "x",
      }).success,
    ).toBe(false);
    expect(isEntityTypeName("social-post")).toBe(true);
    expect(isEntityTypeName("yeehaa.io")).toBe(false);
    expect(isEntityTypeName("@post")).toBe(false);
    expect(isEntityTypeName("2post")).toBe(false);
  });
});

describe("a field holding another brain's entry address", () => {
  it("holds an entry of another brain, as written", () => {
    expect(
      otherBrainAddressSchema.safeParse("@yeehaa.io/post/scale").success,
    ).toBe(true);
    expect(
      otherBrainAddressSchema.safeParse("@localhost:8080/book/a:b").success,
    ).toBe(true);
  });

  it("refuses this brain's entry, a heading, and anything not an address", () => {
    for (const written of [
      "post/scale",
      "@yeehaa.io/post/scale#part",
      "@yeehaa.io/post",
      "@Yeehaa.io/post/scale",
      "yeehaa.io/post/scale",
    ]) {
      expect(otherBrainAddressSchema.safeParse(written).success).toBe(false);
    }
  });
});

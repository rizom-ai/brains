import { describe, expect, it } from "bun:test";
import { digestJson, sha256Hex, stableJson } from "../src/hash";

describe("stableJson", () => {
  it("keeps the bytes persisted entity revisions were computed from", () => {
    // Keys sort with localeCompare, undefined keys drop, undefined items become null.
    expect(
      stableJson({
        b: 1,
        a: [undefined, { Z: 1, a: 2 }],
        _x: undefined,
        B: "s",
      }),
    ).toBe('{"a":[null,{"a":2,"Z":1}],"b":1,"B":"s"}');
  });
});

describe("digestJson", () => {
  it("ignores key order and hashes the stable form", () => {
    const one = {
      target: { entityType: "note", id: "n" },
      meta: { x: 1, y: 2 },
    };
    const two = {
      meta: { y: 2, x: 1 },
      target: { id: "n", entityType: "note" },
    };
    expect(digestJson(one)).toBe(digestJson(two));
    expect(digestJson(one)).toBe(sha256Hex(stableJson(one)));
  });

  it("matches plain JSON for arrays of strings", () => {
    expect(digestJson(["a", "b"])).toBe(sha256Hex(JSON.stringify(["a", "b"])));
  });
});

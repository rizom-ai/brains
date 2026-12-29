import { describe, expect, it } from "bun:test";
import { decodeKey, encodeKey } from "../../src/devices/store/key-encoding";
import {
  decodeValue,
  encodeValue,
} from "../../src/devices/store/value-encoding";

describe("the device store's keys", () => {
  it("sort as IndexedDB sorts them, and read back", () => {
    // Numbers before strings before arrays; a prefix before what extends it.
    const sorted = [
      -Infinity,
      -2.5,
      -1,
      0,
      1e-9,
      1,
      256,
      Infinity,
      "",
      "\u0000",
      "\u0000a",
      "\u0001",
      "a",
      "a\u0000",
      "aa",
      "b",
      "\u00ff",
      "\u0100",
      "\u{10FFFF}",
      "\uffff",
      [],
      [1],
      ["a"],
      ["a", "b"],
      ["a", "b", 1],
      ["aa"],
      [["a"]],
    ];
    const encoded = sorted.map((key) => encodeKey(key));

    expect([...encoded].sort((a, b) => Buffer.compare(a, b))).toEqual(encoded);
    expect(encoded.map(decodeKey)).toEqual(sorted);
  });

  it("refuse what the crypto library never uses as one", () => {
    for (const key of [NaN, undefined, null, {}, new Date(), [undefined]]) {
      expect(() => encodeKey(key)).toThrow("Not a key");
    }
  });
});

describe("the device store's values", () => {
  it("read back as they were written", () => {
    const value = {
      text: "é 🚀",
      number: -1.5,
      nothing: null,
      missing: undefined,
      yes: true,
      no: false,
      bytes: Uint8Array.of(0, 1, 255),
      list: [1, ["two"]],
      map: new Map<unknown, unknown>([["a", { b: 1 }]]),
      ["__proto__"]: "a name like any other",
    };

    expect(decodeValue(encodeValue(value))).toEqual(value);
  });

  it("refuse a kind they cannot give back", () => {
    for (const value of [new Date(), 1n, new Set(), "\ud800"]) {
      expect(() => encodeValue(value)).toThrow("cannot keep");
    }
  });
});

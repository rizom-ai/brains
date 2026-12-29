import { describe, expect, it } from "bun:test";
import { JsonReader } from "../../src/devices/json-reader";

describe("reading a large JSON answer piece by piece", () => {
  it("gives each member of an object, to read, to enter or to pass over", () => {
    const text = JSON.stringify(
      {
        etag: "1",
        'odd "name" \\': [1, { a: "}" }, "]"],
        rooms: { one: { x: 1 }, two: {} },
        last: null,
      },
      null,
      1,
    );
    const reader = new JsonReader(text);
    const found: unknown[] = [];
    for (const name of reader.members()) {
      if (name === "rooms") {
        for (const room of reader.members()) found.push(room, reader.value());
      } else if (name === "etag") reader.skip();
      else found.push(name, reader.value());
    }
    expect(found).toEqual([
      'odd "name" \\',
      [1, { a: "}" }, "]"],
      "one",
      { x: 1 },
      "two",
      {},
      "last",
      null,
    ]);
  });

  it("refuses what is no JSON object, or ends too early", () => {
    for (const text of [
      "",
      "[]",
      '{"a"',
      '{"a":{"b":1',
      '{"a":"b',
      '{"a" 1}',
    ]) {
      const reader = new JsonReader(text);
      expect(() => {
        for (const _ of reader.members()) reader.skip();
      }).toThrow();
    }
  });
});

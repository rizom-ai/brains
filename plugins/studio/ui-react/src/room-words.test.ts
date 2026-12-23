import { describe, expect, it } from "bun:test";
import { splitQuote, withQuote } from "./room-words";

describe("a message about a passage", () => {
  it("reads back as the passage and the words", () => {
    const text = withQuote("One line\n\nand another", "Is this right?");
    expect(text).toBe("> One line\n> \n> and another\n\nIs this right?");
    expect(splitQuote(text)).toEqual({
      quote: "One line\n\nand another",
      rest: "Is this right?",
    });
  });

  it("is only one when it begins with it", () => {
    expect(splitQuote("5 > 3")).toEqual({ rest: "5 > 3" });
    expect(splitQuote("Look:\n> there")).toEqual({ rest: "Look:\n> there" });
    expect(splitQuote(">:( no")).toEqual({ rest: ">:( no" });
    expect(splitQuote("> only this")).toEqual({ quote: "only this", rest: "" });
  });

  it("does not quote a whole book", () => {
    expect(withQuote("x".repeat(9_000), "Hm").length).toBeLessThan(4_100);
  });
});

import { describe, expect, it } from "bun:test";
import { withoutAddress } from "../src/without-address";

describe("withoutAddress", () => {
  it("takes an address out of a sentence and out of a path", () => {
    expect(withoutAddress('No room for "reader@example.com" on the list')).toBe(
      'No room for "[address]" on the list',
    );
    expect(withoutAddress("/contacts/reader%40example.com/topics")).toBe(
      "/contacts/[address]/topics",
    );
  });

  it("leaves a text without one as it is", () => {
    expect(withoutAddress("The store is locked")).toBe("The store is locked");
  });
});

import { describe, expect, it } from "bun:test";
import { didWebParts, percentDecoded } from "../src/percent-encoding";

describe("percentDecoded", () => {
  it("decodes what is encoded, and says when nothing is", () => {
    expect(percentDecoded("a%20b")).toBe("a b");
    expect(percentDecoded("100%")).toBeUndefined();
    expect(percentDecoded("%E0%A4%A")).toBeUndefined();
  });
});

describe("didWebParts", () => {
  it("reads the host and the path", () => {
    expect(didWebParts("did:web:localhost%3A8080")).toEqual(["localhost:8080"]);
    expect(didWebParts("did:web:velt.coop:brains:atlas")).toEqual([
      "velt.coop",
      "brains",
      "atlas",
    ]);
  });

  it("names nothing for another id, or one that cannot be read", () => {
    expect(didWebParts("did:plc:2x7kqz")).toBeUndefined();
    expect(didWebParts("did:web:")).toBeUndefined();
    expect(didWebParts("did:web:100%.example")).toBeUndefined();
    expect(didWebParts("did:web:velt.coop:100%")).toBeUndefined();
  });
});

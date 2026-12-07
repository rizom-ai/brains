import { describe, expect, it } from "bun:test";
import { connectedBrainsContract, entryLinkResolveContract } from "../src";

describe("linking to another brain's entry", () => {
  it("lists the brains a person may link to by domain and name, as the person may see them", () => {
    expect(
      connectedBrainsContract.schema.parse({ userPermissionLevel: "trusted" }),
    ).toEqual({ userPermissionLevel: "trusted" });
    expect(
      connectedBrainsContract.response.parse({
        brains: [{ domain: "yeehaa.io", name: "Yeehaa" }],
      }),
    ).toEqual({ brains: [{ domain: "yeehaa.io", name: "Yeehaa" }] });
  });

  it("resolves an address to its page, says when there is none, and when the brain did not answer", () => {
    expect(
      entryLinkResolveContract.schema.parse({
        address: "@yeehaa.io/post/tea",
      }),
    ).toEqual({ address: "@yeehaa.io/post/tea" });
    expect(
      entryLinkResolveContract.schema.safeParse({ address: "" }).success,
    ).toBe(false);
    const { response } = entryLinkResolveContract;
    expect(
      response.parse({
        status: "found",
        title: "Tea",
        url: "https://yeehaa.io/essays/tea",
        stale: true,
      }),
    ).toEqual({
      status: "found",
      title: "Tea",
      url: "https://yeehaa.io/essays/tea",
      stale: true,
    });
    expect(response.parse({ status: "not-found" })).toEqual({
      status: "not-found",
    });
    expect(response.parse({ status: "not-answering" })).toEqual({
      status: "not-answering",
    });
  });
});

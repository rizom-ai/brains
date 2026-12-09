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
        userPermissionLevel: "public",
      }),
    ).toEqual({
      address: "@yeehaa.io/post/tea",
      userPermissionLevel: "public",
    });
    expect(
      entryLinkResolveContract.schema.safeParse({
        address: "",
        userPermissionLevel: "public",
      }).success,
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

describe("following a link from an editor that can show an entry's text", () => {
  it("is asked with the person's level, and whether their editor can show text", () => {
    expect(
      entryLinkResolveContract.schema.parse({
        address: "@yeehaa.io/post/tea",
        userPermissionLevel: "trusted",
        readable: true,
      }),
    ).toEqual({
      address: "@yeehaa.io/post/tea",
      userPermissionLevel: "trusted",
      readable: true,
    });
  });

  it("answers with a copy held here, or a shared entry's text", () => {
    const { response } = entryLinkResolveContract;
    expect(
      response.parse({
        status: "copy",
        title: "Pricing",
        path: "@peer.example/note/pricing.md",
        copyId: "peer-example--note--pricing",
      }),
    ).toEqual({
      status: "copy",
      title: "Pricing",
      path: "@peer.example/note/pricing.md",
      copyId: "peer-example--note--pricing",
    });
    expect(
      response.parse({ status: "shared", title: "Pricing", text: "Rates." }),
    ).toEqual({ status: "shared", title: "Pricing", text: "Rates." });
  });
});

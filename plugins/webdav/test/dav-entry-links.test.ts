import { describe, expect, it } from "bun:test";
import type { DavRoutesOptions } from "../src/dav-request";
import { drive, type As } from "./drive";
import { fakeBrain, type FakeBrain } from "./fake-brain";

const SYNC = { "x-brain-sync": "1" };
const laptop: As = { user: "laptop" };

type ConnectedBrains = NonNullable<DavRoutesOptions["connectedBrains"]>;
type ResolveEntryLink = NonNullable<DavRoutesOptions["resolveEntryLink"]>;

/** A brain connected with yeehaa.io, which shows one post with a page. */
function connected(): {
  brain: FakeBrain;
  levels: Array<Parameters<ConnectedBrains>[0]>;
  resolved: string[];
  resolveAsked: Array<Parameters<ResolveEntryLink>[0]>;
} {
  const brain = fakeBrain([], ["note", "post", "conflict"]);
  const levels: Array<Parameters<ConnectedBrains>[0]> = [];
  const resolved: string[] = [];
  const resolveAsked: Array<Parameters<ResolveEntryLink>[0]> = [];
  brain.options.connectedBrains = async (
    request,
  ): ReturnType<ConnectedBrains> => {
    levels.push(request);
    return [{ domain: "yeehaa.io", name: "Yeehaa" }];
  };
  brain.options.resolveEntryLink = async (
    request,
  ): ReturnType<ResolveEntryLink> => {
    const { address } = request;
    resolved.push(address);
    resolveAsked.push(request);
    if (address === "@yeehaa.io/note/pricing" && request.readable) {
      return {
        status: "shared",
        title: "Pricing",
        text: "---\ntitle: Pricing\n---\nWhat we charge.",
      };
    }
    if (address === "@yeehaa.io/post/tea") {
      return {
        status: "found",
        title: "Tea Ceremonies",
        url: "https://yeehaa.io/essays/tea",
      };
    }
    if (address === "@slow.example/post/x") return { status: "not-answering" };
    return { status: "not-found" };
  };
  return { brain, levels, resolved, resolveAsked };
}

describe("the brains a sync client's person may link to", () => {
  it("are the connected brains, by domain and name, as the person may see them", async () => {
    const { brain, levels } = connected();
    const dav = drive(brain);

    const response = await dav("GET", "/dav/.brain/brains", {
      as: laptop,
      headers: SYNC,
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      brains: [{ domain: "yeehaa.io", name: "Yeehaa" }],
    });
    expect(levels).toEqual([{ userPermissionLevel: "trusted" }]);
  });

  it("are none on a brain that keeps no connected brains", async () => {
    const dav = drive(fakeBrain([], ["note", "conflict"]));

    const response = await dav("GET", "/dav/.brain/brains", {
      as: laptop,
      headers: SYNC,
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ brains: [] });
  });
});

describe("following a link to another brain's entry from a sync client", () => {
  it("answers the entry's title and page", async () => {
    const { brain, resolved } = connected();
    const dav = drive(brain);

    const response = await dav(
      "GET",
      "/dav/.brain/resolve?address=%40yeehaa.io%2Fpost%2Ftea",
      { as: laptop, headers: SYNC },
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      status: "found",
      title: "Tea Ceremonies",
      url: "https://yeehaa.io/essays/tea",
    });
    expect(resolved).toEqual(["@yeehaa.io/post/tea"]);
  });

  it("answers 404 for an entry the brain shows no page for, and says when it did not answer", async () => {
    const { brain } = connected();
    const dav = drive(brain);

    const missing = await dav(
      "GET",
      "/dav/.brain/resolve?address=@yeehaa.io/post/draft",
      { as: laptop, headers: SYNC },
    );
    expect(missing.status).toBe(404);
    expect(await missing.json()).toEqual({ status: "not-found" });

    const silent = await dav(
      "GET",
      "/dav/.brain/resolve?address=@slow.example/post/x",
      { as: laptop, headers: SYNC },
    );
    expect(silent.status).toBe(200);
    expect(await silent.json()).toEqual({ status: "not-answering" });
  });

  it("asks for an address of another brain's entry", async () => {
    const { brain, resolved } = connected();
    const dav = drive(brain);

    const none = await dav("GET", "/dav/.brain/resolve", {
      as: laptop,
      headers: SYNC,
    });
    const own = await dav("GET", "/dav/.brain/resolve?address=post/tea", {
      as: laptop,
      headers: SYNC,
    });

    expect(none.status).toBe(400);
    expect(own.status).toBe(400);
    expect(resolved).toEqual([]);
  });

  it("says the brain did not answer on a brain that cannot reach others", async () => {
    const dav = drive(fakeBrain([], ["note", "conflict"]));

    const response = await dav(
      "GET",
      "/dav/.brain/resolve?address=@yeehaa.io/post/tea",
      { as: laptop, headers: SYNC },
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "not-answering" });
  });
});

describe("following a link from an editor that can show an entry's text", () => {
  it("passes on the person's level and that the editor can show text, and answers with the text", async () => {
    const { brain, resolveAsked } = connected();
    const dav = drive(brain);

    const response = await dav(
      "GET",
      "/dav/.brain/resolve?address=@yeehaa.io/note/pricing&readable=1",
      { as: laptop, headers: SYNC },
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      status: "shared",
      title: "Pricing",
      text: "---\ntitle: Pricing\n---\nWhat we charge.",
    });
    expect(resolveAsked).toEqual([
      {
        address: "@yeehaa.io/note/pricing",
        userPermissionLevel: "trusted",
        readable: true,
      },
    ]);
  });

  it("asks for pages only for an editor from before", async () => {
    const { brain, resolveAsked } = connected();
    const dav = drive(brain);

    const response = await dav(
      "GET",
      "/dav/.brain/resolve?address=@yeehaa.io/note/pricing",
      { as: laptop, headers: SYNC },
    );

    expect(response.status).toBe(404);
    expect(resolveAsked).toEqual([
      {
        address: "@yeehaa.io/note/pricing",
        userPermissionLevel: "trusted",
        readable: false,
      },
    ]);
  });
});

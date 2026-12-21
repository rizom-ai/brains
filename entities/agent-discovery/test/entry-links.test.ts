import { describe, expect, it } from "bun:test";
import {
  entryLinkPages,
  linkedAddresses,
  resolveForFollowing,
  resolveNewLinks,
  reresolveLinks,
  type EntryLink,
  type EntryLinksDeps,
  type EntryResolution,
  type FollowDeps,
} from "../src/lib/entry-links";

/** A store held in memory, as runtime state keeps it. */
function memoryStore(): EntryLinksDeps["store"] & {
  held: Map<string, EntryLink>;
} {
  const held = new Map<string, EntryLink>();
  return {
    held,
    get: async (key) => held.get(key) ?? null,
    set: async (key, value): Promise<void> => {
      held.set(key, value);
    },
    list: async () =>
      [...held].map(([key, value]) => ({ key, value, updatedAt: "" })),
  };
}

function deps(answers: Record<string, EntryResolution>): FollowDeps &
  EntryLinksDeps & {
    store: ReturnType<typeof memoryStore>;
    asked: string[];
    rebuilds: string[];
  } {
  const asked: string[] = [];
  const rebuilds: string[] = [];
  return {
    store: memoryStore(),
    asked,
    rebuilds,
    resolve: async (address): Promise<EntryResolution> => {
      asked.push(address);
      return answers[address] ?? { status: "unreachable" };
    },
    requestRebuild: async (reason): Promise<void> => {
      rebuilds.push(reason);
    },
    connectedBrains: async () => [
      "yeehaa.io",
      "gone.example",
      "other.example",
      "peer.example",
      "slow.example",
    ],
    copyOf: async () => undefined,
  };
}

const found = (url: string, title: string): EntryResolution => ({
  status: "found",
  url,
  title,
});

describe("the entries of other brains a body links to", () => {
  it("are their addresses, once each, without headings, leaving this brain's links and code", () => {
    expect(
      linkedAddresses(
        [
          "See [[@Yeehaa.io/post/scale#Opening|Scale]] and [[@yeehaa.io/post/scale]].",
          "Mine: [[post/tea|Tea]]. Code: `[[@other.example/note/x]]`.",
          "And [[@other.example/series/essays:part-1|Part 1]].",
        ].join("\n"),
      ),
    ).toEqual(["@yeehaa.io/post/scale", "@other.example/series/essays:part-1"]);
  });
});

describe("resolving links to other brains", () => {
  const body =
    "See [[@yeehaa.io/post/scale|Scale]] and [[@gone.example/post/x]].";

  it("asks once per new address, keeps every answer, and rebuilds when one has a page", async () => {
    const brain = deps({
      "@yeehaa.io/post/scale": found(
        "https://yeehaa.io/essays/scale",
        "Scale Without a Center",
      ),
      "@gone.example/post/x": { status: "not-found" },
    });

    await resolveNewLinks(brain, body, "2026-12-07T00:00:00.000Z");
    await resolveNewLinks(brain, body, "2026-12-07T01:00:00.000Z");

    expect(brain.asked).toEqual([
      "@yeehaa.io/post/scale",
      "@gone.example/post/x",
    ]);
    expect(brain.store.held.get("@yeehaa.io/post/scale")).toEqual({
      status: "found",
      url: "https://yeehaa.io/essays/scale",
      title: "Scale Without a Center",
      resolvedAt: "2026-12-07T00:00:00.000Z",
    });
    expect(brain.rebuilds).toHaveLength(1);
    expect(await entryLinkPages(brain.store)).toEqual({
      "@yeehaa.io/post/scale": "https://yeehaa.io/essays/scale",
    });
  });

  it("asks no brain this brain is not connected with, when saved or daily", async () => {
    const brain = {
      ...deps({}),
      connectedBrains: async (): Promise<string[]> => ["yeehaa.io"],
    };
    await brain.store.set("@169.254.169.254/note/x", {
      status: "unreachable",
      resolvedAt: "2026-12-06T00:00:00.000Z",
    });

    await resolveNewLinks(
      brain,
      "[[@127.0.0.1:8443/note/x]] [[@stranger.example/note/y]]",
      "2026-12-07T00:00:00.000Z",
    );
    await reresolveLinks(brain, "2026-12-07T01:00:00.000Z");

    expect(brain.asked).toEqual([]);
  });

  it("asks again for an address it could not reach", async () => {
    const brain = deps({});
    await resolveNewLinks(brain, body, "2026-12-07T00:00:00.000Z");
    await resolveNewLinks(brain, body, "2026-12-07T01:00:00.000Z");

    expect(brain.asked).toHaveLength(4);
    expect(brain.rebuilds).toEqual([]);
  });

  it("re-resolves every address, keeping the last page of a brain that does not answer", async () => {
    const brain = deps({
      "@yeehaa.io/post/scale": found("https://yeehaa.io/essays/scale", "Scale"),
    });
    await resolveNewLinks(brain, body, "2026-12-07T00:00:00.000Z");
    const silent: EntryLinksDeps = {
      ...brain,
      resolve: async () => ({ status: "unreachable" }),
    };

    await reresolveLinks(silent, "2026-12-08T00:00:00.000Z");

    expect(brain.store.held.get("@yeehaa.io/post/scale")).toMatchObject({
      status: "unreachable",
      url: "https://yeehaa.io/essays/scale",
      title: "Scale",
      resolvedAt: "2026-12-08T00:00:00.000Z",
    });
    expect(await entryLinkPages(brain.store)).toEqual({
      "@yeehaa.io/post/scale": "https://yeehaa.io/essays/scale",
    });
  });

  it("drops the page of an entry its brain no longer shows, and rebuilds", async () => {
    const brain = deps({
      "@yeehaa.io/post/scale": found("https://yeehaa.io/essays/scale", "Scale"),
    });
    await resolveNewLinks(brain, body, "2026-12-07T00:00:00.000Z");
    const withdrawn: EntryLinksDeps = {
      ...brain,
      resolve: async () => ({ status: "not-found" }),
    };

    await reresolveLinks(withdrawn, "2026-12-08T00:00:00.000Z");

    expect(await entryLinkPages(brain.store)).toEqual({});
    expect(brain.rebuilds).toHaveLength(2);
  });
});

describe("following a link to another brain's entry", () => {
  it("answers from what was last heard of an entry with a page, asking nothing", async () => {
    const brain = deps({
      "@yeehaa.io/post/scale": found("https://yeehaa.io/essays/scale", "Scale"),
    });
    await resolveNewLinks(
      brain,
      "[[@yeehaa.io/post/scale]]",
      "2026-12-07T00:00:00.000Z",
    );

    expect(
      await resolveForFollowing(brain, "@Yeehaa.io/post/scale#Opening"),
    ).toEqual({
      status: "found",
      title: "Scale",
      url: "https://yeehaa.io/essays/scale",
    });
    expect(brain.asked).toEqual(["@yeehaa.io/post/scale"]);
  });

  it("asks the brain about an address never linked, keeping nothing", async () => {
    const brain = deps({
      "@yeehaa.io/post/tea": found("https://yeehaa.io/essays/tea", "Tea"),
      "@yeehaa.io/post/draft": { status: "not-found" },
    });

    expect(await resolveForFollowing(brain, "@yeehaa.io/post/tea")).toEqual({
      status: "found",
      title: "Tea",
      url: "https://yeehaa.io/essays/tea",
    });
    expect(await resolveForFollowing(brain, "@yeehaa.io/post/draft")).toEqual({
      status: "not-found",
    });
    expect(await resolveForFollowing(brain, "@slow.example/post/x")).toEqual({
      status: "not-answering",
    });
    expect(brain.store.held.size).toBe(0);
  });

  it("gives the last page of a brain that does not answer now, as stale", async () => {
    const brain = deps({
      "@yeehaa.io/post/scale": found("https://yeehaa.io/essays/scale", "Scale"),
    });
    await resolveNewLinks(
      brain,
      "[[@yeehaa.io/post/scale]]",
      "2026-12-07T00:00:00.000Z",
    );
    const silent: FollowDeps & EntryLinksDeps = {
      ...brain,
      resolve: async () => ({ status: "unreachable" }),
    };
    await reresolveLinks(silent, "2026-12-08T00:00:00.000Z");

    expect(await resolveForFollowing(silent, "@yeehaa.io/post/scale")).toEqual({
      status: "found",
      title: "Scale",
      url: "https://yeehaa.io/essays/scale",
      stale: true,
    });
  });

  it("asks again about an entry its brain showed no page for", async () => {
    const brain = deps({ "@yeehaa.io/post/late": { status: "not-found" } });
    await resolveNewLinks(
      brain,
      "[[@yeehaa.io/post/late]]",
      "2026-12-07T00:00:00.000Z",
    );
    const published: FollowDeps = {
      ...brain,
      resolve: async () => found("https://yeehaa.io/essays/late", "Late"),
    };

    expect(
      await resolveForFollowing(published, "@yeehaa.io/post/late"),
    ).toEqual({
      status: "found",
      title: "Late",
      url: "https://yeehaa.io/essays/late",
    });
  });

  it("gives no page that is not a web page, even one kept from before", async () => {
    const brain = deps({});
    // Kept before brains' answers were checked: never opened, never linked.
    await brain.store.set("@evil.example/note/x", {
      status: "found",
      url: "javascript:alert(document.cookie)",
      title: "Bait",
      resolvedAt: "2026-12-07T00:00:00.000Z",
    });

    expect(await resolveForFollowing(brain, "@evil.example/note/x")).toEqual({
      status: "not-answering",
    });
    expect(brain.asked).toEqual(["@evil.example/note/x"]);
    expect(await entryLinkPages(brain.store)).toEqual({});
  });

  it("finds no page for what is not another brain's address", async () => {
    const brain = deps({});
    expect(await resolveForFollowing(brain, "post/tea")).toEqual({
      status: "not-found",
    });
    expect(await resolveForFollowing(brain, "@yeehaa.io")).toEqual({
      status: "not-found",
    });
    expect(brain.asked).toEqual([]);
  });
});

describe("a link to an entry shared with this brain", () => {
  it("is asked about with shared entries, and keeps its title, never its text and never a page", async () => {
    const brain = deps({
      "@peer.example/note/pricing": {
        status: "shared",
        title: "Pricing",
        text: "Pricing.",
      },
    });
    const sharedAsked: boolean[] = [];
    const asking: EntryLinksDeps = {
      ...brain,
      resolve: async (address, options) => {
        sharedAsked.push(options?.shared === true);
        return brain.resolve(address, options);
      },
    };

    await resolveNewLinks(
      asking,
      "[[@peer.example/note/pricing]]",
      "2026-12-07T00:00:00.000Z",
    );

    expect(sharedAsked).toEqual([true]);
    expect(brain.store.held.get("@peer.example/note/pricing")).toEqual({
      status: "shared",
      title: "Pricing",
      resolvedAt: "2026-12-07T00:00:00.000Z",
    });
    expect(await entryLinkPages(brain.store)).toEqual({});
  });
});

describe("a link that stops resolving", () => {
  const body =
    "[[@yeehaa.io/post/scale]], [[@peer.example/note/pricing]] and [[@gone.example/post/x]].";

  async function linked(): Promise<ReturnType<typeof deps>> {
    const brain = deps({
      "@yeehaa.io/post/scale": found("https://yeehaa.io/essays/scale", "Scale"),
      "@peer.example/note/pricing": {
        status: "shared",
        title: "Pricing",
        text: "Pricing.",
      },
      "@gone.example/post/x": { status: "not-found" },
    });
    await resolveNewLinks(brain, body, "2026-12-07T00:00:00.000Z");
    return brain;
  }

  it("is named once when its brain stops showing it or stops answering, its last title kept", async () => {
    const brain = await linked();
    const stopped: EntryLinksDeps = {
      ...brain,
      resolve: async (address) =>
        address === "@yeehaa.io/post/scale"
          ? { status: "not-found" }
          : { status: "unreachable" },
    };

    const lost = await reresolveLinks(stopped, "2026-12-08T00:00:00.000Z");
    const again = await reresolveLinks(stopped, "2026-12-09T00:00:00.000Z");

    expect(lost).toEqual([
      {
        address: "@yeehaa.io/post/scale",
        title: "Scale",
        status: "not-found",
        since: "2026-12-08T00:00:00.000Z",
      },
      {
        address: "@peer.example/note/pricing",
        title: "Pricing",
        status: "unreachable",
        since: "2026-12-08T00:00:00.000Z",
      },
    ]);
    // Flagged, not removed: the link keeps what it last knew.
    expect(brain.store.held.get("@peer.example/note/pricing")).toMatchObject({
      status: "unreachable",
      title: "Pricing",
    });
    expect(again).toEqual([]);
  });

  it("names none while every link still resolves", async () => {
    const brain = await linked();

    expect(await reresolveLinks(brain, "2026-12-08T00:00:00.000Z")).toEqual([]);
  });
});

describe("following a link from an editor that can show an entry's text", () => {
  const pricing: EntryResolution = {
    status: "shared",
    title: "Pricing",
    text: "---\ntitle: Pricing\n---\nWhat we charge.",
  };

  it("answers from a copy held here, as the asker may see it, asking no brain", async () => {
    const brain = deps({ "@peer.example/note/pricing": pricing });
    const seen: string[] = [];
    const holding: FollowDeps = {
      ...brain,
      copyOf: async (address, level) => {
        seen.push(`${address} ${level}`);
        return { title: "Pricing", copyId: "peer-example--note--pricing" };
      },
    };

    expect(
      await resolveForFollowing(holding, "@Peer.example/note/pricing#Rates", {
        level: "trusted",
        readable: true,
      }),
    ).toEqual({
      status: "copy",
      title: "Pricing",
      path: "@peer.example/note/pricing.md",
      copyId: "peer-example--note--pricing",
    });
    expect(seen).toEqual(["@peer.example/note/pricing trusted"]);
    expect(brain.asked).toEqual([]);
  });

  it("gives the signed text of an entry a trusted brain shares, keeping nothing", async () => {
    const brain = deps({ "@peer.example/note/pricing": pricing });
    const sharedAsked: boolean[] = [];
    const asking: FollowDeps = {
      ...brain,
      resolve: async (address, options) => {
        sharedAsked.push(options?.shared === true);
        return brain.resolve(address, options);
      },
    };

    expect(
      await resolveForFollowing(asking, "@peer.example/note/pricing", {
        level: "trusted",
        readable: true,
      }),
    ).toEqual({
      status: "shared",
      title: "Pricing",
      text: "---\ntitle: Pricing\n---\nWhat we charge.",
    });
    expect(sharedAsked).toEqual([true]);
    expect(brain.store.held.size).toBe(0);
  });

  it("asks for shared text afresh even when the link was resolved before", async () => {
    const brain = deps({ "@peer.example/note/pricing": pricing });
    await resolveNewLinks(
      brain,
      "[[@peer.example/note/pricing]]",
      "2026-12-07T00:00:00.000Z",
    );

    expect(
      await resolveForFollowing(brain, "@peer.example/note/pricing", {
        level: "admin",
        readable: true,
      }),
    ).toMatchObject({ status: "shared", title: "Pricing" });
  });

  it("asks a public asker for public entries only", async () => {
    const brain = deps({ "@peer.example/note/pricing": pricing });
    const sharedAsked: boolean[] = [];
    const asking: FollowDeps = {
      ...brain,
      resolve: async (_address, options) => {
        sharedAsked.push(options?.shared === true);
        return { status: "not-found" };
      },
    };

    expect(
      await resolveForFollowing(asking, "@peer.example/note/pricing", {
        level: "public",
        readable: true,
      }),
    ).toEqual({ status: "not-found" });
    expect(sharedAsked).toEqual([false]);
  });

  it("answers an editor from before as it did: no copy, no text", async () => {
    const brain = deps({});
    const sharedAsked: boolean[] = [];
    const holding: FollowDeps = {
      ...brain,
      copyOf: async () => ({ title: "Pricing", copyId: "x" }),
      resolve: async (_address, options) => {
        sharedAsked.push(options?.shared === true);
        return options?.shared ? pricing : { status: "not-found" };
      },
    };

    expect(
      await resolveForFollowing(holding, "@peer.example/note/pricing", {
        level: "trusted",
        readable: false,
      }),
    ).toEqual({ status: "not-found" });
    expect(sharedAsked).toEqual([false]);
  });
});

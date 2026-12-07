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

function deps(answers: Record<string, EntryResolution>): EntryLinksDeps & {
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
    const silent: EntryLinksDeps = {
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
    const published: EntryLinksDeps = {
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

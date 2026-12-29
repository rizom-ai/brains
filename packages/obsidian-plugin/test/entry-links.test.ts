import { describe, expect, it } from "bun:test";
import {
  brainSuggestions,
  entrySuggestions,
  linkTo,
  otherBrainAddress,
  otherBrainFile,
  otherBrainTyping,
  readingState,
  resolveNotice,
} from "../src/obsidian/entry-link-model";

/**
 * Linking to another brain's entry in Obsidian: after [[@ the brains the
 * brain is connected with, then that brain's entries; a click on such a link
 * opens the entry's page.
 */
describe("a link to another brain's entry, as it is typed", () => {
  it("is found after the last [[ when what follows starts with @", () => {
    expect(otherBrainTyping("See [[@")).toEqual({
      from: 4,
      typed: "@",
      brain: "",
    });
    expect(otherBrainTyping("See [[@Yee")).toEqual({
      from: 4,
      typed: "@Yee",
      brain: "yee",
    });
    expect(otherBrainTyping("[[a]] and [[@yeehaa.io/tea cer")).toEqual({
      from: 10,
      typed: "@yeehaa.io/tea cer",
      brain: "yeehaa.io",
      query: "tea cer",
    });
  });

  it("is not a link to this brain, a closed link, or an embed", () => {
    expect(otherBrainTyping("See [[tea")).toBeUndefined();
    expect(otherBrainTyping("See [[@yeehaa.io/post/x]] and")).toBeUndefined();
    expect(otherBrainTyping("See ![[@yeehaa.io/x")).toBeUndefined();
    expect(otherBrainTyping("See @yeehaa.io")).toBeUndefined();
  });

  it("offers the brains whose domain or name holds what was typed", () => {
    const brains = [
      { domain: "rizom.ai", name: "Rizom" },
      { domain: "yeehaa.io", name: "Jan" },
    ];
    expect(brainSuggestions(brains, "")).toEqual([
      { kind: "brain", domain: "rizom.ai", name: "Rizom" },
      { kind: "brain", domain: "yeehaa.io", name: "Jan" },
    ]);
    expect(brainSuggestions(brains, "ja")).toEqual([
      { kind: "brain", domain: "yeehaa.io", name: "Jan" },
    ]);
    expect(brainSuggestions(brains, "yee")).toEqual([
      { kind: "brain", domain: "yeehaa.io", name: "Jan" },
    ]);
  });

  it("offers that brain's entries a search found, each to be linked by its address and title", () => {
    const others = [
      {
        brain: "yeehaa.io",
        results: [
          {
            address: "@yeehaa.io/post/tea",
            title: "Tea | Ceremonies",
            url: "https://yeehaa.io/essays/tea",
            score: 0.8,
          },
        ],
      },
      {
        brain: "rizom.ai",
        results: [{ address: "@rizom.ai/post/x", title: "X", score: 0.9 }],
      },
    ];
    expect(entrySuggestions(others, "yeehaa.io")).toEqual([
      {
        kind: "entry",
        address: "@yeehaa.io/post/tea",
        title: "Tea | Ceremonies",
        link: "@yeehaa.io/post/tea|Tea Ceremonies",
      },
    ]);
  });
});

describe("a click on a link to another brain's entry", () => {
  it("names its address, without its heading", () => {
    expect(otherBrainAddress("@yeehaa.io/post/tea#Steeping")).toBe(
      "@yeehaa.io/post/tea",
    );
    expect(otherBrainAddress("@Yeehaa.io/series/essays:part-1")).toBe(
      "@yeehaa.io/series/essays:part-1",
    );
  });

  it("leaves every other link to Obsidian", () => {
    expect(otherBrainAddress("post/tea")).toBeUndefined();
    expect(otherBrainAddress("Tea")).toBeUndefined();
    expect(otherBrainAddress("@yeehaa.io")).toBeUndefined();
  });

  it("says why the page cannot be opened", () => {
    expect(resolveNotice("@yeehaa.io/post/x", { status: "not-found" })).toBe(
      "@yeehaa.io shows no entry @yeehaa.io/post/x, or not to you.",
    );
    expect(
      resolveNotice("@yeehaa.io/post/x", { status: "not-answering" }),
    ).toBe(
      "@yeehaa.io does not answer, so @yeehaa.io/post/x cannot be opened now.",
    );
    expect(resolveNotice("@yeehaa.io/post/x", { status: "old-brain" })).toBe(
      "Your brain is from before it could open other brains' entries. Update it to use this.",
    );
    expect(
      resolveNotice("@yeehaa.io/post/x", {
        status: "found",
        title: "X",
        url: "https://yeehaa.io/x",
        stale: true,
      }),
    ).toBe("@yeehaa.io does not answer now: this is the page it last gave.");
    expect(
      resolveNotice("@yeehaa.io/post/x", {
        status: "found",
        title: "X",
        url: "https://yeehaa.io/x",
      }),
    ).toBeUndefined();
    expect(resolveNotice("@yeehaa.io/post/x", undefined)).toBe(
      "Connect to your brain first, in the Rizom Brain settings.",
    );
  });
});

describe("a link to another brain's entry, inserted from a source", () => {
  it("names its address, and its title as its words", () => {
    expect(linkTo("@yeehaa.io/post/tea", "Tea | [[Ceremonies]]")).toBe(
      "[[@yeehaa.io/post/tea|Tea Ceremonies]]",
    );
  });
});

describe("another brain's entry taken into this brain", () => {
  it("is the file at its address, which a click on its link opens", () => {
    expect(otherBrainFile("@yeehaa.io/post/scale")).toBe(
      "@yeehaa.io/post/scale.md",
    );
  });

  it("opens as it reads, never to edit", () => {
    expect(
      readingState("@yeehaa.io/post/scale.md", {
        type: "markdown",
        state: { file: "@yeehaa.io/post/scale.md", mode: "source" },
      }),
    ).toEqual({
      type: "markdown",
      state: { file: "@yeehaa.io/post/scale.md", mode: "preview" },
    });
    // Reading already, or this brain's own: left as it is.
    expect(
      readingState("@yeehaa.io/post/scale.md", {
        type: "markdown",
        state: { mode: "preview" },
      }),
    ).toBeUndefined();
    expect(
      readingState("tea.md", { type: "markdown", state: { mode: "source" } }),
    ).toBeUndefined();
  });
});

describe("a link to another brain's entry this brain can show", () => {
  it("says where a copy the brain holds is while the vault has not synced it yet", () => {
    expect(
      resolveNotice("@yeehaa.io/post/tea", {
        status: "copy",
        title: "Tea",
        path: "@yeehaa.io/post/tea.md",
        copyId: "yeehaa-io--post--tea",
      }),
    ).toBe(
      "Tea is kept in your brain at @yeehaa.io/post/tea.md: it opens here after the next sync.",
    );
  });

  it("says nothing over the text of an entry shared with this brain, which is shown", () => {
    expect(
      resolveNotice("@yeehaa.io/note/pricing", {
        status: "shared",
        title: "Pricing",
        text: "What we charge.",
      }),
    ).toBeUndefined();
  });
});

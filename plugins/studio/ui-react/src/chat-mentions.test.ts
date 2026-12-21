import { describe, expect, it } from "bun:test";
import { chatStarters, linkCitedTitles, sourceHref } from "./chat-mentions";

const resilience = {
  id: "post:resilience",
  title: "Resilience Is Not Redundancy",
  source: "system_get",
  entityType: "post",
  entityId: "resilience",
};

// An answer that names an entry it drew on links to it in Studio.
describe("linked mentions", () => {
  it("links the first plain mention of each cited entry to Studio", () => {
    expect(
      linkCitedTitles(
        "Read Resilience Is Not Redundancy first; Resilience Is Not Redundancy explains why.",
        [resilience],
        "/studio",
      ),
    ).toBe(
      "Read [Resilience Is Not Redundancy](/studio/entities/post/resilience)¹ first; Resilience Is Not Redundancy explains why.",
    );
  });

  it("leaves code, existing links and sources without an entry alone", () => {
    expect(
      linkCitedTitles(
        "`Resilience Is Not Redundancy` and [Resilience Is Not Redundancy](https://x.test)",
        [resilience],
        "/studio",
      ),
    ).toBe(
      "`Resilience Is Not Redundancy` and [Resilience Is Not Redundancy](https://x.test)",
    );
    expect(
      linkCitedTitles(
        "A web page",
        [{ id: "web", title: "A web page", source: "web" }],
        "/studio",
      ),
    ).toBe("A web page");
  });

  it("opens a cited entry in Studio, and anything else where it lives", () => {
    expect(sourceHref(resilience, "/studio")).toBe(
      "/studio/entities/post/resilience",
    );
    expect(
      sourceHref(
        { id: "web", source: "web", url: "https://x.test" },
        "/studio",
      ),
    ).toBe("https://x.test");
    expect(sourceHref({ id: "web", source: "web" }, "/studio")).toBeUndefined();
  });
});

// A source another brain gave lives on that brain, not in this Studio.
describe("sources from other brains", () => {
  const peer = {
    id: "post:commons",
    title: "Data Commons Basics",
    source: "post",
    entityType: "post",
    entityId: "commons",
    url: "https://peer.test/posts/commons",
    brain: { name: "Peer Brain", url: "https://peer.test" },
  };

  it("opens on that brain, and is never linked into this Studio", () => {
    expect(sourceHref(peer, "/studio")).toBe("https://peer.test/posts/commons");
    expect(sourceHref({ ...peer, url: undefined }, "/studio")).toBeUndefined();
    expect(linkCitedTitles("See Data Commons Basics.", [peer], "/studio")).toBe(
      "See Data Commons Basics.",
    );
  });
});

// A source a peer's answer cited, by its address there, is that brain's too.
describe("a source with another brain's address", () => {
  const addressed = {
    id: "post:commons",
    title: "Data Commons Basics",
    source: "post",
    entityType: "post",
    entityId: "commons",
    address: "@peer.test/post/commons",
  };

  it("is never linked into this Studio", () => {
    expect(sourceHref(addressed, "/studio")).toBeUndefined();
    expect(
      linkCitedTitles("See Data Commons Basics.", [addressed], "/studio"),
    ).toBe("See Data Commons Basics.");
  });
});

// A new conversation offers what this brain can do, not a blank page.
describe("starters", () => {
  it("offers what the installed pages and types make possible", () => {
    expect(
      chatStarters({
        types: ["post", "note"],
        workspaces: ["unified-inbox:inbox", "content-pipeline:publishing"],
      }),
    ).toEqual([
      "Summarize what is in my inbox this week",
      "What did I publish last month?",
      "Draft a post from my recent notes",
      "What have I been writing about lately?",
    ]);
    expect(chatStarters({ types: [], workspaces: [] })).toEqual([
      "What can you help me with?",
    ]);
  });
});

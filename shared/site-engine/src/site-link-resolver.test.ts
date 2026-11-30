import { describe, expect, it } from "bun:test";
import { createSiteLinkResolver, siteLinks } from "./site-link-resolver";

const routes = [
  { path: "/", sourceEntityType: undefined, sourceEntityId: undefined },
  { path: "/posts", sourceEntityType: "post" },
  {
    path: "/posts/notes-from-the-rhizome",
    sourceEntityType: "post",
    sourceEntityId: "notes",
  },
  {
    path: "/series/notes",
    sourceEntityType: "series",
    sourceEntityId: "notes",
  },
  { path: "/docs/release", sourceEntityType: "doc", sourceEntityId: "release" },
];

describe("links to entries on the site", () => {
  it("maps every entry with a page to its address", () => {
    expect(siteLinks(routes)).toEqual({
      "post/notes": "/posts/notes-from-the-rhizome",
      "series/notes": "/series/notes",
      "doc/release": "/docs/release",
    });
  });

  it("resolves the full form, and a short id only where it names one entry", () => {
    const resolve = createSiteLinkResolver(siteLinks(routes));
    expect(resolve("post/notes")).toBe("/posts/notes-from-the-rhizome");
    expect(resolve("release")).toBe("/docs/release");
    // Two entries are called "notes": a short link to it names neither.
    expect(resolve("notes")).toBeUndefined();
    // Obsidian's heading part and extension are not part of the entry.
    expect(resolve("doc/release.md#Steps")).toBe("/docs/release");
    expect(resolve("post/draft")).toBeUndefined();
  });
});

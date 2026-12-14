import { describe, expect, it } from "bun:test";
import { EntityUrlGenerator, entityPageUrl } from "../src/entity-url-generator";

// What a visitor's answer may list as its sources: the pieces of work the
// site names, or, on a site that names none, any type it has pages for.
describe("EntityUrlGenerator.isCitable", () => {
  it("is the types the site marks citable", () => {
    const urls = new EntityUrlGenerator({
      post: { label: "Essay", citable: true },
      deck: { label: "Presentation", citable: true },
      topic: { label: "Topic" },
      "social-post": { label: "Social Post", citable: false },
    });
    expect(
      ["post", "deck", "topic", "social-post", "note"].filter((type) =>
        urls.isCitable(type),
      ),
    ).toEqual(["post", "deck"]);
  });

  it("is every type with pages when the site marks none", () => {
    const urls = new EntityUrlGenerator({
      post: { label: "Post" },
      topic: { label: "Topic" },
    });
    expect(
      ["post", "topic", "note"].filter((type) => urls.isCitable(type)),
    ).toEqual(["post", "topic"]);
  });

  it("excludes an explicit false even when no type opts in", () => {
    const urls = new EntityUrlGenerator({
      post: { label: "Post", citable: false },
      topic: { label: "Topic" },
    });
    expect(urls.isCitable("post")).toBe(false);
    expect(urls.isCitable("topic")).toBe(true);
    expect(urls.isCitable("note")).toBe(false);
    // Citation selection does not remove the page or become access control.
    expect(urls.hasRoute("post")).toBe(true);
  });

  it("links and cites nothing of a type the site publishes no pages for", () => {
    const urls = new EntityUrlGenerator({
      topic: { label: "Topic", pages: false },
      post: { label: "Post" },
    });
    expect(urls.hasRoute("topic")).toBe(false);
    expect(urls.isCitable("topic")).toBe(false);
    expect(urls.hasRoute("post")).toBe(true);
  });

  it("can exclude every configured type", () => {
    const urls = new EntityUrlGenerator({
      post: { label: "Post", citable: false },
      topic: { label: "Topic", citable: false },
    });
    expect(["post", "topic"].filter((type) => urls.isCitable(type))).toEqual(
      [],
    );
  });

  it("is nothing without a site's display", () => {
    expect(new EntityUrlGenerator().isCitable("post")).toBe(false);
  });
});

describe("an entry's page address", () => {
  const display = { post: { label: "Essay" } };

  it("is the site's route for its type, by slug, at the site's domain", () => {
    expect(
      entityPageUrl(display, "https://yeehaa.io", {
        entityType: "post",
        id: "scale",
        metadata: { slug: "scale-without-a-center" },
      }),
    ).toBe("https://yeehaa.io/essays/scale-without-a-center");
    expect(
      entityPageUrl(display, "https://yeehaa.io", {
        entityType: "post",
        id: "scale",
        metadata: {},
      }),
    ).toBe("https://yeehaa.io/essays/scale");
  });

  it("is nothing for a type the site gives no page, or a brain with no site", () => {
    const entry = { entityType: "note", id: "tea", metadata: {} };
    expect(entityPageUrl(display, "https://yeehaa.io", entry)).toBeUndefined();
    expect(
      entityPageUrl(display, undefined, { ...entry, entityType: "post" }),
    ).toBeUndefined();
  });
});

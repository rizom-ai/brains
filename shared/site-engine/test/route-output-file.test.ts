import { describe, expect, it } from "bun:test";
import { generateSitemap, NOT_FOUND_ROUTE_PATH, routeOutputFile } from "../src";

describe("routeOutputFile", () => {
  it("writes a page into its own directory, the home page at the root", () => {
    expect(routeOutputFile("/")).toBe("index.html");
    expect(routeOutputFile("/about")).toBe("about/index.html");
    expect(routeOutputFile("/about/team/")).toBe("about/team/index.html");
  });

  it("writes the site's /404 page as 404.html, which the server answers unknown paths with", () => {
    expect(NOT_FOUND_ROUTE_PATH).toBe("/404");
    expect(routeOutputFile("/404")).toBe("404.html");
  });
});

describe("the not-found page in the sitemap", () => {
  it("is left out: it is no page to index", () => {
    const sitemap = generateSitemap(
      [{ path: "/" }, { path: NOT_FOUND_ROUTE_PATH }],
      "https://example.com",
      "2026-07-22T00:00:00.000Z",
    );
    expect(sitemap).toContain("<loc>https://example.com/</loc>");
    expect(sitemap).not.toContain("/404");
  });
});

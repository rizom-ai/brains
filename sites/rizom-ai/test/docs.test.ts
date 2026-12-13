import { describe, expect, test } from "bun:test";
import site from "../src";

// The documentation is the docs brain's, at docs.rizom.ai: rizom.ai links
// there and builds no docs pages of its own.
describe("the documentation, at docs.rizom.ai", () => {
  test("rizom.ai has no /docs page", () => {
    expect(site.routes.find((route) => route.path === "/docs")).toBeUndefined();
  });

  test("rizom.ai shows no doc or guide pages", () => {
    expect(site.entityDisplay["doc"]).toBeUndefined();
    expect(site.entityDisplay["guide"]).toBeUndefined();
  });

  test("rizom.ai carries no styles for the docs' pages", () => {
    expect(site.themeOverride ?? "").not.toContain("docs-handbook");
  });
});

import { describe, expect, it } from "bun:test";
import { formPage } from "../src/page";

describe("a form's own page and the site's theme", () => {
  it("holds a fixed light or dark theme in its markup", () => {
    expect(formPage("<p>x</p>", { title: "T", theme: "light" })).toContain(
      'data-theme="light"',
    );
  });

  it("follows the visitor's preference when the site's mode is system", () => {
    const page = formPage("<p>x</p>", { title: "T", theme: "system" });
    expect(page).toMatch(/<html[^>]*data-theme="dark"/);
    expect(page).toContain("prefers-color-scheme: dark");
  });
});

import { describe, expect, it } from "bun:test";
import { formDefinitionSchema } from "@brains/forms";
import { EDITOR_SCRIPT, renderEditor } from "../src/editor";
import { OPENING_HEADERS, PAGE_HEADERS, minePage } from "../src/page";
import { PAPER_CSS, paperBar } from "../src/paper";
import { PASTE_FORM } from "../src";

/** The site's one bar, My paperstages marked. */
const BAR = paperBar({ current: "mine" });

const page = (query: string, mine?: { key: string; title: string }[]): string =>
  minePage({ themeCSS: "", mine, query: new URLSearchParams(query) });

describe("My paperstages, on the editor's paper", () => {
  it("carries the site's bar in every state", () => {
    const states = [
      page(""),
      page("sent=1"),
      page("", [{ key: "a".repeat(64), title: "A talk" }]),
    ];
    for (const html of states) {
      expect(html).toContain(BAR);
      expect(html).toContain('class="ps-paper ps-mine"');
      expect(html).toContain(PAPER_CSS);
    }
  });

  it("uses the one field and a secondary button for the email", () => {
    const html = page("");
    expect(html).toContain('class="ps-field" type="email"');
    expect(html).toContain(
      '<button class="ps-btn ps-btn--secondary" type="submit">',
    );
  });

  it("says only to check the inbox once a link is sent, or to enter its code here", () => {
    const html = page("sent=1");
    expect(html).toContain("Check your inbox");
    expect(html).not.toContain('type="email"');
    expect(html).toContain('action="/paperstage/signin/code"');
    expect(html).toContain("Or enter the code from the email");
    expect(html).toContain('autocomplete="one-time-code"');
    expect(page("sent=1&code=wrong")).toContain("That code didn't work.");
    expect(page("sent=1&code=rate-limited")).toContain("Too many tries.");
  });

  it("lists each paperstage with Open and Edit, and a way to sign out", () => {
    const key = "b".repeat(64);
    const html = page("", [{ key, title: "A <talk>" }]);
    expect(html).toContain("A &lt;talk&gt;");
    expect(html).toContain(`href="/paperstage/${key}">Open</a>`);
    expect(html).toContain(`href="/write?edit=${key}">Edit</a>`);
    expect(html).toContain("Sign out");
  });
});

describe("The editor's email for drawing", () => {
  it("takes the code from the email too, once a link is sent", () => {
    const html = renderEditor(
      formDefinitionSchema.parse(PASTE_FORM.definition),
      { token: "t" },
    );
    expect(html).toContain("data-access-code");
    expect(html).toContain("Or enter the code from the email");
    expect(EDITOR_SCRIPT).toContain('"/paperstage/draw/code"');
    // The served script keeps its patterns whole.
    expect(EDITOR_SCRIPT).toContain(String.raw`/^\d{6}$/.test(code)`);
    expect(EDITOR_SCRIPT).toContain(String.raw`replace(/\s/g, "")`);
  });
});

describe("the paperstage pages' policy", () => {
  it("lets the site's analytics beacon load and report, on every page and sample", () => {
    for (const headers of [PAGE_HEADERS, OPENING_HEADERS]) {
      const csp = headers["Content-Security-Policy"] ?? "";
      expect(csp).toMatch(
        /script-src [^;]*https:\/\/static\.cloudflareinsights\.com/,
      );
      expect(csp).toMatch(/connect-src [^;]*https:\/\/cloudflareinsights\.com/);
      expect(csp).toContain("object-src 'none'");
    }
  });
});

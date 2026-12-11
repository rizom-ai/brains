import { describe, expect, it } from "bun:test";
import { formDefinitionSchema } from "@brains/forms";
import { EDITOR_SCRIPT, renderEditor } from "../src/editor";
import { minePage, missingPage } from "../src/page";
import { PAPER_CSS, siteBar } from "../src/paper";
import { PASTE_FORM } from "../src";

/** The site's one bar: the mark home, the gallery, My paperstages and Write one. */
const BAR =
  '<header class="ps-editor__bar"><a class="ps-editor__home" href="/">Paperstage</a><nav class="ps-editor__nav" aria-label="Paperstage"><a href="/paperstages">Gallery</a><a href="/paperstage/mine" aria-current="page"><span class="ps-editor__long">My paperstages</span><span class="ps-editor__short">Mine</span></a><a class="ps-editor__try" href="/write">Write one</a></nav></header>';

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

  it("uses the editor's field and button for the email", () => {
    const html = page("");
    expect(html).toContain('class="ps-paper__field" type="email"');
    expect(html).toContain('<button class="ps-paper__go" type="submit">');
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

describe("The site's bar, on the pages around the editor", () => {
  it("goes home, to the gallery, My paperstages and the editor, the page it is on marked", () => {
    expect(siteBar("mine")).toBe(BAR);
    const plain = siteBar();
    expect(plain).not.toContain("aria-current");
    expect(plain).toContain(
      '<a class="ps-editor__home" href="/">Paperstage</a>',
    );
  });

  it("frames a missing and an expired paperstage, with a way to make one", () => {
    for (const expired of [false, true]) {
      const html = missingPage("", expired);
      expect(html).toContain(siteBar());
      expect(html).toContain(PAPER_CSS);
      expect(html).toContain('class="ps-paper ps-mine"');
      expect(html).toContain('href="/write">Make a paperstage</a>');
    }
    expect(missingPage("", true)).toContain("This paperstage has expired");
    expect(missingPage("", false)).toContain("unclaimed paperstages do");
  });

  it("names the list when signed in", () => {
    expect(
      minePage({
        themeCSS: "",
        mine: [],
        query: new URLSearchParams(),
      }),
    ).toContain("<h2>My paperstages</h2>");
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

describe("The editor's bar", () => {
  it("reaches the gallery and My paperstages too, where there is room", () => {
    const html = renderEditor(
      formDefinitionSchema.parse(PASTE_FORM.definition),
      { token: "t" },
    );
    expect(html).toContain(
      '<nav class="ps-editor__nav" aria-label="Paperstage"><a href="/paperstages">Gallery</a><a href="/paperstage/mine">',
    );
    expect(html).not.toContain('class="ps-editor__try"');
  });

  it("is drawn from the same paper", () => {
    const html = renderEditor(
      formDefinitionSchema.parse(PASTE_FORM.definition),
      { token: "t" },
    );
    expect(html).toContain(PAPER_CSS);
    expect(html).toContain(
      '<a class="ps-editor__home" href="/">Paperstage</a>',
    );
  });
});

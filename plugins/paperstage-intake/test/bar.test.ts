import { describe, expect, it } from "bun:test";
import { formDefinitionSchema } from "@brains/forms";
import { renderToStaticMarkup } from "react-dom/server";
import { renderEditor } from "../src/editor";
import { minePage, missingPage } from "../src/page";
import { PAPER_CSS, barCrumb, barSlotName, paperBar } from "../src/paper";
import { PRICING_BAR_SLOT, barSlots } from "../src/bar-slots";
import { PASTE_FORM } from "../src";

/** The words and links of a bar, in order, as a visitor meets them. */
function barOrder(html: string): string[] {
  const bar = /<header class="ps-bar">([\s\S]*?)<\/header>/.exec(html)?.[1];
  if (bar === undefined) throw new Error("no bar");
  return [
    ...bar.matchAll(
      /<a class="ps-bar__mark"|<span class="ps-bar__crumb"|<a href="\/paperstages"|<a href="\/paperstage\/mine"|data-play-open|data-menu-toggle|class="[^"]*ps-bar__primary[^"]*"[^>]*>([^<]*)</g,
    ),
  ].map(([match, primary]) =>
    primary !== undefined
      ? `primary:${primary}`
      : match.includes("mark")
        ? "mark"
        : match.includes("crumb")
          ? "crumb"
          : match.includes("mine")
            ? "Mine"
            : match.includes("paperstages")
              ? "Gallery"
              : match.includes("play")
                ? "Play"
                : "More",
  );
}

const editor = (draft?: Record<string, string>): string =>
  renderEditor(formDefinitionSchema.parse(PASTE_FORM.definition), {
    token: "t",
    ...(draft && { draft }),
  });

describe("The one bar", () => {
  it("has the mark home, Gallery, Mine and the page's one primary, Write one", () => {
    expect(barOrder(paperBar())).toEqual([
      "mark",
      "Gallery",
      "Mine",
      "primary:Write one",
    ]);
    expect(paperBar()).toContain(
      '<a class="ps-bar__mark" href="/">Paperstage</a>',
    );
    expect(paperBar()).toContain('href="/write">Write one</a>');
  });

  it("names its links apart from the footer's Paperstage ones", () => {
    expect(paperBar()).toContain('<nav class="ps-bar__nav" aria-label="Main">');
  });

  it("marks the page it is on, and no other", () => {
    expect(paperBar({ current: "gallery" })).toContain(
      '<a href="/paperstages" aria-current="page">Gallery</a>',
    );
    expect(paperBar({ current: "mine" })).toContain(
      '<a href="/paperstage/mine" aria-current="page">Mine</a>',
    );
    expect(paperBar()).not.toContain("aria-current");
  });

  it("puts where the visitor is beside the mark, escaped", () => {
    const html = paperBar({ crumb: barCrumb("A <talk>") });
    expect(barOrder(html).slice(0, 2)).toEqual(["mark", "crumb"]);
    expect(html).toContain("A &lt;talk&gt;");
  });

  it("leaves the primary out where the page is itself the way to write", () => {
    expect(barOrder(paperBar({ primary: false }))).toEqual([
      "mark",
      "Gallery",
      "Mine",
    ]);
  });

  it("is offered to the site's layout, one slot per page it marks, with its paper", () => {
    const slots = barSlots("paperstage-paste");
    expect(slots.map((slot) => slot.slotName)).toEqual([
      barSlotName(),
      barSlotName("gallery"),
      barSlotName("mine"),
      PRICING_BAR_SLOT,
    ]);
    const gallery = slots.find(
      (slot) => slot.slotName === barSlotName("gallery"),
    );
    const element = gallery?.render();
    if (!element) throw new Error("no gallery bar");
    const html = renderToStaticMarkup(element);
    expect(html).toContain(paperBar({ current: "gallery" }));
    expect(html).toContain(".ps-bar {");
  });

  it("leaves the Pricing page its own one primary: the bar there has none", () => {
    const pricing = barSlots("paperstage-paste").find(
      (slot) => slot.slotName === PRICING_BAR_SLOT,
    );
    const element = pricing?.render();
    if (!element) throw new Error("no pricing bar");
    expect(barOrder(renderToStaticMarkup(element))).toEqual([
      "mark",
      "Gallery",
      "Mine",
    ]);
    expect(PRICING_BAR_SLOT).toBe("paperstage-bar:pricing");
  });
});

describe("The editor's bar", () => {
  it("is the same bar: its talk, Gallery, Mine, Play, ⋯, then Create share link", () => {
    expect(barOrder(editor())).toEqual([
      "mark",
      "crumb",
      "Gallery",
      "Mine",
      "Play",
      "More",
      "primary:Create share link",
    ]);
    expect(editor()).toContain(PAPER_CSS);
  });

  it("says Save when it edits a made paperstage", () => {
    const html = editor({ edit: "a".repeat(64) });
    expect(barOrder(html).at(-1)).toBe("primary:Save");
  });

  it("plays Play as a secondary and Create share link as the primary", () => {
    const html = editor();
    expect(html).toMatch(
      /<button[^>]*class="ps-btn ps-btn--secondary[^"]*"[^>]*data-play-open/,
    );
    expect(html).toMatch(
      /<button class="ps-btn ps-btn--primary ps-bar__primary"[^>]*type="submit">Create share link</,
    );
  });
});

describe("⋯ on a phone", () => {
  const menu = (html: string): string =>
    /<section class="ps-editor__menu"[^>]*data-menu[\s\S]*?<\/section>/.exec(
      html,
    )?.[0] ?? "";

  it("leads to Gallery and My paperstages first, the talk's own settings after", () => {
    const html = menu(editor());
    const gallery = html.indexOf('href="/paperstages"');
    const mine = html.indexOf('href="/paperstage/mine"');
    const stage = html.indexOf("data-stage-tile");
    expect(gallery).toBeGreaterThan(-1);
    expect(gallery).toBeLessThan(mine);
    expect(mine).toBeLessThan(stage);
    expect(html).toContain(">Gallery</a>");
    expect(html).toContain(">My paperstages</a>");
    expect(html.match(/href="\/paperstage\/mine"/g)).toHaveLength(1);
  });

  it("ends with Create share link, the one primary", () => {
    const html = menu(editor());
    expect(html).toMatch(
      /<button class="ps-btn ps-btn--primary ps-btn--big ps-menu__make" type="submit">Create share link<\/button>\s*<\/section>/,
    );
    expect(html.match(/class="[^"]*ps-btn--primary/g)).toHaveLength(1);
  });

  it("leads nowhere else: the site's shortcuts are gone", () => {
    expect(editor()).not.toContain("data-site-links");
  });
});

describe("The starter", () => {
  const starter = (): string =>
    /<section class="ps-editor__starter"[^>]*data-starter[\s\S]*?<\/section>/.exec(
      editor(),
    )?.[0] ?? "";

  it("wears the site's bar without Write one, which it is", () => {
    expect(starter()).toContain(paperBar({ primary: false }));
  });

  it("has one primary, and no other way to My paperstages", () => {
    const html = starter();
    expect(html.match(/class="[^"]*ps-btn--primary/g)).toHaveLength(1);
    expect(html).toMatch(
      /<button[^>]*class="ps-btn ps-btn--primary ps-btn--big"[^>]*data-starter-write/,
    );
    expect(html.match(/\/paperstage\/mine/g)).toHaveLength(1);
    expect(html).not.toContain("Home</a>");
  });
});

describe("The pages around the editor", () => {
  it("each have one top heading, the missing and expired links' too", () => {
    for (const html of [
      minePage({
        themeCSS: "",
        mine: undefined,
        query: new URLSearchParams(""),
      }),
      minePage({
        themeCSS: "",
        mine: undefined,
        query: new URLSearchParams("sent=1"),
      }),
      minePage({ themeCSS: "", mine: [], query: new URLSearchParams("") }),
      missingPage("", false),
      missingPage("", true),
    ]) {
      expect(html.match(/<h1[ >]/g)?.length).toBe(1);
      expect(html).not.toContain("<h2");
    }
  });

  const mine = (query = "", list?: { key: string; title: string }[]): string =>
    minePage({ themeCSS: "", mine: list, query: new URLSearchParams(query) });

  it("wear the bar, My paperstages marked", () => {
    for (const html of [mine(), mine("sent=1"), mine("", [])])
      expect(html).toContain(paperBar({ current: "mine" }));
  });

  it("title My paperstages, with Open and Edit as secondaries, Sign out quiet, and no second Write", () => {
    const key = "b".repeat(64);
    const html = mine("", [{ key, title: "A talk" }]);
    expect(html).toContain("<h1>My paperstages</h1>");
    expect(html).toContain(
      `<a class="ps-btn ps-btn--secondary ps-btn--sm" href="/paperstage/${key}">Open</a>`,
    );
    expect(html).toContain(
      `<a class="ps-btn ps-btn--secondary ps-btn--sm" href="/write?edit=${key}">Edit</a>`,
    );
    expect(html).toContain(
      '<button class="ps-btn ps-btn--quiet" type="submit">Sign out</button>',
    );
    expect(html).not.toContain("Make a paperstage");
    expect(html.match(/class="[^"]*ps-btn--primary/g)).toHaveLength(1);
  });

  it("offer the gallery as the way on from a missing link", () => {
    for (const expired of [false, true]) {
      const html = missingPage("", expired);
      expect(html).toContain(paperBar());
      expect(html).toContain(
        '<a class="ps-btn ps-btn--secondary" href="/paperstages">Go to the gallery</a>',
      );
      expect(html).not.toContain("Make a paperstage");
      expect(html.match(/class="[^"]*ps-btn--primary/g)).toHaveLength(1);
    }
  });
});

describe("The paper's lines", () => {
  // The theme's light border is white, so fields and secondary buttons lost
  // their edge on the light paper: the strong line is the ink at 24%, which
  // reads on light paper and, from the light ink, on dark paper.
  it("draws the strong line from the ink, never the theme's white border", () => {
    const strong = /--ps-line-strong: ([^;]+);/.exec(PAPER_CSS)?.[1];
    expect(strong).toBe(
      "color-mix(in srgb, var(--color-text, #18132a) 24%, transparent)",
    );
    expect(PAPER_CSS).toMatch(/\.ps-field \{[^}]*var\(--ps-line-strong\)/);
    expect(PAPER_CSS).toMatch(
      /\.ps-btn--secondary \{[^}]*border-color: var\(--ps-line-strong\)/,
    );
  });
});

describe("Names", () => {
  it("writes one, makes it and saves it, nowhere the old names", () => {
    expect(PASTE_FORM.definition.submitLabel).toBe("Create share link");
    expect(PASTE_FORM.definition.title).toBe("Write one");
    const all = editor() + mine() + missingPage("", false);
    for (const old of [
      "Make the paperstage",
      "Make a paperstage",
      ">Paperstages<",
    ])
      expect(all).not.toContain(old);
  });
});

function mine(): string {
  return minePage({ themeCSS: "", mine: [], query: new URLSearchParams() });
}

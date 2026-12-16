import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup as render } from "react-dom/server";
import { Window, type Element, type HTMLElement } from "happy-dom";
import {
  PamphletPrintable,
  PAMPHLET_MAX_SCALE,
  PAMPHLET_MIN_SCALE,
} from "../src/attachments/pamphlet-template";

/**
 * happy-dom has no layout, so the page is measured by a model of one: a
 * page's frame holds 60 lines and the first page's head takes 8 of them. A
 * line holds 10 words at type scale 1 and fewer as the type grows; a label
 * or a card's number takes one line, a title two, a dark block two more than what it holds,
 * and a row of cards the height of its tallest card.
 */
const LINE_PX = 10;
const FRAME_LINES = 60;
const HEAD_LINES = 8;

/** Half the gap between two blocks (0.95em of 10pt type), in px at a scale. */
function spreadCap(scale: number): number {
  return 0.475 * (40 / 3) * scale + 0.01;
}

interface WordChange {
  words: number;
  pages: number;
}

interface Report {
  ok: boolean;
  pages?: number;
  scale?: number;
  reason?: string;
  details?: {
    words: number;
    cut: WordChange | null;
    add: WordChange | null;
    oversized: boolean;
  };
}

type PamphletWindow = Window & { brainMediaReady?: Promise<Report> };

function words(text: string | null): string[] {
  return (text ?? "").split(/\s+/).filter((word) => word.length > 0);
}

function installLayoutModel(window: Window): void {
  const scale = (): number => {
    const root = window.document.querySelector("[data-pamphlet]");
    const value =
      root instanceof window.HTMLElement
        ? root.style.getPropertyValue("--pamphlet-scale")
        : "";
    return Number.parseFloat(value) || 1;
  };
  const lines = (element: Element): number => {
    const classes = element.classList;
    if (classes.contains("pamphlet-head")) return HEAD_LINES;
    if (classes.contains("pamphlet-label")) return 1;
    if (classes.contains("pamphlet-num")) return 1;
    if (classes.contains("pamphlet-card-title")) return 2;
    if (/^H[1-6]$/.test(element.tagName)) return 2;
    if (element.tagName === "P" || element.tagName === "LI") {
      return Math.max(
        1,
        Math.ceil((words(element.textContent).length * scale()) / 10),
      );
    }
    const children = Array.from(element.children).map(lines);
    if (classes.contains("pamphlet-cards")) return Math.max(0, ...children);
    const inner = children.reduce((sum, n) => sum + n, 0);
    return inner + (classes.contains("pamphlet-night") ? 2 : 0);
  };
  const prototype = window.HTMLElement.prototype;
  Object.defineProperty(prototype, "offsetHeight", {
    configurable: true,
    get(this: HTMLElement): number {
      if (!this.classList.contains("pamphlet-flow")) return 0;
      return (
        Array.from(this.children).reduce((sum, c) => sum + lines(c), 0) *
        LINE_PX
      );
    },
  });
  Object.defineProperty(prototype, "clientHeight", {
    configurable: true,
    get(this: HTMLElement): number {
      return this.classList.contains("pamphlet-frame")
        ? FRAME_LINES * LINE_PX
        : 0;
    },
  });
}

function paragraph(index: number, count: number): string {
  return Array.from({ length: count }, (_, i) => `w${index}_${i}`).join(" ");
}

/** Sections of labelled prose: each a label and its paragraphs. */
function sections(
  count: number,
  paragraphs: number,
  wordsEach: number,
): string {
  return Array.from({ length: count }, (_, s) =>
    [
      `## Part ${s}`,
      ...Array.from({ length: paragraphs }, (_, p) =>
        paragraph(s * 100 + p, wordsEach),
      ),
    ].join("\n\n"),
  ).join("\n\n");
}

/** A theme's image roles, as a theme stylesheet states them. */
function svg(name: string): string {
  return `url("data:image/svg+xml,%3Csvg%20id%3D%22${name}%22%2F%3E")`;
}

const BRAND_THEME = `:root {
  --brand-wordmark: ${svg("wordmark")};
  --brand-mark: ${svg("mark")};
  --brand-glyph-brain: ${svg("brain")};
}`;

/** The pamphlet in a browser, laid out by its own script. */
async function layOut(
  body: string,
  pages: number | null = null,
  themeCSS = "",
): Promise<{ window: PamphletWindow; report: Report }> {
  const window: PamphletWindow = new Window({ url: "http://localhost/" });
  installLayoutModel(window);
  window.document.write(
    `<style>${themeCSS}</style>` +
      render(
        <PamphletPrintable
          title="Common Sense"
          body={body}
          subtitle="The case for collective intelligence"
          author="Rizom Foundation"
          date="2026-12-15"
          brandLabel="rizom"
          pages={pages}
        />,
      ),
  );
  const script = window.document.querySelector("script");
  window.eval(script?.textContent ?? "");
  const ready = window.brainMediaReady;
  if (!ready) throw new Error("The pamphlet declared no readiness");
  return { window, report: await ready };
}

function laidOutPages(window: Window): Element[] {
  return Array.from(window.document.querySelectorAll(".pamphlet-page"));
}

function flows(window: Window): HTMLElement[] {
  return Array.from(window.document.querySelectorAll(".pamphlet-flow")).filter(
    (flow): flow is HTMLElement => flow instanceof window.HTMLElement,
  );
}

/** The essay's words as the pages print them, labels and titles aside. */
function bodyWords(window: Window): string[] {
  return flows(window).flatMap((flow) =>
    Array.from(flow.querySelectorAll("p")).flatMap((p) =>
      words(p.textContent).filter((word) => /^w\d+_\d+$/.test(word)),
    ),
  );
}

describe("pamphlet layout", () => {
  it("fills exactly the pages it is given, the last nearly full", async () => {
    const { window, report } = await layOut(sections(4, 3, 90), 2);

    expect(report).toMatchObject({ ok: true, pages: 2 });
    expect(report.scale).toBeLessThanOrEqual(PAMPHLET_MAX_SCALE);
    expect(report.scale).toBeGreaterThanOrEqual(PAMPHLET_MIN_SCALE);
    expect(laidOutPages(window)).toHaveLength(2);
    const frame = FRAME_LINES * LINE_PX;
    flows(window).forEach((flow) => {
      expect(flow.offsetHeight).toBeLessThanOrEqual(frame);
    });
    expect(flows(window).at(-1)?.offsetHeight ?? 0).toBeGreaterThanOrEqual(
      frame * 0.9,
    );
  });

  it("sets the type as large as still fills the pages", async () => {
    const short = await layOut(sections(4, 3, 80), 2);
    const long = await layOut(sections(4, 3, 90), 2);

    expect(short.report.ok).toBe(true);
    expect(long.report.ok).toBe(true);
    expect(short.report.scale ?? 0).toBeGreaterThan(long.report.scale ?? 0);
  });

  it("aims for the page count nearest the text when none is given", async () => {
    const { report } = await layOut(sections(2, 3, 85));

    expect(report).toMatchObject({ ok: true, pages: 1 });
  });

  it("keeps every word once, in order, splitting a section across pages", async () => {
    const body = sections(4, 3, 90);
    const { window } = await layOut(body, 2);

    expect(bodyWords(window)).toEqual(
      words(body).filter((word) => /^w\d+_\d+$/.test(word)),
    );
    const carried = window.document.querySelectorAll(".pamphlet-cont");
    expect(carried.length).toBeGreaterThan(0);
    // A section carried over goes on without its label.
    carried.forEach((section) => {
      expect(section.querySelector(".pamphlet-label")).toBeNull();
    });
  });

  it("prints the masthead, title and subtitle at the head of the first page", async () => {
    const { window } = await layOut(sections(2, 3, 85));
    const [first] = flows(window);
    const head = first?.firstElementChild;

    expect(head?.className).toContain("pamphlet-head");
    expect(head?.querySelector(".pamphlet-wordmark")?.textContent).toBe(
      "rizom",
    );
    expect(head?.querySelector(".pamphlet-doclabel")?.textContent).toBe(
      "Rizom Foundation · December 2026",
    );
    expect(head?.querySelector("h1")?.textContent).toBe("Common Sense");
    expect(head?.querySelector(".pamphlet-sub")?.textContent).toBe(
      "The case for collective intelligence",
    );
  });

  it("numbers every page in its footer, out of the pages printed", async () => {
    const { window } = await layOut(sections(4, 3, 90), 2);

    expect(
      laidOutPages(window).map((page) => [
        page.querySelector(".pamphlet-foot-title")?.textContent,
        page.querySelector(".pamphlet-folio")?.textContent,
      ]),
    ).toEqual([
      ["Common Sense", "1 / 2"],
      ["Common Sense", "2 / 2"],
    ]);
  });

  it("turns the essay's marks into the house style's blocks", async () => {
    const body = [
      "## Vision",
      paragraph(1, 100),
      "## The change runs through two steps",
      "### Memory they own",
      paragraph(2, 40),
      "### Connection without a center",
      paragraph(3, 40),
      `*${paragraph(4, 20)} **collective intelligence**.*`,
      "## Mission {.dark}",
      paragraph(5, 60),
      "## How it spreads {.columns}",
      "### Hubs",
      paragraph(6, 30),
      "### Partners",
      paragraph(7, 30),
      `> ${paragraph(8, 40)}\n>\n> — Jan Hein Hoogstad, founder`,
    ].join("\n\n");
    const { window, report } = await layOut(body, 1);

    expect(report.ok).toBe(true);
    const doc = window.document;
    expect(
      Array.from(doc.querySelectorAll(".pamphlet-label")).map(
        (label) => label.textContent,
      ),
    ).toEqual([
      "Vision",
      "The change runs through two steps",
      "Mission",
      "How it spreads",
    ]);
    expect(doc.querySelector(".pamphlet-lede")?.textContent).toBe(
      paragraph(1, 100),
    );
    const cards = Array.from(doc.querySelectorAll(".pamphlet-card"));
    expect(
      cards.map((card) => [
        card.querySelector(".pamphlet-num")?.textContent ?? null,
        card.querySelector(".pamphlet-card-title")?.textContent,
      ]),
    ).toEqual([
      ["01", "Memory they own"],
      ["02", "Connection without a center"],
      [null, "Hubs"],
      [null, "Partners"],
    ]);
    expect(doc.querySelector(".pamphlet-statement strong")?.textContent).toBe(
      "collective intelligence",
    );
    expect(
      doc.querySelector(".pamphlet-night .pamphlet-label")?.textContent,
    ).toBe("Mission");
    expect(doc.querySelector(".pamphlet-columns")).not.toBeNull();
    expect(doc.querySelector(".pamphlet-quote .pamphlet-by")?.textContent).toBe(
      "— Jan Hein Hoogstad, founder",
    );
  });

  it("numbers a card by the code it is titled with, stops and all, and not in a dark block", async () => {
    const body = [
      "## Five assumptions",
      "### A1",
      paragraph(1, 30),
      "### A2.",
      paragraph(2, 30),
      "## Goals {.dark}",
      "### Memory they own",
      paragraph(3, 60),
      "### Hubs",
      paragraph(4, 60),
      sections(1, 3, 80),
    ].join("\n\n");
    const { window, report } = await layOut(body, 1);

    expect(report.ok).toBe(true);
    expect(
      Array.from(window.document.querySelectorAll(".pamphlet-card")).map(
        (card) => [
          card.querySelector(".pamphlet-num")?.textContent ?? null,
          card.querySelector(".pamphlet-card-title")?.textContent ?? null,
        ],
      ),
    ).toEqual([
      ["A1", null],
      ["A2", null],
      [null, "Memory they own"],
      [null, "Hubs"],
    ]);
  });

  it("starts a new page at a page title", async () => {
    const body = [
      sections(1, 2, 60),
      "# How it spreads",
      sections(1, 5, 100).replace("Part 0", "Hubs"),
    ].join("\n\n");
    const { window, report } = await layOut(body, 2);

    expect(report.ok).toBe(true);
    const second = laidOutPages(window)[1];
    expect(
      second?.querySelector(".pamphlet-flow")?.firstElementChild.textContent,
    ).toBe("How it spreads");
  });

  it("keeps a label with what follows it, never alone at a page's foot", async () => {
    // At the largest type the first page has one line left: room for the
    // label alone, not the statement under it.
    const body = [
      "## Opening",
      ...[1, 2, 3, 4].map((p) => paragraph(p, 100)),
      paragraph(5, 10),
      "## How it spreads",
      `*${paragraph(80, 20)}*`,
      sections(1, 5, 90),
    ].join("\n\n");
    const { window, report } = await layOut(body, 2);

    expect(report.ok).toBe(true);
    const strandedLabels = flows(window)
      .map((flow) => flow.lastElementChild)
      .filter(
        (block) =>
          block.children.length === 1 &&
          block.firstElementChild.classList.contains("pamphlet-label"),
      )
      .map((block) => block.textContent);
    expect(strandedLabels).toEqual([]);
  });

  it("moves a block of cards to the next page whole", async () => {
    const cards = [
      "## Five assumptions",
      ...Array.from({ length: 3 }, (_, i) =>
        [`### A${i + 1}`, paragraph(60 + i, 150)].join("\n\n"),
      ),
    ].join("\n\n");
    const body = [sections(1, 4, 100), cards, sections(1, 4, 75)].join("\n\n");
    const { window, report } = await layOut(body, 2);

    expect(report.ok).toBe(true);
    const block = window.document.querySelector(".pamphlet-cards");
    if (!block) throw new Error("The cards went missing");
    expect(laidOutPages(window)[1]?.contains(block)).toBe(true);
    expect(window.document.querySelectorAll(".pamphlet-card")).toHaveLength(3);
  });

  it("refuses text too long for its pages, naming the words to cut", async () => {
    const { report } = await layOut(sections(4, 3, 90), 1);

    expect(report.ok).toBe(false);
    expect(report.reason).toMatch(/cut about \d+ words/i);
    expect(report.details).toMatchObject({
      words: 4 * 3 * 90 + 4 * 2,
      cut: { pages: 1 },
      add: null,
      oversized: false,
    });
    expect(report.details?.cut?.words).toBeGreaterThan(0);
  });

  it("refuses text too short for its pages, naming the words to add", async () => {
    const { report } = await layOut(sections(2, 3, 60), 2);

    expect(report.ok).toBe(false);
    expect(report.reason).toMatch(/add about \d+ words/i);
    expect(report.details).toMatchObject({ cut: null, add: { pages: 2 } });
    expect(report.details?.add?.words).toBeGreaterThan(0);
  });

  // Larger type spills the full first page past the page title onto a page
  // of its own, so only more words on the short last page fill both.
  it("names the words to add when a page title leaves the last page short", async () => {
    const body = [
      sections(1, 5, 100),
      "# How it spreads",
      "## Hubs",
      paragraph(90, 100),
    ].join("\n\n");
    const { report } = await layOut(body, 2);

    expect(report.ok).toBe(false);
    expect(report.reason).toMatch(/add about \d+ words/i);
    expect(report.details).toMatchObject({ cut: null, add: { pages: 2 } });
  });

  it("signs the masthead with the theme's wordmark and sets its mark beside the title", async () => {
    const { window } = await layOut(sections(2, 3, 85), null, BRAND_THEME);
    const head = flows(window)[0]?.querySelector(".pamphlet-head");

    const wordmark = head?.querySelector("img.pamphlet-wordmark-img");
    expect(wordmark?.getAttribute("alt")).toBe("rizom");
    expect(wordmark?.getAttribute("src")).toContain("wordmark");
    expect(
      head?.querySelector(".pamphlet-joint img")?.getAttribute("src"),
    ).toContain("%22mark%22");
  });

  it("types the brand, with no mark, when the theme draws none", async () => {
    const { window } = await layOut(sections(2, 3, 85));
    const head = flows(window)[0]?.querySelector(".pamphlet-head");

    expect(head?.querySelector("img")).toBeNull();
    expect(head?.querySelector(".pamphlet-joint")).toBeNull();
  });

  it("sets highlighted and artwork fields whole, and marks a card with the theme's pictogram", async () => {
    const body = [
      sections(1, 3, 80),
      "## Who gets to know what? {.highlight}",
      paragraph(70, 40),
      "## Connected by choice {.artwork}",
      paragraph(71, 40),
      "## Two steps",
      "### Memory they own {.brain}",
      paragraph(72, 30),
    ].join("\n\n");
    const { window, report } = await layOut(body, 1, BRAND_THEME);

    expect(report.ok).toBe(true);
    const doc = window.document;
    const highlight = doc.querySelector(".pamphlet-highlight-field");
    const artwork = doc.querySelector(".pamphlet-artwork-field");
    expect(highlight?.querySelector(".pamphlet-label")?.textContent).toBe(
      "Who gets to know what?",
    );
    expect(artwork?.querySelector(".pamphlet-label")?.textContent).toBe(
      "Connected by choice",
    );
    expect(highlight?.hasAttribute("data-splittable")).toBe(false);
    expect(artwork?.hasAttribute("data-splittable")).toBe(false);
    const card = doc.querySelector(".pamphlet-card");
    expect(
      card?.querySelector("img.pamphlet-glyph")?.getAttribute("src"),
    ).toContain("brain");
    expect(card?.querySelector(".pamphlet-num")).toBeNull();
    expect(card?.querySelector(".pamphlet-card-title")?.textContent).toBe(
      "Memory they own",
    );
  });

  it("opens a section on one rule, its cards drawing none of their own", async () => {
    const body = [
      sections(1, 3, 80),
      "## Two steps",
      "### Memory they own {.brain}",
      paragraph(73, 30),
      "### Connection without a center {.network}",
      paragraph(74, 30),
    ].join("\n\n");
    const { window } = await layOut(body, 1, BRAND_THEME);

    const cards = [...window.document.querySelectorAll(".pamphlet-card")];
    expect(cards.length).toBe(2);
    const rules = cards.map(
      (card) => window.getComputedStyle(card).borderTopStyle || "none",
    );
    expect(rules.join(",")).toBe("none,none");
  });

  it("shares the space left at a page's foot between its sections, a closing field set on the foot", async () => {
    const body = [
      sections(2, 2, 105),
      "## The Rizom Foundation {.artwork}",
      paragraph(75, 20),
    ].join("\n\n");
    const { window, report } = await layOut(body, 1);

    expect(report.ok).toBe(true);
    const [flow] = flows(window);
    if (!flow) throw new Error("no page");
    const spread = Number.parseFloat(
      flow.style.getPropertyValue("--pamphlet-spread"),
    );
    const blocks = flow.querySelectorAll(":scope > .pamphlet-block").length;
    const spacer = flow.querySelector(".pamphlet-spacer");
    const field = flow.querySelector(".pamphlet-artwork-field");
    const leftover = FRAME_LINES * LINE_PX - flow.offsetHeight;
    const spacerHeight = Number.parseFloat(
      spacer instanceof window.HTMLElement ? spacer.style.height : "",
    );

    expect(leftover).toBeGreaterThan(0);
    expect(spread).toBeGreaterThan(0);
    expect(spread).toBeLessThanOrEqual(spreadCap(report.scale ?? 1));
    expect(spacer?.nextElementSibling ?? null).toBe(field);
    expect(Math.round(spread * (blocks - 1) + spacerHeight)).toBe(leftover);
  });

  it("shares no more than the cap, leaving the rest at the foot of a page that ends in prose", async () => {
    const { window, report } = await layOut(sections(3, 2, 70), 1);

    expect(report.ok).toBe(true);
    const [flow] = flows(window);
    if (!flow) throw new Error("no page");
    const spread = Number.parseFloat(
      flow.style.getPropertyValue("--pamphlet-spread"),
    );
    expect(spread).toBeGreaterThan(0);
    expect(spread).toBeLessThanOrEqual(spreadCap(report.scale ?? 1));
    expect(flow.querySelector(".pamphlet-spacer")).toBeNull();
  });

  it("refuses a block taller than a page", async () => {
    const body = [
      "## Too much",
      "### One",
      paragraph(1, 700),
      "### Two",
      paragraph(2, 10),
    ].join("\n\n");
    const { report } = await layOut(body, 2);

    expect(report.ok).toBe(false);
    expect(report.details).toMatchObject({ oversized: true });
  });
});

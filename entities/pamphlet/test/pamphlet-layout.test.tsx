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
 * text frame holds 40 lines, a line holds 10 words at type scale 1 and fewer
 * as the type grows, a heading takes two lines and a quote one extra.
 */
const LINE_PX = 10;
const FRAME_LINES = 40;

interface Report {
  ok: boolean;
  pages?: number;
  scale?: number;
  reason?: string;
  details?: {
    words: number;
    cut: { words: number; pages: number } | null;
    add: { words: number; pages: number } | null;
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
    if (/^H[1-6]$/.test(element.tagName)) return Math.ceil(2 * scale());
    const extra = element.tagName === "BLOCKQUOTE" ? 1 : 0;
    return (
      Math.ceil((words(element.textContent).length * scale()) / 10) + extra
    );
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

function essay(paragraphs: number, wordsEach: number): string {
  return Array.from(
    { length: paragraphs },
    (_, i) => `${paragraph(i, wordsEach)}\n`,
  ).join("\n");
}

/** The pamphlet in a browser, laid out by its own script. */
async function layOut(
  body: string,
): Promise<{ window: PamphletWindow; report: Report }> {
  const window: PamphletWindow = new Window({ url: "http://localhost/" });
  installLayoutModel(window);
  window.document.write(
    render(
      <PamphletPrintable
        title="Common Sense, Again"
        body={body}
        subtitle="Addressed to the inhabitants of the network"
        author="A. Writer"
        date="2026-12-15"
        brandLabel="example.com"
      />,
    ),
  );
  const script = window.document.querySelector("script");
  window.eval(script?.textContent ?? "");
  const ready = window.brainMediaReady;
  if (!ready) throw new Error("The pamphlet declared no readiness");
  return { window, report: await ready };
}

function textPages(window: Window): Element[] {
  return Array.from(window.document.querySelectorAll(".pamphlet-text"));
}

function flowWords(window: Window): string[] {
  return textPages(window).flatMap((page) =>
    Array.from(page.querySelectorAll(".pamphlet-flow > *")).flatMap((block) =>
      words(block.textContent),
    ),
  );
}

describe("pamphlet layout", () => {
  it("fills a folded booklet at the largest type that fits", async () => {
    // 10 paragraphs of 8 lines at the largest type: two full text pages.
    const { window, report } = await layOut(essay(10, 65));

    expect(report).toMatchObject({
      ok: true,
      pages: 4,
      scale: PAMPHLET_MAX_SCALE,
    });
    expect(window.document.querySelectorAll(".pamphlet-page")).toHaveLength(4);
    expect(textPages(window)).toHaveLength(2);
  });

  it("shrinks the type until the text fills a multiple of four pages", async () => {
    // Too long for six text pages at the largest type, too short for ten.
    const { window, report } = await layOut(essay(34, 65));

    expect(report.ok).toBe(true);
    expect((report.pages ?? 0) % 4).toBe(0);
    expect(report.scale).toBeLessThan(PAMPHLET_MAX_SCALE);
    expect(report.scale).toBeGreaterThanOrEqual(PAMPHLET_MIN_SCALE);
    expect(textPages(window)).toHaveLength((report.pages ?? 0) - 2);
  });

  it("keeps every word once, in order, splitting paragraphs across pages", async () => {
    const body = essay(34, 65);
    const { window } = await layOut(body);

    expect(flowWords(window)).toEqual(words(body));
    expect(
      window.document.querySelectorAll(".pamphlet-split").length,
    ).toBeGreaterThan(0);
    expect(
      window.document.querySelectorAll(".pamphlet-cont").length,
    ).toBeGreaterThan(0);
  });

  it("fits every text frame and leaves the last page at least half full", async () => {
    const { window } = await layOut(essay(34, 65));
    const flows = Array.from(
      window.document.querySelectorAll(".pamphlet-flow"),
    ).filter((flow) => flow instanceof window.HTMLElement);
    const frameHeight = FRAME_LINES * LINE_PX;

    flows.forEach((flow) => {
      expect(flow.offsetHeight).toBeLessThanOrEqual(frameHeight);
    });
    expect(flows.at(-1)?.offsetHeight ?? 0).toBeGreaterThanOrEqual(
      frameHeight / 2,
    );
  });

  it("carries a short paragraph end over by splitting earlier, not leaving a gap", async () => {
    // Four paragraphs leave eight lines; 71 of the next 75 words would fit,
    // leaving four alone on the next page.
    const body = [essay(4, 65), paragraph(50, 75), essay(3, 65)].join("\n\n");
    const { window, report } = await layOut(body);

    expect(report.ok).toBe(true);
    const [first, second] = textPages(window);
    expect(
      first?.querySelector(".pamphlet-flow")?.lastElementChild.className,
    ).toContain("pamphlet-split");
    const carried = second?.querySelector(".pamphlet-flow")?.firstElementChild;
    expect(carried?.className).toContain("pamphlet-cont");
    expect(words(carried?.textContent ?? null).length).toBeGreaterThanOrEqual(
      6,
    );
  });

  it("never ends a page on a heading", async () => {
    const body = Array.from(
      { length: 12 },
      (_, i) => `## Section ${i}\n\n${essay(3, 60)}`,
    ).join("\n");
    const { window, report } = await layOut(body);

    expect(report.ok).toBe(true);
    const headings = Array.from(
      window.document.querySelectorAll(".pamphlet-flow > h2"),
    );
    expect(headings).toHaveLength(12);
    // Each heading is followed, on its own page, by the text it introduces.
    expect(
      headings.map((heading) => heading.nextElementSibling.tagName),
    ).toEqual(Array.from({ length: 12 }, () => "P"));
  });

  it("moves a quote to the next page whole rather than splitting it", async () => {
    // Four paragraphs leave eight lines on the first page; the quote needs ten.
    const quote = `> ${paragraph(99, 80)}`;
    const body = [essay(4, 65), quote, essay(3, 65)].join("\n\n");
    const { window, report } = await layOut(body);

    expect(report.ok).toBe(true);
    const quotes = Array.from(
      window.document.querySelectorAll(".pamphlet-flow > blockquote"),
    );
    expect(quotes).toHaveLength(1);
    expect(words(quotes[0]?.textContent ?? "")).toEqual(
      words(paragraph(99, 80)),
    );
    const [placed] = quotes;
    if (!placed) throw new Error("The quote went missing");
    expect(textPages(window)[1]?.contains(placed)).toBe(true);
  });

  it("runs the title and the folio down the outer rail of each text page", async () => {
    const { window } = await layOut(essay(34, 65));

    textPages(window).forEach((page, index) => {
      const folio = index + 2;
      expect(page.querySelector(".pamphlet-running")?.textContent).toBe(
        "Common Sense, Again",
      );
      expect(page.querySelector(".pamphlet-folio")?.textContent).toBe(
        String(folio),
      );
      expect(page.classList.contains(folio % 2 === 0 ? "verso" : "recto")).toBe(
        true,
      );
    });
  });

  it("refuses text no booklet fits, naming the words to cut or add", async () => {
    // Between two and six text pages at every type size.
    const { report } = await layOut(essay(22, 65));

    expect(report.ok).toBe(false);
    expect(report.reason).toMatch(/cut about \d+ words/i);
    expect(report.reason).toMatch(/add about \d+ words/i);
    expect(report.details).toMatchObject({
      words: 22 * 65,
      cut: { pages: 2 },
      add: { pages: 6 },
    });
    expect(report.details?.cut?.words).toBeGreaterThan(0);
    expect(report.details?.add?.words).toBeGreaterThan(0);
  });
});

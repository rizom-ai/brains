import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import type { Window } from "happy-dom";
import { installGlobals, type RestoreGlobals } from "@brains/test-utils";
import { storyRuntimeScript } from "../../src/story/runtime";
import { pageWindow } from "../page-window";

// The shipped script runs on its own in the page, so it is tested by running
// it: any name it borrows from the module it was written in fails here.

let window: Window;
let restoreGlobals: RestoreGlobals;
let tops: number[] = [];

function page(options: {
  viewport: number;
  stages: number;
  chapters: number;
  strip?: number;
}): void {
  const figureStyle = options.strip === undefined ? "" : ' style="--strip: 1"';
  window.document.body.innerHTML = `
    <div class="story">
      <div class="chapters">
        ${Array.from(
          { length: options.chapters },
          (_, i) =>
            `<section class="chapter" id="c${i}"><p class="eyebrow">Chapter ${i}</p></section>`,
        ).join("")}
      </div>
      <figure class="figure spec" data-stage="0" data-stages="${options.stages}"${figureStyle}></figure>
    </div>`;
  Object.assign(window, { innerHeight: options.viewport });
  window.document.querySelectorAll(".chapter").forEach((chapter, i) => {
    Object.assign(chapter, {
      getBoundingClientRect: () => ({ top: tops[i] ?? 0 }),
    });
  });
  const figure = window.document.querySelector(".figure");
  Object.assign(figure ?? {}, {
    getBoundingClientRect: () => ({ top: 74, bottom: options.strip ?? 0 }),
  });
  restoreGlobals = installGlobals({
    window,
    document: window.document,
    innerHeight: options.viewport,
    scrollY: 0,
    addEventListener: window.addEventListener.bind(window),
    getComputedStyle: window.getComputedStyle.bind(window),
  });
}

function run(): void {
  // Evaluated as the page evaluates it: a script with no module around it.
  new Function(storyRuntimeScript)();
}

function scrollTo(next: number[]): void {
  tops = next;
  // The first chapter starts at the top of the page, so its top says how far
  // the page has scrolled.
  Reflect.set(globalThis, "scrollY", Math.max(0, -(next[0] ?? 0)));
  window.dispatchEvent(new window.Event("scroll"));
}

function reading(): {
  stage: string | null | undefined;
  current: string | undefined;
} {
  return {
    stage: window.document.querySelector(".figure")?.getAttribute("data-stage"),
    current: window.document.querySelector(".chapter.is-current")?.id,
  };
}

beforeEach(() => {
  window = pageWindow("/brain");
  tops = [];
});

afterEach(() => {
  restoreGlobals();
  window.close();
});

describe("the shipped story script", () => {
  test("moves the drawing's stage as the chapters pass the reading line beside it", () => {
    page({ viewport: 1000, stages: 3, chapters: 3 });
    tops = [0, 600, 1400];
    expect(run).not.toThrow();
    expect(reading()).toEqual({ stage: "0", current: "c0" });
    // Line at 45%: the second chapter's top at 440 has passed it.
    scrollTo([-700, 440, 1200]);
    expect(reading()).toEqual({ stage: "1", current: "c1" });
    scrollTo([-1800, -1000, 200]);
    expect(reading()).toEqual({ stage: "2", current: "c2" });
    // And back up.
    scrollTo([-700, 460, 1200]);
    expect(reading()).toEqual({ stage: "0", current: "c0" });
  });

  test("inline stories stage the page itself without a sticky figure", () => {
    page({ viewport: 844, stages: 2, chapters: 3 });
    tops = [0, 844, 1688];
    const story = window.document.querySelector(".story");
    story?.querySelector(".figure")?.remove();
    story?.setAttribute("data-stages", "2");
    run();
    expect(story?.getAttribute("data-stage")).toBe("0");
    scrollTo([-1500, -600, 180]);
    expect(story?.getAttribute("data-stage")).toBe("1");
    expect(reading().current).toBe("c2");
    scrollTo([0, 844, 1688]);
    expect(story?.getAttribute("data-stage")).toBe("0");
  });

  test("inline reading keeps keyboard focus clear of the navbar, not an invisible drawing", () => {
    page({ viewport: 844, stages: 2, chapters: 2 });
    tops = [0, 844];
    const doc = window.document;
    const chapter = doc.querySelector("#c0");
    if (!chapter) throw new Error("Missing story");
    doc.querySelector(".figure")?.remove();
    doc.querySelector(".story")?.setAttribute("data-stages", "2");
    chapter.innerHTML =
      '<div class="bar"></div><input type="radio" id="pick"><label for="pick">Read</label>';
    Object.assign(doc.querySelector(".bar") ?? {}, {
      getBoundingClientRect: () => ({ height: 65, bottom: 65 }),
    });
    const input = doc.querySelector("input");
    if (!input) throw new Error("Missing control");
    const scrolls: string[] = [];
    Object.assign(input, {
      matches: (selector: string) => selector === ":focus-visible",
    });
    Object.assign(doc.querySelector("label") ?? {}, {
      getBoundingClientRect: () => ({
        top: 110 + (tops[0] ?? 0),
        bottom: 154 + (tops[0] ?? 0),
      }),
      scrollIntoView: ({ block }: { block: string }) => scrolls.push(block),
    });
    run();
    input.dispatchEvent(new window.Event("focusin", { bubbles: true }));
    expect(scrolls).toEqual([]);
    scrollTo([-80, 764]);
    input.dispatchEvent(new window.Event("focusin", { bubbles: true }));
    expect(scrolls).toEqual(["center"]);
  });

  test("reveals the start of a tall article link under a stacked drawing", () => {
    page({ viewport: 568, stages: 2, chapters: 2, strip: 265 });
    tops = [-200, 215];
    const link = window.document.createElement("a");
    window.document.querySelector("#c1")?.append(link);
    const scrolls: string[] = [];
    Object.assign(link, {
      matches: (selector: string) => selector === ":focus-visible",
      getBoundingClientRect: () => ({ top: 232, bottom: 560 }),
      scrollIntoView: ({ block }: { block: string }) => scrolls.push(block),
    });
    run();
    link.dispatchEvent(new window.Event("focusin", { bubbles: true }));
    expect(scrolls).toEqual(["start"]);
  });

  test("selecting a reply replays the message without moving a visible exchange", () => {
    page({ viewport: 844, stages: 1, chapters: 1 });
    tops = [0];
    const chapter = window.document.querySelector("#c0");
    if (!chapter) throw new Error("Missing chapter");
    chapter.innerHTML =
      '<fieldset class="exchange"><input type="radio" name="m" checked><input type="radio" name="m"></fieldset>';
    const exchange = chapter.querySelector("fieldset");
    const reply = chapter.querySelectorAll("input")[1];
    if (!exchange || !reply) throw new Error("Missing turn");
    const scrolls: string[] = [];
    Object.assign(exchange, {
      getBoundingClientRect: () => ({ top: 80, bottom: 520, height: 440 }),
      scrollIntoView: ({ block }: { block: string }) => scrolls.push(block),
    });
    run();
    reply.click();
    expect(exchange.classList.contains("replaying")).toBe(true);
    expect(scrolls).toEqual([]);
  });

  test("Studio reveals the selected capture only when it is below the fold", () => {
    page({ viewport: 640, stages: 1, chapters: 1 });
    tops = [0];
    const chapter = window.document.querySelector("#c0");
    if (!chapter) throw new Error("Missing chapter");
    chapter.innerHTML =
      '<fieldset class="studio-review"><input type="radio" name="demo"><input type="radio" name="demo"></fieldset>';
    const review = chapter.querySelector("fieldset");
    if (!review) throw new Error("Missing Studio");
    const scrolls: string[] = [];
    Object.assign(review, {
      getBoundingClientRect: () => ({ top: 80, bottom: 760 + (tops[0] ?? 0) }),
      scrollIntoView: ({ block }: { block: string }) => scrolls.push(block),
    });
    run();
    review.querySelectorAll("input")[0]?.click();
    expect(scrolls).toEqual(["start"]);
    scrollTo([-200]);
    review.querySelectorAll("input")[1]?.click();
    expect(scrolls).toEqual(["start"]);
  });

  test("reads at the visible strip edge in both directions, never at a reserved margin", () => {
    page({ viewport: 844, stages: 2, chapters: 2, strip: 310 });
    tops = [0, 312];
    const figure = window.document.querySelector(".figure");
    if (!figure) throw new Error("Missing figure");
    figure.setAttribute("style", "--strip: 1; margin-bottom: 20px");
    run();
    expect(reading()).toEqual({ stage: "0", current: "c0" });
    scrollTo([-1, 311]);
    expect(reading()).toEqual({ stage: "1", current: "c1" });
    scrollTo([0, 312]);
    expect(reading()).toEqual({ stage: "0", current: "c0" });
  });

  test("keeps reading after the last illustrated chapter and restores the strip on reversal", () => {
    page({ viewport: 800, stages: 2, chapters: 4, strip: 290 });
    tops = [0, 300, 900, 1400];
    const figure = window.document.querySelector(".figure");
    Object.assign(figure ?? {}, {
      getBoundingClientRect: () => ({ bottom: Math.min(290, tops[2] ?? 0) }),
    });
    run();
    expect(reading()).toEqual({ stage: "0", current: "c0" });
    scrollTo([-850, -550, 50, 550]);
    expect(reading()).toEqual({ stage: "1", current: "c2" });
    scrollTo([-1310, -1010, -410, 90]);
    expect(reading()).toEqual({ stage: "1", current: "c3" });
    scrollTo([0, 300, 900, 1400]);
    expect(reading()).toEqual({ stage: "0", current: "c0" });
  });

  test("an initially open exchange does not steal scroll; opening behind the strip clears it", () => {
    page({ viewport: 844, stages: 2, chapters: 2, strip: 340 });
    tops = [0, 800];
    const note = window.document.createElement("details");
    note.className = "excerpt";
    note.innerHTML = "<summary>Question</summary>";
    note.open = true;
    const scrolls: string[] = [];
    Object.assign(note, {
      getBoundingClientRect: () => ({ top: 312 }),
      scrollIntoView: ({ block }: { block: string }) => scrolls.push(block),
    });
    window.document.querySelector("#c1")?.append(note);
    run();
    note.dispatchEvent(new window.Event("toggle"));
    expect(scrolls).toEqual([]);
    scrollTo([-500, 300]);
    note.dispatchEvent(new window.Event("toggle"));
    expect(scrolls).toEqual(["start"]);
  });

  test("holds the last stage when a page has more chapters than stages", () => {
    page({ viewport: 1000, stages: 2, chapters: 4 });
    tops = [0, 800, 1600, 2400];
    run();
    scrollTo([-2400, -1600, -800, 0]);
    expect(reading()).toEqual({ stage: "1", current: "c3" });
  });

  test("reads just under the strip when the drawing is stacked above the chapters", () => {
    page({ viewport: 844, stages: 3, chapters: 3, strip: 428 });
    tops = [428, 1200, 2000];
    expect(run).not.toThrow();
    // A chapter at the strip's bottom is the one being read, though it is
    // below 45% of the viewport.
    expect(reading()).toEqual({ stage: "0", current: "c0" });
    scrollTo([-400, 428, 1300]);
    expect(reading()).toEqual({ stage: "1", current: "c1" });
  });
});

// The Ask room lights the Brains whose published work an answer cites.
describe("the Ask room listens to the network's answer", () => {
  const brains = ["becca.rizom.ai", "jo.rizom.ai", "sam.rizom.ai"];
  function opening(): void {
    window.document.body.innerHTML = `
      <div class="story" data-ask-room="">
        <div class="chapters">
          <div class="net-layer" data-ask-drawing="">
              <svg class="net-svg">
                ${brains.map((b) => `<line class="net-thread" data-brain="${b}"></line>`).join("")}
                ${brains.map((b) => `<g class="net-reply" data-brain="${b}"></g>`).join("")}
                <circle class="net-lantern"></circle>
              </svg>
              <ul class="net-marks">
                ${brains.map((b) => `<li class="net-mark" data-brain="${b}" data-ask-mark="${b}"><a href="/agents/${b}" aria-label="${b.split(".")[0]}"></a></li>`).join("")}
              </ul>
              <ol class="net-names">
                ${brains.map((b) => `<li class="net-name" data-brain="${b}">${b.split(".")[0]}</li>`).join("")}
              </ol>
              <figcaption>Select a Brain</figcaption>
          </div>
          <section class="chapter chapter--opening" id="hero">
            <div class="ask"><div data-ask-box="">
              <ul class="brain-box-sources">
                <li data-ask-source="post:handoffs"><a href="#">Handoffs</a></li>
                <li data-ask-source="post:what-a-brain-is"><a href="#">What a brain is</a></li>
              </ul>
            </div></div>
          </section>
        </div>
        <figure class="figure" data-stage="0" data-stages="6"></figure>
      </div>`;
    restoreGlobals = installGlobals({
      window,
      document: window.document,
      innerHeight: 900,
      scrollY: 0,
      addEventListener: window.addEventListener.bind(window),
      getComputedStyle: window.getComputedStyle.bind(window),
      CustomEvent: window.CustomEvent,
    });
    new Function(storyRuntimeScript)();
  }
  function answer(
    sources: Array<{ id: string; brain?: { name: string; url?: string } }>,
  ): void {
    window.document.querySelector("[data-ask-box]")?.dispatchEvent(
      new window.CustomEvent("ask:sources", {
        bubbles: true,
        detail: { sources: sources.map((s) => ({ title: s.id, ...s })) },
      }),
    );
  }
  const lit = (): string[] =>
    Array.from(window.document.querySelectorAll(".net-mark.is-lit")).map(
      (m) => m.getAttribute("data-brain") ?? "",
    );
  const layer = (): DOMTokenList => {
    const layer = window.document.querySelector(".net-layer");
    if (!layer) throw new Error("Missing drawing");
    return layer.classList;
  };

  test("reviews without sending or credit, then lights only the actual respondent", () => {
    opening();
    const box = window.document.querySelector("[data-ask-box]");
    const show = (sending: boolean): void => {
      box?.dispatchEvent(
        new window.CustomEvent("ask:consultation", {
          bubbles: true,
          detail: { domains: brains.slice(0, 2), sending },
        }),
      );
    };
    show(false);
    expect(
      window.document.querySelectorAll(".net-mark.is-reviewed"),
    ).toHaveLength(2);
    expect(window.document.querySelector(".is-outgoing")).toBeNull();
    expect(lit()).toEqual([]);
    show(true);
    expect(
      window.document.querySelectorAll(".net-reply.is-outgoing"),
    ).toHaveLength(2);
    expect(lit()).toEqual([]);
    answer([{ id: "jo.rizom.ai", brain: { name: "Jo" } }]);
    expect(
      window.document.querySelector(".is-reviewed,.is-outgoing"),
    ).toBeNull();
    expect(lit()).toEqual(["jo.rizom.ai"]);
  });

  test("lights the brains an answer's sources came from, and dims the rest", () => {
    opening();
    answer([
      {
        id: "post:handoffs",
        brain: { name: "Becca", url: "https://becca.rizom.ai" },
      },
      {
        id: "note:x",
        brain: { name: "Jo", url: "https://jo.rizom.ai/" },
      },
    ]);
    expect(lit()).toEqual(["becca.rizom.ai", "jo.rizom.ai"]);
    expect(layer().contains("has-replies")).toBe(true);
    expect(layer().contains("is-rizom")).toBe(false);
    expect(
      window.document
        .querySelector('.net-thread[data-brain="becca.rizom.ai"]')
        ?.classList.contains("is-lit"),
    ).toBe(true);
    expect(
      window.document
        .querySelector('.net-reply[data-brain="sam.rizom.ai"]')
        ?.classList.contains("is-lit"),
    ).toBe(false);
    expect(
      window.document
        .querySelector('.net-name[data-brain="jo.rizom.ai"]')
        ?.classList.contains("is-lit"),
    ).toBe(true);
  });

  test("traces a directory citation by its id, even in an earlier reply, never by a guessed byline", () => {
    opening();
    const doc = window.document;
    const host = doc.querySelector("[data-ask-box]");
    if (!host) throw new Error("Missing box");
    host.innerHTML = `<article class="guest-assistant"><li data-ask-source="agent:jo.rizom.ai">Jo</li></article>`;
    answer([{ id: "agent:jo.rizom.ai" }, { id: "agent:unknown.test" }]);
    expect(lit()).toEqual(["jo.rizom.ai"]);
    expect(layer().contains("is-rizom")).toBe(false);
    host.insertAdjacentHTML(
      "beforeend",
      '<article class="guest-assistant">Next</article>',
    );
    answer([{ id: "agent:unknown.test" }]);
    expect(lit()).toEqual([]);
    expect(layer().contains("is-rizom")).toBe(false);
    host
      .querySelector("li")
      ?.dispatchEvent(new window.MouseEvent("mousemove", { bubbles: true }));
    expect(
      doc.querySelector(".net-mark.is-hot")?.getAttribute("data-brain"),
    ).toBe("jo.rizom.ai");
  });

  test("lights the center for Rizom's own pieces, by name when a brain has no address", () => {
    opening();
    answer([
      { id: "post:what-a-brain-is" },
      { id: "note:y", brain: { name: "sam" } },
    ]);
    expect(layer().contains("is-rizom")).toBe(true);
    expect(lit()).toEqual(["sam.rizom.ai"]);
  });

  test("lets go for an answer without sources, and relights for the next", () => {
    opening();
    answer([
      {
        id: "post:handoffs",
        brain: { name: "Becca", url: "https://becca.rizom.ai" },
      },
    ]);
    answer([]);
    expect(lit()).toEqual([]);
    expect(layer().contains("has-replies")).toBe(false);
    answer([
      {
        id: "note:x",
        brain: { name: "Jo", url: "https://jo.rizom.ai" },
      },
    ]);
    expect(lit()).toEqual(["jo.rizom.ai"]);
  });

  test("only completed chat replies offer a compact drawing, including replies without sources", () => {
    opening();
    const doc = window.document;
    const toggle = doc.querySelector(".net-layer")?.querySelector("button");
    if (!toggle) throw new Error("Missing network disclosure");
    const expanded = (): string | null => toggle.getAttribute("aria-expanded");
    expect(expanded()).toBeNull();
    doc.dispatchEvent(
      new window.CustomEvent("ask:sources", { detail: { sources: [] } }),
    );
    expect(expanded()).toBeNull();
    answer([{ id: "post:handoffs", brain: { name: "Becca" } }]);
    expect(expanded()).toBe("false");
    expect(toggle.textContent).toContain("becca");
    toggle.click();
    expect(expanded()).toBe("true");
    doc.dispatchEvent(new window.CustomEvent("ask:aimed"));
    expect(expanded()).toBe("false");
    toggle.click();
    answer([]);
    expect(expanded()).toBe("false");
    expect(toggle.textContent).not.toContain("becca");
  });

  test("points both ways: a listed source lights its brain, a brain flags its source", () => {
    opening();
    answer([
      {
        id: "post:handoffs",
        brain: { name: "Becca", url: "https://becca.rizom.ai" },
      },
    ]);
    const row = window.document.querySelector(
      '[data-ask-source="post:handoffs"]',
    );
    if (!row) throw new Error("Missing source row");
    row.dispatchEvent(new window.Event("mousemove", { bubbles: true }));
    expect(
      window.document
        .querySelector('.net-mark[data-brain="becca.rizom.ai"]')
        ?.classList.contains("is-hot"),
    ).toBe(true);
    expect(layer().contains("tracing")).toBe(true);
    row.dispatchEvent(new window.Event("mouseout", { bubbles: true }));
    expect(layer().contains("tracing")).toBe(false);
    expect(window.document.querySelector(".net-mark.is-hot")).toBeNull();
    const mark = window.document.querySelector(
      '.net-mark[data-brain="becca.rizom.ai"] a',
    );
    if (!mark) throw new Error("Missing mark");
    mark.dispatchEvent(new window.Event("mousemove", { bubbles: true }));
    expect(row.hasAttribute("data-ask-hot")).toBe(true);
  });

  test("only traces an inline link with an unambiguous source in the same answer", () => {
    opening();
    const box = window.document.querySelector("[data-ask-box]");
    if (!box) throw new Error("Missing Ask box");
    box.innerHTML = `<article class="guest-assistant">
      <p><a href="https://example.org/article">A citation</a></p>
      <ul><li data-ask-source="post:article" data-ask-brain="Becca"><a href="https://example.org/article">The article</a></li></ul>
    </article>
    <article class="guest-assistant"><p><a href="https://example.org/article">Not cited here</a></p></article>`;
    answer([{ id: "post:article", brain: { name: "Becca" } }]);
    const [direct, other] = box.querySelectorAll("p a");
    direct?.dispatchEvent(new window.Event("focusin", { bubbles: true }));
    expect(
      window.document
        .querySelector(".net-mark.is-hot")
        ?.getAttribute("data-brain"),
    ).toBe("becca.rizom.ai");
    direct?.dispatchEvent(new window.Event("focusout", { bubbles: true }));
    other?.dispatchEvent(new window.Event("focusin", { bubbles: true }));
    expect(window.document.querySelector(".net-mark.is-hot")).toBeNull();
    box
      .querySelector("ul")
      ?.insertAdjacentHTML(
        "beforeend",
        '<li data-ask-source="second"><a href="https://example.org/article">Same URL</a></li>',
      );
    direct?.dispatchEvent(new window.Event("focusin", { bubbles: true }));
    expect(window.document.querySelector(".net-mark.is-hot")).toBeNull();
    expect(lit()).toEqual(["becca.rizom.ai"]);
  });

  test("the same source id in two replies traces only its own Brain", () => {
    opening();
    const box = window.document.querySelector("[data-ask-box]");
    if (!box) throw new Error("Missing Ask box");
    const reply = (name: string): string => `<article class="guest-assistant">
      <p><a href="https://example.org/record">A citation</a></p>
      <ul><li data-ask-source="post:record" data-ask-brain="${name}"><a href="https://example.org/record">Record</a></li></ul>
    </article>`;
    box.innerHTML = reply("Becca");
    answer([{ id: "post:record", brain: { name: "Becca" } }]);
    box.insertAdjacentHTML("beforeend", reply("Jo"));
    answer([{ id: "post:record", brain: { name: "Jo" } }]);
    const citation = box.querySelector("p a");
    citation?.dispatchEvent(new window.Event("focusin", { bubbles: true }));
    expect(
      window.document
        .querySelector(".net-mark.is-hot")
        ?.getAttribute("data-brain"),
    ).toBe("becca.rizom.ai");
    citation?.dispatchEvent(new window.Event("focusout", { bubbles: true }));
    expect(lit()).toEqual(["jo.rizom.ai"]);
    const jo = window.document.querySelector('[data-ask-mark="jo.rizom.ai"] a');
    jo?.dispatchEvent(new window.Event("focusin", { bubbles: true }));
    expect(box.querySelectorAll("[data-ask-hot]")).toHaveLength(1);
    expect(
      box.querySelector("[data-ask-hot]")?.getAttribute("data-ask-brain"),
    ).toBe("Jo");
    // An unsourced follow-up must not make Jo's citation untraceable.
    box.insertAdjacentHTML(
      "beforeend",
      '<article class="guest-assistant">No sources here.</article>',
    );
    answer([]);
    box
      .querySelectorAll("p a")[1]
      ?.dispatchEvent(new window.Event("focusin", { bubbles: true }));
    expect(
      window.document
        .querySelector(".net-mark.is-hot")
        ?.getAttribute("data-brain"),
    ).toBe("jo.rizom.ai");
    expect(lit()).toEqual([]);
  });

  test("closing a saved answer restores the conversation's sources, not an empty drawing", () => {
    opening();
    answer([{ id: "post:handoffs", brain: { name: "Jo" } }]);
    const saved = window.document.createElement("details");
    saved.setAttribute(
      "data-ask-answer",
      JSON.stringify([{ id: "post:handoffs", brain: { name: "Becca" } }]),
    );
    saved.innerHTML =
      '<summary>Handovers?</summary><ul><li data-ask-source="post:handoffs" data-ask-brain="Becca">Saved source</li></ul>';
    window.document.querySelector(".chapters")?.append(saved);
    saved.open = true;
    saved.dispatchEvent(new window.Event("toggle"));
    expect(lit()).toEqual(["becca.rizom.ai"]);
    window.document
      .querySelector('[data-ask-mark="becca.rizom.ai"] a')
      ?.dispatchEvent(new window.Event("focusin", { bubbles: true }));
    expect(saved.querySelector("[data-ask-hot]")).not.toBeNull();
    expect(
      window.document.querySelector("[data-ask-box] [data-ask-hot]"),
    ).toBeNull();
    saved.open = false;
    saved.dispatchEvent(new window.Event("toggle"));
    expect(lit()).toEqual(["jo.rizom.ai"]);
    expect(window.document.querySelector("[data-ask-hot]")).toBeNull();
  });

  test("a pin survives pointer exit, Escape returns to the real contributors", () => {
    opening();
    answer([{ id: "post:x", brain: { name: "Jo" } }]);
    const mark = window.document.querySelector(
      '[data-ask-mark="becca.rizom.ai"] a',
    );
    if (!mark) throw new Error("Missing mark");
    mark.dispatchEvent(new window.Event("mousemove", { bubbles: true }));
    mark.dispatchEvent(
      new window.MouseEvent("click", { bubbles: true, cancelable: true }),
    );
    mark.dispatchEvent(new window.Event("mouseout", { bubbles: true }));
    expect(mark.getAttribute("aria-pressed")).toBe("true");
    expect(layer().contains("inspecting")).toBe(true);
    window.document.dispatchEvent(
      new window.KeyboardEvent("keydown", { key: "Escape" }),
    );
    expect(mark.getAttribute("aria-pressed")).toBe("false");
    expect(layer().contains("inspecting")).toBe(false);
    expect(lit()).toEqual(["jo.rizom.ai"]);
  });

  test("Tab reaches a pinned profile, and Escape returns to its Brain", () => {
    opening();
    const doc = window.document;
    const [becca, jo] =
      doc.querySelector(".net-marks")?.querySelectorAll("a") ?? [];
    if (!becca || !jo) throw new Error("Missing Brain links");
    const key = (value: string, shiftKey = false): void => {
      doc.activeElement.dispatchEvent(
        new window.KeyboardEvent("keydown", {
          key: value,
          shiftKey,
          bubbles: true,
          cancelable: true,
        }),
      );
    };
    becca.focus();
    key(" ");
    key("Tab");
    expect(doc.activeElement.getAttribute("aria-label")).toBe("becca profile");
    jo.dispatchEvent(new window.Event("mousemove", { bubbles: true }));
    expect(doc.activeElement.getAttribute("aria-label")).toBe("becca profile");
    key("Tab", true);
    expect(doc.activeElement === becca).toBe(true);
    key("Tab");
    key("Escape");
    expect(doc.activeElement === becca).toBe(true);
    expect(becca.getAttribute("aria-pressed")).toBe("false");
    expect(doc.querySelector("figcaption a")).toBeNull();
    key(" ");
    key("Tab");
    key("Tab");
    expect(doc.activeElement === jo).toBe(true);
  });

  test("a source from an unknown external Brain isn't attributed to Rizom", () => {
    opening();
    answer([{ id: "post:external", brain: { name: "Not on this map" } }]);
    expect(layer().contains("is-rizom")).toBe(false);
    expect(lit()).toEqual([]);
  });
});

describe("the Asked-before chapter lights the network", () => {
  const brains = ["becca.rizom.ai", "jo.rizom.ai"];
  const kept = JSON.stringify([
    {
      id: "post:handoffs",
      title: "Handoffs",
      brain: { name: "Becca", url: "https://becca.rizom.ai/" },
    },
  ]);
  function home(): void {
    window.document.body.innerHTML = `
      <div class="story" data-ask-room="">
        <div class="chapters">
          <div class="net-layer" data-ask-drawing="">
            <svg class="net-svg">
              ${brains.map((b) => `<line class="net-thread" data-brain="${b}"></line>`).join("")}
            </svg>
            <ul class="net-marks">
              ${brains.map((b) => `<li class="net-mark" data-brain="${b}" data-ask-mark="${b}"><a href="/agents/${b}" aria-label="${b.split(".")[0]}"></a></li>`).join("")}
            </ul>
          </div>
          <section class="chapter chapter--opening" id="hero"></section>
          <section class="chapter" id="arc"><p class="eyebrow">Arc</p></section>
          <section class="chapter asked" id="asked" data-lights-network="">
            <p class="eyebrow">Asked before</p>
            <div class="net-layer net-layer--asked">
              <ul class="net-marks">
                ${brains.map((b) => `<li class="net-mark" data-brain="${b}" data-ask-mark="${b}"><a href="/agents/${b}" aria-label="${b.split(".")[0]}"></a></li>`).join("")}
              </ul>
            </div>
            <div class="asked__list">
              <details name="asked" data-ask-answer='${kept}'>
                <summary>How do brains hand work over?</summary>
                <ul class="asked__sources">
                  <li data-ask-source="post:handoffs" data-ask-brain="Becca"><a href="#">Handoffs</a></li>
                </ul>
              </details>
              <details name="asked" data-ask-answer="[]">
                <summary>What is a brain?</summary>
              </details>
            </div>
          </section>
          <section class="chapter" id="doors"><p class="eyebrow">Doors</p></section>
        </div>
        <figure class="figure" data-stage="0" data-stages="7"></figure>
      </div>`;
    window.document.querySelectorAll(".chapter").forEach((chapter, i) => {
      Object.assign(chapter, {
        getBoundingClientRect: () => ({ top: tops[i] ?? 0 }),
      });
    });
    restoreGlobals = installGlobals({
      window,
      document: window.document,
      innerHeight: 900,
      scrollY: 0,
      addEventListener: window.addEventListener.bind(window),
      getComputedStyle: window.getComputedStyle.bind(window),
      CustomEvent: window.CustomEvent,
    });
    new Function(storyRuntimeScript)();
  }
  function open(index: number, value = true): void {
    const details = window.document.querySelectorAll(
      "details[data-ask-answer]",
    );
    const target = details[index];
    if (!target) throw new Error("No such question");
    // The browser flips the attribute and fires toggle on the element.
    if (value) target.setAttribute("open", "");
    else target.removeAttribute("open");
    target.dispatchEvent(new window.Event("toggle"));
  }
  const lit = (): string[] =>
    Array.from(window.document.querySelectorAll(".net-mark.is-lit")).map(
      (m) => m.getAttribute("data-brain") ?? "",
    );
  const layer = (): DOMTokenList | undefined =>
    window.document.querySelector(".net-layer")?.classList;

  test("opening a question lights the brains its answer drew on, in every drawing, and closing lets go", () => {
    home();
    open(0);
    // The opening's drawing and the chapter's own both answer.
    expect(lit()).toEqual(["becca.rizom.ai", "becca.rizom.ai"]);
    expect(layer()?.contains("has-replies")).toBe(true);
    expect(
      window.document
        .querySelector(".net-layer--asked")
        ?.classList.contains("has-replies"),
    ).toBe(true);
    open(0, false);
    expect(lit()).toEqual([]);
    expect(layer()?.contains("has-replies")).toBe(false);
  });

  test("a question whose answer kept no network source leaves the drawing at rest", () => {
    home();
    open(1);
    expect(lit()).toEqual([]);
    expect(layer()?.contains("has-replies")).toBe(false);
  });

  test("keeps the live network in view while the chapter is under the reading line", () => {
    home();
    const story = window.document.querySelector(".story");
    scrollTo([-2000, -1200, -100, 600]);
    expect(story?.classList.contains("is-asked")).toBe(true);
    scrollTo([-3000, -2200, -1100, -100]);
    expect(story?.classList.contains("is-asked")).toBe(false);
  });
});

describe("the drawing belongs to the page while an answer is open", () => {
  const brains = ["becca.rizom.ai", "jo.rizom.ai"];
  const media: Record<string, boolean> = {};
  let watchers: Array<() => void> = [];
  const mutate = (): void => watchers.forEach((notify) => notify());
  let scrolledTo: number[] = [];
  function rect(
    left: number,
    top: number,
    width: number,
    height: number,
  ): DOMRect {
    return {
      left,
      top,
      width,
      height,
      right: left + width,
      bottom: top + height,
      x: left,
      y: top,
      toJSON: () => ({}),
    };
  }
  function opening(options: { narrow: boolean }): void {
    media["(max-width: 60rem)"] = options.narrow;
    watchers = [];
    scrolledTo = [];
    window.document.body.innerHTML = `
      <div class="story" data-ask-room="">
        <div class="chapters">
          <svg class="net-leads" data-ask-leads="" aria-hidden="true"></svg>
          <div class="net-layer" data-ask-drawing="">
            <svg class="net-stem"></svg>
            <svg class="net-svg">
              ${brains.map((b) => `<line class="net-thread" data-brain="${b}"></line>`).join("")}
            </svg>
            <ul class="net-marks">
              ${brains.map((b) => `<li class="net-mark" data-brain="${b}" data-ask-mark="${b}"><a href="/agents/${b}" aria-label="${b.split(".")[0]}"></a></li>`).join("")}
            </ul>
          </div>
          <section class="chapter chapter--opening" id="hero">
            <div class="ask"><div class="opening__ask" data-ask-box="">
              <div class="brain-box-scroll">
                <div class="brain-box-dock" data-ask-dock=""></div>
                <ul class="brain-box-sources">
                  <li data-ask-source="post:handoffs" data-ask-brain="Becca"><a href="#">Handoffs</a></li>
                  <li data-ask-source="post:what-a-brain-is"><a href="#">What a brain is</a></li>
                </ul>
              </div>
            </div></div>
          </section>
        </div>
        <figure class="figure" data-stage="0" data-stages="7"></figure>
      </div>`;
    // The lead layer is fixed to the viewport, so its own box is the frame.
    const leadLayer = window.document.querySelector("[data-ask-leads]");
    Object.assign(leadLayer ?? {}, {
      getBoundingClientRect: () => rect(0, 0, 1440, 900),
    });
    window.document.querySelectorAll("[data-ask-source]").forEach((row, i) => {
      Object.assign(row, {
        getBoundingClientRect: () => rect(80, 400 + i * 40, 300, 24),
      });
    });
    window.document.querySelectorAll(".net-mark").forEach((mark, i) => {
      Object.assign(mark, {
        getBoundingClientRect: () => rect(900 + i * 100, 200, 26, 26),
      });
    });
    const scroller = window.document.querySelector(".brain-box-scroll");
    if (!scroller) throw new Error("fixture");
    Object.assign(scroller, {
      getBoundingClientRect: () => rect(60, 100, 360, 600),
      scrollTo: (options: { top: number }) => {
        scrolledTo.push(options.top);
      },
    });
    // The conversation's measurements are read-only on the element itself.
    Object.defineProperty(scroller, "clientHeight", { value: 600 });
    Object.defineProperty(scroller, "scrollTop", { value: 0, writable: true });
    class Watcher {
      constructor(callback: () => void) {
        watchers.push(callback);
      }
      observe(): void {}
    }
    const matchMedia = (
      query: string,
    ): { matches: boolean; addEventListener: () => void } => ({
      matches: media[query] ?? false,
      addEventListener: (): void => undefined,
    });
    // The leads follow the drawing for a second, each frame asking for the
    // next. One frame shows where they land; running the next one inside it
    // would go on until the second is over or the stack is full.
    let inFrame = false;
    const requestAnimationFrame = (frame: () => void): number => {
      if (inFrame) return 1;
      inFrame = true;
      try {
        frame();
      } finally {
        inFrame = false;
      }
      return 1;
    };
    // The room reads the page's window: its size, media, observers and frames.
    Object.assign(window, {
      innerHeight: 900,
      matchMedia,
      MutationObserver: Watcher,
      requestAnimationFrame,
    });
    restoreGlobals = installGlobals({
      window,
      document: window.document,
      innerHeight: 900,
      scrollY: 0,
      addEventListener: window.addEventListener.bind(window),
      getComputedStyle: window.getComputedStyle.bind(window),
      CustomEvent: window.CustomEvent,
      matchMedia,
      MutationObserver: Watcher,
    });
    new Function(storyRuntimeScript)();
  }
  function answer(
    sources: Array<{ id: string; brain?: { name: string; url?: string } }>,
  ): void {
    window.document.querySelector("[data-ask-box]")?.dispatchEvent(
      new window.CustomEvent("ask:sources", {
        bubbles: true,
        detail: { sources: sources.map((s) => ({ title: s.id, ...s })) },
      }),
    );
  }
  const leads = (): Array<[string | null, string | null]> =>
    Array.from(
      window.document.querySelectorAll("[data-ask-leads] path"),
      (path) => [path.getAttribute("data-lead"), path.getAttribute("d")],
    );
  const becca = {
    id: "post:handoffs",
    brain: { name: "Becca", url: "https://becca.rizom.ai" },
  };

  test("runs the Ask room: a lead from each listed source to its brain's dot, in the layer's frame", () => {
    opening({ narrow: false });
    answer([becca, { id: "post:what-a-brain-is" }]);
    // From just right of Becca's row to just short of her dot; Rizom's own
    // piece has no dot to lead to. The room's own tests cover the rest.
    expect(
      window.document
        .querySelector("[data-ask-leads]")
        ?.getAttribute("viewBox"),
    ).toBe("0 0 1440 900");
    expect(leads()).toEqual([
      ["post:handoffs", "M386 412 C645 412 645 213 904 213"],
    ]);
    answer([]);
    expect(leads()).toEqual([]);
  });

  test("a completed answer folds the map even before the waiting row is removed", () => {
    opening({ narrow: true });
    const doc = window.document;
    const box = doc.querySelector("[data-ask-box]");
    const toggle = doc.querySelector(".net-toggle");
    if (!box || !toggle) throw new Error("Missing phone sheet");
    box.setAttribute("data-ask-sheet", "");
    const message = doc.createElement("article");
    message.className = "guest-message guest-user";
    const waiting = doc.createElement("div");
    waiting.className = "brain-box-waiting";
    box.append(message, waiting);
    mutate();
    answer([becca]);
    mutate();
    waiting.remove();
    mutate();
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    box.append(waiting);
    mutate();
    expect(toggle.hasAttribute("aria-expanded")).toBe(false);
  });

  test("on a phone the drawing joins the open conversation, and comes back when it closes", () => {
    opening({ narrow: true });
    const home = window.document.querySelector(".net-layer");
    const parent = home?.parentElement;
    window.document
      .querySelector("[data-ask-box]")
      ?.setAttribute("data-ask-sheet", "");
    mutate();
    expect(home?.parentElement?.hasAttribute("data-ask-dock")).toBe(true);
    expect(parent?.querySelector("[data-ask-slot]")).not.toBe(null);
    window.document
      .querySelector("[data-ask-box]")
      ?.removeAttribute("data-ask-sheet");
    mutate();
    expect(home?.parentElement).toBe(parent);
    expect(parent?.querySelector("[data-ask-slot]")).toBe(null);
  });
});

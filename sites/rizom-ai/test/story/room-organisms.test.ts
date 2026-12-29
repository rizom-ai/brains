import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { brainOrganism } from "../../src/story/brain-organism";
import { foundationOrganism } from "../../src/foundation/organism";
import { aiRoutes } from "../../src/routes";
import { Sources } from "../../src/story/interludes";

describe("illustration belongs to the story it explains", () => {
  test("the Brain stages its inline artwork without shipping a hidden desktop drawing", () => {
    expect(brainOrganism.stageCount).toBe(8);
    expect(brainOrganism.svg).toBeUndefined();
    const css = brainOrganism.css();
    expect(css).not.toMatch(
      /studio-mirror|opening-voice|#brain-org-n-|commons-org/,
    );
    expect(css).toContain(".source-folding");
    expect(css).toContain(".exchange");
  });

  test("two marked pages gather under one editable draft", () => {
    const svg = renderToStaticMarkup(Sources());
    expect(svg.match(/class="leaf\b/g)).toHaveLength(2);
    expect(svg.match(/class="draft-sheet"/g)).toHaveLength(1);
    const css = brainOrganism.css();
    expect(css).toContain("animation-timeline: --gather");
    expect(css).toContain("animation-timeline: --sources");
    expect(css).toContain("prefers-reduced-motion: no-preference");
  });

  test("the question travels to the peer, the replies return, and the private turn closes the route", () => {
    const css = brainOrganism.css();
    expect(css).toContain(".exchange:has(.reply:checked) .tip");
    expect(css).toContain(".exchange:has(.private:checked) .withheld");
    expect(css).toContain(
      ".exchange:has(.private:checked) :is(.own-mark, .peer-mark, g.trace)",
    );
    expect(css).toContain("animation-timeline: --send");
  });

  test("the Foundation's drawing has a stage for each chapter through the supporters", () => {
    const home = aiRoutes.find((route) => route.path === "/");
    const chapters = (home?.sections ?? []).map((section) => section.id);
    expect(foundationOrganism.stageCount).toBe(chapters.indexOf("support") + 1);
    expect(foundationOrganism.css()).toContain(
      `repeat(${foundationOrganism.stageCount}, auto) [board]`,
    );
    expect(renderToStaticMarkup(foundationOrganism.svg())).toContain(
      "commons-org",
    );
    expect(foundationOrganism.css()).not.toContain(".exchange");
  });
});

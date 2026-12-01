import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { brainOrganism } from "../../src/story/brain-organism";

describe("the homepage's drawing", () => {
  test("opens on the network at rest: you, a small team and the network, joined but still", () => {
    const css = brainOrganism.css();
    expect(css).toContain(
      '.brain-org[data-stage="0"] #brain-org-n-L { cx: 110px; cy: 300px; r: 10px; opacity: 1; }',
    );
    expect(css).toContain(
      '.brain-org[data-stage="0"] #brain-org-n-Y0 { cx: 300px; cy: 227px; r: 5px; opacity: 1; }',
    );
    expect(css).toContain(
      '.brain-org[data-stage="0"] #brain-org-n-N0 { cx: 478px; cy: 248px; r: 5px; opacity: 1; }',
    );
    expect(css).toMatch(
      /\.brain-org\[data-stage="0"\] #brain-org-l-you-team \{[^}]*opacity: 1;/,
    );
    expect(css).toMatch(
      /\.brain-org\[data-stage="0"\] #brain-org-f-you-team \{[^}]*opacity: 0;/,
    );
  });

  test("why a brain: the files draw a home, its roof and walls joined, your lantern lit inside", () => {
    const css = brainOrganism.css();
    expect(css).toContain(
      '.brain-org[data-stage="1"] #brain-org-n-D0 { --x: 300px; --y: 168px; opacity: 1;',
    );
    expect(css).toContain(
      '.brain-org[data-stage="1"] #brain-org-n-L { cx: 300px; cy: 352px; r: 13px; opacity: 1; }',
    );
    // The outline and the eave are drawn, still; the home comes apart after.
    for (const thread of ["h0", "h7", "h-eave"]) {
      expect(css).toMatch(
        new RegExp(
          `\\.brain-org\\[data-stage="1"\\] #brain-org-l-${thread} \\{[^}]*opacity: 1;`,
        ),
      );
      expect(css).toMatch(
        new RegExp(
          `\\.brain-org\\[data-stage="2"\\] #brain-org-l-${thread} \\{[^}]*opacity: 0;`,
        ),
      );
    }
    expect(css).toMatch(
      /\.brain-org\[data-stage="1"\] #brain-org-f-h0 \{[^}]*opacity: 0;/,
    );
    const svg = renderToStaticMarkup(brainOrganism.svg());
    expect(svg).toContain("a home you own");
  });

  test("grows your brain from one lantern through eight stages, one brain among many before the files ring it", () => {
    expect(brainOrganism.stageCount).toBe(8);
    const svg = renderToStaticMarkup(brainOrganism.svg());
    expect(svg.match(/class="o-doc"/g)).toHaveLength(8);
    // Your brain, and every third brain of the economy.
    expect(svg.match(/class="o-lantern"/g)).toHaveLength(1 + 9);
    const css = brainOrganism.css();
    // The files gather into the brain, then ring it at the end.
    expect(css).toContain('.brain-org[data-stage="2"] #brain-org-n-D0');
    expect(css).toMatch(
      /\.brain-org\[data-stage="7"\] #brain-org-n-D0 \{[^}]*opacity: 1;/,
    );
    // The peers light at the collective and stay, faint, at the end.
    expect(css).toMatch(
      /\.brain-org\[data-stage="5"\] #brain-org-n-P0 \{[^}]*opacity: 1;/,
    );
    expect(css).toMatch(
      /\.brain-org\[data-stage="7"\] #brain-org-n-P0 \{[^}]*opacity: 0\.25;/,
    );
    // Where this goes: the economy lights, and only there.
    expect(css).toMatch(
      /\.brain-org\[data-stage="6"\] #brain-org-n-E0 \{[^}]*opacity: 1;/,
    );
    expect(css).toMatch(
      /\.brain-org\[data-stage="7"\] #brain-org-n-E0 \{[^}]*opacity: 0;/,
    );
    expect(css).not.toContain('[data-stage="8"]');
    expect(svg).toContain("your team");
    expect(svg).toContain("a light on the map");
    expect(svg).toContain("one brain among many");
  });
});

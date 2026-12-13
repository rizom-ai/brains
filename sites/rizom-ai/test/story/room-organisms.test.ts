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
      '.brain-org[data-stage="0"] #brain-org-n-Y0 { --x: 300px; --y: 227px; opacity: 1;',
    );
    expect(css).toContain(
      '.brain-org[data-stage="0"] #brain-org-n-N0 { --x: 478px; --y: 248px; opacity: 1;',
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

  test("keeps one joint on the travelling lantern across all eight stages", () => {
    const svg = renderToStaticMarkup(brainOrganism.svg());
    expect(svg.match(/class="brain-joint"/g)).toHaveLength(1);
    for (const name of [
      "file",
      "calendar",
      "person",
      "site",
      "answer",
      "link",
      "terminal",
      "brain",
    ]) {
      expect(svg).toContain(`data-glyph="${name}"`);
    }
    const css = brainOrganism.css();
    for (let stage = 0; stage < brainOrganism.stageCount; stage++) {
      const rules = css.split(`.brain-org[data-stage="${stage}"]`);
      const lantern = rules.find((rule) => rule.startsWith(" #brain-org-n-L "));
      const coordinates = lantern?.match(/cx: ([\d.]+px); cy: ([\d.]+px)/);
      expect(coordinates).toBeDefined();
      expect(
        rules.some((rule) =>
          rule.startsWith(
            ` #brain-org-art-L { --x: ${coordinates?.[1]}; --y: ${coordinates?.[2]}; opacity: 1;`,
          ),
        ),
      ).toBe(true);
    }
  });

  test("unfolds just the two cited files and gives each peer a separate boundary", () => {
    const svg = renderToStaticMarkup(brainOrganism.svg());
    expect(svg.match(/data-excerpt-label="\d"/g)).toEqual([
      'data-excerpt-label="0"',
      'data-excerpt-label="1"',
    ]);
    expect(svg.match(/pathLength="360"/g)).toHaveLength(2);
    expect(svg).toContain('class="shared-link"');
    expect(svg).toContain('class="kept-file"');
    const css = brainOrganism.css();
    const files = css
      .split('.brain-org[data-stage="2"]')
      .filter((rule) => /^ #brain-org-n-D\d \{[^}]*opacity: 1;/.test(rule));
    expect(files.map((file) => file.split(" ")[1])).toEqual([
      "#brain-org-n-D2",
      "#brain-org-n-D5",
    ]);
  });

  test("only the two sources feed the answer, and only one peer receives a pulse", () => {
    const css = brainOrganism.css();
    const flows = (stage: number): string[] =>
      css
        .split(`.brain-org[data-stage="${stage}"]`)
        .filter((rule) => /^ #brain-org-f-\S+ \{[^}]*opacity: 1;/.test(rule));
    expect(flows(2)).toHaveLength(2);
    expect(flows(5)).toHaveLength(1);
    expect(flows(7)).toHaveLength(0);
  });

  test("your Brain joins the wider network as a peer, not its hub", () => {
    const edges = brainOrganism
      .css()
      .split('.brain-org[data-stage="6"]')
      .filter((rule) => /^ #brain-org-l-E\d+-L \{[^}]*opacity: 1;/.test(rule));
    // Two nearest peers, plus one that selects the reader in return.
    expect(edges).toHaveLength(3);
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
    expect(svg).toContain("another team");
    expect(svg).toContain("one brain among many");
  });
});

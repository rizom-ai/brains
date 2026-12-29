/** @jsxImportSource react */
import { describe, expect, test } from "bun:test";
import { createElement } from "react";
import type { ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { z } from "@rizom/site";
import { sectionGroupToTemplates } from "@brains/site-composition";
import { brainSections } from "../src/brain";

const componentSchema = z.custom<ComponentType<Record<string, unknown>>>(
  (value) => typeof value === "function",
);
const propsSchema = z.record(z.string(), z.unknown());
const templates = sectionGroupToTemplates(brainSections);
const lead = {
  cap: "01 · Answers",
  headline: "Ask it *what you know.*",
  body: ["Authored copy.", "A second paragraph."],
};
const cta = { label: "Start a brain ↓", href: "#quickstart" };
const aside = {
  text: "Something particular to you is a plugin.",
  links: [{ label: "Plugin authoring ↗", href: "https://example.com" }],
};
function render(id: string, data: unknown): string {
  const section = brainSections.sections[id];
  if (!section) throw new Error(id);
  return renderToStaticMarkup(
    createElement(
      componentSchema.parse(section.component),
      propsSchema.parse(section.schema.parse(data)),
    ),
  );
}

describe("the Brain page, told as a story", () => {
  test("keeps its section ids", () => {
    expect(Object.keys(brainSections.sections)).toEqual([
      "hero",
      "why",
      "capture",
      "ask",
      "run",
      "connect",
      "your-data",
      "quickstart",
    ]);
  });

  test("the opening is a chapter with the headline, the lede and two doors, without a chat box", () => {
    const html = render("hero", {
      ...lead,
      cap: "The tools",
      headline: "Build the agent that *represents you.*",
      provenance: "· available now",
      primaryCta: cta,
      secondaryCta: { label: "See what it can do", href: "#answers" },
      chat: { title: "Ask Rizom anything." },
      navigation: [cta, cta, cta, cta],
    });
    expect(html).toMatch(/^<section id="brain-hero" class="chapter">/);
    expect(html).not.toContain("platform-hero");
    expect(html).toContain('<p class="eyebrow">The tools</p>');
    expect(html).toContain(
      "<h1><span>Build the agent that </span><em>represents you.</em></h1>",
    );
    expect(html).not.toContain("opening-space");
    expect(html).toContain('<p class="lede">Authored copy.</p>');
    expect(html).toContain("<p>A second paragraph.</p>");
    expect(html).toContain(
      '<p class="doors-in"><a href="#quickstart">Start a brain ↓</a><a href="#answers">See what it can do</a></p>',
    );
    expect(html).not.toContain("data-ask-box");
    expect(html).not.toContain("<textarea");
    expect(html).not.toContain("<script");
    expect(html).not.toContain("chapter-nav");
    expect(html).not.toContain("Ask Rizom anything.");
  });

  test("why a brain, answers, capabilities and the collective are chapters with their aside", () => {
    for (const [id, anchor] of [
      ["why", "why"],
      ["capture", "answers"],
      ["ask", "capabilities"],
      ["connect", "collective"],
    ]) {
      const html = render(id ?? "", { ...lead, aside });
      expect(html).toMatch(
        new RegExp(`^<section id="${anchor}" class="chapter">`),
      );
      expect(html).toContain('<p class="eyebrow">01 · Answers</p>');
      expect(html).toContain("<h2>Ask it <em>what you know.</em></h2>");
      expect(html).toContain(
        '<p class="aside">Something particular to you is a plugin. <a href="https://example.com">Plugin authoring ↗</a></p>',
      );
      expect(html).not.toContain("<img");
      expect(html).not.toContain("<pre");
    }
  });

  test("uses the authored question as the pull quote without repeating it", () => {
    const html = render("why", {
      ...lead,
      body: ["A *note*. “Why now?” Then we asked."],
      aside,
    });
    expect(html).toContain(
      '<p>A <em>note</em>. <span class="spoken">“Why now?”</span> Then we asked.</p>',
    );
  });

  test.each([
    ["capture", "answers", "file"],
    ["connect", "collective", "answer"],
  ] as const)(
    "round-trips the editable evidence for %s and renders native disclosures",
    (id, anchor, icon) => {
      const template = templates[id];
      if (!template?.formatter) throw new Error("Missing chapter formatter");
      const { formatter } = template;
      const data = {
        ...lead,
        aside,
        excerpts: [
          {
            label: "One <source>",
            text: "Read the *original*.",
            links: [
              {
                label: "Notes & figures",
                href: "https://example.org/report#results",
              },
            ],
          },
          { label: "Two", text: "<script>sample</script>", links: [] },
        ],
      };
      const parsed = template.schema.parse(data);
      const stored = formatter.parse(formatter.format(parsed));
      expect(stored).toEqual(parsed);
      const html = render(id, stored);
      expect(
        html.match(
          new RegExp(
            `<details class="excerpt" name="${anchor}"[^>]*><summary>`,
            "g",
          ),
        ),
      ).toHaveLength(2);
      expect(html).toContain(`data-glyph="${icon}"`);
      expect(html).toContain("One &lt;source&gt;");
      expect(html).toContain(
        'Read the <em>original</em>. <a href="https://example.org/report#results">Notes &amp; figures</a></p></details>',
      );
      expect(html).toContain("&lt;script&gt;sample&lt;/script&gt;");
      expect(render(id, { ...lead, aside })).not.toContain("<details");
      expect(() =>
        render(id, {
          ...data,
          excerpts: [...data.excerpts, ...data.excerpts, ...data.excerpts],
        }),
      ).toThrow();
    },
  );

  test("Studio uses authored image references with captions and a native view selector", () => {
    const formatter = templates["ask"]?.formatter;
    if (!formatter) throw new Error("Missing Studio formatter");
    const views = ["draft", "edited", "source"].map((label) => ({
      label,
      caption: `About ${label}`,
      image: `![Note & ${label}](entity://image/studio-${label})`,
    }));
    const data = { ...lead, aside, views };
    const stored = formatter.parse(formatter.format(data));
    expect(stored).toEqual(data);
    const html = render("ask", stored);
    expect(html.match(/type="radio"/g)).toHaveLength(3);
    expect(html.match(/checked=""/g)).toHaveLength(1);
    expect(html).toContain('for="studio-view-1">edited</label>');
    expect(html).toContain('aria-describedby="studio-view-1-caption"');
    expect(html).toContain('id="studio-view-1-caption">About edited</p>');
    expect(html).toContain(
      'src="/images/studio-edited.webp" alt="Note &amp; edited"',
    );
    expect(render("ask", { ...lead, aside })).not.toContain("<fieldset");
    expect(() =>
      render("ask", { ...data, views: [...views, ...views] }),
    ).toThrow();
    for (const image of [
      "![](entity://image/a)",
      "![hidden](https://example.org/a)",
      "![x](entity://image/../a)",
    ]) {
      expect(() =>
        render("ask", { ...data, views: [{ ...views[0], image }] }),
      ).toThrow();
    }
  });

  test("the exchange starts on the question with a reply and a private side to inspect", () => {
    const data = {
      ...lead,
      aside,
      sender: "Our team",
      recipient: "Another team",
      excerpts: ["Question", "Reply", "Private"].map((label) => ({
        signal: "",
        label,
        text: "Example",
        illustration: "none",
        links: [],
      })),
    };
    const formatter = templates["connect"]?.formatter;
    if (!formatter) throw new Error("Missing exchange formatter");
    const stored = formatter.parse(formatter.format(data));
    expect(stored).toEqual(data);
    const html = render("connect", stored);
    expect(html).not.toContain("<details");
    expect(html).toMatch(/id="message-0"[^>]*checked=""/);
    expect(html.match(/<p>Example<\/p>/g)).toHaveLength(3);
    expect(html.match(/type="radio"/g)).toHaveLength(3);
    expect(html).toContain("<span>Our team</span><span>Another team</span>");
    expect(html).toContain('class="private"');
    expect(() => render("capture", data)).toThrow();
  });

  test("two alternatives reverse the same route and only the final turn closes it", () => {
    const formatter = templates["connect"]?.formatter;
    if (!formatter) throw new Error("Missing exchange formatter");
    const data = {
      ...lead,
      aside,
      sender: "A & B",
      recipient: "C",
      excerpts: ["Ask", "A", "B", "Kept"].map((label) => ({
        signal: label === "A" ? "Oui" : "",
        label,
        text: "Words. *Action.*",
        illustration:
          label === "A" ? "inbox" : label === "B" ? "staff" : "none",
        links: [],
      })),
    };
    const stored = formatter.parse(formatter.format(data));
    expect(stored).toEqual(data);
    const html = render("connect", stored);
    expect(html).toContain(">Oui</text>");
    expect(html.match(/type="radio"/g)).toHaveLength(4);
    expect(html.match(/class="packet packet-/g)).toHaveLength(3);
    expect(html).toContain('data-service="staff"');
    expect(html).toContain('aria-controls="message-3-body"');
    expect(html.match(/class="(question|reply|private)"/g)).toEqual([
      'class="question"',
      'class="reply"',
      'class="reply"',
      'class="private"',
    ]);
    expect(html.match(/checked=""/g)).toHaveLength(1);
    expect(html).toContain('class="reply" data-service="inbox"');
    expect(html).toContain('class="reply" data-service="staff"');
    expect(() =>
      render("connect", {
        ...data,
        excerpts: [...data.excerpts, data.excerpts[0]],
      }),
    ).toThrow();
  });

  test("a source link must point to an HTTPS document", () => {
    expect(() =>
      render("capture", {
        ...lead,
        aside,
        excerpts: [
          {
            label: "Evidence",
            text: "Summary",
            links: [{ label: "Open", href: "javascript:alert(1)" }],
          },
        ],
      }),
    ).toThrow();
  });

  test("you, team and network are the chapter's parts with their status", () => {
    const html = render("run", {
      label: "You, team, network",
      items: [
        {
          title: "You",
          tag: "Available now",
          text: "A brain for your own practice.",
        },
        {
          title: "Team",
          tag: "The team bundle",
          text: "A brain owned by a team.",
        },
        {
          title: "Network",
          tag: "Emerging",
          text: "Independently owned brains.",
        },
      ],
    });
    expect(html).toMatch(
      /^<section id="run" class="chapter" data-title="You, team, network">/,
    );
    expect(html).toContain('<dl class="parts">');
    expect(html).toContain(
      '</svg>You <span class="status">Available now</span></dt><dd>A brain for your own practice.</dd>',
    );
    expect(html.match(/data-glyph="\w+"/g)).toEqual([
      'data-glyph="person"',
      'data-glyph="team"',
      'data-glyph="network"',
    ]);
    expect(html.match(/aria-hidden="true"/g)).toHaveLength(3);
    expect(html).not.toContain("<h2");
  });

  test("the team chapter can introduce its three parts with an authored heading", () => {
    const data = {
      label: "Team",
      headline: "Bring *your team.*",
      items: [1, 2, 3].map((n) => ({
        title: `Role ${n}`,
        tag: "",
        text: "Work",
      })),
    };
    const formatter = templates["run"]?.formatter;
    if (!formatter) throw new Error("Missing team formatter");
    const stored = formatter.parse(formatter.format(data));
    expect(render("run", stored)).toContain(
      "<h2>Bring <em>your team.</em></h2>",
    );
  });

  test("stays yours can link to why the Foundation holds the code", () => {
    const data = {
      ...lead,
      items: [1, 2, 3].map((n) => ({ title: `Part ${n}`, text: `Text ${n}` })),
    };
    expect(render("your-data", data)).not.toContain('class="onward"');
    const html = render("your-data", {
      ...data,
      foundationLabel: "Why a foundation?",
    });
    expect(html).toContain('<a href="/foundation#why">Why a foundation?</a>');
    expect(html).toMatch(/^<section id="yours" class="chapter">/);
    expect(html).toContain("<dt>Part 1</dt><dd>Text 1</dd>");
  });

  test("quick start keeps the terminal, its indentation and optional lines, and opens two doors", () => {
    const data = {
      ...lead,
      worksheets: [],
      code: {
        title: "terminal",
        note: "@rizom/brain",
        lines: [
          { text: "# install", indent: 0, kind: "comment" },
          { text: "$ bun add -g @rizom/brain", indent: 0, kind: "code" },
          { text: "- core", indent: 2, kind: "code" },
          { text: "# - automation", indent: 2, kind: "optional" },
        ],
      },
      options: [
        {
          cap: "Run it yourself",
          title: "Read the setup guide.",
          text: "Configuration and deployment.",
          cta: { label: "Open the docs ↗", href: "https://docs.rizom.ai/" },
        },
        {
          cap: "Start with a session",
          title: "Map what your team knows first.",
          text: "Before deciding how a brain should fit.",
          cta: { label: "Book a knowledge session ↗", href: "/work" },
        },
      ],
    };
    const formatter = templates["quickstart"]?.formatter;
    if (!formatter) throw new Error("Missing formatter");
    expect(formatter.parse(formatter.format(data))).toEqual(data);
    const html = render("quickstart", data);
    expect(html).toMatch(/^<section id="quickstart" class="chapter">/);
    expect(html).toContain(
      '<pre class="code" aria-label="terminal" tabindex="0">',
    );
    expect(html).toContain("<i># install</i>");
    expect(html).toContain("<b>$</b> bun add -g @rizom/brain");
    expect(html).toContain("  - core");
    expect(html).toContain("<i>  # - automation</i>");
    expect(html).toContain('<div class="doors">');
    expect(html).toContain('<a class="door" href="https://docs.rizom.ai/">');
    expect(html).toContain('<a class="door door--work" href="/work">');
    expect(html).toContain('<span class="door__go">Open the docs ↗</span>');
  });

  test("the editable worksheet downloads as Markdown without a service call", () => {
    const data = {
      ...lead,
      worksheets: [
        {
          title: "A decision",
          prompts: ["Who & why?", "What changed?"],
          download: "Get a copy",
          formatLabel: "See Markdown",
        },
      ],
      code: {
        title: "Run it locally",
        note: "Setup",
        lines: [{ text: "# install", indent: 0, kind: "comment" }],
      },
      options: [{ cap: "Setup", title: "Docs", text: "Read", cta }],
    };
    const formatter = templates["quickstart"]?.formatter;
    if (!formatter) throw new Error("Missing quickstart formatter");
    const stored = formatter.parse(formatter.format(data));
    expect(stored).toEqual(data);
    const html = render("quickstart", stored);
    expect(html).toContain("<li>Who &amp; why?</li>");
    expect(html).toContain('download="A decision.md"');
    expect(html).toContain('aria-controls="note-source"/>See Markdown');
    expect(html).toContain(
      '<pre id="note-source"># A decision\n\n## Who &amp; why?\n\n## What changed?\n\n</pre>',
    );
    const encoded = html.match(
      /href="data:text\/markdown;charset=utf-8,([^"]+)"/,
    )?.[1];
    expect(decodeURIComponent(encoded ?? "")).toBe(
      "# A decision\n\n## Who & why?\n\n## What changed?\n\n",
    );
    expect(html).toContain(
      '<details class="setup"><summary>Run it locally</summary>',
    );
  });

  test("quick start stands with one door", () => {
    const html = render("quickstart", {
      ...lead,
      code: {
        title: "terminal",
        note: "@rizom/brain",
        lines: [{ text: "# install", indent: 0, kind: "comment" }],
      },
      options: [
        {
          cap: "Run it yourself",
          title: "Read the setup guide.",
          text: "Configuration and deployment.",
          cta: { label: "Open the docs", href: "/docs" },
        },
      ],
    });
    expect(html.match(/<a class="door"/g)).toHaveLength(1);
    expect(html).toContain('<a class="door" href="/docs">');
  });

  test("authored values remain escaped", () => {
    const html = render("run", {
      label: "Ownership",
      items: [1, 2, 3].map((index) => ({
        title: String(index),
        tag: "<script>alert(1)</script>",
        text: "Content",
      })),
    });
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain("<script>");
  });
});

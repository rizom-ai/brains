import { describe, expect, it } from "bun:test";
import { parseStoryfold } from "@brains/storyfold-format";
import { renderToStaticMarkup } from "react-dom/server";
import { StoryfoldOgCard } from "../src/templates/storyfold-og-image";
import { storyfoldFromDeck, storyfoldFromText } from "../src/lib/create";
import { deckSlides, deckToStoryfold } from "../src/lib/deck-to-storyfold";
import {
  STORYFOLD_GENERATION_PROMPT,
  describeCutouts,
  evalReport,
  storyfoldResult,
  outlineProblems,
  writeStoryfold,
  type StoryfoldWriter,
  type GeneratedStoryfold,
} from "../src/lib/generation";

const DECK = `<!-- .slide: data-background-color="#000" -->
# The Fourth

A pitch in slides.

---

## The problem

Agents half work.

### Why

Nobody wrote the context down.

---

# Two sides

Left column.

<!-- .break -->

Right column.

---

\`\`\`md
---
\`\`\`
`;

describe("a deck as a storyfold", () => {
  it("splits slides at --- lines, outside code fences, without slide directives", () => {
    const slides = deckSlides(DECK);
    expect(slides).toHaveLength(4);
    expect(slides[0]).not.toContain(".slide:");
    expect(slides[3]).toBe("```md\n---\n```");
  });

  it("makes the first slide the curtain and every other slide a screen", () => {
    const outline = deckToStoryfold(DECK);
    const model = parseStoryfold(outline);
    expect(model.warnings).toEqual([]);
    expect(model.screens.map((screen) => screen.title)).toEqual([
      "",
      "The problem",
      "Two sides",
      "Screen 3",
    ]);
    expect(outline.startsWith("# The Fourth\n\nA pitch in slides.")).toBe(true);
  });

  it("keeps a slide one screen: deeper headings become bold lines", () => {
    const outline = deckToStoryfold(DECK);
    expect(outline).toContain("**Why**");
    expect(parseStoryfold(outline).screens[1]?.details).toEqual([]);
  });

  it("puts two columns at the left and right anchors", () => {
    const model = parseStoryfold(deckToStoryfold(DECK));
    const places = model.screens[2]?.faces[0]?.parts.map((part) => part.place);
    expect(places).toEqual(["center", "left", "right"]);
  });

  it("titles an empty deck from what it is given", () => {
    expect(deckToStoryfold("", "Untitled talk")).toBe("# Untitled talk\n");
  });
});

const GOOD = `# Owned

A claim.

## The problem

<!-- .place: left keep id="problem" -->

Agents half work.

## The answer

<!-- .remove: problem -->

Write it down.

### How

Interviews.
`;

interface FakeWriter extends StoryfoldWriter {
  readonly prompts: string[];
}

function fakeAi(outputs: string[]): FakeWriter {
  const prompts: string[] = [];
  return {
    prompts,
    generate: async (request): Promise<GeneratedStoryfold> => {
      prompts.push(request.prompt);
      const content = outputs.shift() ?? GOOD;
      return { title: "Owned", description: "Why owning wins.", content };
    },
  };
}

describe("generating a storyfold", () => {
  it("teaches the model the layers and the cut-outs it may use", async () => {
    expect(STORYFOLD_GENERATION_PROMPT).toContain("<!-- .remove:");
    const cutouts = describeCutouts([
      { id: "foot", metadata: { title: "A giant foot" } },
      { id: "lid", metadata: {} },
    ]);
    expect(cutouts).toBe("- foot: A giant foot\n- lid");
    const ai = fakeAi([GOOD]);
    const input = { prompt: "Owning knowledge", event: "A meetup" };
    const written = await writeStoryfold(ai, cutouts, input);
    expect(ai.prompts[0]).toContain("- foot: A giant foot");
    expect(ai.prompts[0]).toContain('It is for "A meetup".');
    expect(storyfoldResult(written, input)).toMatchObject({
      success: true,
      metadata: {
        title: "Owned",
        slug: "owned",
        status: "draft",
        event: "A meetup",
      },
    });
  });

  it("writes once more when the parser finds fault, telling the model what it found", async () => {
    const ai = fakeAi(['## A\n<!-- .screen: role="spin" -->\nA.\n', GOOD]);
    await writeStoryfold(ai, describeCutouts([]), {});
    expect(ai.prompts).toHaveLength(2);
    expect(ai.prompts[1]).toContain('Unknown role "spin"');
    expect(ai.prompts[0]).toContain("Available cut-outs:\n(none)");
  });

  it("refuses an outline with no screens", async () => {
    const written = await writeStoryfold(
      fakeAi(["Just a paragraph.", "Still a paragraph."]),
      "(none)",
      {},
    );
    expect(storyfoldResult(written, {})).toMatchObject({ success: false });
    expect(outlineProblems("Just a paragraph.")).toContain(
      "It has no ## screens.",
    );
  });

  it("reports plain checks for evals", () => {
    expect(
      evalReport({ title: "Owned", description: "", content: GOOD }),
    ).toMatchObject({
      clean: true,
      hasCurtain: true,
      usesLayers: true,
      hasDetail: true,
      hasCounter: false,
      screens: 2,
      threads: 0,
      usesThreads: false,
    });
  });

  it("counts the threads that join named layers", () => {
    const joined = `# Joined

## You

<!-- .place: left keep id="you" -->

You.

## Your team

<!-- .place: right keep id="team" -->

Your team.

<!-- .thread: from="you" to="team" beat="1" -->
`;
    expect(
      evalReport({ title: "Joined", description: "", content: joined }),
    ).toMatchObject({ clean: true, threads: 1, usesThreads: true });
  });
});

describe("making a storyfold with system_create", () => {
  it("keeps written outline text as written, its frontmatter its metadata", () => {
    const made = storyfoldFromText(
      "---\ntitle: Owned\nstage: night\n---\n\n# Owned\n\n## One\n\nA.\n",
      undefined,
    );
    expect(made).toMatchObject({
      create: {
        id: "owned",
        metadata: {
          title: "Owned",
          slug: "owned",
          status: "draft",
          stage: "night",
        },
      },
    });
    expect("create" in made && made.create.content.startsWith("# Owned")).toBe(
      true,
    );
  });

  it("converts a deck's slides pasted as text", () => {
    const made = storyfoldFromText("# Talk\n\n---\n\n# One\n\nA.\n", undefined);
    expect("create" in made && made.create.content).toBe(
      "# Talk\n\n## One\n\nA.\n",
    );
  });

  it("converts a deck's record, keeping its title and occasion", () => {
    const made = storyfoldFromDeck({
      content: "# Pitch\n\n---\n\n## Problem\n\nIt half works.\n",
      metadata: {
        title: "The pitch",
        event: "Antler Tokyo",
        status: "published",
      },
    });
    expect(made).toMatchObject({
      create: {
        id: "the-pitch",
        metadata: {
          title: "The pitch",
          event: "Antler Tokyo",
          status: "draft",
        },
      },
    });
    expect("create" in made && made.create.content).toContain("## Problem");
  });
});

describe("the social card", () => {
  it("shows the title, the occasion and how many screens, on the storyfold's stage", () => {
    const html = renderToStaticMarkup(
      StoryfoldOgCard({
        title: "Owned",
        event: "A meetup",
        screens: 7,
        stage: "night",
      }),
    );
    expect(html).toContain("Owned");
    expect(html).toContain("A meetup · 7 screens");
    expect(html).toContain("#2b2118");
  });
});

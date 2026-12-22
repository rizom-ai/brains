import { describe, expect, it } from "bun:test";
import { BODY_OPENING_BLOCK_CASES } from "@brains/test-utils";
import { parsePaperstage } from "@brains/paperstage-format";
import { renderToStaticMarkup } from "react-dom/server";
import { PaperstageOgCard } from "../src/templates/paperstage-og-image";
import { paperstageFromDeck, paperstageFromText } from "../src/lib/create";
import { deckSlides, deckToPaperstage } from "../src/lib/deck-to-paperstage";
import {
  PAPERSTAGE_GENERATION_PROMPT,
  describeCutouts,
  evalReport,
  paperstageResult,
  outlineProblems,
  writePaperstage,
  type PaperstageWriter,
  type GeneratedPaperstage,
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

describe("a deck as a paperstage", () => {
  it("splits slides at --- lines, outside code fences, without slide directives", () => {
    const slides = deckSlides(DECK);
    expect(slides).toHaveLength(4);
    expect(slides[0]).not.toContain(".slide:");
    expect(slides[3]).toBe("```md\n---\n```");
  });

  it("makes the first slide the curtain and every other slide a screen", () => {
    const outline = deckToPaperstage(DECK);
    const model = parsePaperstage(outline);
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
    const outline = deckToPaperstage(DECK);
    expect(outline).toContain("**Why**");
    expect(parsePaperstage(outline).screens[1]?.details).toEqual([]);
  });

  it("puts two columns at the left and right anchors", () => {
    const model = parsePaperstage(deckToPaperstage(DECK));
    const places = model.screens[2]?.faces[0]?.parts.map((part) => part.place);
    expect(places).toEqual(["center", "left", "right"]);
  });

  it("titles an empty deck from what it is given", () => {
    expect(deckToPaperstage("", "Untitled talk")).toBe("# Untitled talk\n");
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

interface FakeWriter extends PaperstageWriter {
  readonly prompts: string[];
}

function fakeAi(outputs: string[]): FakeWriter {
  const prompts: string[] = [];
  return {
    prompts,
    generate: async (request): Promise<GeneratedPaperstage> => {
      prompts.push(request.prompt);
      const content = outputs.shift() ?? GOOD;
      return { title: "Owned", description: "Why owning wins.", content };
    },
  };
}

describe("generating a paperstage", () => {
  it("teaches the model the layers and the cut-outs it may use", async () => {
    expect(PAPERSTAGE_GENERATION_PROMPT).toContain("<!-- .remove:");
    const cutouts = describeCutouts([
      { id: "foot", metadata: { title: "A giant foot" } },
      { id: "lid", metadata: {} },
    ]);
    expect(cutouts).toBe("- foot: A giant foot\n- lid");
    const ai = fakeAi([GOOD]);
    const input = { prompt: "Owning knowledge", event: "A meetup" };
    const written = await writePaperstage(ai, cutouts, input);
    expect(ai.prompts[0]).toContain("- foot: A giant foot");
    expect(ai.prompts[0]).toContain('It is for "A meetup".');
    expect(paperstageResult(written, input)).toMatchObject({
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
    await writePaperstage(ai, describeCutouts([]), {});
    expect(ai.prompts).toHaveLength(2);
    expect(ai.prompts[1]).toContain('Unknown role "spin"');
    expect(ai.prompts[0]).toContain("Available cut-outs:\n(none)");
  });

  it("refuses an outline with no screens", async () => {
    const written = await writePaperstage(
      fakeAi(["Just a paragraph.", "Still a paragraph."]),
      "(none)",
      {},
    );
    expect(paperstageResult(written, {})).toMatchObject({ success: false });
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

  it("flags a screen too long to read on stage", () => {
    const wall = `# Wall\n\n## Too much\n\n<!-- .place: left -->\n\n${"word ".repeat(60)}\n\n> note: Say less.\n`;
    expect(
      evalReport({ title: "Wall", description: "", content: wall }),
    ).toMatchObject({
      longestScreenWords: 60,
      screensShort: false,
      hasNotes: true,
    });
    expect(
      evalReport({ title: "Owned", description: "", content: GOOD }),
    ).toMatchObject({ screensShort: true });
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

describe("making a paperstage with system_create", () => {
  it("keeps written outline text as written, its frontmatter its metadata", () => {
    const made = paperstageFromText(
      "---\ntitle: Owned\nstage: night\n---\n\n# Owned\n\n## One\n\nA.\n",
      undefined,
      "document",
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

  describe.each(BODY_OPENING_BLOCK_CASES)(
    "a body that opens with %s",
    (_name, body) => {
      // Every line the body holds as text, its rules aside.
      const textLines = body
        .split("\n")
        .filter((line) => line.trim() && !/^---\s*$/.test(line));

      it("is written text, none of it read as fields", () => {
        const made = paperstageFromText(body, undefined, "body");
        if (!("create" in made)) throw new Error("no paperstage made");
        expect(made.create.metadata).not.toHaveProperty("key");
        expect(made.create.metadata.title).not.toBe("Example");
        expect(made.create.metadata.status).toBe("draft");
        for (const line of textLines)
          expect(made.create.content).toContain(line);
      });

      it("is a deck's slides, all of them kept", () => {
        const made = paperstageFromDeck({
          content: body,
          metadata: { title: "The pitch" },
        });
        if (!("create" in made)) throw new Error("no paperstage made");
        for (const line of textLines)
          expect(made.create.content).toContain(line);
      });
    },
  );

  it("converts a deck's slides pasted as text", () => {
    const made = paperstageFromText(
      "# Talk\n\n---\n\n# One\n\nA.\n",
      undefined,
      "body",
    );
    expect("create" in made && made.create.content).toBe(
      "# Talk\n\n## One\n\nA.\n",
    );
  });

  it("converts a deck's record, keeping its title and occasion", () => {
    const made = paperstageFromDeck({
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
  it("shows the title, the occasion and how many screens, on the paperstage's stage", () => {
    const html = renderToStaticMarkup(
      PaperstageOgCard({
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

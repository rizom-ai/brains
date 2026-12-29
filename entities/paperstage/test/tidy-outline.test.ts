import { describe, expect, it } from "bun:test";
import {
  cutHeadings,
  inventedWords,
  lostScreens,
  tidyFaults,
  tidyOutline,
  tidyPrompt,
} from "../src/jobs/tidy-outline";

/** A deck as an import gives it: one slide a screen, everything on its face. */
const IMPORTED = `# Quarterly review

Where we stand, and what comes next.

> note: Welcome everyone.

## Revenue grew 12%

- New customers in three regions
- Churn held under 2%

**By region**

- Region · Growth
- North · 18%
- South · 9%

## What slowed us down

Hiring took twice as long as planned.

But churn stayed low.

- Average time to hire: 71 days

## Slide 5

## What we change

Hire in pairs, starting in the North.
`;

/**
 * The same words in layers: a bold line moved up to head a detail, the first
 * words of what moves behind heading another, a screen that turns over on
 * its own lines, and every screen still a screen.
 */
const TIDIED = `# Quarterly review

Where we stand, and what comes next.

> note: Welcome everyone.

## Revenue grew 12%

- New customers in three regions
- Churn held under 2%

### By region

- Region · Growth
- North · 18%
- South · 9%

## What slowed us down

<!-- .screen: role="counter" -->

Hiring took twice as long as planned.

<!-- .back -->

But churn stayed low.

### Average time to hire

- Average time to hire: 71 days

## Slide 5

## What we change

Hire in pairs, starting in the North.
`;

describe("tidying an imported deck into layers", () => {
  it("finds nothing wrong with the same words, rearranged", () => {
    expect(tidyFaults(IMPORTED, TIDIED)).toEqual([]);
  });

  it("finds words dropped or written anew", () => {
    const rewritten = TIDIED.replace(
      "Hiring took twice as long as planned.",
      "Hiring was slow.",
    );
    expect(tidyFaults(IMPORTED, rewritten)).toEqual([
      'It drops "Hiring took twice as long as planned." from "What slowed us down": keep every line on its own screen, only move it.',
      'It adds "Hiring was slow." to "What slowed us down", which the outline does not say there: add no words, only move them.',
    ]);
  });

  it("finds a line moved to another screen", () => {
    const moved = TIDIED.replace("\nBut churn stayed low.\n", "\n").replace(
      "Hire in pairs, starting in the North.",
      "Hire in pairs, starting in the North.\n\nBut churn stayed low.",
    );
    expect(tidyFaults(IMPORTED, moved)).toContain(
      'It drops "But churn stayed low." from "What slowed us down": keep every line on its own screen, only move it.',
    );
  });

  it("finds a screen left with nothing on its face", () => {
    const emptied = TIDIED.replace(
      "## What we change\n\nHire in pairs, starting in the North.\n",
      "## What we change\n\n### Hire in pairs\n\nHire in pairs, starting in the North.\n",
    );
    expect(tidyFaults(IMPORTED, emptied)).toEqual([
      'It leaves a face of "What we change" with no words: keep the line that carries its idea on the screen, and on both sides of a screen that turns over.',
    ]);
  });
});

describe("a detail's heading", () => {
  const headed = (label: string): string =>
    TIDIED.replace("### Average time to hire", `### ${label}`);

  it("says no words of its own when it is a line or a bold phrase moved up, a table's header, the first words of what moves behind, or the screen's heading", () => {
    for (const label of [
      "Average time to hire",
      "Average time",
      "What slowed us down",
      "What slowed",
    ])
      expect(inventedWords(IMPORTED, headed(label))).toEqual([]);
    expect(
      inventedWords(
        IMPORTED,
        TIDIED.replace("### By region", "### Region · Growth"),
      ),
    ).toEqual([]);
  });

  it("may not say words the screen does not", () => {
    expect(inventedWords(IMPORTED, headed("Hiring time"))).toEqual([
      'It adds the heading "### Hiring time" to "What slowed us down", whose words the outline does not say there: head a detail with the screen\'s own words (a line or bold phrase moved up, the first words of what moves behind it, a table\'s header, or the screen\'s heading).',
    ]);
    expect(
      inventedWords(
        IMPORTED,
        TIDIED.replace("### By region", "### Regional figures"),
      ),
    ).toHaveLength(1);
  });

  it("is a whole line or phrase, never a line cut off mid-phrase", () => {
    // The live fault: a list item cut off in the middle of what it says.
    const cut = TIDIED.replace("### By region", "### New customers in three");
    expect(cutHeadings(IMPORTED, cut)).toEqual([
      'The heading "### New customers in three" on "Revenue grew 12%" cuts "New customers in three regions" off mid-phrase: head a detail with a whole line or phrase (a line or bold phrase moved up, the phrase before a colon or dash, a table\'s header or cell, or the screen\'s heading).',
    ]);
    // Asked about once more, but not refused for it.
    for (const fault of cutHeadings(IMPORTED, cut))
      expect(tidyFaults(IMPORTED, cut)).toContain(fault);
    expect(inventedWords(IMPORTED, cut)).toEqual([]);
    // A fragment of the screen's own heading is cut off as well.
    expect(cutHeadings(IMPORTED, headed("What slowed"))).toHaveLength(1);
    expect(cutHeadings(IMPORTED, headed("Average time"))).toHaveLength(1);
    // A whole phrase: before a colon, a table's cell, the whole heading.
    for (const label of ["Average time to hire", "What slowed us down"])
      expect(cutHeadings(IMPORTED, headed(label))).toEqual([]);
    expect(
      cutHeadings(IMPORTED, TIDIED.replace("### By region", "### Region")),
    ).toEqual([]);
    expect(cutHeadings(IMPORTED, TIDIED)).toEqual([]);
  });

  it("asks once more about a cut heading, and hands back a second try that is whole", async () => {
    const cut = headed("Average time");
    const asked: string[] = [];
    const tidied = await tidyOutline(
      async (prompt) => {
        asked.push(prompt);
        return { outline: asked.length === 1 ? cut : TIDIED };
      },
      { outline: IMPORTED, stage: "paper" },
    );
    expect(tidied.outline).toBe(TIDIED);
    expect(asked[1]).toContain(
      'cuts "Average time to hire: 71 days" off mid-phrase',
    );
  });

  it("may not borrow words from another screen", () => {
    expect(inventedWords(IMPORTED, headed("Hire in pairs"))).toHaveLength(1);
  });

  it("is asked about once more when it repeats a whole line, but not refused for it", async () => {
    const repeated = headed("Average time to hire: 71 days");
    expect(inventedWords(IMPORTED, repeated)).toEqual([]);
    expect(tidyFaults(IMPORTED, repeated)).toEqual([
      'The heading "### Average time to hire: 71 days" on "What slowed us down" repeats a whole line: move that line up to head it, or head it with the whole phrase before its colon or dash, a table\'s header, or the screen\'s heading.',
    ]);
    const tidied = await tidyOutline(async () => ({ outline: repeated }), {
      outline: IMPORTED,
      stage: "paper",
    });
    expect(tidied.outline).toBe(repeated);
  });

  it("is refused: a tidying that invents one is asked again, and refused if it still does", async () => {
    const invented = headed("Hiring time");
    const asked: string[] = [];
    const tidied = await tidyOutline(
      async (prompt) => {
        asked.push(prompt);
        return { outline: asked.length === 1 ? invented : TIDIED };
      },
      { outline: IMPORTED, stage: "paper" },
    );
    expect(tidied.outline).toBe(TIDIED);
    expect(asked[1]).toContain('It adds the heading "### Hiring time"');

    await expect(
      tidyOutline(async () => ({ outline: invented }), {
        outline: IMPORTED,
        stage: "paper",
      }),
    ).rejects.toThrow("could not be tidied");
  });
});

describe("the screens a tidying keeps", () => {
  /** The live fault: a slide swallowed into the screen before it as a bold line. */
  const SWALLOWED = TIDIED.replace(
    '## What slowed us down\n\n<!-- .screen: role="counter" -->\n\n',
    "**What slowed us down**\n\n",
  ).replace("<!-- .back -->\n\n", "");

  it("finds a screen swallowed into the one before it", () => {
    expect(lostScreens(IMPORTED, SWALLOWED)).toEqual([
      'It drops the screen "What slowed us down": every "##" screen stays a screen, under its own heading and in its place; never merge two screens or turn a heading into a line.',
    ]);
    expect(tidyFaults(IMPORTED, SWALLOWED)).toContain(
      'It adds "What slowed us down" to "Revenue grew 12%", which the outline does not say there: add no words, only move them.',
    );
  });

  it("finds a screen named anew, split off, or moved out of its place", () => {
    expect(
      lostScreens(
        IMPORTED,
        TIDIED.replace("## What we change", "## Next steps"),
      ),
    ).toEqual([
      'It drops the screen "What we change": every "##" screen stays a screen, under its own heading and in its place; never merge two screens or turn a heading into a line.',
      'It adds the screen "Next steps": keep the screens\' own headings, and never split a screen.',
    ]);
    expect(
      lostScreens(
        IMPORTED,
        TIDIED.replace(
          "\nBut churn stayed low.",
          "\n---\n\nBut churn stayed low.",
        ),
      ),
    ).toEqual([
      'It splits a screen with "---": a screen\'s lines stay on that screen.',
    ]);
    const swapped = TIDIED.replace(
      "## Slide 5\n\n## What we change\n\nHire in pairs, starting in the North.\n",
      "## What we change\n\nHire in pairs, starting in the North.\n\n## Slide 5\n",
    );
    expect(lostScreens(IMPORTED, swapped)).toEqual([
      "It moves screens out of their order: keep every screen where it was.",
    ]);
  });

  it("finds the title changed", () => {
    expect(
      lostScreens(
        IMPORTED,
        TIDIED.replace("# Quarterly review", "# Our quarter"),
      ),
    ).toEqual(['It changes the title "Quarterly review": keep it as it is.']);
  });

  it("refuses a second try that still merges screens", async () => {
    await expect(
      tidyOutline(async () => ({ outline: SWALLOWED }), {
        outline: IMPORTED,
        stage: "paper",
      }),
    ).rejects.toThrow("could not be tidied");
  });
});

describe("what tidying asks and refuses", () => {
  it("asks for layers inside each screen, never new words or screens, and hands the outline over whole", () => {
    const prompt = tidyPrompt({ outline: IMPORTED, stage: "paper" });
    expect(prompt).toContain("Never change, add or drop a word");
    expect(prompt).toContain("Never merge two screens");
    expect(prompt).toContain("### ");
    expect(prompt).toContain('role="counter"');
    expect(prompt).not.toContain("make them one screen");
    expect(prompt).toContain("never a line cut off mid-phrase");
    expect(prompt).not.toContain("first two to four words");
    expect(prompt).toContain(IMPORTED.trim());
  });

  it("asks once more, told what was wrong, and gives up after that", async () => {
    const asked: string[] = [];
    const answers = [
      TIDIED.replace("Churn held under 2%", "Churn was low"),
      TIDIED,
    ];
    const tidied = await tidyOutline(
      async (prompt) => {
        asked.push(prompt);
        return { outline: answers[asked.length - 1] ?? "" };
      },
      { outline: IMPORTED, stage: "paper" },
    );
    expect(tidied.outline).toBe(TIDIED);
    expect(asked).toHaveLength(2);
    expect(asked[1]).toContain('It drops "Churn held under 2%"');

    await expect(
      tidyOutline(async () => ({ outline: "# Quarterly review\n" }), {
        outline: IMPORTED,
        stage: "paper",
      }),
    ).rejects.toThrow("could not be tidied");
  });

  it("hands back a second try whose words are whole, even with a face left bare", async () => {
    const bare = TIDIED.replace(
      "## What we change\n\nHire in pairs, starting in the North.\n",
      "## What we change\n\n### Hire in pairs\n\nHire in pairs, starting in the North.\n",
    );
    const tidied = await tidyOutline(async () => ({ outline: bare }), {
      outline: IMPORTED,
      stage: "paper",
    });
    expect(tidied.outline).toBe(bare);
  });
});

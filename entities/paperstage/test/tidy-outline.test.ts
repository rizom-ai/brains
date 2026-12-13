import { describe, expect, it } from "bun:test";
import { tidyFaults, tidyOutline, tidyPrompt } from "../src/jobs/tidy-outline";

/** A deck as an import gives it: one slide a screen, everything on its face. */
const IMPORTED = `# Quarterly review

Where we stand, and what comes next.

> note: Welcome everyone.

## Revenue grew 12%

- New customers in three regions
- Churn held under 2%
- North 18%, South 9%, East 7%

## But hiring lagged

Hiring took twice as long as planned.

## What we change

Hire in pairs, starting in the North.
`;

/** The same words in layers: a detail behind, a turn, nothing rewritten. */
const TIDIED = `# Quarterly review

Where we stand, and what comes next.

> note: Welcome everyone.

## Revenue grew 12%

<!-- .screen: role="counter" -->

- New customers in three regions
- Churn held under 2%

<!-- .back -->

**But hiring lagged**

Hiring took twice as long as planned.

### By region

- North 18%, South 9%, East 7%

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
      'It drops "Hiring took twice as long as planned.": keep every line, only move it.',
      'It adds "Hiring was slow.", which the outline does not say: add no words, only move them.',
    ]);
  });

  it("finds a screen left with nothing on its face", () => {
    const emptied = TIDIED.replace(
      "## What we change\n\nHire in pairs, starting in the North.\n",
      "## What we change\n\n### The change\n\nHire in pairs, starting in the North.\n",
    );
    expect(tidyFaults(IMPORTED, emptied)).toEqual([
      'It leaves a face of "What we change" with no words: keep the line that carries its idea on the screen, and on both sides of a screen that turns over.',
    ]);
  });

  it("finds a screen it names anew", () => {
    const renamed = TIDIED.replace("## What we change", "## Next steps");
    expect(tidyFaults(IMPORTED, renamed)).toContain(
      'It adds the screen "Next steps": keep the screens\' own headings.',
    );
  });

  it("asks for layers, never for new words, and hands the outline over whole", () => {
    const prompt = tidyPrompt({ outline: IMPORTED, stage: "paper" });
    expect(prompt).toContain("Never change, add or drop a word");
    expect(prompt).toContain("### ");
    expect(prompt).toContain('role="counter"');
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

    expect(
      tidyOutline(async () => ({ outline: "# Quarterly review\n" }), {
        outline: IMPORTED,
        stage: "paper",
      }),
    ).rejects.toThrow("could not be tidied");
  });
});

describe("what tidying refuses", () => {
  it("hands back a second try whose words are whole, even with a face left bare", async () => {
    const bare = TIDIED.replace(
      "## What we change\n\nHire in pairs, starting in the North.\n",
      "## What we change\n\n### The change\n\nHire in pairs, starting in the North.\n",
    );
    const tidied = await tidyOutline(async () => ({ outline: bare }), {
      outline: IMPORTED,
      stage: "paper",
    });
    expect(tidied.outline).toBe(bare);
  });
});

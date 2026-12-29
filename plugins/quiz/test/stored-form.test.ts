import { describe, expect, it } from "bun:test";
import { quizResultAdapter } from "../src/entity/adapter";
import { inCurrentShape, inNextForm } from "../src/entity/stored-form";

/**
 * A quiz result in either stored form (docs/external-plugin-authoring.md, The stored format)
 * reads the same: the target and the persistence check parse it through
 * the adapter, which reads what was answered from the header or the body.
 */
const current = `---
quiz: fit
receivedAt: '2026-04-15T09:00:00.000Z'
status: new
notification: none
results:
  - dimension: d
    title: Fit
    outcome: high
    outcomeTitle: High fit
answers:
  - field: q1
    label: Question one
    value: "- not a list"
  - field: q2
    label: Pick some
    value:
      - A
      - B
visibility: restricted
---
`;

const next = `---
quiz: fit
receivedAt: '2026-04-15T09:00:00.000Z'
status: new
notification: none
visibility: restricted
---
## Results

### Fit

- **Dimension:** d
- **Outcome:** high
- **Outcome title:** High fit

## Answers

### Question one

- **Field:** q1

\\- not a list

### Pick some

- **Field:** q2

- A
- B
`;

const scored = next.replace(
  "## Answers",
  `## Scores

### Fit

- High fit: 3
- Low: fit: 0

## Answers`,
);

describe("a quiz result's document", () => {
  it("keeps its report last, under its own heading, the report's headings two levels deeper", () => {
    const header = {
      ...quizResultAdapter.parseContent(next).frontmatter,
      reportText:
        "# Your brand\n\n## Diagnosis\n\nA curious brand.\n\n### Next\n\n- Ask",
    };
    const { content } = inNextForm(header);
    expect(content).toMatch(
      /## Answers[\s\S]*\n## Report\n\n### Your brand\n\n#### Diagnosis\n\nA curious brand\.\n\n##### Next\n\n- Ask\n?$/,
    );
    // Read back as written, its headings at their own level again.
    expect(
      inCurrentShape({ content, frontmatter: {} }).frontmatter["reportText"],
    ).toBe(header.reportText);
    // A result without a report has no such section.
    expect(
      inNextForm(quizResultAdapter.parseContent(next).frontmatter).content,
    ).not.toContain("## Report");
  });

  it("keeps what every outcome scored in its body, and writes it back as read", () => {
    const { frontmatter } = quizResultAdapter.parseContent(scored);
    expect(frontmatter.scores).toEqual([
      {
        title: "Fit",
        outcomes: [
          { title: "High fit", points: 3 },
          // A title with a colon of its own reads whole.
          { title: "Low: fit", points: 0 },
        ],
      },
    ]);
    expect(
      quizResultAdapter.parseContent(
        quizResultAdapter.createContent(frontmatter),
      ).frontmatter,
    ).toEqual(frontmatter);
    // A result written before scores were kept has none.
    expect(quizResultAdapter.parseContent(next).frontmatter).not.toHaveProperty(
      "scores",
    );
  });

  it("keeps a second outcome and the readings in its body, and writes them back as read", () => {
    const { frontmatter } = quizResultAdapter.parseContent(scored);
    const read = {
      ...frontmatter,
      results: frontmatter.results.map((result) => ({
        ...result,
        secondary: "low",
        secondaryTitle: "Low: fit",
      })),
      scores: [
        { title: "Fit", outcomes: [{ title: "High fit", points: 2.5 }] },
      ],
      readings: [
        {
          reading: "alignment",
          title: "Alignment",
          value: 55,
          band: "split",
          bandTitle: "Split",
        },
        {
          reading: "pairing",
          title: "Pairing",
          value: 3,
          band: "hard",
          bandTitle: "Hard",
          // A line of its own reads whole, a colon included.
          line: "You're offering rest: show them the risks first.",
        },
        {
          reading: "capabilities",
          title: "Capabilities",
          of: "Brand type",
          axes: [
            { title: "Attention", value: 2.2 },
            { title: "Trust: earned", value: 4 },
          ],
        },
      ],
    };
    const stored = inNextForm(read);
    expect(stored.content).toContain(
      "## Readings\n\n### Alignment\n\n- **Reading:** alignment\n- **Value:** 55\n- **Band:** split\n- **Band title:** Split",
    );
    expect(stored.content).toContain(
      "- **Outcome title:** High fit\n- **Secondary:** low\n- **Secondary title:** Low: fit",
    );
    expect(inCurrentShape(stored).frontmatter).toEqual(read);
  });

  it("reads the same in either stored form, an answer that looks like a list included", () => {
    const read = quizResultAdapter.parseContent(current);
    expect(read.frontmatter.answers[0]?.value).toBe("- not a list");
    expect(quizResultAdapter.parseContent(next)).toEqual(read);
  });
});

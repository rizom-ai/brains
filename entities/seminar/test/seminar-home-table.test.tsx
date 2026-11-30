/** @jsxImportSource react */
import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup as render } from "react-dom/server";
import {
  seminarPageOf,
  type SeminarPage,
} from "../src/datasources/seminar-datasource";
import type { SeminarTurn } from "../src/schemas/seminar";
import { openingLine, ownWords } from "../src/templates/seminar-design";
import { SeminarListTemplate } from "../src/templates/seminar-list";

const order = ["karl.example", "friedrich.example", "sigmund.example"];

const turns: SeminarTurn[] = [
  {
    round: "opening",
    speaker: "friedrich.example",
    name: "Nietzsche",
    text: "No—not in the sense of a *sovereign* commander. I write that it is “*das Unfertigste und Unkräftigste*” in the organism.",
  },
  {
    round: "opening",
    speaker: "karl.example",
    name: "Marx",
    text: "Not as an independent ruler. I describe it so: “Das Bewußtsein ist also von vornherein schon ein gesellschaftliches Produkt und bleibt es, solange überhaupt Menschen existieren.”",
  },
  {
    round: "opening",
    speaker: "sigmund.example",
    name: "Freud",
    text: "No—not if by “consciousness” you mean command over psychic life. The ego “is not master in its own house”.",
  },
  {
    round: "challenge",
    speaker: "chair",
    name: "Chair",
    to: ["karl.example", "friedrich.example"],
    text: "Freud stands.",
  },
  {
    round: "challenge",
    speaker: "karl.example",
    name: "Marx",
    to: ["sigmund.example"],
    text: "Whose house?",
  },
  {
    round: "challenge",
    speaker: "friedrich.example",
    name: "Nietzsche",
    to: ["sigmund.example"],
    text: "A house of instincts.",
  },
];

const page = (id: string, question: string, exchanged = true): SeminarPage =>
  seminarPageOf(
    id,
    {
      frontmatter: {
        question,
        asked: "2026-11-28",
        status: "published",
        language: "English",
      },
      turns: exchanged ? turns : turns.slice(0, 3),
    },
    order,
  );

const CLAIM = "One question. Three who *distrust* the answer.";

describe("an opening as the table shows it", () => {
  test("is its first sentence in plain words", () => {
    expect(openingLine(turns[0]?.text ?? "")).toBe(
      "No—not in the sense of a sovereign commander.",
    );
  });

  test("gives the first words of his own he quotes: a phrase, not a single term", () => {
    expect(ownWords(turns[0]?.text ?? "")).toBe(
      "das Unfertigste und Unkräftigste",
    );
    // “consciousness” is one word in quote marks, not a quotation.
    expect(ownWords(turns[2]?.text ?? "")).toBe(
      "is not master in its own house",
    );
  });

  test("clips a long quotation at a word", () => {
    const words = ownWords(turns[1]?.text ?? "") ?? "";
    expect(words.endsWith("…")).toBe(true);
    expect(words.length).toBeLessThanOrEqual(81);
    expect(words.startsWith("Das Bewußtsein ist also")).toBe(true);
  });

  test("gives none where he quotes nothing", () => {
    expect(ownWords("Whose house?")).toBeNull();
  });
});

describe("the home page, opening on the newest seminar", () => {
  const html = render(
    <SeminarListTemplate
      claim={CLAIM}
      seminars={[
        page("consciousness", "Is consciousness master of itself?"),
        page("religion", "What is religion?", false),
      ]}
    />,
  );

  test("sets the newest question as the page's heading, numbered and dated, linked to its page", () => {
    expect(html).toContain("Is consciousness master of itself?</h1>");
    expect(html).toContain(">ii<");
    expect(html).toContain("28 November 2026");
    expect(html).toContain('href="/seminars/consciousness"');
    expect(html).toContain("Read the exchange");
  });

  test("seats the one who stood between the others, who keep the brain's order", () => {
    const [marx, freud, nietzsche] = ["Marx", "Freud", "Nietzsche"].map(
      (name) => html.indexOf(`>${name}</a>`),
    );
    expect(marx).toBeGreaterThan(-1);
    expect(marx).toBeLessThan(freud ?? -1);
    expect(freud).toBeLessThan(nietzsche ?? -1);
  });

  test("says who stands and who answers him, each with his opening line and his own words", () => {
    // The one who stands is marked in the accent, the others in the quiet label.
    expect(html).toMatch(
      /<p class="[^"]*text-\[var\(--color-accent\)\][^"]*">stands</,
    );
    expect(html).not.toMatch(/<p class="[^"]*text-theme-light[^"]*">stands</);
    expect(html.split("answers Freud").length - 1).toBe(2);
    expect(html).toContain("Not as an independent ruler.");
    expect(html).toContain("„das Unfertigste und Unkräftigste“");
  });

  test("links each name to his own brain", () => {
    expect(html).toContain('href="https://sigmund.example"');
  });

  test("carries the brain's claim under the table, its stressed word set apart", () => {
    expect(html).toContain("One question. Three who <em");
    expect(html).toContain(">distrust</em> the answer.");
  });

  test("lists the earlier seminars below, and the newest only above", () => {
    expect(html).toContain("Earlier seminars");
    expect(html.split("Is consciousness master of itself?").length - 1).toBe(1);
    expect(html).toContain('href="/seminars/religion"');
    expect(html).toContain(">i<");
  });
});

describe("the home page in its other states", () => {
  test("seats the speakers as equals when nobody stood", () => {
    const html = render(
      <SeminarListTemplate
        claim={CLAIM}
        seminars={[page("religion", "What is religion?", false)]}
      />,
    );
    expect(html).not.toContain(">stands<");
    expect(html).not.toContain("Earlier seminars");
    expect(html).toContain("Not as an independent ruler.");
  });

  test("opens on the claim alone while no seminar has been held", () => {
    const html = render(<SeminarListTemplate claim={CLAIM} seminars={[]} />);
    expect(html).toContain(">distrust</em> the answer.</h1>");
    expect(html).toContain("No seminar has been held yet.");
  });

  test("has no claim line on a brain that states none", () => {
    const html = render(
      <SeminarListTemplate
        claim={null}
        seminars={[page("religion", "What is religion?", false)]}
      />,
    );
    expect(html).toContain("Read the exchange");
    expect(html).not.toContain("<em");
  });
});

import { describe, expect, it } from "bun:test";
import { matchTheme, passThemes } from "../src/pass-themes";
import { suggestionBasis } from "../src/suggestion-basis";

// The records here are whole documents, as a document type reads.
const documentBasis = (input: Parameters<typeof suggestionBasis>[0]): string =>
  suggestionBasis(input, "document");

const record = {
  content: "---\ntitle: Open Knowledge Fellowship\n---\nA year's funding.\n",
  metadata: {
    title: "Open Knowledge Fellowship",
    kind: "fellowship" as const,
    status: "watch" as const,
    applicant: "foundation",
    organization: "Open Knowledge Institute",
    amount: "€36k",
    deadline: "2027-01-18",
    url: "https://example.org/fellowship",
    nextStep: "Read the call",
  },
};

describe("a suggestion's basis", () => {
  it("is a short hash, the same for the same record", () => {
    const basis = documentBasis(record);
    expect(basis).toMatch(/^[0-9a-f]{16}$/);
    expect(documentBasis({ ...record })).toBe(basis);
  });

  it("changes with every field a call is made from, and the body", () => {
    const basis = documentBasis(record);
    const changes: Record<string, unknown>[] = [
      { title: "Another title" },
      { kind: "grant" },
      { organization: "Another org" },
      { amount: "€50k" },
      { deadline: "2027-02-01" },
      { url: "https://example.org/other" },
      { applicant: "bv" },
      { nextStep: "Call them" },
    ];
    for (const change of changes) {
      expect(
        documentBasis({
          ...record,
          metadata: { ...record.metadata, ...change },
        }),
      ).not.toBe(basis);
    }
    expect(
      documentBasis({
        ...record,
        content: "---\ntitle: Open Knowledge Fellowship\n---\nTwo years now.\n",
      }),
    ).not.toBe(basis);
  });

  it("ignores the suggestion itself, the status and the frontmatter as written", () => {
    const basis = documentBasis(record);
    const decided = {
      ...record.metadata,
      status: "passed" as const,
      suggestedCall: "go" as const,
      suggestedReason: "Fits.",
      suggestedFit: "It fits.",
      suggestionBasis: basis,
      suggestionPreparedAt: "2026-12-11T12:00:00.000Z",
    };
    expect(
      documentBasis({
        content:
          "---\ntitle: Open Knowledge Fellowship\nsuggestedCall: go\nsuggestionBasis: x\n---\nA year's funding.\n",
        metadata: decided,
      }),
    ).toBe(basis);
  });
});

const passed = (
  passedReason: string,
  passedTheme?: string,
): { metadata: { passedReason: string; passedTheme?: string } } => ({
  metadata: { passedReason, ...(passedTheme ? { passedTheme } : {}) },
});

describe("the pass themes", () => {
  it("counts the records per theme, most used first, then by name", () => {
    expect(
      passThemes([
        passed("Deadline missed", "Timing: closed or missed"),
        passed("US entities only", "Eligibility or geography"),
        passed("Not in NL", "Eligibility or geography"),
        passed("Equity terms", "Commercial model"),
        passed("Too small"),
      ]),
    ).toEqual({
      themes: [
        { theme: "Eligibility or geography", count: 2 },
        { theme: "Commercial model", count: 1 },
        { theme: "Timing: closed or missed", count: 1 },
      ],
      ungrouped: 1,
    });
  });

  it("counts a theme written in another case as the same one, as first written", () => {
    expect(
      passThemes([
        passed("a", "Eligibility or geography"),
        passed("b", "eligibility or Geography "),
      ]).themes,
    ).toEqual([{ theme: "Eligibility or geography", count: 2 }]);
  });
});

describe("matching a theme", () => {
  const existing = ["Eligibility or geography", "Commercial model"];

  it("reuses an existing theme the proposal names, whatever its case", () => {
    expect(matchTheme(" eligibility OR geography ", existing)).toBe(
      "Eligibility or geography",
    );
  });

  it("keeps a new theme in sentence case", () => {
    expect(matchTheme("strategic or optics", existing)).toBe(
      "Strategic or optics",
    );
    expect(matchTheme("EU rules only", existing)).toBe("EU rules only");
  });
});

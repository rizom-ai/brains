import { describe, expect, test } from "bun:test";
import {
  formPartsShown,
  issuePlace,
  partsOf,
  typeGroups,
  withOutcome,
  withPart,
  bandFor,
  lineOf,
  withLine,
} from "./form-model";

/** A test in the shape of The Fourth's: three parts share seven types, one
 * has its own. */
const emotions = ["seeking", "play", "care"];
const scoring = {
  dimensions: [
    {
      id: "identity",
      title: "Brand type",
      outcomes: emotions.map((id) => ({ id, title: `Brand ${id}`, body: "" })),
    },
    {
      id: "audience",
      title: "Audience",
      outcomes: emotions.map((id) => ({ id, title: `Guest ${id}` })),
    },
    {
      id: "tone",
      title: "Tone",
      outcomes: [{ id: "alongside", title: "Alongside" }],
    },
  ],
};

describe("a form's parts", () => {
  test("are read from its scoring, each with its types", () => {
    const parts = partsOf({ scoring });
    expect(parts.map((part) => part.id)).toEqual([
      "identity",
      "audience",
      "tone",
    ]);
    expect(parts[1]?.outcomes[0]).toEqual({
      id: "seeking",
      title: "Guest seeking",
      body: "",
    });
  });

  test("are none for a form without scoring", () => {
    expect(partsOf({ title: "Contact" })).toEqual([]);
  });

  test("that share their types are grouped, so a type is named once", () => {
    const groups = typeGroups(partsOf({ scoring }));
    expect(groups.map((group) => group.types)).toEqual([
      emotions,
      ["alongside"],
    ]);
    expect(groups[0]?.parts.map((part) => part.id)).toEqual([
      "identity",
      "audience",
    ]);
  });
});

describe("the editor's parts", () => {
  test("show only what the form holds", () => {
    expect(formPartsShown({ title: "Contact", steps: [] })).toEqual([
      "start",
      "questions",
      "end",
      "report",
    ]);
    expect(
      formPartsShown({
        steps: [],
        scoring: {
          ...scoring,
          readings: [{ kind: "lookup", id: "fit", lines: {} }],
        },
      }),
    ).toEqual([
      "start",
      "types",
      "questions",
      "results",
      "comparisons",
      "lines",
      "end",
      "report",
    ]);
  });

  test("leave out Lines when no comparison gives lines", () => {
    expect(
      formPartsShown({
        scoring: { ...scoring, readings: [{ kind: "similarity", id: "a" }] },
      }),
    ).not.toContain("lines");
  });
});

describe("editing a part's words", () => {
  test("changes one type's title in its part only", () => {
    const next = withOutcome(scoring, "audience", "play", { title: "Player" });
    const parts = partsOf({ scoring: next });
    expect(parts[1]?.outcomes[1]?.title).toBe("Player");
    expect(parts[0]?.outcomes[1]?.title).toBe("Brand play");
  });

  test("changes a type's text and keeps its other words", () => {
    const next = withOutcome(scoring, "identity", "care", { body: "Kind." });
    expect(partsOf({ scoring: next })[0]?.outcomes[2]).toEqual({
      id: "care",
      title: "Brand care",
      body: "Kind.",
    });
  });

  test("renames a part", () => {
    expect(
      partsOf({ scoring: withPart(scoring, "tone", { title: "Voice" }) })[2]
        ?.title,
    ).toBe("Voice");
  });
});

describe("where a save's issue lies", () => {
  test("is named by the part and the type's title, not by positions", () => {
    expect(
      issuePlace({ scoring }, [
        "scoring",
        "dimensions",
        1,
        "outcomes",
        2,
        "title",
      ]),
    ).toEqual({ part: "types", where: "Audience › Guest care › title" });
  });

  test("of a question is named by the question", () => {
    const steps = [
      {
        id: "one",
        title: "Part one",
        fields: [{ id: "q1", kind: "choice", label: "Q1. Pick one" }],
      },
    ];
    expect(
      issuePlace({ steps }, ["steps", 0, "fields", 0, "options", 3]),
    ).toEqual({ part: "questions", where: "Part one › Q1. Pick one › 4" });
  });

  test("of the page's opening is at the start", () => {
    expect(issuePlace({}, ["title"])).toEqual({
      part: "start",
      where: "title",
    });
  });

  test("of what follows sending is at the end", () => {
    expect(issuePlace({}, ["submitLabel"])).toEqual({
      part: "end",
      where: "submitLabel",
    });
    expect(issuePlace({}, ["thanks", "title"])).toEqual({
      part: "end",
      where: "thanks › title",
    });
  });
});

describe("a part's settings", () => {
  test("are removed when emptied", () => {
    const next = withPart(
      withPart(scoring, "tone", { tieBreaker: "q1" }),
      "tone",
      { tieBreaker: "" },
    );
    const dimensions = next["dimensions"];
    expect(Array.isArray(dimensions) && dimensions[2]).toEqual({
      id: "tone",
      title: "Tone",
      outcomes: [{ id: "alongside", title: "Alongside" }],
    });
  });
});

describe("a comparison's bands", () => {
  const bands = [
    { id: "hard", title: "Hard", min: 3 },
    { id: "good", title: "Good", min: 1 },
    { id: "best", title: "Best", min: 0 },
  ];
  test("give a value the first band, as listed, whose least it reaches", () => {
    expect(bandFor(bands, 0)?.title).toBe("Best");
    expect(bandFor(bands, 2)?.title).toBe("Good");
    expect(bandFor(bands, 4)?.title).toBe("Hard");
    expect(bandFor(bands, -1)).toBeUndefined();
    // Listed from the least up, the first band takes every value.
    expect(bandFor([...bands].reverse(), 4)?.title).toBe("Best");
  });
});

describe("a comparison's lines", () => {
  test("are written per pair, keeping the others", () => {
    const withLines = {
      readings: [
        { kind: "lookup", id: "fit", lines: { play: { care: "Old." } } },
      ],
    };
    const next = withLine(withLines, "fit", "play", "seeking", "New.");
    const readings = next["readings"];
    const reading = Array.isArray(readings) ? readings[0] : {};
    expect(lineOf(reading, "play", "seeking")).toBe("New.");
    expect(lineOf(reading, "play", "care")).toBe("Old.");
    expect(lineOf(reading, "care", "care")).toBe("");
  });
});

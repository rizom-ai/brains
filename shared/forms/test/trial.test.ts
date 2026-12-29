import { describe, expect, test } from "bun:test";
import { trialOf } from "../src/trial";

/** A two-question test: what the brand is, and who its audience is. */
const form = {
  target: "quiz-result",
  title: "Brand test",
  visibility: "public",
  steps: [
    {
      id: "one",
      fields: [
        {
          kind: "choice",
          id: "q1",
          label: "One feeling",
          required: true,
          options: [
            {
              value: "a",
              label: "Curiosity",
              scores: [{ dimension: "brand", outcome: "seeking", weight: 2 }],
            },
            {
              value: "b",
              label: "Comfort",
              scores: [{ dimension: "brand", outcome: "care", weight: 2 }],
            },
          ],
        },
        {
          kind: "choice",
          id: "q2",
          label: "They come for",
          required: true,
          options: [
            {
              value: "a",
              label: "Rest",
              scores: [{ dimension: "audience", outcome: "care", weight: 1 }],
            },
          ],
        },
      ],
    },
  ],
  scoring: {
    dimensions: [
      {
        id: "brand",
        title: "Brand",
        outcomes: [
          { id: "seeking", title: "Explorer" },
          { id: "care", title: "Host" },
        ],
      },
      {
        id: "audience",
        title: "Audience",
        outcomes: [
          { id: "seeking", title: "Voyager" },
          { id: "care", title: "Guest" },
        ],
      },
    ],
    tables: [
      {
        id: "loop",
        title: "Loop",
        cells: {
          seeking: { seeking: 0, care: 2 },
          care: { seeking: 2, care: 0 },
        },
      },
    ],
    readings: [
      {
        kind: "lookup",
        id: "fit",
        title: "Fit",
        rows: "brand",
        columns: "audience",
        table: "loop",
        bands: [
          { id: "hard", title: "Hard", min: 2 },
          { id: "best", title: "Best", min: 0 },
        ],
        lines: { seeking: { care: "Calm them first." } },
      },
    ],
  },
};

describe("a trial of a draft form", () => {
  test("scores the answers as the site would, with the line they give", () => {
    expect(
      trialOf("quiz-result", { form, answers: { q1: "a", q2: "a" } }),
    ).toEqual({
      status: "scored",
      scores: [
        { dimension: "brand", outcome: "seeking", points: 2 },
        { dimension: "brand", outcome: "care", points: 0 },
        { dimension: "audience", outcome: "seeking", points: 0 },
        { dimension: "audience", outcome: "care", points: 1 },
      ],
      results: [
        { dimension: "brand", outcome: "seeking" },
        { dimension: "audience", outcome: "care" },
      ],
      readings: [
        {
          kind: "lookup",
          reading: "fit",
          row: "seeking",
          column: "care",
          value: 2,
          band: "hard",
          line: "Calm them first.",
        },
      ],
    });
  });

  test("is left to the package that serves the form's target", () => {
    expect(trialOf("contact-message", { form, answers: {} })).toEqual({
      status: "elsewhere",
    });
  });

  test("names what keeps the site from running a draft", () => {
    const broken = { ...form, scoring: { ...form.scoring, tables: [] } };
    const trial = trialOf("quiz-result", { form: broken, answers: {} });
    expect(trial.status).toBe("invalid");
    expect(trial.status === "invalid" && trial.issues[0]?.message).toContain(
      'looks up a table "loop" the form does not have',
    );
  });
});

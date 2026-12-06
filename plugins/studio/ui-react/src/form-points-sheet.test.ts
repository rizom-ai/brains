import { describe, expect, test } from "bun:test";
import { questionsOf } from "./form-questions";
import {
  applyChanges,
  pointsChanges,
  pointsSheet,
  type FormChange,
} from "./form-points-sheet";

const draft = {
  steps: [
    {
      id: "one",
      title: "Who",
      fields: [
        {
          kind: "choice",
          id: "q1",
          label: "Q1. One feeling",
          options: [
            {
              value: "a",
              label: "Curiosity",
              scores: [{ dimension: "brand", outcome: "seeking", weight: 2 }],
            },
            { value: "b", label: "Comfort", scores: [] },
          ],
        },
        { kind: "email", id: "email", label: "Your email" },
      ],
    },
  ],
  scoring: {
    dimensions: [
      {
        id: "brand",
        title: "Brand type",
        outcomes: [
          { id: "seeking", title: "The Cartographer" },
          { id: "care", title: "The Innkeeper" },
        ],
      },
    ],
  },
};

const header = [
  "key",
  "Question",
  "Answer",
  "Brand type: The Cartographer [brand/seeking]",
  "Brand type: The Innkeeper [brand/care]",
];

describe("the points sheet", () => {
  test("has a row per answer and a column per type, keyed, with today's points", () => {
    expect(pointsSheet(draft)).toEqual([
      header,
      ["q1/a", "Q1. One feeling", "Curiosity", "2", ""],
      ["q1/b", "Q1. One feeling", "Comfort", "", ""],
    ]);
  });
});

describe("a filled-in points sheet", () => {
  test("gives one change per cell that differs from the form", () => {
    const { changes, refusals } = pointsChanges(draft, [
      header,
      ["q1/a", "Q1. One feeling", "Curiosity", "3", ""],
      ["q1/b", "Renamed in the sheet", "Comfort", "", "2"],
    ]);
    expect(refusals).toEqual([]);
    expect(changes).toEqual([
      { table: "points", row: "q1/a", column: "brand/seeking", from: 2, to: 3 },
      { table: "points", row: "q1/b", column: "brand/care", from: 0, to: 2 },
    ]);
  });

  test("matches columns by key, whatever their names and order", () => {
    const { changes, refusals } = pointsChanges(draft, [
      ["key", "Answer", "Host [brand/care]", "Explorer [brand/seeking]"],
      ["q1/b", "Comfort", "1", ""],
      ["q1/a", "Curiosity", "", "2"],
    ]);
    expect(refusals).toEqual([]);
    expect(changes).toEqual([
      { table: "points", row: "q1/b", column: "brand/care", from: 0, to: 1 },
    ]);
  });

  test("reads a decimal written with a comma", () => {
    const { changes } = pointsChanges(draft, [
      header,
      ["q1/a", "", "", "1,5", ""],
      ["q1/b", "", "", "", ""],
    ]);
    expect(changes[0]?.to).toBe(1.5);
  });

  test("is refused whole when it does not fit the form, saying where", () => {
    const { changes, refusals } = pointsChanges(draft, [
      [...header, "Notes"],
      ["q1/a", "", "", "two", "", ""],
      ["q9/z", "", "", "", "", ""],
    ]);
    expect(changes).toEqual([]);
    expect(refusals).toEqual([
      'Column "Notes" has no key in brackets, so it is not a type of this form.',
      'Row "q9/z" is not an answer of this form.',
      'Row "q1/b" (Q1. One feeling: Comfort) is missing.',
      'Row "q1/a", column "Brand type: The Cartographer [brand/seeking]": "two" is not a number.',
    ]);
  });

  test("is refused when it is not a points sheet", () => {
    expect(pointsChanges(draft, [["Name", "Score"]]).refusals).toEqual([
      'This is not a points sheet: its first column should be "key". Download the points sheet and fill that in.',
    ]);
  });
});

describe("applying changes", () => {
  test("sets, adds and removes an answer's points, keeping the rest", () => {
    const changes: FormChange[] = [
      { table: "points", row: "q1/a", column: "brand/seeking", from: 2, to: 0 },
      { table: "points", row: "q1/a", column: "brand/care", from: 0, to: 1 },
      { table: "points", row: "q1/b", column: "brand/seeking", from: 0, to: 4 },
    ];
    const [step] = questionsOf({ steps: applyChanges(draft.steps, changes) });
    expect(step?.fields[0]?.options).toEqual([
      {
        value: "a",
        label: "Curiosity",
        scores: [{ dimension: "brand", outcome: "care", weight: 1 }],
      },
      {
        value: "b",
        label: "Comfort",
        scores: [{ dimension: "brand", outcome: "seeking", weight: 4 }],
      },
    ]);
    expect(step?.fields[1]?.label).toBe("Your email");
  });
});

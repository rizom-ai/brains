import { describe, expect, test } from "bun:test";
import { partsOf } from "./form-model";
import {
  isDistances,
  keyFrom,
  newBand,
  newReading,
  tableAxes,
  tableCellsOf,
  typeUses,
  withCell,
  withTypeAdded,
  withoutType,
} from "./form-comparisons";

const outcomes = (titles: string[]): { id: string; title: string }[] =>
  titles.map((title) => ({ id: title.toLowerCase(), title }));

const draft = {
  steps: [
    {
      id: "one",
      fields: [
        {
          kind: "choice",
          id: "q1",
          label: "Q1",
          options: [
            {
              value: "a",
              label: "Curious",
              scores: [
                { dimension: "identity", outcome: "seeking", weight: 2 },
                { dimension: "tone", outcome: "care", weight: 1 },
              ],
            },
          ],
        },
      ],
    },
  ],
  scoring: {
    dimensions: [
      {
        id: "identity",
        title: "Brand",
        default: "seeking",
        outcomes: outcomes(["Seeking", "Care"]),
      },
      {
        id: "audience",
        title: "Audience",
        outcomes: outcomes(["Seeking", "Care"]),
      },
      { id: "tone", title: "Tone", outcomes: outcomes(["Care"]) },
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
        rows: "identity",
        columns: "audience",
        table: "loop",
        lines: { seeking: { seeking: "Same.", care: "Calm." } },
      },
      {
        kind: "profile",
        id: "caps",
        title: "Capabilities",
        of: ["identity"],
        axes: [{ id: "trust", title: "Trust" }],
        values: { seeking: { trust: 1 }, care: { trust: 3 } },
      },
    ],
  },
};

describe("a table", () => {
  test("is read with the types of the comparisons that look it up", () => {
    const { rows, columns } = tableAxes(draft, "loop");
    expect(rows.map((row) => row.title)).toEqual(["Seeking", "Care"]);
    expect(columns.map((column) => column.id)).toEqual(["seeking", "care"]);
  });

  test("of distances is told apart from any other", () => {
    const { rows, columns } = tableAxes(draft, "loop");
    expect(isDistances(tableCellsOf(draft, "loop"), rows, columns)).toBe(true);
    expect(
      isDistances(
        { seeking: { seeking: 0, care: 2 }, care: { seeking: 1, care: 0 } },
        rows,
        columns,
      ),
    ).toBe(false);
  });

  test("of distances is written both ways at once", () => {
    const scoring = withCell(draft.scoring, "loop", "seeking", "care", 3, true);
    expect(tableCellsOf({ scoring }, "loop")).toEqual({
      seeking: { seeking: 0, care: 3 },
      care: { seeking: 3, care: 0 },
    });
  });

  test("loses a cell that is cleared", () => {
    const scoring = withCell(
      draft.scoring,
      "loop",
      "care",
      "seeking",
      undefined,
      false,
    );
    expect(tableCellsOf({ scoring }, "loop")["care"]).toEqual({ care: 0 });
  });
});

describe("something new", () => {
  test("takes a key made from its name, free in its list", () => {
    expect(keyFrom("The Gardener", new Set())).toBe("the-gardener");
    expect(keyFrom("Care", new Set(["care"]))).toBe("care-2");
    expect(keyFrom("園丁", new Set())).toBe("item");
    expect(keyFrom("2 steps", new Set())).toBe("steps");
  });

  test("a comparison reads the form's first parts and table", () => {
    expect(newReading("lookup", draft)).toEqual({
      kind: "lookup",
      id: "comparison",
      title: "",
      rows: "identity",
      columns: "audience",
      table: "loop",
      bands: [],
    });
  });

  test("a band starts above the bands there are", () => {
    expect(newBand([{ id: "best", title: "Best", min: 0 }])).toEqual({
      id: "band",
      title: "",
      min: 1,
    });
  });
});

describe("a type", () => {
  test("added to parts that share types joins each of them", () => {
    const { scoring, id } = withTypeAdded(
      draft.scoring,
      ["identity", "audience"],
      "Play",
    );
    expect(id).toBe("play");
    const parts = partsOf({ scoring });
    expect(parts.map((part) => part.outcomes.map((o) => o.id))).toEqual([
      ["seeking", "care", "play"],
      ["seeking", "care", "play"],
      ["care"],
    ]);
  });

  test("names where it is used before it is removed", () => {
    const parts = partsOf(draft).slice(0, 2);
    expect(typeUses(draft, parts, "seeking")).toEqual([
      "the points of 1 answer",
      'its row and column in the table "loop"',
      'its lines in "Fit"',
    ]);
  });

  test("removed goes from its parts, tables, lines, answers and profiles", () => {
    const { scoring, steps } = withoutType(
      draft,
      ["identity", "audience"],
      "seeking",
    );
    const parts = partsOf({ scoring });
    expect(parts.map((part) => part.outcomes.map((o) => o.id))).toEqual([
      ["care"],
      ["care"],
      ["care"],
    ]);
    expect(tableCellsOf({ scoring }, "loop")).toEqual({ care: { care: 0 } });
    expect(scoring).toMatchObject({
      readings: [
        { id: "fit", lines: {} },
        { id: "caps", values: { care: { trust: 3 } } },
      ],
    });
    // A part whose default was the type no longer has one.
    expect(JSON.stringify(scoring["dimensions"])).not.toContain('"default"');
    // The tone part's own "care" keeps its points.
    expect(steps[0]).toMatchObject({
      fields: [
        {
          options: [
            { scores: [{ dimension: "tone", outcome: "care", weight: 1 }] },
          ],
        },
      ],
    });
  });
});

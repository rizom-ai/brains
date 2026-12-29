import { describe, expect, test } from "bun:test";
import { tableCellsOf } from "./form-comparisons";
import { lineOf, partsOf, readingsOf } from "./form-model";
import { questionsOf } from "./form-questions";
import {
  applyChanges,
  placedChanges,
  linesSheetOf,
  pointsSheetOf,
  sheetChanges,
  sheetRows,
  textsSheetOf,
  valuesSheetOf,
  type FormChange,
} from "./form-sheets";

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
          { id: "seeking", title: "The Cartographer", body: "Discovery." },
          { id: "care", title: "The Innkeeper" },
        ],
      },
      {
        id: "audience",
        title: "Audience",
        outcomes: [
          { id: "seeking", title: "The Voyager" },
          { id: "care", title: "The Guest" },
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
        lines: { seeking: { seeking: "Same map.", care: "Calm them first." } },
      },
    ],
  },
};

const pointsHead = [
  "key",
  "Question",
  "Answer",
  "Brand type: The Cartographer [brand/seeking]",
  "Brand type: The Innkeeper [brand/care]",
  "Audience: The Voyager [audience/seeking]",
  "Audience: The Guest [audience/care]",
];

describe("the points sheet", () => {
  test("has a row per answer and a column per type, keyed, with today's points", () => {
    expect(sheetRows(pointsSheetOf(draft))).toEqual([
      pointsHead,
      ["q1/a", "Q1. One feeling", "Curiosity", "2", "", "", ""],
      ["q1/b", "Q1. One feeling", "Comfort", "", "", "", ""],
    ]);
  });

  test("filled in gives one change per cell that differs from the form", () => {
    const { changes, refusals } = sheetChanges(pointsSheetOf(draft), [
      pointsHead,
      ["q1/a", "Q1. One feeling", "Curiosity", "3", "", "", ""],
      ["q1/b", "Renamed in the sheet", "Comfort", "", "2", "", "1,5"],
    ]);
    expect(refusals).toEqual([]);
    expect(changes).toEqual([
      { table: "points", row: "q1/a", column: "brand/seeking", from: 2, to: 3 },
      { table: "points", row: "q1/b", column: "brand/care", from: 0, to: 2 },
      {
        table: "points",
        row: "q1/b",
        column: "audience/care",
        from: 0,
        to: 1.5,
      },
    ]);
  });

  test("matches columns by key, whatever their names and order", () => {
    const { changes, refusals } = sheetChanges(pointsSheetOf(draft), [
      [
        "key",
        "Answer",
        "Guest [audience/care]",
        "Voyager [audience/seeking]",
        "Host [brand/care]",
        "Explorer [brand/seeking]",
      ],
      ["q1/b", "Comfort", "", "", "1", ""],
      ["q1/a", "Curiosity", "", "", "", "2"],
    ]);
    expect(refusals).toEqual([]);
    expect(changes).toEqual([
      { table: "points", row: "q1/b", column: "brand/care", from: 0, to: 1 },
    ]);
  });

  test("is refused whole when it does not fit the form, saying where", () => {
    const { changes, refusals } = sheetChanges(pointsSheetOf(draft), [
      [...pointsHead, "Notes"],
      ["q1/a", "", "", "two", "", "", "", ""],
      ["q9/z", "", "", "", "", "", "", ""],
    ]);
    expect(changes).toEqual([]);
    expect(refusals).toEqual([
      'Column "Notes" has no key in brackets, so it is not a column of this sheet.',
      'Row "q9/z" is not a row of this form\'s points.',
      'Row "q1/b" (Q1. One feeling: Comfort) is missing.',
      'Row "q1/a", column "Brand type: The Cartographer [brand/seeking]": "two" is not a number.',
    ]);
  });

  test("is refused when it is not a sheet of points", () => {
    expect(
      sheetChanges(pointsSheetOf(draft), [["Name", "Score"]]).refusals,
    ).toEqual([
      'This is not a sheet of points: its first column should be "key". Download the sheet and fill that in.',
    ]);
  });
});

describe("a comparison's lines sheet", () => {
  test("has a row per type and a column per type it is read against", () => {
    expect(sheetRows(linesSheetOf(draft, "fit"))).toEqual([
      ["key", "Brand type", "The Voyager [seeking]", "The Guest [care]"],
      ["seeking", "The Cartographer", "Same map.", "Calm them first."],
      ["care", "The Innkeeper", "", ""],
    ]);
  });

  test("in a language holds that language's lines", () => {
    const version = {
      scoring: {
        readings: [
          { id: "fit", lines: { seeking: { seeking: "同一張地圖。" } } },
        ],
      },
    };
    expect(sheetRows(linesSheetOf(draft, "fit", version))[1]).toEqual([
      "seeking",
      "The Cartographer",
      "同一張地圖。",
      "",
    ]);
  });

  test("filled in changes the lines that differ, line ends made one kind", () => {
    const { changes } = sheetChanges(linesSheetOf(draft, "fit"), [
      ["key", "Brand type", "The Voyager [seeking]", "The Guest [care]"],
      ["seeking", "", "Same map.", "Calm them,\r\nthen explain."],
      ["care", "", "Welcome them.", ""],
    ]);
    expect(changes).toEqual([
      {
        table: "lines",
        reading: "fit",
        row: "seeking",
        column: "care",
        from: "Calm them first.",
        to: "Calm them,\nthen explain.",
      },
      {
        table: "lines",
        reading: "fit",
        row: "care",
        column: "seeking",
        from: "",
        to: "Welcome them.",
      },
    ]);
  });
});

describe("the result texts sheet", () => {
  test("has a row per type of each part, with its text", () => {
    expect(sheetRows(textsSheetOf(draft))).toEqual([
      ["key", "Part", "Type", "Text [text]"],
      ["brand/seeking", "Brand type", "The Cartographer", "Discovery."],
      ["brand/care", "Brand type", "The Innkeeper", ""],
      ["audience/seeking", "Audience", "The Voyager", ""],
      ["audience/care", "Audience", "The Guest", ""],
    ]);
  });
});

describe("a table's values sheet", () => {
  const head = ["key", "Type", "The Voyager [seeking]", "The Guest [care]"];

  test("has the table's rows and columns, keyed", () => {
    expect(sheetRows(valuesSheetOf(draft, "loop"))).toEqual([
      head,
      ["seeking", "The Cartographer", "0", "2"],
      ["care", "The Innkeeper", "2", "0"],
    ]);
  });

  test("of distances is refused when a pair differs both ways", () => {
    const { changes, refusals } = sheetChanges(valuesSheetOf(draft, "loop"), [
      head,
      ["seeking", "", "1", "3"],
      ["care", "", "2", "0"],
    ]);
    expect(changes).toEqual([]);
    expect(refusals).toEqual([
      'Row "seeking" is 1 from itself; a type is 0 from itself.',
      '"seeking" to "care" is 3, but "care" to "seeking" is 2; a distance is the same both ways.',
    ]);
  });

  test("of distances changes a pair both ways", () => {
    const { changes } = sheetChanges(valuesSheetOf(draft, "loop"), [
      head,
      ["seeking", "", "0", "3"],
      ["care", "", "3", "0"],
    ]);
    expect(changes).toEqual([
      {
        table: "values",
        tableId: "loop",
        row: "seeking",
        column: "care",
        from: 2,
        to: 3,
      },
      {
        table: "values",
        tableId: "loop",
        row: "care",
        column: "seeking",
        from: 2,
        to: 3,
      },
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
    const { steps } = applyChanges(draft, changes, false);
    const [step] = questionsOf({ steps });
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

  test("writes lines, texts and values into the form's scoring", () => {
    const { scoring, texts } = applyChanges(
      draft,
      [
        {
          table: "lines",
          reading: "fit",
          row: "seeking",
          column: "care",
          from: "Calm them first.",
          to: "",
        },
        {
          table: "texts",
          row: "brand/care",
          column: "text",
          from: "",
          to: "Kind.",
        },
        {
          table: "values",
          tableId: "loop",
          row: "seeking",
          column: "care",
          from: 2,
          to: 3,
        },
      ],
      false,
    );
    const next = { scoring };
    const [reading = {}] = readingsOf(next);
    // An emptied line is none.
    expect(lineOf(reading, "seeking", "care")).toBe("");
    expect(lineOf(reading, "seeking", "seeking")).toBe("Same map.");
    expect(partsOf(next)[0]?.outcomes[1]?.body).toBe("Kind.");
    expect(tableCellsOf(next, "loop")["seeking"]).toEqual({
      seeking: 0,
      care: 3,
    });
    expect(texts).toEqual([]);
  });

  test("writes lines and texts into the language version while translating", () => {
    const { scoring, texts } = applyChanges(
      draft,
      [
        {
          table: "lines",
          reading: "fit",
          row: "care",
          column: "seeking",
          from: "",
          to: "歡迎他們。",
        },
        {
          table: "texts",
          row: "brand/care",
          column: "text",
          from: "",
          to: "親切。",
        },
      ],
      true,
    );
    expect(scoring).toBeUndefined();
    expect(texts).toEqual([
      {
        path: [
          "scoring",
          "readings",
          { key: "id", value: "fit" },
          "lines",
          "care",
          "seeking",
        ],
        text: "歡迎他們。",
      },
      {
        path: [
          "scoring",
          "dimensions",
          { key: "id", value: "brand" },
          "outcomes",
          { key: "id", value: "care" },
          "body",
        ],
        text: "親切。",
      },
    ]);
  });
});

describe("an owner's own file, as the brain placed it", () => {
  test("gives a change per placed cell that differs, and leaves the same value out", () => {
    const { changes, notPlaced } = placedChanges(textsSheetOf(draft), [
      { row: "brand/seeking", column: "text", value: "Discovery." },
      { row: "brand/care", column: "text", value: " Rest first. \r\n" },
    ]);
    expect(notPlaced).toEqual([]);
    expect(changes).toEqual([
      {
        table: "texts",
        row: "brand/care",
        column: "text",
        from: "",
        to: "Rest first.",
      },
    ]);
  });

  test("lists a value that is no number, a cell the table lacks and a cell placed twice as not placed", () => {
    const { changes, notPlaced } = placedChanges(pointsSheetOf(draft), [
      { row: "q1/a", column: "brand/seeking", value: "three" },
      { row: "q1/z", column: "brand/seeking", value: "1" },
      { row: "q1/b", column: "brand/care", value: "1" },
      { row: "q1/b", column: "brand/care", value: "2" },
    ]);
    expect(changes).toEqual([
      { table: "points", row: "q1/b", column: "brand/care", from: 0, to: 1 },
    ]);
    expect(notPlaced).toEqual([
      {
        text: "three",
        why: "Q1. One feeling · Curiosity, Brand type: The Cartographer: this is not a number.",
      },
      { text: "1", why: 'There is no row "q1/z" or column "brand/seeking".' },
      {
        text: "2",
        why: "Q1. One feeling · Comfort, Brand type: The Innkeeper: the file gives this cell twice.",
      },
    ]);
  });

  test("puts a distance given one way both ways, and refuses one that differs", () => {
    const sheet = valuesSheetOf(draft, "loop");
    expect(
      placedChanges(sheet, [{ row: "seeking", column: "care", value: "3" }])
        .changes,
    ).toEqual([
      {
        table: "values",
        tableId: "loop",
        row: "seeking",
        column: "care",
        from: 2,
        to: 3,
      },
      {
        table: "values",
        tableId: "loop",
        row: "care",
        column: "seeking",
        from: 2,
        to: 3,
      },
    ]);
    const differs = placedChanges(sheet, [
      { row: "seeking", column: "care", value: "3" },
      { row: "care", column: "seeking", value: "4" },
    ]);
    expect(differs.changes).toEqual([]);
    expect(differs.notPlaced.map((entry) => entry.text)).toEqual(["3", "4"]);
  });
});

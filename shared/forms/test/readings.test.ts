import { describe, expect, it } from "bun:test";
import { z } from "@brains/utils/zod";
import { formDefinitionSchema, localizeForm, scoreForm } from "../src";

/** One question per answer, each with a single option that counts what it
 * names, so a case states its answers as the points they give. */
type Given = Record<string, Record<string, number>>;

const emotions = ["seeking", "play", "care"];
const outcomes = emotions.map((id) => ({ id, title: id }));
const tones = ["alongside", "above"].map((id) => ({ id, title: id }));
const loop = {
  seeking: { seeking: 0, play: 1, care: 2 },
  play: { seeking: 1, play: 0, care: 1 },
  care: { seeking: 2, play: 1, care: 0 },
};

function method(
  given: Given[],
  scoring: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    id: "brand-test",
    target: "quiz-result",
    title: "Brand test",
    steps: [
      {
        fields: given.map((points, index) => ({
          kind: "choice",
          id: index === 0 ? "ending" : `q${index}`,
          label: `Question ${index}`,
          options: [
            {
              value: "x",
              label: "x",
              scores: Object.entries(points).flatMap(([dimension, counts]) =>
                Object.entries(counts).map(([outcome, weight]) => ({
                  dimension,
                  outcome,
                  weight,
                })),
              ),
            },
          ],
        })),
      },
    ],
    scoring: {
      dimensions: [
        {
          id: "brand",
          title: "Brand",
          tieBreaker: "ending",
          secondaryRatio: 0.6,
          outcomes,
        },
        { id: "seen", title: "Seen", minShare: 0.5, outcomes },
        { id: "audience", title: "Audience", outcomes },
        { id: "tone", title: "Tone", default: "alongside", outcomes: tones },
      ],
      tables: [{ id: "loop", title: "Loop", cells: loop }],
      readings: [
        {
          kind: "similarity",
          id: "alignment",
          title: "Alignment",
          compare: "brand",
          with: "seen",
          bands: [
            { id: "aligned", title: "Aligned", min: 80 },
            { id: "drifting", title: "Drifting", min: 60 },
            { id: "split", title: "Split", min: 0 },
          ],
          unclear: { id: "unread", title: "Unread" },
        },
        {
          kind: "lookup",
          id: "direction",
          title: "Direction",
          rows: "brand",
          columns: "seen",
          table: "loop",
          bands: [
            { id: "reposition", title: "Reposition", min: 2 },
            { id: "drift", title: "Drift", min: 1 },
            { id: "same", title: "Same", min: 0 },
          ],
        },
        {
          kind: "lookup",
          id: "pairing",
          title: "Pairing",
          rows: "brand",
          columns: "audience",
          table: "loop",
          lines: { care: { seeking: "Show them the map first." } },
        },
        {
          kind: "profile",
          id: "capabilities",
          title: "Capabilities",
          of: ["brand", "seen"],
          axes: [
            { id: "attention", title: "Attention" },
            { id: "trust", title: "Trust" },
          ],
          values: {
            seeking: { attention: 4, trust: 3 },
            play: { attention: 5, trust: 2 },
            care: { attention: 1, trust: 5 },
          },
        },
      ],
      ...scoring,
    },
  };
}

function scored(given: Given[]): ReturnType<typeof scoreForm> {
  const form = formDefinitionSchema.parse(method(given));
  return scoreForm(
    form,
    Object.fromEntries(
      given.map((_, index) => [index === 0 ? "ending" : `q${index}`, "x"]),
    ),
  );
}

describe("a dimension's result", () => {
  it("breaks a tie by what the tie-breaking question counted, then by the order outcomes are listed in", () => {
    const { results } = scored([
      { brand: { care: 1 } },
      { brand: { play: 3 } },
      { brand: { care: 2 } },
    ]);
    expect(results.find((r) => r.dimension === "brand")).toEqual({
      dimension: "brand",
      outcome: "care",
      secondary: "play",
    });
    const listed = scored([{ seen: { care: 2 } }, { seen: { play: 2 } }]);
    expect(listed.results.find((r) => r.dimension === "seen")?.outcome).toBe(
      "play",
    );
  });

  it("names a second outcome only when it scores at least the ratio of the top", () => {
    const shown = scored([{ brand: { care: 5 } }, { brand: { play: 3 } }]);
    expect(shown.results[0]).toEqual({
      dimension: "brand",
      outcome: "care",
      secondary: "play",
    });
    const hidden = scored([{ brand: { care: 5 } }, { brand: { play: 2.9 } }]);
    expect(hidden.results[0]).toEqual({ dimension: "brand", outcome: "care" });
  });

  it("has no result when its top outcome holds less than its minimum share, and its default when nothing scored", () => {
    const { results } = scored([
      { brand: { care: 1 } },
      { seen: { seeking: 1, play: 1, care: 1 } },
    ]);
    expect(results.map((r) => r.dimension)).toEqual(["brand", "tone"]);
    expect(results.find((r) => r.dimension === "tone")).toEqual({
      dimension: "tone",
      outcome: "alongside",
    });
  });
});

describe("a form's readings", () => {
  it("compare two dimensions by the cosine of their shares, in bands, and say so when one is unclear", () => {
    const aligned = scored([{ brand: { care: 2 } }, { seen: { care: 1 } }]);
    expect(aligned.readings[0]).toEqual({
      kind: "similarity",
      reading: "alignment",
      value: 100,
      band: "aligned",
    });
    // brand 2/3 care, 1/3 play; seen all care: cos = 2/√5 ≈ 0.894.
    const close = scored([
      { brand: { care: 2, play: 1 } },
      { seen: { care: 1 } },
    ]);
    expect(close.readings[0]).toMatchObject({ value: 89, band: "aligned" });
    const unread = scored([
      { brand: { care: 1 } },
      { seen: { seeking: 1, play: 1, care: 1 } },
    ]);
    expect(unread.readings[0]).toEqual({
      kind: "similarity",
      reading: "alignment",
      value: 58,
      band: "unread",
    });
    const unanswered = scored([{ brand: { care: 1 } }]);
    expect(unanswered.readings[0]).toMatchObject({ value: 0, band: "unread" });
  });

  it("look up two results in a table, in bands, with the line the cell has", () => {
    const { readings } = scored([
      { brand: { care: 1 } },
      { seen: { seeking: 1 } },
      { audience: { seeking: 1 } },
    ]);
    expect(readings.filter((r) => r.kind === "lookup")).toEqual([
      {
        kind: "lookup",
        reading: "direction",
        row: "care",
        column: "seeking",
        value: 2,
        band: "reposition",
      },
      {
        kind: "lookup",
        reading: "pairing",
        row: "care",
        column: "seeking",
        value: 2,
        line: "Show them the map first.",
      },
    ]);
    const unread = scored([
      { brand: { care: 1 } },
      { seen: { seeking: 1, play: 1, care: 1 } },
    ]);
    expect(
      unread.readings.filter((r) => r.kind === "lookup").map((r) => r.reading),
    ).toEqual([]);
  });

  it("profile each dimension on the axes, weighing each outcome's values by its share", () => {
    const { readings } = scored([
      { brand: { care: 1, seeking: 1 } },
      { seen: { play: 1 } },
    ]);
    expect(readings.filter((r) => r.kind === "profile")).toEqual([
      {
        kind: "profile",
        reading: "capabilities",
        dimension: "brand",
        axes: { attention: 2.5, trust: 4 },
      },
      {
        kind: "profile",
        reading: "capabilities",
        dimension: "seen",
        axes: { attention: 5, trust: 2 },
      },
    ]);
  });
});

describe("a method that does not hold together", () => {
  const refused = (scoring: Record<string, unknown>): string[] => {
    const parsed = formDefinitionSchema.safeParse(
      method([{ brand: { care: 1 } }], scoring),
    );
    return parsed.success ? [] : parsed.error.issues.map((i) => i.message);
  };
  const items = z.array(z.record(z.string(), z.unknown()));
  const base = z
    .object({
      scoring: z.object({ dimensions: items, readings: items, tables: items }),
    })
    .parse(method([{ brand: { care: 1 } }]));
  const { dimensions, readings, tables } = base.scoring;

  it("is refused, saying what does not fit", () => {
    expect(
      refused({
        dimensions: dimensions.map((d) =>
          d["id"] === "brand" ? { ...d, tieBreaker: "missing" } : d,
        ),
      }),
    ).toContain(
      '"brand" breaks ties by "missing", which the form does not ask',
    );
    expect(
      refused({
        dimensions: dimensions.map((d) =>
          d["id"] === "tone" ? { ...d, default: "behind" } : d,
        ),
      }),
    ).toContain('"tone" defaults to "behind", which it does not have');
    expect(
      refused({
        dimensions: dimensions.map((d) =>
          d["id"] === "seen" ? { ...d, outcomes: tones } : d,
        ),
      }),
    ).toContain(
      '"alignment" compares "brand" and "seen", which do not have the same outcomes',
    );
    expect(
      refused({
        tables: [
          {
            ...tables[0],
            cells: { ...loop, care: { seeking: 2, play: 1 } },
          },
        ],
      }),
    ).toContain('"direction" needs "loop" to have a value for "care/care"');
    expect(
      refused({
        readings: readings.map((r) =>
          r["id"] === "pairing" ? { ...r, table: "distance" } : r,
        ),
      }),
    ).toContain('"pairing" looks up a table "distance" the form does not have');
    expect(
      refused({
        readings: readings.map((r) =>
          r["id"] === "pairing"
            ? { ...r, lines: { care: { nobody: "No one." } } }
            : r,
        ),
      }),
    ).toContain(
      '"pairing" has a line for "care/nobody", which "brand" and "audience" do not have',
    );
    expect(
      refused({
        readings: readings.map((r) =>
          r["id"] === "capabilities"
            ? { ...r, values: { seeking: { attention: 4, trust: 3 } } }
            : r,
        ),
      }),
    ).toContain('"capabilities" needs values for "play"');
    expect(refused({ readings: [...readings, readings[0]] })).toContain(
      "Each reading needs its own id",
    );
  });

  it("takes weights in fractions", () => {
    expect(refused({})).toEqual([]);
    const fractional = scored([{ brand: { care: 2.5 } }]);
    expect(fractional.scores[2]).toEqual({
      dimension: "brand",
      outcome: "care",
      points: 2.5,
    });
  });
});

describe("a method's readings in another language", () => {
  // Legacy: the old translations block, still read until it is migrated.
  const translated = (readings: Record<string, unknown>): unknown => ({
    ...method([{ brand: { care: 1 } }]),
    translations: { "zh-TW": { readings } },
  });

  it("take the version's titles and lines, and keep what it leaves out", () => {
    const form = formDefinitionSchema.parse(method([{ brand: { care: 1 } }]));
    const scoring = localizeForm(form, "zh-TW", {
      scoring: {
        readings: [
          {
            id: "alignment",
            title: "一致度",
            bands: [{ id: "split", title: "分裂" }],
            unclear: { title: "未被讀懂" },
          },
          {
            id: "pairing",
            lines: { care: { seeking: "先給他們看地圖。", play: "一起玩。" } },
          },
          { id: "capabilities", axes: [{ id: "trust", title: "信任感" }] },
        ],
      },
    }).scoring;
    expect(scoring?.tables).toEqual(form.scoring?.tables);
    const [alignment, , pairing, capabilities] = scoring?.readings ?? [];
    expect(alignment).toMatchObject({
      title: "一致度",
      bands: [
        { id: "aligned", title: "Aligned" },
        { id: "drifting", title: "Drifting" },
        { id: "split", title: "分裂" },
      ],
      unclear: { id: "unread", title: "未被讀懂" },
    });
    expect(pairing).toMatchObject({
      lines: {
        // A line for a pair the original has none for is not one to translate.
        care: { seeking: "先給他們看地圖。" },
      },
    });
    expect(capabilities).toMatchObject({
      axes: [
        { id: "attention", title: "Attention" },
        { id: "trust", title: "信任感" },
      ],
    });
  });

  it("are refused in the old block when they name what the form's readings do not have", () => {
    const messages = (readings: Record<string, unknown>): string[] => {
      const parsed = formDefinitionSchema.safeParse(translated(readings));
      return parsed.success ? [] : parsed.error.issues.map((i) => i.message);
    };
    expect(messages({ missing: { title: "x" } })).toEqual([
      'It translates a reading "missing" the form does not take',
    ]);
    expect(messages({ pairing: { lines: { care: { nobody: "x" } } } })).toEqual(
      ['It translates a line "pairing/care/nobody" the form does not have'],
    );
  });
});

import { describe, expect, it } from "bun:test";
import {
  hasTranslatableFields,
  localize,
  missingTexts,
  translatableTexts,
  translationMarks,
} from "../src/translatable";
import { textAt, withText } from "../src/translation-path";
import { z } from "../src/zod";

const text = z.string().meta({ translatable: true });
const option = z.object({ value: z.string(), label: text, weight: z.number() });
const question = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("choice"),
    id: z.string(),
    label: text,
    options: z.array(option).meta({ translationKey: "value" }),
  }),
  z.object({ kind: z.literal("text"), id: z.string(), label: text }),
]);
const form = z.object({
  title: text,
  path: z.string(),
  intro: text.optional(),
  steps: z
    .array(
      z.object({
        id: z.string(),
        title: text.optional(),
        fields: z.array(question).meta({ translationKey: "id" }),
      }),
    )
    .meta({ translationKey: "id" }),
  lines: z.record(z.string(), z.record(z.string(), text)).optional(),
});

const original = {
  title: "Brand test",
  path: "/brand-test",
  steps: [
    {
      id: "one",
      title: "Who you are",
      fields: [
        {
          kind: "choice",
          id: "q1",
          label: "Which feeling?",
          options: [
            { value: "a", label: "Curiosity", weight: 2 },
            { value: "b", label: "Joy", weight: 1 },
          ],
        },
        { kind: "text", id: "name", label: "Name" },
      ],
    },
  ],
  lines: { care: { play: "Rest first." } },
};

const version = {
  title: "品牌測驗",
  steps: [
    {
      id: "one",
      fields: [
        {
          id: "q1",
          label: "哪種感受？",
          options: [{ value: "a", label: "好奇" }],
        },
        { id: "gone", label: "已刪除" },
      ],
    },
  ],
  lines: { care: { play: "先休息。" } },
};

describe("a type's translatable fields", () => {
  it("are found wherever the schema marks them", () => {
    expect(hasTranslatableFields(form)).toBe(true);
    expect(hasTranslatableFields(z.object({ title: z.string() }))).toBe(false);
  });

  it("list every original text with where its translation goes, lists by key", () => {
    expect(
      translatableTexts(form, original).map(({ path, text }) => [path, text]),
    ).toEqual([
      [["title"], "Brand test"],
      [["steps", { key: "id", value: "one" }, "title"], "Who you are"],
      [
        [
          "steps",
          { key: "id", value: "one" },
          "fields",
          { key: "id", value: "q1" },
          "label",
        ],
        "Which feeling?",
      ],
      [
        [
          "steps",
          { key: "id", value: "one" },
          "fields",
          { key: "id", value: "q1" },
          "options",
          { key: "value", value: "a" },
          "label",
        ],
        "Curiosity",
      ],
      [
        [
          "steps",
          { key: "id", value: "one" },
          "fields",
          { key: "id", value: "q1" },
          "options",
          { key: "value", value: "b" },
          "label",
        ],
        "Joy",
      ],
      [
        [
          "steps",
          { key: "id", value: "one" },
          "fields",
          { key: "id", value: "name" },
          "label",
        ],
        "Name",
      ],
      [["lines", "care", "play"], "Rest first."],
    ]);
  });
});

describe("an entry in another language", () => {
  it("takes each text its version gives and keeps the rest of the original", () => {
    expect(localize(form, original, version)).toEqual({
      title: "品牌測驗",
      path: "/brand-test",
      steps: [
        {
          id: "one",
          title: "Who you are",
          fields: [
            {
              kind: "choice",
              id: "q1",
              label: "哪種感受？",
              options: [
                { value: "a", label: "好奇", weight: 2 },
                { value: "b", label: "Joy", weight: 1 },
              ],
            },
            { kind: "text", id: "name", label: "Name" },
          ],
        },
      ],
      lines: { care: { play: "先休息。" } },
    });
  });

  it("is the original when there is no version", () => {
    expect(localize(form, original, undefined)).toEqual(original);
  });

  it("counts the texts its version does not give yet", () => {
    expect(missingTexts(form, original, version)).toBe(3);
    expect(missingTexts(form, original, undefined)).toBe(7);
  });
});

describe("a version's text at a path", () => {
  const path = [
    "steps",
    { key: "id", value: "one" },
    "fields",
    { key: "id", value: "name" },
    "label",
  ] as const;

  it("is read by key, and written keeping the version's shape", () => {
    expect(textAt(version, [...path])).toBeUndefined();
    const next = withText(version, [...path], "名字");
    expect(textAt(next, [...path])).toBe("名字");
    expect(next).toEqual({
      ...version,
      steps: [
        {
          id: "one",
          fields: [
            ...(version.steps[0]?.fields ?? []),
            { id: "name", label: "名字" },
          ],
        },
      ],
    });
  });

  it("drops what an emptied text leaves empty", () => {
    const cleared = withText(
      version,
      [
        "steps",
        { key: "id", value: "one" },
        "fields",
        { key: "id", value: "q1" },
        "options",
        { key: "value", value: "a" },
        "label",
      ],
      "",
    );
    expect(cleared["steps"]).toEqual([
      {
        id: "one",
        fields: [
          { id: "q1", label: "哪種感受？" },
          { id: "gone", label: "已刪除" },
        ],
      },
    ]);
    expect(withText({ title: "x" }, ["title"], "")).toEqual({});
  });
});

describe("the marks one field carries", () => {
  it("reads a text's mark and a list's key through their wrappers", () => {
    expect(translationMarks(text.optional())).toEqual({ translatable: true });
    expect(translationMarks(form.shape.path)).toEqual({ translatable: false });
    expect(translationMarks(form.shape.steps)).toEqual({
      translatable: false,
      translationKey: "id",
    });
    expect(
      translationMarks(
        z.array(option).meta({ translationKey: "value" }).optional(),
      ),
    ).toEqual({ translatable: false, translationKey: "value" });
  });
});
